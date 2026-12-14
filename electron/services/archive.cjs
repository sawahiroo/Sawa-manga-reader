const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { Readable, Transform } = require('stream');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl');
const { XMLParser } = require('fast-xml-parser');
const { getCbzCacheDir } = require('./storage.cjs');
const { archiveFormat } = require('./archiveTypes.cjs');

const IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif', '.jfif', '.svg', '.tif', '.tiff'
]);
const CBZ_EXTENSIONS = new Set(['.cbz']);
const COMIC_INFO_NAMES = new Set(['comicinfo.xml']);
const COMIC_INFO_MAX_BYTES = 4 * 1024 * 1024;
const CBZ_PAGE_MAX_BYTES = 96 * 1024 * 1024;
const ZIP_CENTRAL_DIRECTORY_MAX_BYTES = 32 * 1024 * 1024;
const ZIP_ENTRY_LIMIT = 16_384;
const CBZ_CACHE_MAX_BYTES = 256 * 1024 * 1024;
const xmlParser = new XMLParser({ ignoreAttributes: false, trimValues: true, parseTagValue: false });

function isCbzFile(fileName) {
  return CBZ_EXTENSIONS.has(path.extname(String(fileName || '')).toLowerCase());
}

function isImageEntry(fileName) {
  return IMAGE_EXTENSIONS.has(path.extname(String(fileName || '')).toLowerCase());
}

function naturalCompare(a, b) {
  return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
}

function openZipFile(cbzPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(cbzPath, { lazyEntries: true, autoClose: false }, (error, zipFile) => {
      if (error) reject(error);
      else resolve(zipFile);
    });
  });
}

async function withZipFile(cbzPath, callback) {
  const zipFile = await openZipFile(cbzPath);
  try {
    return await callback(zipFile);
  } finally {
    try { zipFile.close(); } catch (_error) {}
  }
}

function normalizeEntryName(entryName) {
  return String(entryName || '').replace(/\\/g, '/');
}

async function collectZipEntries(cbzPath) {
  return withZipFile(cbzPath, (zipFile) => new Promise((resolve, reject) => {
    const entries = [];
    zipFile.on('entry', (entry) => {
      entries.push(entry);
      zipFile.readEntry();
    });
    zipFile.once('error', reject);
    zipFile.once('end', () => resolve(entries));
    zipFile.readEntry();
  }));
}

async function listCbzImageEntries(cbzPath) {
  return selectArchiveImageEntries(await collectZipEntries(cbzPath));
}

function selectArchiveImageEntries(entries) {
  return entries
    .filter((entry) => !/\/$/.test(entry.fileName || ''))
    .map((entry) => ({
      fileName: normalizeEntryName(entry.fileName),
      uncompressedSize: Number(entry.uncompressedSize || 0),
      compressedSize: Number(entry.compressedSize || 0)
    }))
    .filter((entry) => isImageEntry(entry.fileName))
    .sort((a, b) => naturalCompare(a.fileName, b.fileName));
}

async function readZipEntryBuffer(cbzPath, entryName, { maxBytes = Infinity } = {}) {
  const normalizedEntryName = normalizeEntryName(entryName);
  return withZipFile(cbzPath, (zipFile) => new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    zipFile.on('entry', (entry) => {
      if (settled) return;
      const currentName = normalizeEntryName(entry.fileName);
      if (currentName !== normalizedEntryName) {
        zipFile.readEntry();
        return;
      }
      if (entry.compressedSize > maxBytes || entry.uncompressedSize > maxBytes) {
        fail(new Error('Archive entry exceeds the read limit.'));
        return;
      }
      zipFile.openReadStream(entry, (streamError, stream) => {
        if (streamError) {
          fail(streamError);
          return;
        }
        const chunks = [];
        let totalBytes = 0;
        stream.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            stream.destroy(new Error('Archive entry exceeds the read limit.'));
            return;
          }
          chunks.push(chunk);
        });
        stream.once('error', fail);
        stream.once('end', () => {
          if (settled) return;
          settled = true;
          resolve(Buffer.concat(chunks, totalBytes));
        });
      });
    });

    zipFile.once('error', fail);
    zipFile.once('end', () => {
      if (!settled) fail(new Error(`Archive entry not found: ${normalizedEntryName}`));
    });
    zipFile.readEntry();
  }));
}

