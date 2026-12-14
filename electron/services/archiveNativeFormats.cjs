const path = require('node:path');
const { isMainThread } = require('node:worker_threads');
const { ARCHIVE_API_VERSION } = require('../../packages/contracts/archive.cjs');

let addon;

function formatError(code) {
  return Object.assign(new Error(code), { code });
}

function getAddon() {
  if (addon === undefined) {
    try {
      addon = require(path.join(__dirname, '../../packages/native/archive.node'));
    } catch {
      addon = null;
    }
  }
  if (addon?.apiVersion?.() !== ARCHIVE_API_VERSION
      || typeof addon.catalogFormat !== 'function'
      || typeof addon.catalogFormatForScan !== 'function'
      || typeof addon.extractFormatPage !== 'function') {
    throw formatError('NATIVE_UNAVAILABLE');
  }
  return addon;
}

async function withCancellation(signal, run) {
  signal.throwIfAborted();
  const native = getAddon();
  const token = new native.CatalogCancellation();
  const abort = () => token.cancel();
  signal.addEventListener('abort', abort, { once: true });
  try {
    const result = await run(native, token);
    signal.throwIfAborted();
    return result;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

async function catalogFormat(archivePath, format, signal) {
  const result = await withCancellation(signal, (native, token) => native.catalogFormat(archivePath, format, token));
  if (result.error) throw formatError(result.error);
  return result.entries;
}

function catalogFormatForScan(archivePath, format) {
  if (isMainThread) return null;
  const result = getAddon().catalogFormatForScan(archivePath, format);
  if (result.error) throw formatError(result.error);
  return result.entries;
}

async function extractFormatPage(archivePath, format, entryName, scratchPath, signal) {
  const error = await withCancellation(signal, (native, token) =>
    native.extractFormatPage(archivePath, format, entryName, scratchPath, token));
  if (error) throw formatError(error);
}

async function verifyNativeFormat(archivePath, format, signal) {
  const { checkedEntries, error } = await withCancellation(signal, (native, token) => {
    if (typeof native.verifyFormat !== 'function') throw formatError('NATIVE_UNAVAILABLE');
    return native.verifyFormat(archivePath, format, token);
  });
  if (error) throw formatError(error);
  return checkedEntries;
}

module.exports = { catalogFormat, catalogFormatForScan, extractFormatPage, verifyNativeFormat };
