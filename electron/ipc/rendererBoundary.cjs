// @ts-check

/** @import { IpcMainEvent, IpcMainInvokeEvent, WebContents } from 'electron' */
/** @import { RendererBoundary, RendererBoundaryOptions } from './rendererBoundary.types.cjs' */

/**
 * @param {RendererBoundaryOptions} options
 * @returns {RendererBoundary}
 */
function createRendererBoundary({ ipcMain, getContents, entryUrl, syncChannels = [] }) {
  const entry = new URL(entryUrl);
  entry.hash = '';
  const synchronous = new Set(syncChannels);

  /** @param {string} value */
  function isTrustedDocument(value) {
    try {
      const current = new URL(value);
      if (current.protocol !== entry.protocol) return false;
      if (entry.protocol === 'http:' || entry.protocol === 'https:') {
        return current.origin === entry.origin;
      }
      current.hash = '';
      return entry.protocol === 'file:' && current.href === entry.href;
    } catch {
      return false;
    }
  }

  /** @param {IpcMainEvent | IpcMainInvokeEvent} event */
  function isTrustedSender(event) {
    const contents = getContents();
    const frame = event.senderFrame;
    return contents != null
      && event.sender === contents
      && frame != null
      && frame === contents.mainFrame
      && isTrustedDocument(frame.url);
  }

  /** @param {WebContents} contents */
  function protectWindow(contents) {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event, url) => {
      if (!isTrustedDocument(event.url || url)) event.preventDefault();
    });
    contents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
      if ((event.isMainFrame ?? isMainFrame) && !isTrustedDocument(event.url || url)) event.preventDefault();
    });
  }

  return {
    ipc: {
      handle(channel, handler) {
        ipcMain.handle(channel, (event, ...args) => {
          if (!isTrustedSender(event)) throw new Error('Émetteur IPC non autorisé.');
          return handler(event, ...args);
        });
      },
      on(channel, listener) {
        ipcMain.on(channel, (event, ...args) => {
          if (isTrustedSender(event)) listener(event, ...args);
          else if (synchronous.has(channel)) event.returnValue = null;
        });
      }
    },
    protectWindow
  };
}

module.exports = { createRendererBoundary };