function getArchiveVersionToken(cbzPath) {
  try {
    const stats = fs.statSync(cbzPath);
    return `${Math.floor(Number(stats.mtimeMs || 0))}-${Number(stats.size || 0)}`;
  } catch (_error) {
    return '0-0';
  }
}

function cacheKeyForEntry(cbzPath, entryName, versionToken) {
  return crypto
    .createHash('sha1')
    .update(`${cbzPath}::${entryName}::${versionToken}`)
    .digest('hex');
}

function touchFile(filePath) {
  const now = new Date();
  try {
    fs.utimesSync(filePath, now, now);
  } catch (_error) {
    // noop
  }
}

function enforceCbzCacheLimit(cacheDir, keepPath) {
  let entries = [];
  try {
    entries = fs.readdirSync(cacheDir)
      .filter((name) => !name.endsWith('.tmp'))
      .map((fileName) => {
        const fullPath = path.join(cacheDir, fileName);
        try {
          const stats = fs.statSync(fullPath);
          return stats.isFile()
            ? { path: fullPath, size: Number(stats.size || 0), mtimeMs: Number(stats.mtimeMs || 0) }
            : null;
        } catch (_error) {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.mtimeMs - b.mtimeMs);
  } catch (_error) {
    return;
  }

  let totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  for (const oldest of entries) {
    if (totalBytes <= CBZ_CACHE_MAX_BYTES) break;
    if (oldest.path === keepPath) continue;
    try {
      fs.unlinkSync(oldest.path);
      totalBytes -= oldest.size;
    } catch (_error) {
      // noop
    }
  }
}

function archiveLimitError() {
  return Object.assign(new Error('Archive exceeds the read limit.'), { code: 'ARCHIVE_LIMIT' });
}

function openPageStream(zipFile, entryName, signal) {
  signal.throwIfAborted();
  if (zipFile.entryCount > ZIP_ENTRY_LIMIT) throw archiveLimitError();
  return new Promise((resolve, reject) => {
    let directoryBytes = 0;
    const abort = () => finish(reject, signal.reason);
    const fail = (error) => finish(reject, error);
    const missing = () => fail(new Error('Archive page not found.'));
    function finish(callback, value) {
      signal.removeEventListener('abort', abort);
      zipFile.removeListener('entry', onEntry);
      zipFile.removeListener('end', missing);
      // Keep the error listener for any pending reads while the ZIP is closing.
      callback(value);
    }

    function onEntry(entry) {
      directoryBytes += 46 + entry.fileNameLength + entry.extraFieldLength + entry.fileCommentLength;
      if (directoryBytes > ZIP_CENTRAL_DIRECTORY_MAX_BYTES) return fail(archiveLimitError());
      if (normalizeEntryName(entry.fileName) !== entryName) return zipFile.readEntry();
      if (entry.compressedSize > CBZ_PAGE_MAX_BYTES || entry.uncompressedSize > CBZ_PAGE_MAX_BYTES) {
        return fail(archiveLimitError());
      }
      zipFile.openReadStream(entry, (error, stream) => {
        if (error) return fail(error);
        if (signal.aborted) {
          stream.destroy();
          return abort();
        }
        finish(resolve, stream);
      });
    }

    signal.addEventListener('abort', abort, { once: true });
    zipFile.once('error', fail);
    zipFile.once('end', missing);
    zipFile.on('entry', onEntry);
    zipFile.readEntry();
  });
}

async function extractZipPage(archivePath, entryName, scratchPath, signal) {
  return withZipFile(archivePath, async (zipFile) => {
    const input = await openPageStream(zipFile, normalizeEntryName(entryName), signal);
    let totalBytes = 0;
    const cap = new Transform({
      transform(chunk, _encoding, done) {
        totalBytes += chunk.length;
        if (totalBytes > CBZ_PAGE_MAX_BYTES) done(archiveLimitError());
        else done(null, chunk);
      }
    });
    await pipeline(input, cap, fs.createWriteStream(scratchPath, { flags: 'wx', mode: 0o600 }), { signal });
  });
}

async function materializeArchivePage(archivePath, entryName, { cacheDir, scratchPath, signal }) {
  signal.throwIfAborted();
  const format = archiveFormat(archivePath);
  if (!format || (format !== 'epub' && !isImageEntry(entryName))) {
    throw Object.assign(new Error('Unsupported archive page type.'), { code: 'ARCHIVE_UNSUPPORTED' });
  }
  const versionToken = getArchiveVersionToken(archivePath);
  const ext = format === 'epub' ? '.png' : path.extname(entryName).toLowerCase();
  const cachedPath = path.join(cacheDir, `${cacheKeyForEntry(archivePath, entryName, versionToken)}${ext}`);
  const cached = fs.lstatSync(cachedPath, { throwIfNoEntry: false });
  if (cached?.isFile() && cached.size <= CBZ_PAGE_MAX_BYTES) {
    touchFile(cachedPath);
    return cachedPath;
  }

  try {
    if (format === 'zip') {
      await extractZipPage(archivePath, entryName, scratchPath, signal);
    } else if (format === 'epub') {
      const { materializeEpubPage } = require('./epub.cjs');
      await materializeEpubPage(archivePath, entryName, scratchPath, signal);
    } else {
      const { extractFormatPage } = require('./archiveNativeFormats.cjs');
      await extractFormatPage(archivePath, format, entryName, scratchPath, signal);
    }
    signal.throwIfAborted();
    if (getArchiveVersionToken(archivePath) !== versionToken) throw new Error('Archive changed during the read.');
    try {
      fs.renameSync(scratchPath, cachedPath);
    } catch (error) {
      // Another worker may have already published the same page. Its file can be open on Windows.
      const published = fs.lstatSync(cachedPath, { throwIfNoEntry: false });
      if (!['EEXIST', 'EPERM', 'EACCES'].includes(error.code) || !published?.isFile()
          || published.size !== fs.statSync(scratchPath).size) throw error;
    }
    touchFile(cachedPath);
    enforceCbzCacheLimit(cacheDir, cachedPath);
    return cachedPath;
  } finally {
    fs.rmSync(scratchPath, { force: true });
  }
}

function clearCbzCache() {
  const cacheDir = getCbzCacheDir();
  if (!fs.existsSync(cacheDir)) return;
  for (const fileName of fs.readdirSync(cacheDir)) {
    try {
      fs.unlinkSync(path.join(cacheDir, fileName));
    } catch (_error) {
      // noop
    }
  }
}

function guessContentType(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    case '.gif': return 'image/gif';
    case '.bmp': return 'image/bmp';
    case '.avif': return 'image/avif';
    case '.svg': return 'image/svg+xml';
    case '.tif':
    case '.tiff': return 'image/tiff';
    default: return 'application/octet-stream';
  }
}

function splitTagString(value) {
  return String(value || '')
    .split(/[,;|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function pickFirstString(...values) {
  for (const value of values) {
    const next = String(value || '').trim();
    if (next) return next;
  }
  return '';
}

function normalizeComicInfoRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const series = pickFirstString(record.Series, record.series);
  const title = pickFirstString(record.Title, record.title, series);
  const number = pickFirstString(record.Number, record.number);
  const volume = pickFirstString(record.Volume, record.volume);
  const language = pickFirstString(record.LanguageISO, record.languageiso);
  const summary = pickFirstString(record.Summary, record.summary, record.Notes, record.notes);
  const writer = pickFirstString(record.Writer, record.writer);
  const artist = pickFirstString(record.Penciller, record.Artist, record.Inker, record.artist);
  const year = pickFirstString(record.Year, record.year);
  const tags = [
    ...splitTagString(record.Genre),
    ...splitTagString(record.Tags),
    ...splitTagString(record.genre),
    ...splitTagString(record.tags)
  ];
  const dedupTags = [...new Map(tags.map((tag) => [tag.toLowerCase(), tag])).values()];

  if (!title && !series && !number && !volume && !language && !summary && !writer && !artist && !year && dedupTags.length === 0) {
    return null;
  }

  return {
    title,
    series,
    number,
    volume,
    language,
    summary,
    writer,
    artist,
    year,
    tags: dedupTags,
    raw: record
  };
}

function parseComicInfoXml(xmlString) {
  if (!xmlString) return null;
  try {
    if (Buffer.byteLength(xmlString) > COMIC_INFO_MAX_BYTES) return null;
    const parsed = xmlParser.parse(xmlString);
    const root = parsed?.ComicInfo || parsed?.comicinfo || parsed;
    return normalizeComicInfoRecord(root);
  } catch (_error) {
    return null;
  }
}

async function extractComicInfoFromCbz(cbzPath) {
  const entries = await collectZipEntries(cbzPath);
  const match = entries.find((entry) => COMIC_INFO_NAMES.has(path.basename(String(entry.fileName || '')).toLowerCase()));
  if (!match || match.compressedSize > COMIC_INFO_MAX_BYTES || match.uncompressedSize > COMIC_INFO_MAX_BYTES) {
    return null;
  }
  const xmlBuffer = await readZipEntryBuffer(cbzPath, match.fileName, { maxBytes: COMIC_INFO_MAX_BYTES });
  return parseComicInfoXml(xmlBuffer.toString('utf-8'));
}

function findComicInfoSidecarCandidates(sourcePath) {
  if (!sourcePath) return [];
  const candidates = [];
  try {
    const stats = fs.statSync(sourcePath);
    if (stats.isDirectory()) {
      candidates.push(path.join(sourcePath, 'ComicInfo.xml'));
      candidates.push(path.join(path.dirname(sourcePath), 'ComicInfo.xml'));
    } else {
      const directory = path.dirname(sourcePath);
      const baseName = path.basename(sourcePath, path.extname(sourcePath));
      candidates.push(path.join(directory, 'ComicInfo.xml'));
      candidates.push(path.join(directory, `${baseName}.ComicInfo.xml`));
      candidates.push(path.join(path.dirname(directory), 'ComicInfo.xml'));
    }
  } catch (_error) {
    return [];
  }
  return [...new Set(candidates)];
}

function readComicInfoSidecar(sourcePath) {
  for (const candidate of findComicInfoSidecarCandidates(sourcePath)) {
    try {
      const fd = fs.openSync(candidate, 'r');
      let xml;
      try {
        const stats = fs.fstatSync(fd);
        if (!stats.isFile() || stats.size > COMIC_INFO_MAX_BYTES) continue;
        const buffer = readAtSync(fd, stats.size + 1, 0);
        if (buffer.length !== stats.size) continue;
        xml = buffer.toString('utf-8');
      } finally {
        fs.closeSync(fd);
      }
      const parsed = parseComicInfoXml(xml);
      if (parsed) {
        return {
          ...parsed,
          sidecarPath: candidate
        };
      }
    } catch (_error) {
      // noop
    }
  }
  return null;
}

async function loadComicInfoForSource(sourcePath) {
  if (!sourcePath) return null;
  if (archiveFormat(sourcePath) === 'zip') {
    try {
      return await extractComicInfoFromCbz(sourcePath);
    } catch (_error) {
      return null;
    }
  }
  return readComicInfoSidecar(sourcePath);
}

async function createCbzAssetResponse(cachedPath, entryName, { signal } = {}) {
  signal?.throwIfAborted();
  const file = await fs.promises.open(cachedPath, 'r');
  const stream = file.createReadStream({ signal });
  return new Response(Readable.toWeb(stream), {
    headers: {
      'content-type': guessContentType(cachedPath),
      'cache-control': 'no-store'
    }
  });
}

/* ---- Sync ZIP helpers (for use in synchronous scanner) ---- */

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const ZIP_EOCD_MIN_BYTES = 22;
const ZIP_EOCD_MAX_SEARCH_BYTES = 22 + 65535;
const cbzInspectionCache = new Map();

function parseZipCentralDirectory(buffer) {
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65536); i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) { eocdOffset = i; break; }
  }
  if (eocdOffset < 0) return [];

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const entries = [];
  let offset = cdOffset;

  for (let i = 0; i < entryCount && offset + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(offset) !== CD_SIG) break;
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileName = buffer.toString('utf-8', offset + 46, offset + 46 + fileNameLength);
    entries.push({ fileName, compressionMethod, compressedSize, uncompressedSize, localHeaderOffset });
    offset += 46 + fileNameLength + extraFieldLength + commentLength;
  }
  return entries;
}

