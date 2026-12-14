import { useCallback, useEffect, useRef, useState } from 'react';
import { getPlaybackSpeed, READER_PAUSE_EVENT } from './readerPlayback.js';
import { readViewport } from './viewport.js';

export function useReaderPlayback({ mode, layout, pageIndex, rootRef, ready, blocked, settings, onSettingsChange, onTurn }) {
  const [playing, setPlaying] = useState(false);
  const running = useRef(false);
  const leaving = useRef(false);
  const turn = useRef(onTurn);
  turn.current = onTurn;
  const speed = getPlaybackSpeed(mode, settings);
  const webtoon = mode === 'webtoon';
  const available = ready && !blocked && layout.last >= 0;

  const pause = useCallback(() => {
    running.current = false;
    setPlaying(false);
  }, []);

  function toggle() {
    if (running.current) {
      pause();
    } else if (available && !leaving.current && !document.hidden && document.hasFocus()) {
      running.current = true;
      setPlaying(true);
    }
  }

  useEffect(() => {
    const leave = () => {
      leaving.current = true;
      pause();
    };
    window.addEventListener(READER_PAUSE_EVENT, leave);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', pause);
    return () => {
      running.current = false;
      window.removeEventListener(READER_PAUSE_EVENT, leave);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [pause]);

  useEffect(() => {
    pause();
  }, [mode, pause]);

  useEffect(() => {
    if (!playing) return undefined;
    if (!available) {
      pause();
      return undefined;
    }
    if (webtoon) return undefined;
    const next = layout.step(pageIndex, 1);
    if (next.atBoundary) {
      pause();
      return undefined;
    }
    const timer = setTimeout(() => {
      if (running.current) turn.current(next.pageIndex);
    }, speed.value * 1000);
    return () => clearTimeout(timer);
  }, [available, layout, pageIndex, pause, playing, speed.value, webtoon]);

  useEffect(() => {
    const root = rootRef.current;
    if (!webtoon || !playing || !available || !root) return undefined;
    let frame;
    let previousTime;
    let carriedPixels = 0;
    const pointerEvents = ['wheel', 'touchstart', 'pointerdown'];

    function advance(now) {
      if (!running.current) return;
      const { top, limit } = readViewport(root);
      if (!root.isConnected || limit - top <= 1) {
        pause();
        return;
      }
      if (previousTime != null) {
        carriedPixels += speed.value * Math.min(now - previousTime, 50) / 1000;
        const pixels = Math.floor(carriedPixels);
        if (pixels > 0) {
          root.scrollTo({ top: Math.min(limit, top + pixels), behavior: 'instant' });
          carriedPixels -= pixels;
        }
      }
      previousTime = now;
      frame = requestAnimationFrame(advance);
    }

    for (const event of pointerEvents) root.addEventListener(event, pause, { passive: true });
    frame = requestAnimationFrame(advance);
    return () => {
      cancelAnimationFrame(frame);
      for (const event of pointerEvents) root.removeEventListener(event, pause);
    };
  }, [available, pause, playing, rootRef, speed.value, webtoon]);

  return {
    playing,
    available,
    pause,
    toggle,
    speed,
    setSpeed: value => onSettingsChange?.({ [speed.key]: value })
  };
}
