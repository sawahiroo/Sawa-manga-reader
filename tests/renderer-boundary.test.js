import { describe, expect, it, vi } from 'vitest';
import boundary from '../electron/ipc/rendererBoundary.cjs';

const packagedEntry = 'file:///C:/Sawa%20Library/dist/index.html';
const devEntry = 'http://127.0.0.1:5173/';

function setup(entryUrl = packagedEntry, syncChannels = []) {
  const requests = new Map();
  const messages = new Map();
  const navigationHandlers = new Map();
  const contents = {
    mainFrame: { url: entryUrl },
    setWindowOpenHandler: vi.fn(),
    on: (name, handler) => navigationHandlers.set(name, handler)
  };
  const rendererBoundary = boundary.createRendererBoundary({
    ipcMain: {
      handle: (name, handler) => requests.set(name, handler),
      on: (name, listener) => messages.set(name, listener)
    },
    getContents: () => contents,
    entryUrl,
    syncChannels
  });
  const event = { sender: contents, senderFrame: contents.mainFrame };
  return { ...rendererBoundary, contents, event, requests, messages, navigationHandlers };
}

describe('Sawa desktop renderer boundary', () => {
  it('passes arguments and results for the current trusted main frame', async () => {
    const { ipc, contents, event, requests } = setup();
    contents.mainFrame.url += '#library';
    const handler = vi.fn(async (_event, chapterId) => ({ chapterId }));
    ipc.handle('test:read', handler);

    await expect(requests.get('test:read')(event, 'chapter-1')).resolves.toEqual({ chapterId: 'chapter-1' });
    expect(handler).toHaveBeenCalledWith(event, 'chapter-1');
  });

  it('rejects other windows, nested frames, and an unavailable frame', () => {
    const { ipc, event, requests } = setup();
    const handler = vi.fn();
    ipc.handle('test:read', handler);
    const read = requests.get('test:read');

    expect(() => read({ ...event, sender: {} })).toThrow('Émetteur IPC non autorisé');
    expect(() => read({ ...event, senderFrame: { url: packagedEntry } })).toThrow('Émetteur IPC non autorisé');
    expect(() => read({ ...event, senderFrame: null })).toThrow('Émetteur IPC non autorisé');
    expect(handler).not.toHaveBeenCalled();
  });

  it('accepts fire-and-forget messages only from the packaged application document', () => {
    const { ipc, contents, event, messages } = setup();
    const listener = vi.fn();
    ipc.on('test:ready', listener);
    const ready = messages.get('test:ready');

    contents.mainFrame.url = 'file:///C:/Sawa%20Library/dist/other.html';
    ready(event, 'rejected');
    contents.mainFrame.url = packagedEntry;
    ready(event, 'accepted');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(event, 'accepted');
  });

  it('limits development navigation to the configured origin and denies popups', () => {
    const { protectWindow, contents, navigationHandlers } = setup(devEntry);
    protectWindow(contents);
    const event = { preventDefault: vi.fn() };
    const navigate = navigationHandlers.get('will-navigate');
    const redirect = navigationHandlers.get('will-redirect');

    navigate(event, devEntry + 'index.html');
    expect(event.preventDefault).not.toHaveBeenCalled();
    navigate(event, 'http://127.0.0.1:5174/');
    redirect(event, 'https://example.test/', false, true);
    expect(event.preventDefault).toHaveBeenCalledTimes(2);
    expect(contents.setWindowOpenHandler.mock.calls[0][0]()).toEqual({ action: 'deny' });
  });

  it('answers rejected synchronous installer calls without exposing data or hanging the sender', () => {
    const { ipc, event, messages } = setup(packagedEntry, ['installer:defaults']);
    const defaults = vi.fn(message => { message.returnValue = { scope: 'currentUser' }; });
    ipc.on('installer:defaults', defaults);
    const foreign = { ...event, senderFrame: null };
    messages.get('installer:defaults')(foreign);
    expect(foreign.returnValue).toBeNull();
    expect(defaults).not.toHaveBeenCalled();
    messages.get('installer:defaults')(event);
    expect(event.returnValue).toEqual({ scope: 'currentUser' });
  });
});
