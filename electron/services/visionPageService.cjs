const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { runHeavyIoTask, createAbortError } = require('./heavyIoClient.cjs');

const CACHE_BYTES = 48 * 1024 * 1024;
const CACHE_ENTRIES = 80;
const DEADLINE_MS = 20_000;

function createVisionPageService({ runTask = runHeavyIoTask } = {}) {
  const cache = new Map();
  let cachedBytes = 0;
  let active;

  function remember(key, result) {
    // Keep retries meaningful if a model or its runtime becomes available later.
    if (result.inference?.status === 'fallback') return;
    const bytes = 4096 + (result.images || []).reduce((size, image) => size + image.bytes.length, 0);
    if (bytes > CACHE_BYTES) return;
    while (cache.size >= CACHE_ENTRIES || cachedBytes + bytes > CACHE_BYTES) {
      const oldest = cache.keys().next().value;
      cachedBytes -= cache.get(oldest).bytes;
      cache.delete(oldest);
    }
    cache.set(key, { result, bytes });
    cachedBytes += bytes;
  }

  function cancel(id) {
    if (active && (id === undefined || active.id === id)) active.controller.abort(createAbortError('Traitement Vision annulé.'));
  }

  async function process({ requestId, operation, chapterId, pageIndex, options, model, resolveRaster }) {
    if (active) throw new Error('Un traitement Vision est déjà en cours.');
    const controller = new AbortController();
    active = { id: requestId, controller };
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(DEADLINE_MS)]);
    try {
      const source = await resolveRaster(signal);
      signal.throwIfAborted();
      const stamp = source.binary
        ? crypto.createHash('sha256').update(source.binary).digest('hex')
        : await fs.stat(source.file).then(stats => [source.file, stats.size, stats.mtimeMs, stats.ctimeMs]);
      signal.throwIfAborted();
      const key = JSON.stringify([chapterId, pageIndex, stamp, operation, options, model]);
      const cached = cache.get(key);
      if (cached) {
        cache.delete(key);
        cache.set(key, cached);
        return { ...cached.result, cached: true };
      }
      const result = await runTask('vision-page', { ...source, operation, options, model }, {
        signal, resourceLimits: { maxOldGenerationSizeMb: 144 }
      });
      signal.throwIfAborted();
      remember(key, result);
      return { ...result, cached: false };
    } finally { active = null; }
  }

  return { process, cancel, clearCache() { cache.clear(); cachedBytes = 0; } };
}

function findManualPage(state, chapter, pageIndex) {
  const maps = state.readerPrefs?.guidedView?.panelMaps;
  const page = [chapter.id, chapter.contentId, chapter.locationId].filter(Boolean)
    .map(key => maps?.[key]?.pages?.[String(pageIndex)]).find(value => value !== undefined);
  if (!page) return null;
  // The disabled legacy editor saved either a page array or an object.
  return {
    panels: Array.isArray(page) ? page : page.panels || [],
    revision: Number.isSafeInteger(page.revision) ? page.revision : 0,
    manualOrder: !Array.isArray(page) && page.manualOrder === true
  };
}

function saveManualPage(state, chapter, pageIndex, { panels, revision, manualOrder }) {
  const prior = findManualPage(state, chapter, pageIndex);
  if (revision !== (prior?.revision || 0)) return null;
  const next = { panels, revision: revision + 1, manualOrder };
  state.readerPrefs ||= {};
  state.readerPrefs.guidedView ||= {};
  const maps = state.readerPrefs.guidedView.panelMaps ||= {};
  const map = maps[chapter.id] ||= { chapterId: chapter.id, source: 'manual', pages: {} };
  map.pages ||= {};
  map.pages[String(pageIndex)] = next;
  map.updatedAt = new Date().toISOString();
  return next;
}

module.exports = { createVisionPageService, findManualPage, saveManualPage };