function readZipEntryDataSync(buffer, entry) {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== LOCAL_SIG) {
    throw new Error('Invalid local file header');
  }
  const localFileNameLength = buffer.readUInt16LE(offset + 26);
  const localExtraLength = buffer.readUInt16LE(offset + 28);
  const dataOffset = offset + 30 + localFileNameLength + localExtraLength;
  const compressedData = buffer.subarray(dataOffset, dataOffset + entry.compressedSize);
  if (entry.compressionMethod === 0) return compressedData;
  if (entry.compressionMethod === 8) return zlib.inflateRawSync(compressedData);
  throw new Error(`Unsupported compression method: ${entry.compressionMethod}`);
}

function readAtSync(fd, length, position) {
  const buffer = Buffer.allocUnsafe(Math.max(0, length));
  let offset = 0;
  while (offset < buffer.length) {
    const read = fs.readSync(fd, buffer, offset, buffer.length - offset, position + offset);
    if (read <= 0) break;
    offset += read;
  }
  return offset === buffer.length ? buffer : buffer.subarray(0, offset);
}

function readZipCentralDirectorySync(cbzPath, maxEntries) {
  const stats = fs.statSync(cbzPath);
  if (!stats.isFile()) return [];
  const fileSize = Number(stats.size || 0);
  if (fileSize < ZIP_EOCD_MIN_BYTES) return [];

  const fd = fs.openSync(cbzPath, 'r');
  try {
    const tailSize = Math.min(fileSize, ZIP_EOCD_MAX_SEARCH_BYTES);
    const tailOffset = fileSize - tailSize;
    const tail = readAtSync(fd, tailSize, tailOffset);
    let eocdOffset = -1;
    for (let i = tail.length - ZIP_EOCD_MIN_BYTES; i >= 0; i -= 1) {
      if (tail.readUInt32LE(i) === EOCD_SIG) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) return [];

    const entryCount = tail.readUInt16LE(eocdOffset + 10);
    if (entryCount > maxEntries) throw archiveLimitError();
    const cdSize = tail.readUInt32LE(eocdOffset + 12);
    const cdOffset = tail.readUInt32LE(eocdOffset + 16);
    if (cdSize > ZIP_CENTRAL_DIRECTORY_MAX_BYTES && Number.isFinite(maxEntries)) throw archiveLimitError();
    if (cdSize <= 0 || cdSize > ZIP_CENTRAL_DIRECTORY_MAX_BYTES || cdOffset + cdSize > fileSize) return [];

    const centralDirectory = readAtSync(fd, cdSize, cdOffset);
    const entries = [];
    let offset = 0;
    for (let i = 0; i < entryCount && offset + 46 <= centralDirectory.length; i += 1) {
      if (centralDirectory.readUInt32LE(offset) !== CD_SIG) break;
      const compressionMethod = centralDirectory.readUInt16LE(offset + 10);
      const compressedSize = centralDirectory.readUInt32LE(offset + 20);
      const uncompressedSize = centralDirectory.readUInt32LE(offset + 24);
      const fileNameLength = centralDirectory.readUInt16LE(offset + 28);
      const extraFieldLength = centralDirectory.readUInt16LE(offset + 30);
      const commentLength = centralDirectory.readUInt16LE(offset + 32);
      const localHeaderOffset = centralDirectory.readUInt32LE(offset + 42);
      const crc32 = centralDirectory.readUInt32LE(offset + 16);
      const flags = centralDirectory.readUInt16LE(offset + 8);
      const nameStart = offset + 46;
      const nameEnd = nameStart + fileNameLength;
      if (nameEnd > centralDirectory.length) break;
      const fileName = centralDirectory.toString('utf-8', nameStart, nameEnd);
      entries.push({ fileName, compressionMethod, compressedSize, uncompressedSize, localHeaderOffset, crc32, flags });
      offset += 46 + fileNameLength + extraFieldLength + commentLength;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

function inspectCbzSync(cbzPath, maxEntries = Infinity) {
  const versionToken = getArchiveVersionToken(cbzPath);
  const cached = cbzInspectionCache.get(cbzPath);
  if (maxEntries === Infinity && cached?.versionToken === versionToken) return cached.catalog;

  const entries = readZipCentralDirectorySync(cbzPath, maxEntries)
    .filter((entry) => !/\/$/.test(entry.fileName || ''))
    .map((entry) => ({
      ...entry,
      fileName: normalizeEntryName(entry.fileName)
    }));
  const imageEntries = selectArchiveImageEntries(entries);
  const comicInfoEntry = entries.find((entry) => (
    COMIC_INFO_NAMES.has(path.basename(String(entry.fileName || '')).toLowerCase())
  )) || null;
  const catalog = { entries, imageEntries, comicInfoEntry };
  if (maxEntries === Infinity) cbzInspectionCache.set(cbzPath, { versionToken, catalog });
  return catalog;
}

function readBoundedZipEntrySync(cbzPath, entry, maxBytes, { verifyChecksum = true } = {}) {
  if (entry.compressedSize > maxBytes || entry.uncompressedSize > maxBytes) throw archiveLimitError();
  if (entry.flags & 1) throw Object.assign(new Error('Encrypted ZIP entry.'), { code: 'ARCHIVE_UNSUPPORTED' });
  const fd = fs.openSync(cbzPath, 'r');
  try {
    const header = readAtSync(fd, 30, entry.localHeaderOffset);
    if (header.length < 30 || header.readUInt32LE(0) !== LOCAL_SIG) {
      throw new Error('Invalid local file header');
    }
    const localFileNameLength = header.readUInt16LE(26);
    const localExtraLength = header.readUInt16LE(28);
    const dataOffset = entry.localHeaderOffset + 30 + localFileNameLength + localExtraLength;
    const compressedData = readAtSync(fd, entry.compressedSize, dataOffset);
    if (compressedData.length !== entry.compressedSize) throw new Error('Incomplete archive entry.');
    const data = entry.compressionMethod === 0 ? compressedData
      : entry.compressionMethod === 8 ? zlib.inflateRawSync(compressedData, { maxOutputLength: maxBytes })
        : null;
    if (!data) throw Object.assign(new Error('Unsupported ZIP compression.'), { code: 'ARCHIVE_UNSUPPORTED' });
    if (data.length !== entry.uncompressedSize || (verifyChecksum && zlib.crc32(data) !== entry.crc32)) {
      throw Object.assign(new Error('Invalid ZIP entry checksum.'), { code: 'ARCHIVE_CORRUPT' });
    }
    return data;
  } finally {
    fs.closeSync(fd);
  }
}

function listCbzImageEntriesSync(cbzPath) {
  return listCbzImageDetailsSync(cbzPath).map((entry) => entry.fileName);
}

function listCbzImageDetailsSync(cbzPath, { bounded = false } = {}) {
  try {
    return inspectCbzSync(cbzPath, bounded ? ZIP_ENTRY_LIMIT : Infinity).imageEntries;
  } catch (error) {
    if (bounded && error.code === 'ARCHIVE_LIMIT') throw error;
    return [];
  }
}

function extractComicInfoFromCbzSync(cbzPath) {
  try {
    const match = inspectCbzSync(cbzPath).comicInfoEntry;
    if (!match || match.compressedSize > COMIC_INFO_MAX_BYTES || match.uncompressedSize > COMIC_INFO_MAX_BYTES) {
      return null;
    }
    const xmlBuffer = readBoundedZipEntrySync(cbzPath, match, COMIC_INFO_MAX_BYTES, { verifyChecksum: false });
    return parseComicInfoXml(xmlBuffer.toString('utf-8'));
  } catch (_) {
    return null;
  }
}

function loadComicInfoForSourceSync(sourcePath) {
  if (!sourcePath) return null;
  if (archiveFormat(sourcePath) === 'zip') return extractComicInfoFromCbzSync(sourcePath);
  return readComicInfoSidecar(sourcePath);
}

module.exports = {
  CBZ_CACHE_MAX_BYTES,
  CBZ_PAGE_MAX_BYTES,
  isCbzFile,
  isImageEntry,
  listCbzImageEntries,
  listCbzImageEntriesSync,
  listCbzImageDetailsSync,
  selectArchiveImageEntries,
  readZipEntryBuffer,
  readBoundedZipEntrySync,
  readZipDirectory: (file) => readZipCentralDirectorySync(file, ZIP_ENTRY_LIMIT),
  materializeArchivePage,
  clearCbzCache,
  createCbzAssetResponse,
  loadComicInfoForSource,
  loadComicInfoForSourceSync,
  readComicInfoSidecar,
  extractComicInfoFromCbz,
  parseComicInfoXml,
  getArchiveVersionToken
};
