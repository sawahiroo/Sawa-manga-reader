import { isArchiveChapter } from '../utils/archiveMedia.js';

export function requestChapterPages(api, chapter, { priority, diagnostics = false, onPages, onError } = {}) {
  const requestId = isArchiveChapter(chapter) ? crypto.randomUUID() : null;
  const options = requestId ? { requestId, ...(priority ? { priority } : {}), ...(diagnostics ? { diagnostics } : {}) } : undefined;
  let active = true;
  let pending = true;
  api.getChapterPages(chapter.path, options).then((pages) => {
    pending = false;
    if (active && (!requestId || pages?.length)) onPages?.(pages);
  }).catch((error) => {
    pending = false;
    if (active) onError?.(error);
  });
  return () => {
    active = false;
    if (pending && requestId) api.cancelChapterPages?.(requestId)?.catch(() => {});
  };
}
