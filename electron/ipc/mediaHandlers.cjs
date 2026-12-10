const fs = require('node:fs');
const path = require('node:path');
const { MEDIA_IPC, parseMediaPath, parseMediaFailure } = require('../../packages/contracts/media.cjs');
const { MAX_PDF_BYTES, readAllowedPdfBuffer, resolveAllowedPdfPath } = require('../services/mediaFileAccess.cjs');

function registerMediaHandlers(ipcMain, {
  policy, shell, loadState, updateState, getChapterPages, isPdfFile,
  readPdfPageCount, getLogDir, recordMeasurement, measureSync
}) {
  const recentFailures = new Map();
  const invalidPath = () => ({ ok: false, error: 'Chemin média refusé ou introuvable.' });

  ipcMain.handle(MEDIA_IPC.openSource, async (_event, input) => {
    const resolved = policy.resolve(parseMediaPath(input), 'open');
    if (!resolved) return invalidPath();
    const error = await shell.openPath(resolved);
    return error ? { ok: false, error } : { ok: true };
  });

  ipcMain.handle(MEDIA_IPC.reportFailure, async (_event, input) => {
    const report = parseMediaFailure(input);
    const resolved = report && policy.resolve(report.filePath, 'open');
    if (!resolved) return invalidPath();
    const { kind, pageNumber, code } = report;
    const rateKey = JSON.stringify([kind, resolved, pageNumber, code]);
    const now = Date.now();
    if (now - (recentFailures.get(rateKey) || 0) < 10_000) return { ok: true, rateLimited: true };
    recentFailures.delete(rateKey);
    recentFailures.set(rateKey, now);
    if (recentFailures.size > 1024) recentFailures.delete(recentFailures.keys().next().value);
    const logPath = path.join(getLogDir(), 'media-failures.jsonl');
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 1024 * 1024) {
      fs.rmSync(`${logPath}.1`, { force: true });
      fs.renameSync(logPath, `${logPath}.1`);
    }
    const entry = { recordedAt: new Date(now).toISOString(), kind, pageNumber, code, fileName: path.basename(resolved) };
    fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, 'utf8');
    return { ok: true };
  });

  ipcMain.handle(MEDIA_IPC.getChapterPages, async (_event, input) => {
    try {
      const requestedPath = parseMediaPath(input);
      const chapterPath = policy.resolve(requestedPath, 'chapter');
      if (!chapterPath) return [];
      if (isPdfFile(chapterPath)) {
        const allowed = resolveAllowedPdfPath(chapterPath, { roots: [chapterPath] });
        if (!allowed) return [];
        const pageCount = await readPdfPageCount(allowed.resolvedPath, { maxBytes: MAX_PDF_BYTES });
        if (policy.resolve(requestedPath, 'chapter') !== chapterPath) return [];
        if (pageCount > 0) {
          updateState(state => {
            state.pdfMeta = state.pdfMeta || {};
            state.pdfMeta[chapterPath] = {
              ...(state.pdfMeta[chapterPath] || {}),
              pageCount,
              validatedAt: new Date().toISOString()
            };
            return state;
          });
        }
      }
      return getChapterPages(chapterPath, loadState());
    } catch {
      return [];
    }
  });

  ipcMain.handle(MEDIA_IPC.readPdfData, async (_event, input) => {
    try {
      const requestedPath = parseMediaPath(input);
      const filePath = policy.resolve(requestedPath, 'pdf');
      if (!filePath) return null;
      const readStartedAt = Date.now();
      const result = await readAllowedPdfBuffer(filePath, { roots: [filePath] });
      if (!result || policy.resolve(requestedPath, 'pdf') !== result.resolvedPath) return null;
      const { buffer } = result;
      recordMeasurement('media.pdf.readFile', Date.now() - readStartedAt, {
        fileBytes: buffer.length
      });
      const base64 = measureSync('media.pdf.encodeBase64', () => buffer.toString('base64'), {
        fileBytes: buffer.length
      });
      recordMeasurement('media.pdf.readDataPayload', 0, {
        fileBytes: buffer.length,
        base64Bytes: Buffer.byteLength(base64, 'utf8')
      });
      return { base64 };
    } catch {
      return null;
    }
  });
}

module.exports = { registerMediaHandlers };
