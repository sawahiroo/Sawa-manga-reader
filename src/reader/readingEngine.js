import { clampReaderPage } from '../utils/readerProgress.js';

const EMPTY_FRAME = { start: 0, end: 0, isRTL: false };

export function getReaderPages(chapter) {
  return Array.isArray(chapter?.pages) ? chapter.pages : [];
}

export function resolveReaderMode(value, fallback, { kavita = false } = {}) {
  const allowed = kavita ? ['single', 'webtoon', 'double-ltr', 'double-rtl', 'split'] : ['single', 'webtoon', 'double', 'manga-jp'];
  const aliases = kavita ? { double: 'double-ltr', 'manga-jp': 'double-rtl' } : { 'double-ltr': 'double', 'double-rtl': 'manga-jp' };
  for (const candidate of [value, fallback]) {
    const mode = aliases[candidate] || candidate;
    if (allowed.includes(mode)) return mode;
  }
  return 'single';
}

export function adjacentChapters(chapters, chapter) {
  let index = chapters.findIndex(entry => entry.id === chapter.id);
  if (index < 0 && chapter.contentId) index = chapters.findIndex(entry => entry.contentId === chapter.contentId);
  return { previousChapter: index > 0 ? chapters[index - 1] : null,
    nextChapter: index >= 0 ? chapters[index + 1] || null : null };
}

export function createReadingLayout(pageCount, mode, { coverAlone = false } = {}) {
  const isRTL = mode === 'manga-jp' || mode === 'double-rtl';
  const isSpread = isRTL || mode === 'double' || mode === 'double-ltr';
  const last = pageCount - 1;

  function frameAt(page) {
    if (pageCount <= 0) return EMPTY_FRAME;
    const index = clampReaderPage(page, pageCount);
    if (!isSpread || (coverAlone && index === 0)) return { start: index, end: index, isRTL: false };
    const offset = Number(coverAlone);
    const start = index - ((index - offset) % 2);
    return { start, end: Math.min(start + 1, last), isRTL };
  }

  function step(page, direction) {
    if (pageCount <= 0) return { pageIndex: 0, atBoundary: true };
    const frame = frameAt(page);
    const candidate = direction < 0 ? frame.start - 1 : frame.end + 1;
    if (candidate < 0 || candidate > last) return { pageIndex: clampReaderPage(page, pageCount), atBoundary: true };
    return { pageIndex: frameAt(candidate).start, atBoundary: false };
  }

  return { frameAt, step, last, isSpread, atEnd: page => pageCount > 0 && frameAt(page).end === last };
}

export function buildReadingProgress({ mangaId, chapterId, pageIndex, pageCount, furthestPageIndex, mode, fitMode, zoom, viewport }) {
  const index = clampReaderPage(pageIndex, pageCount);
  const scroll = mode === 'webtoon' ? viewport : undefined;
  return {
    mangaId, chapterId, pageIndex: index, pageCount, mode, fitMode, zoom,
    furthestPageIndex: Math.max(index, Number(furthestPageIndex) || 0),
    scrollTop: scroll?.top ?? 0,
    scrollRatio: scroll?.ratio ?? 0,
    anchorPageIndex: scroll?.anchorPageIndex ?? index,
    intraPageOffset: scroll?.intraPageOffset ?? 0
  };
}
