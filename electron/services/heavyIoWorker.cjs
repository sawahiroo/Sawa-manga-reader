const { parentPort, workerData } = require('worker_threads');
const { ARCHIVE_API_VERSION } = require('../../packages/contracts/archive.cjs');

const controller = new AbortController();
parentPort.on('message', (message) => {
  if (message?.type === 'cancel') controller.abort();
});

async function run() {
  const task = String(workerData?.task || '');
  const payload = workerData?.payload || {};
  if (task === 'vision-page') {
    return require('./visionPageWorker.cjs').runVisionPage(payload, controller.signal);
  }
  if (task === 'archive-integrity') {
    return require('./archiveIntegrity.cjs').verifyArchiveIntegrity(payload.archivePath, controller.signal);
  }
  if (task === 'archive-catalog') {
    const { archiveEngine } = require('./archiveEngine.cjs');
    const { archiveFormat } = require('./archiveTypes.cjs');
    const format = archiveFormat(payload.archivePath);
    const signal = controller.signal;
    let catalog;
    if (format === 'zip') {
      catalog = await archiveEngine.catalogCbz(payload.archivePath, { signal });
    } else if (format === 'epub') {
      const { catalogEpub } = require('./epub.cjs');
      catalog = { version: ARCHIVE_API_VERSION, backend: 'node', entries: catalogEpub(payload.archivePath) };
    } else {
      const { selectArchiveImageEntries } = require('./archive.cjs');
      const { catalogFormat } = require('./archiveNativeFormats.cjs');
      catalog = { version: ARCHIVE_API_VERSION, backend: 'native', entries: selectArchiveImageEntries(
        await catalogFormat(payload.archivePath, format, signal)
      ) };
    }
    const nameBytes = catalog.entries.reduce((bytes, entry) => bytes + Buffer.byteLength(entry.fileName), 0);
    if (nameBytes > 1024 * 1024) {
      throw Object.assign(new Error('Archive catalogue exceeds the name limit.'), { code: 'ARCHIVE_LIMIT' });
    }
    return catalog;
  }
  if (task === 'archive-page') {
    const { materializeArchivePage } = require('./archive.cjs');
    return materializeArchivePage(payload.archivePath, payload.entryName, { ...payload, signal: controller.signal });
  }
  if (task === 'archive-export') {
    const { exportComicInfoCbz } = require('./archiveExport.cjs');
    return exportComicInfoCbz({
      ...payload,
      isCancelled: () => controller.signal.aborted,
      onProgress: (progress) => parentPort.postMessage({ type: 'progress', progress })
    });
  }
  const {
    cleanupStagedBackup,
    exportBackupPackage,
    recoverManagedCoverTransaction,
    replaceManagedCovers,
    stageBackupImport
  } = require('./backupPackage.cjs');
  const { buildCoverGallery, importManagedCover } = require('./coverManager.cjs');
  if (task === 'backup-export') return exportBackupPackage(payload);
  if (task === 'backup-stage') return stageBackupImport(payload.filePath);
  if (task === 'backup-cleanup') {
    cleanupStagedBackup(payload.staged);
    return { ok: true };
  }
  if (task === 'covers-replace') {
    const transaction = replaceManagedCovers(payload.stagedCoverDir, payload.managedCoverDir);
    return {
      changed: transaction.changed,
      journalPath: transaction.journalPath,
      rollbackDir: transaction.rollbackDir
    };
  }
  if (task === 'covers-rollback') {
    return recoverManagedCoverTransaction(payload.managedCoverDir);
  }
  if (task === 'covers-commit') {
    return recoverManagedCoverTransaction(payload.managedCoverDir, { commit: true });
  }
  if (task === 'cover-import') {
    return importManagedCover(payload);
  }
  if (task === 'cover-gallery') {
    return buildCoverGallery(payload);
  }
  throw new Error(`Heavy I/O task inconnue: ${task}`);
}

run()
  .then((result) => parentPort.postMessage({ type: 'result', result }))
  .catch((error) => parentPort.postMessage({
    type: 'error',
    error: error?.message || String(error),
    code: error?.code,
    stack: error?.stack || null
  }));
