// @ts-check

const MEDIA_IPC = Object.freeze({
  openSource: 'media:openSource',
  reportFailure: 'media:reportFailure',
  inspectArchive: 'media:inspectArchive',
  getChapterPages: 'library:getChapterPages',
  cancelChapterPages: 'library:cancelChapterPages',
  readPdfData: 'library:readPdfData'
});

/** @param {unknown} value */
function parseMediaPath(value) {
  return typeof value === 'string' && value.trim() && value.length <= 32768 && !value.includes('\0')
    ? value
    : null;
}

/** @param {unknown} value */
function parseChapterPageRequestId(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value) ? value : null;
}

/**
 * @param {unknown} value
 * @returns {import('./media.cjs').MediaFailureReport | null}
 */
function parseMediaFailure(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = /** @type {Record<string, unknown>} */ (value);
  const filePath = parseMediaPath(record.filePath);
  if (!filePath) return null;
  const page = typeof record.pageNumber === 'number' || typeof record.pageNumber === 'string'
    ? Number(record.pageNumber)
    : 1;
  return {
    filePath,
    kind: record.kind === 'pdf' ? 'pdf' : 'image',
    pageNumber: Number.isFinite(page) ? Math.min(100000, Math.max(1, Math.trunc(page))) : 1,
    code: typeof record.code === 'string'
      ? record.code.slice(0, 256).replace(/[^a-z0-9_.-]/gi, '').slice(0, 60)
      : 'render-failed'
  };
}

module.exports = { MEDIA_IPC, parseMediaPath, parseMediaFailure, parseChapterPageRequestId };
