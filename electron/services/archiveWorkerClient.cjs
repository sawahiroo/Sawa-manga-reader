const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createAbortError, runHeavyIoTask } = require('./heavyIoClient.cjs');
const { createCbzAssetResponse, isImageEntry } = require('./archive.cjs');
const { archiveFormat } = require('./archiveTypes.cjs');
const { getCbzCacheDir } = require('./storage.cjs');

const ARCHIVE_WORKER_LIMITS = Object.freeze({
  workerCount: 2,
  backgroundWorkers: 1,
  queuedRead: 96,
  queuedBackground: 24,
  timeoutMs: 30_000,
  maxOldGenerationSizeMb: 160
});

function createArchiveQueue(run = runHeavyIoTask, { timeoutMs = ARCHIVE_WORKER_LIMITS.timeoutMs } = {}) {
  const reads = [];
  const background = [];
  const active = new Set();
  let backgroundCount = 0;
  let closed = false;

  function dispatch() {
    while (!closed && active.size < ARCHIVE_WORKER_LIMITS.workerCount) {
      const request = reads.shift()
        || (backgroundCount < ARCHIVE_WORKER_LIMITS.backgroundWorkers && background.shift());
      if (!request) return;
      active.add(request);
      if (request.priority === 'background') backgroundCount++;
      request.finished = execute(request);
    }
  }

  async function execute(request) {
    const { task, payload, controller, scratchPath } = request;
    try {
      let result;
      try {
        result = await run(task, payload, {
          signal: controller.signal,
          resourceLimits: { maxOldGenerationSizeMb: ARCHIVE_WORKER_LIMITS.maxOldGenerationSizeMb }
        });
      } finally {
        if (scratchPath) await fs.rm(scratchPath, { force: true });
      }
      controller.signal.throwIfAborted();
      request.resolve(result);
    } catch (error) {
      request.reject(controller.signal.reason || error);
    } finally {
      request.dispose();
      active.delete(request);
      if (request.priority === 'background') backgroundCount--;
      dispatch();
    }
  }

  function submit(task, payload, { priority = 'read', signal, scratchPath } = {}) {
    if (closed || signal?.aborted) return Promise.reject(createAbortError());
    const queue = priority === 'background' ? background : reads;
    const queueLimit = priority === 'background' ? ARCHIVE_WORKER_LIMITS.queuedBackground : ARCHIVE_WORKER_LIMITS.queuedRead;
    if (queue.length >= queueLimit) {
      return Promise.reject(Object.assign(new Error('Archive request queue is full.'), { code: 'ARCHIVE_BUSY' }));
    }
    return new Promise((resolve, reject) => {
      const controller = new AbortController();
      const request = { task, payload, priority, controller, scratchPath, resolve, reject, dispose };
      function abort(error) {
        controller.abort(error);
        const index = queue.indexOf(request);
        if (index === -1) return;
        queue.splice(index, 1);
        dispose();
        reject(error);
      }
      function onAbort() { abort(createAbortError()); }
      const timer = setTimeout(() => abort(Object.assign(
        createAbortError('Archive request exceeded its deadline.'), { code: 'ARCHIVE_TIMEOUT' }
      )), timeoutMs);
      timer.unref();
      function dispose() {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
      request.abort = onAbort;
      signal?.addEventListener('abort', onAbort, { once: true });
      queue.push(request);
      dispatch();
    });
  }

  function close() {
    closed = true;
    const running = [...active];
    for (const request of [...reads, ...background, ...running]) request.abort();
    return Promise.all(running.map((request) => request.finished));
  }

  return { submit, close };
}

const queue = createArchiveQueue();

function catalogArchive(archivePath, options) {
  return queue.submit('archive-catalog', { archivePath }, options);
}

function inspectArchive(archivePath) {
  return queue.submit('archive-integrity', { archivePath }, { priority: 'background' });
}

async function cacheArchivePage(archivePath, entryName, options = {}) {
  if (archiveFormat(archivePath) !== 'epub' && !isImageEntry(entryName)) throw new Error('Unsupported archive page type.');
  const cacheDir = getCbzCacheDir();
  const scratchPath = path.join(cacheDir, `.archive-${randomUUID()}.tmp`);
  return queue.submit('archive-page', { archivePath, entryName, cacheDir, scratchPath }, { ...options, scratchPath });
}

async function openArchivePage(archivePath, entryName, options = {}) {
  const cachedPath = options.cachedPath || await cacheArchivePage(archivePath, entryName, options);
  return createCbzAssetResponse(cachedPath, entryName, options);
}

module.exports = {
  ARCHIVE_WORKER_LIMITS, createArchiveQueue, catalogArchive, cacheArchivePage, openArchivePage, inspectArchive,
  shutdownArchiveTasks: queue.close
};
