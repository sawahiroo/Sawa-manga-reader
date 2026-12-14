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

export interface ChapterPageRequest {
  requestId: string;
  priority?: 'read' | 'background';
  diagnostics?: boolean;
}

export interface DesktopMediaApi {
  openMediaSource(path: MediaPath): Promise<MediaActionResult>;
  reportMediaFailure(report: MediaFailureReport): Promise<MediaActionResult>;
  inspectArchive(path: MediaPath): Promise<{ ok: true; checkedEntries: number } | { ok: false; code: string }>;
  getChapterPages(path: MediaPath, request?: ChapterPageRequest): Promise<MediaPage[]>;
  cancelChapterPages(requestId: string): Promise<void>;
  readPdfData(path: MediaPath): Promise<PdfData | null>;
}

export const MEDIA_IPC: {
  readonly openSource: 'media:openSource';
  readonly reportFailure: 'media:reportFailure';
  readonly inspectArchive: 'media:inspectArchive';
  readonly getChapterPages: 'library:getChapterPages';
  readonly cancelChapterPages: 'library:cancelChapterPages';
  readonly readPdfData: 'library:readPdfData';
};
export function parseMediaPath(value: unknown): MediaPath | null;
export function parseChapterPageRequestId(value: unknown): string | null;
export function parseMediaFailure(value: unknown): MediaFailureReport | null;
