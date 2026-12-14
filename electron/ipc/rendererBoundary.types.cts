import type { IpcMain, WebContents } from 'electron';

export interface RendererIpc {
  handle: IpcMain['handle'];
  on(...args: Parameters<IpcMain['on']>): void;
}

export interface RendererBoundaryOptions {
  ipcMain: RendererIpc;
  getContents(): WebContents | null;
  entryUrl: string;
  syncChannels?: readonly string[];
}

export interface RendererBoundary {
  ipc: RendererIpc;
  protectWindow(contents: WebContents): void;
}
