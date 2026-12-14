import { describe, expect, it, vi } from 'vitest';
import { adjacentChapters, buildReadingProgress, createReadingLayout } from '../src/reader/readingEngine.js';
import { requestChapterPages } from '../src/reader/pageLoading.js';
import { measureWebtoon } from '../src/reader/viewport.js';

describe('shared reader engine', () => {
  it('uses the same frames for spread rendering, direct entry and navigation', () => {
    const withCover = createReadingLayout(6, 'manga-jp', { coverAlone: true });
    expect(withCover.frameAt(0)).toEqual({ start: 0, end: 0, isRTL: false });
    expect(withCover.frameAt(2)).toEqual({ start: 1, end: 2, isRTL: true });
    expect(withCover.step(2, 1)).toEqual({ pageIndex: 3, atBoundary: false });
    expect(withCover.step(2, -1)).toEqual({ pageIndex: 0, atBoundary: false });
    expect(withCover.frameAt(5)).toEqual({ start: 5, end: 5, isRTL: true });
    expect(withCover.step(5, 1).atBoundary).toBe(true);

    const ltr = createReadingLayout(5, 'double-ltr');
    expect(ltr.frameAt(1)).toEqual({ start: 0, end: 1, isRTL: false });
    expect(ltr.step(1, 1).pageIndex).toBe(2);
    expect(ltr.step(2, 1).pageIndex).toBe(4);
    expect(ltr.atEnd(4)).toBe(true);
  });

  it('navigates from the exact chapter even when several copies share a content identifier', () => {
    const first = { id: 'one', contentId: 'same' };
    const duplicate = { id: 'copy', contentId: 'same' };
    const last = { id: 'two' };
    expect(adjacentChapters([first, duplicate, last], duplicate)).toEqual({ previousChapter: first, nextChapter: last });
  });

  it('records an intra-page offset separately from the visible page and furthest page read', () => {
    const root = { scrollTop: 830, scrollHeight: 2400, clientHeight: 600, clientTop: 2,
      getBoundingClientRect: () => ({ top: 10 }) };
    const pages = [0, 800, 1000].map((top, index) => ({
      dataset: { pageIndex: index },
      getBoundingClientRect: () => ({ top: top - root.scrollTop + 12 })
    }));
    const viewport = measureWebtoon(root, pages, 2);
    expect(viewport).toMatchObject({ anchorPageIndex: 1, intraPageOffset: 30, pageIndex: 2, atEnd: false });
    expect(buildReadingProgress({ pageIndex: 0, pageCount: 6, furthestPageIndex: 4, mode: 'webtoon', viewport }))
      .toMatchObject({ pageIndex: 0, anchorPageIndex: 1, intraPageOffset: 30, furthestPageIndex: 4 });
  });

  it('cancels a superseded archive request and rejects its late results', async () => {
    let finish;
    const api = {
      getChapterPages: vi.fn(() => new Promise(resolve => { finish = resolve; })),
      cancelChapterPages: vi.fn(async () => {})
    };
    const onPages = vi.fn();
    const cancel = requestChapterPages(api, { path: '/books/一.cbz' }, { priority: 'background', onPages });
    const [, options] = api.getChapterPages.mock.calls[0];
    expect(options).toMatchObject({ requestId: expect.any(String), priority: 'background' });
    cancel();
    finish([{ index: 0 }]);
    await Promise.resolve();
    expect(api.cancelChapterPages).toHaveBeenCalledWith(options.requestId);
    expect(onPages).not.toHaveBeenCalled();
  });
});
