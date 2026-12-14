const fs = require('node:fs');
const path = require('node:path');
const {
  MEDIA_IPC, parseMediaPath, parseMediaFailure, parseChapterPageRequestId
} = require('../../packages/contracts/media.cjs');
const { MAX_PDF_BYTES, readAllowedPdfBuffer, resolveAllowedPdfPath } = require('../services/mediaFileAccess.cjs');

function registerMediaHandlers(ipcMain, {
  policy, shell, loadState, updateState, getChapterPages, isPdfFile, inspectArchive,
  readPdfPageCount, getLogDir, recordMeasurement, measureSync
}) {
  const recentFailures = new Map();
  const activePageRequests = new WeakMap();
  const invalidPath = () => ({ ok: false, error: 'Chemin média refusé ou introuvable.' });

  ipcMain.handle(MEDIA_IPC.inspectArchive, async (_event, input) => {
    const requested = parseMediaPath(input);
    const allowed = policy.resolve(requested, 'archive');
    const denied = { ok: false, code: 'ARCHIVE_IO' };
    if (!allowed) return denied;
    try {
      const { checkedEntries } = await inspectArchive(allowed);
      return policy.resolve(requested, 'archive') === allowed ? { ok: true, checkedEntries } : denied;
    } catch (error) {
      if (policy.resolve(requested, 'archive') !== allowed) return denied;
      const code = error?.code;
      return { ok: false, code: /^(?:ARCHIVE_|NATIVE_)[A-Z_]+$/.test(code || '') ? code : 'ARCHIVE_IO' };
    }
  });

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

  ipcMain.handle(MEDIA_IPC.cancelChapterPages, (event, input) => {
    const requestId = parseChapterPageRequestId(input);
    if (requestId && event?.sender) activePageRequests.get(event.sender)?.requests.get(requestId)?.abort();
  });

  ipcMain.handle(MEDIA_IPC.getChapterPages, async (event, input, options) => {
    const requestedPath = parseMediaPath(input);
    const sender = event?.sender;
    const requestId = parseChapterPageRequestId(options?.requestId);
    if (options !== undefined && (!sender || !requestId)) return [];
    const controller = new AbortController();
    let removeRequest;
    if (requestId && sender) {
      let owner = activePageRequests.get(sender);
      if (!owner) {
        const requests = new Map();
        const abortAll = () => {
          for (const pending of requests.values()) pending.abort();
        };
        sender.once('destroyed', abortAll);
        owner = { requests, abortAll };
        activePageRequests.set(sender, owner);
      }
      const { requests, abortAll } = owner;
      if (requests.has(requestId) || requests.size >= 128) return [];
      requests.set(requestId, controller);
      removeRequest = () => {
        requests.delete(requestId);
        if (requests.size === 0) {
          sender.removeListener('destroyed', abortAll);
          activePageRequests.delete(sender);
        }
      };
    }

    const { signal } = controller;
    let chapterPath;
    try {
      chapterPath = policy.resolve(requestedPath, 'chapter');
      if (!chapterPath) return [];
      if (isPdfFile(chapterPath)) {
        const allowed = resolveAllowedPdfPath(chapterPath, { roots: [chapterPath] });
        if (!allowed) return [];
        const pageCount = await readPdfPageCount(allowed.resolvedPath, { maxBytes: MAX_PDF_BYTES });
        if (signal.aborted || policy.resolve(requestedPath, 'chapter') !== chapterPath) return [];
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
      const priority = options?.priority === 'background' ? 'background' : 'read';
      const diagnostics = options?.diagnostics === true;
      const pages = await getChapterPages(chapterPath, loadState(), { signal, priority, diagnostics });
      return !signal.aborted && policy.resolve(requestedPath, 'chapter') === chapterPath ? pages : [];
    } catch (error) {
      if (!signal.aborted && options?.diagnostics === true
          && chapterPath && policy.resolve(requestedPath, 'chapter') === chapterPath
          && (error?.code === 'NATIVE_UNAVAILABLE' || /^ARCHIVE_[A-Z_]+$/.test(error?.code || ''))) {
        throw new Error(error.code);
      }
      return [];
    } finally {
      removeRequest?.();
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
