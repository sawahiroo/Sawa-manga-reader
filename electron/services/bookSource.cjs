const fs = require('fs');
const path = require('path');

const {
  getChapterPages,
  isPdfFile,
  isImageFile
} = require('./libraryScanner.cjs');
const { CBZ_PAGE_MAX_BYTES, loadComicInfoForSource } = require('./archive.cjs');
const { catalogArchive } = require('./archiveWorkerClient.cjs');
const { archiveFormat, isArchiveFile } = require('./archiveTypes.cjs');

function detectSourceKind(targetPath) {
  if (!targetPath) return 'folder';
  if (isPdfFile(targetPath)) return 'pdf';
  const format = archiveFormat(targetPath);
  if (format === 'zip' && path.extname(targetPath).toLowerCase() === '.cbz') return 'cbz';
  if (format) return format;
  return 'folder';
}

async function getBookPages(sourcePath, persistedState = {}, options) {
  if (!isArchiveFile(sourcePath)) return getChapterPages(sourcePath, persistedState);
  const { entries, nativeError } = await catalogArchive(sourcePath, options);
  if (options?.diagnostics) {
    let code;
    if (entries.length === 0) code = nativeError === 'ARCHIVE_CORRUPT' ? nativeError : 'ARCHIVE_EMPTY';
    else if (entries.every((entry) => entry.compressedSize > CBZ_PAGE_MAX_BYTES
        || entry.uncompressedSize > CBZ_PAGE_MAX_BYTES)) code = 'ARCHIVE_LIMIT';
    if (code) throw Object.assign(new Error(code), { code });
  }
  return getChapterPages(sourcePath, persistedState, entries.map((entry) => entry.fileName));
}

function createPageProvider(sourcePath, persistedState = {}, loadedPages = null) {
  const kind = detectSourceKind(sourcePath);

  return {
    kind,
    async getPageCount() {
      return (loadedPages ?? await getBookPages(sourcePath, persistedState)).length;
    },
    getPages() {
      return loadedPages ?? getChapterPages(sourcePath, persistedState);
    },
    getPageDescriptor(index) {
      return this.getPages()[index] || null;
    },
    openPageAsset(index) {
      return this.getPageDescriptor(index);
    },
    getAnalysisHints() {
      const pages = this.getPages();
      return {
        pageCount: pages.length,
        probableSpreadCount: pages.filter((page) => Number(page.width || 0) > Number(page.height || 0)).length,
        imageFormats: [...new Set(
          pages
            .map((page) => path.extname(String(page.path || page.archiveEntryName || '')).toLowerCase())
            .filter(Boolean)
        )]
      };
    }
  };
}

function createBookSource(sourcePath, persistedState = {}) {
  const kind = detectSourceKind(sourcePath);
  return {
    kind,
    containerType: kind,
    async stat() {
      return fs.statSync(sourcePath);
    },
    async listChapters() {
      if (kind !== 'folder') {
        return [{ name: path.basename(sourcePath, path.extname(sourcePath)), path: sourcePath }];
      }
      return fs.readdirSync(sourcePath, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() || (entry.isFile() && (isPdfFile(entry.name) || isArchiveFile(entry.name) || isImageFile(entry.name))))
        .map((entry) => ({
          name: entry.isDirectory() ? entry.name : path.basename(entry.name, path.extname(entry.name)),
          path: path.join(sourcePath, entry.name)
        }));
    },
    async getPageProvider(chapterPath = sourcePath) {
      const loaded = isArchiveFile(chapterPath) ? await getBookPages(chapterPath, persistedState) : null;
      return createPageProvider(chapterPath, persistedState, loaded);
    },
    async readComicInfo() {
      return loadComicInfoForSource(sourcePath);
    },
    async dispose() {
      return undefined;
    }
  };
}

module.exports = {
  createBookSource,
  createPageProvider,
  getBookPages
};
