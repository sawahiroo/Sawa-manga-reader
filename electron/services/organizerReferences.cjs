const path = require('node:path');
const { remapPersistedReferences, remapSourceLinks } = require('./identityWorks.cjs');
const { isPathInside, normalizePath } = require('./relocation.cjs');

function invert(entry) {
  return { ...entry, fromId: entry.toId, toId: entry.fromId, fromPath: entry.toPath, toPath: entry.fromPath,
    fromLocationId: entry.toLocationId, toLocationId: entry.fromLocationId };
}

function remapOrganizerReferences(record, reverse) {
  const entries = reverse ? record.references.map(invert) : record.references;
  const manga = entries.filter(entry => entry.kind === 'manga');
  const chapters = entries.filter(entry => entry.kind === 'chapter');
  const byManga = new Map(manga.map(entry => [entry.fromId, entry]));
  const byPath = new Map(manga.map(entry => [normalizePath(entry.fromPath), entry]));
  const byChapter = new Map(chapters.map(entry => [entry.fromId, entry]));
  const destinationCategory = record.categoryIds[reverse ? 0 : 1];
  const moves = record.operations.map(entry => reverse ? [entry.destination, entry.source] : [entry.source, entry.destination]);

  function rebase(value) {
    if (typeof value !== 'string' || !path.isAbsolute(value)) return value;
    const move = moves.find(([from]) => isPathInside(value, from));
    return move ? path.join(move[1], path.relative(move[0], value)) : value;
  }

  function rewriteState(state) {
    remapPersistedReferences(state, manga, chapters);
    const aliases = state.identityAliases || {};
    for (const entry of manga) {
      if (aliases[entry.toId] === entry.fromId) delete aliases[entry.toId];
    }
    for (const [key, value] of Object.entries(aliases)) {
      if (key !== value && byManga.has(value) && key !== byManga.get(value).toId) aliases[key] = byManga.get(value).toId;
    }
    for (const entry of manga) {
      const metadata = state.metadata?.[entry.toId];
      if (metadata) {
        metadata.coverPath = rebase(metadata.coverPath);
        metadata.onlineCoverPath = rebase(metadata.onlineCoverPath);
      }
      const cover = state.coverProfiles?.[entry.toId];
      if (cover?.variants) cover.variants = cover.variants.map(item => ({ ...item, path: rebase(item.path) }));
    }
    for (const [key, identity] of Object.entries(state.identityRecords || {})) {
      const replacement = byManga.get(identity.mangaId);
      if (replacement && key === replacement.toId) identity.mangaId = replacement.toId;
      identity.path = rebase(identity.path);
      for (const chapter of identity.chapters || []) {
        const match = byChapter.get(chapter.id);
        if (match) chapter.id = match.toId;
        chapter.path = rebase(chapter.path);
      }
    }
    if (state.scanIndex?.entries) {
      const previous = Array.isArray(state.scanIndex.entries) ? state.scanIndex.entries : Object.values(state.scanIndex.entries);
      state.scanIndex.entries = previous.map(entry => {
        const replacement = entry.type === 'manga' ? byManga.get(entry.legacyId) : byChapter.get(entry.legacyId);
        const exact = replacement && replacement.fromPath === entry.path;
        return exact ? { ...entry, legacyId: replacement.toId, locationId: replacement.toLocationId, path: replacement.toPath,
          ...(entry.type === 'manga' ? { categoryId: destinationCategory } : {}) } : entry;
      });
    }
    return state;
  }

  function rewriteSources(sources) {
    const original = sources.seriesLinks || [];
    sources.seriesLinks = remapSourceLinks(original, manga).map((link, index) => {
      const prior = original[index];
      const replacement = byManga.get(prior.localMangaId) || (prior.localSeriesPath && byPath.get(normalizePath(prior.localSeriesPath)));
      return replacement ? { ...link, localMangaId: replacement.toId, localSeriesPath: replacement.toPath,
        destinationCategoryId: destinationCategory } : link;
    });
    sources.importHistory = (sources.importHistory || []).map((entry) => {
      const localPath = rebase(entry.localPath);
      return localPath === entry.localPath ? entry : { ...entry, localPath, destinationCategoryId: destinationCategory };
    });
    return sources;
  }

  return { rewriteState, rewriteSources, manga, chapters };
}

module.exports = { remapOrganizerReferences };
