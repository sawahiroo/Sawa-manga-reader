import { useCallback, useEffect, useRef, useState } from 'react';

export function isWebtoonAtEnd(element) {
  return Boolean(element?.clientHeight > 0 && element.scrollHeight - element.scrollTop - element.clientHeight <= 2);
}

export function useContinuousReading({ enabled, nextChapterId, lastPage, atEnd, verifyEnd, onAdvance }) {
  const [readyPage, setReadyPage] = useState(null);
  const advanced = useRef(false);
  const advanceRef = useRef(onAdvance);
  const lastPageKey = lastPage?.id || lastPage?.src;

  useEffect(() => {
    advanceRef.current = onAdvance;
  }, [onAdvance]);

  useEffect(() => {
    if (!enabled || !nextChapterId || !atEnd || !lastPageKey || readyPage !== lastPageKey || advanced.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (verifyEnd && !verifyEnd()) return;
      advanced.current = true;
      advanceRef.current(nextChapterId);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [enabled, nextChapterId, atEnd, lastPageKey, readyPage, verifyEnd]);

  return useCallback(() => setReadyPage(lastPageKey), [lastPageKey]);
}
