import { useCallback, useEffect, useRef } from 'react';

export function useReaderProgressReporter(snapshot, onUpdate, { delay = 0, flushOnExit = false } = {}) {
  const last = useRef(null);
  const callback = useRef(onUpdate);
  const timer = useRef(null);
  callback.current = onUpdate;

  const flush = useCallback((patch) => {
    clearTimeout(timer.current);
    if (!last.current) return;
    const payload = patch ? { ...last.current, ...patch } : last.current;
    last.current = null;
    callback.current?.(payload, { immediate: true });
  }, []);

  useEffect(() => {
    if (!snapshot) return undefined;
    last.current = snapshot;
    if (delay === 0) {
      callback.current?.(snapshot);
      return undefined;
    }
    timer.current = setTimeout(() => callback.current?.(snapshot), delay);
    return () => clearTimeout(timer.current);
  }, [snapshot, delay]);

  useEffect(() => {
    if (!flushOnExit) return undefined;
    const handleBlur = () => flush();
    window.addEventListener('blur', handleBlur);
    return () => { window.removeEventListener('blur', handleBlur); flush(); };
  }, [flush, flushOnExit]);

  return flush;
}
