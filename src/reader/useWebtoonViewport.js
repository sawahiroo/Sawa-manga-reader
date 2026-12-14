import { useEffect, useRef, useState } from 'react';
import { clampReaderPage } from '../utils/readerProgress.js';
import { measureWebtoon, pageTop, readViewport } from './viewport.js';

export function useWebtoonViewport({ enabled, rootRef, pageCount, pageIndex, entryState, intent, entryKey, measureVisiblePage, onPageChange }) {
  const [position, setPosition] = useState(null);
  const latest = useRef(null);
  const usedEntry = useRef(null);
  latest.current = { pageIndex, entryState, intent, onPageChange };

  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root || !pageCount) {
      setPosition(null);
      return undefined;
    }
    const { pageIndex, entryState, intent } = latest.current;
    const saved = usedEntry.current === entryKey ? null : entryState;
    const explicit = intent?.kind === 'exact-page' || intent?.kind === 'restart';
    const requestedPage = clampReaderPage(explicit ? pageIndex : saved?.anchorPageIndex ?? pageIndex, pageCount);
    let restored = false;
    let frame = null;
    let lastLayout = null;
    let stableSince = 0;

    function publish(index) {
      const pages = root.querySelectorAll('[data-page-index]');
      const snapshot = measureWebtoon(root, pages, index ?? measureVisiblePage(root, pages));
      setPosition(snapshot);
      latest.current.onPageChange(snapshot.pageIndex);
    }

    function measureOnScroll() {
      if (!restored || frame != null) return;
      frame = requestAnimationFrame(() => { frame = null; publish(); });
    }

    function interrupt() {
      if (restored) return;
      restored = true;
      usedEntry.current = entryKey;
      publish();
    }

    function restore(fallback = false) {
      if (restored) return;
      const page = root.querySelector(`[data-page-index="${requestedPage}"]`);
      const top = page ? pageTop(root, page) : 0;
      const { limit } = readViewport(root);
      const useAnchor = explicit || saved?.anchorPageIndex != null || !saved
        || (saved.scrollRatio == null && saved.scrollTop == null);
      const target = useAnchor && (requestedPage === 0 || top > 0)
        ? top + (explicit ? 0 : Number(saved?.intraPageOffset || 0))
        : (limit > 0 && saved?.scrollRatio != null ? limit * saved.scrollRatio : Number(saved?.scrollTop || 0));
      const desired = Math.max(0, Math.min(limit, target));
      if (Math.abs(root.scrollTop - desired) > 0.5) root.scrollTo({ top: desired, behavior: 'instant' });

      // Lazy media can expand earlier in the column after the first scroll.
      // Keep the requested anchor while the layout near it settles.
      const hasOffset = requestedPage > 0 || target > 0;
      if (hasOffset && !fallback) {
        const now = performance.now();
        const layout = `${top}:${limit}:${page?.offsetHeight}`;
        if (layout !== lastLayout) {
          lastLayout = layout;
          stableSince = now;
        }
        const image = page?.matches('img') ? page : page?.querySelector('img');
        if ((requestedPage > 0 && top <= 0) || image?.complete === false || now - stableSince < 100) {
          frame = requestAnimationFrame(() => { frame = null; restore(); });
          return;
        }
      }
      restored = true;
      usedEntry.current = entryKey;
      publish(requestedPage);
    }

    root.addEventListener('scroll', measureOnScroll, { passive: true });
    const observer = new ResizeObserver(measureOnScroll);
    observer.observe(root);
    const lastPage = root.querySelector(`[data-page-index="${pageCount - 1}"]`);
    if (lastPage) observer.observe(lastPage);
    for (const event of ['wheel', 'pointerdown', 'touchstart']) root.addEventListener(event, interrupt, { passive: true });
    setPosition(null);
    frame = requestAnimationFrame(() => { frame = null; restore(); });
    const timer = setTimeout(() => restore(true), 5000);
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer.disconnect();
      root.removeEventListener('scroll', measureOnScroll);
      for (const event of ['wheel', 'pointerdown', 'touchstart']) root.removeEventListener(event, interrupt);
    };
  }, [enabled, rootRef, pageCount, entryKey, measureVisiblePage]);

  return position;
}
