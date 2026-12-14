const fs = require('node:fs');
const path = require('node:path');
const { MAX_PDF_BYTES } = require('./mediaFileAccess.cjs');
const { isArchiveFile } = require('./archiveTypes.cjs');
const { isOrganizerDirectory } = require('./organizerPaths.cjs');

const IMAGE_TYPES = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif', '.jfif', '.svg', '.tif', '.tiff']);
const FILE_TYPES = new Set([...IMAGE_TYPES, '.pdf']);

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return !relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

function realPath(candidate) {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate) || candidate.includes('\0')) return null;
  try { return fs.realpathSync(candidate); } catch { return null; }
}

function canonicalRoots(paths) {
  return [...new Set(paths.filter(Boolean).flatMap(candidate => [candidate, realPath(candidate)].filter(Boolean)))];
}

function createMediaPolicy({ getState, getLibrary, getManagedCoverDir, getUserDataPath, isVaultLocked, isConnectedFile = () => false }) {
  let previousState;
  let previousLibrary;
  let snapshot;

  function getSnapshot() {
    const state = getState();
    const library = getLibrary();
    if (snapshot && state === previousState && library === previousLibrary) return snapshot;
    previousState = state;
    previousLibrary = library;

    const categories = state.categories || [];
    const vault = state.vault || {};
    const locked = isVaultLocked(state);
    const privateCategories = new Set(vault.privateCategoryIds || []);
    const privateIds = new Set(vault.privateMangaIds || []);
    const privatePaths = [];
    if (locked) {
      for (const category of categories) {
        if (privateCategories.has(category.id)) privatePaths.push(category.path);
      }

      const matchesPrivate = (entry) => privateCategories.has(entry.categoryId)
        || [entry.id, entry.contentId, entry.locationId, entry.legacyId, entry.mangaContentId]
          .some(reference => reference && privateIds.has(reference));
      for (const entry of Object.values(state.scanIndex?.entries || {})) {
        if (entry.type !== 'category' && matchesPrivate(entry)) privatePaths.push(entry.path);
      }
      for (const manga of library?.allMangas || []) {
        if (!matchesPrivate(manga)) continue;
        const metadata = state.metadata?.[manga.id];
        privatePaths.push(manga.path, manga.coverFilePath, metadata?.coverPath, metadata?.onlineCoverPath);
        for (const chapter of manga.chapters || []) privatePaths.push(chapter.path);
        for (const cover of state.coverProfiles?.[manga.id]?.variants || []) privatePaths.push(cover.path);
      }
      for (const id of privateIds) {
        const metadata = state.metadata?.[id];
        privatePaths.push(metadata?.coverPath, metadata?.onlineCoverPath);
        for (const cover of state.coverProfiles?.[id]?.variants || []) privatePaths.push(cover.path);
      }
    }

    const userData = realPath(getUserDataPath());
    const background = realPath(state.ui?.backgroundImage);
    snapshot = {
      libraryRoots: categories.map(category => realPath(category.path)).filter(Boolean),
      managedCovers: realPath(getManagedCoverDir()),
      background: userData && background && path.relative(userData, background) === path.basename(background)
        && /^sawa-background\./i.test(path.basename(background)) ? background : null,
      denied: canonicalRoots(privatePaths),
      unmanagedPrivate: locked && privateIds.size > 0 && !library
        && !Object.values(state.scanIndex?.entries || {}).some(entry => entry.type === 'manga')
    };
    return snapshot;
  }

  function resolve(candidate, purpose = 'asset') {
    const target = realPath(candidate);
    if (!target || target.split(path.sep).some(segment => segment.toLowerCase() === '.sawa-corbeille' || isOrganizerDirectory(segment))) return null;
    const access = getSnapshot();
    if (access.denied.some(root => isWithin(root, candidate) || isWithin(root, target))) return null;
    const extension = path.extname(target).toLowerCase();
    const inLibrary = access.libraryRoots.some(root => isWithin(root, target));
    const connected = ['asset', 'pdf', 'archive', 'chapter'].includes(purpose) && isConnectedFile(target);
    const externalImage = IMAGE_TYPES.has(extension)
      && (target === access.background || (access.managedCovers && isWithin(access.managedCovers, target)));
    if (access.unmanagedPrivate && target !== access.background) return null;
    if (!inLibrary && !externalImage && !connected) return null;
    try {
      const stats = fs.statSync(target);
      if (stats.isDirectory()) return purpose === 'chapter' && inLibrary ? target : null;
      const archive = isArchiveFile(target);
      if (!stats.isFile() || (!FILE_TYPES.has(extension) && !archive)) return null;
      if (purpose === 'archive') return archive ? target : null;
      if (purpose === 'pdf') return extension === '.pdf' && stats.size <= MAX_PDF_BYTES ? target : null;
      if (purpose === 'asset' && (archive || stats.size > MAX_PDF_BYTES)) return null;
      return target;
    } catch {
      return null;
    }
  }

  return { resolve };
}

module.exports = { createMediaPolicy };
