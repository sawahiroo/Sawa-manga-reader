export type MediaPath = string;
export interface MediaFailureReport {
  filePath: MediaPath;
  kind: 'pdf' | 'image';
  pageNumber: number;
  code: string;
}

export type MediaActionResult = { ok: true; rateLimited?: boolean } | { ok: false; error: string };
export interface PdfData {
  base64: string;
}

export interface MediaPage {
  name: string;
  path?: string;
  src?: string;
  mediaType?: string;
  pageNumber?: number;
}

export interface DesktopMediaApi {
  openMediaSource(path: MediaPath): Promise<MediaActionResult>;
  reportMediaFailure(report: MediaFailureReport): Promise<MediaActionResult>;
  getChapterPages(path: MediaPath): Promise<MediaPage[]>;
  readPdfData(path: MediaPath): Promise<PdfData | null>;
}

export const MEDIA_IPC: {
  readonly openSource: 'media:openSource';
  readonly reportFailure: 'media:reportFailure';
  readonly getChapterPages: 'library:getChapterPages';
  readonly readPdfData: 'library:readPdfData';
};
export function parseMediaPath(value: unknown): MediaPath | null;
export function parseMediaFailure(value: unknown): MediaFailureReport | null;
