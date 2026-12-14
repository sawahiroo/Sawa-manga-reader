// @ts-check

const path = require('node:path');
const { ARCHIVE_API_VERSION, ARCHIVE_ERROR_CODES } = require('../../packages/contracts/archive.cjs');
const { listCbzImageDetailsSync, selectArchiveImageEntries } = require('./archive.cjs');

/** @import { ArchiveEngine, ArchiveEntry, ArchiveErrorCode } from '../../packages/contracts/archive.cjs' */
/** @typedef {{cancel: () => void}} CatalogCancellation */
/** @typedef {{apiVersion: () => number, CatalogCancellation?: new () => CatalogCancellation, catalog: (path: string, token?: CatalogCancellation) => Promise<{entries?: ArchiveEntry[], error?: string}>}} NativeBinding */

function loadLocalBinding() {
  return require(path.join(__dirname, '../../packages/native/archive.node'));
}

/**
 * @param {{useNative?: boolean, loadBinding?: () => NativeBinding}} [options]
 * @returns {ArchiveEngine}
 */
function createArchiveEngine({
  useNative = process.env.SAWA_NATIVE_ARCHIVE === '1',
  loadBinding = loadLocalBinding
} = {}) {
  /** @type {NativeBinding | undefined} */
  let binding;
  /** @type {ArchiveErrorCode | undefined} */
  let loadError;
  function getBinding() {
    if (binding || loadError) return binding;
    try {
      const addon = loadBinding();
      if (addon?.apiVersion?.() !== ARCHIVE_API_VERSION || typeof addon?.catalog !== 'function') {
        loadError = 'NATIVE_INCOMPATIBLE';
      } else {
        binding = addon;
      }
    } catch {
      loadError = 'NATIVE_UNAVAILABLE';
    }
    return binding;
  }

  return {
    async catalogCbz(archivePath, { signal } = {}) {
      signal?.throwIfAborted();
      const addon = useNative ? getBinding() : null;
      let nativeError = loadError;
      if (addon && (!signal || addon.CatalogCancellation)) {
        const cancellation = addon.CatalogCancellation ? new addon.CatalogCancellation() : undefined;
        const cancel = () => cancellation?.cancel();
        signal?.addEventListener('abort', cancel, { once: true });
        try {
          const result = await addon.catalog(archivePath, cancellation);
          signal?.throwIfAborted();
          if (Array.isArray(result?.entries) && result.entries.every((entry) =>
            typeof entry?.fileName === 'string'
            && Number.isSafeInteger(entry.compressedSize) && entry.compressedSize >= 0
            && Number.isSafeInteger(entry.uncompressedSize) && entry.uncompressedSize >= 0)) {
            return { version: ARCHIVE_API_VERSION, backend: 'native', entries: selectArchiveImageEntries(result.entries) };
          }
          nativeError = ARCHIVE_ERROR_CODES.find((code) => code === result?.error) || 'NATIVE_FAILURE';
        } catch {
          nativeError = 'NATIVE_FAILURE';
        } finally {
          signal?.removeEventListener('abort', cancel);
        }
      } else if (addon) {
        nativeError = 'NATIVE_INCOMPATIBLE';
      }
      signal?.throwIfAborted();
      return {
        version: ARCHIVE_API_VERSION,
        backend: 'node',
        entries: listCbzImageDetailsSync(archivePath, { bounded: Boolean(signal) }),
        ...(nativeError ? { nativeError } : {})
      };
    }
  };
}

const archiveEngine = createArchiveEngine();

module.exports = { createArchiveEngine, archiveEngine };
