const { crc32 } = require('node:zlib');
const yauzl = require('yauzl');
const { archiveFormat } = require('./archiveTypes.cjs');

const MiB = 1024 * 1024;
function failure(code) {
  return Object.assign(new Error(code), { code });
}

function zipCall(call) {
  return new Promise((resolve, reject) => call((error, result) => error ? reject(error) : resolve(result)));
}

async function verifyZip(file, signal) {
  const zip = await zipCall(done => yauzl.open(file, { lazyEntries: true, autoClose: false }, done));
  let directoryBytes = 0;
  let packedBytes = 0;
  let unpackedBytes = 0;
  let count = 0;
  try {
    if (zip.entryCount > 16_384) throw failure('ARCHIVE_LIMIT');
    await new Promise((resolve, reject) => {
      function next() {
        signal.throwIfAborted();
        zip.readEntry();
      }
      async function verify(entry) {
        directoryBytes += 46 + entry.fileNameLength + entry.extraFieldLength + entry.fileCommentLength;
        packedBytes += entry.compressedSize;
        unpackedBytes += entry.uncompressedSize;
        if (directoryBytes > 32 * MiB || packedBytes > 256 * MiB || unpackedBytes > 256 * MiB
          || entry.compressedSize > 96 * MiB || entry.uncompressedSize > 96 * MiB) throw failure('ARCHIVE_LIMIT');
        if (entry.isEncrypted()) throw failure('ARCHIVE_UNSUPPORTED');
        if (!entry.fileName.endsWith('/')) {
          const stream = await zipCall(done => zip.openReadStream(entry, done));
          const abort = () => stream.destroy(signal.reason);
          signal.addEventListener('abort', abort, { once: true });
          let sum = 0;
          let size = 0;
          try {
            signal.throwIfAborted();
            for await (const bytes of stream) {
              size += bytes.length;
              if (size > entry.uncompressedSize) throw failure('ARCHIVE_CORRUPT');
              sum = crc32(bytes, sum);
            }
          } finally {
            signal.removeEventListener('abort', abort);
            stream.destroy();
          }
          if (sum !== entry.crc32 || size !== entry.uncompressedSize) throw failure('ARCHIVE_CORRUPT');
          count++;
        }
        next();
      }
      zip.once('error', reject);
      zip.once('end', resolve);
      zip.on('entry', entry => verify(entry).catch(reject));
      next();
    });
    if (!count) throw failure('ARCHIVE_EMPTY');
    return count;
  } finally {
    zip.close();
  }
}

async function verifyArchiveIntegrity(file, signal) {
  const format = archiveFormat(file);
  signal.throwIfAborted();
  try {
    const checkedEntries = format === 'zip' || format === 'epub' ? await verifyZip(file, signal)
      : await require('./archiveNativeFormats.cjs').verifyNativeFormat(file, format, signal);
    return { checkedEntries };
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (/^(?:ARCHIVE_|NATIVE_)/.test(error?.code || '')) throw error;
    throw failure(['ENOENT', 'EACCES', 'EIO', 'EPERM'].includes(error?.code) ? 'ARCHIVE_IO' : 'ARCHIVE_CORRUPT');
  }
}

module.exports = { verifyArchiveIntegrity };
