export const ARCHIVE_API_VERSION: 1;
export const ARCHIVE_ERROR_CODES: readonly [
  'ARCHIVE_IO',
  'ARCHIVE_CORRUPT',
  'ARCHIVE_UNSUPPORTED',
  'ARCHIVE_LIMIT',
  'ARCHIVE_CANCELLED',
  'ARCHIVE_ENTRY_NOT_FOUND',
  'NATIVE_UNAVAILABLE',
  'NATIVE_INCOMPATIBLE',
  'NATIVE_FAILURE'
];

export type ArchiveErrorCode = typeof ARCHIVE_ERROR_CODES[number];

export interface ArchiveEntry {
  fileName: string;
  compressedSize: number;
  uncompressedSize: number;
}

export interface ArchiveEngine {
  catalogCbz(path: string, options?: { signal?: AbortSignal }): Promise<{
    version: typeof ARCHIVE_API_VERSION;
    backend: 'native' | 'node';
    entries: ArchiveEntry[];
    nativeError?: ArchiveErrorCode;
  }>;
}
