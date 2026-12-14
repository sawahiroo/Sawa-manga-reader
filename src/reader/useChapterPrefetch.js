import { useEffect } from 'react';
import { isArchiveChapter } from '../utils/archiveMedia.js';
import { requestChapterPages } from './pageLoading.js';

export function useChapterPrefetch(chapter, nearEnd, cachePages) {
  const id = chapter?.id;
  const path = chapter?.path;
  const archive = isArchiveChapter(chapter);
  useEffect(() => {
    if (!nearEnd || !id || !path || !archive || !cachePages) return undefined;
    return requestChapterPages(window.mangaAPI, chapter, { priority: 'background', onPages: pages => cachePages(id, pages) });
  }, [nearEnd, id, path, archive, cachePages]);
}
