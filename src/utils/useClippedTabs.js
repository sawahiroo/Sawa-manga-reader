import { useLayoutEffect, useState } from 'react';

const noClippedTabs = { before: [], after: [] };

function sameIds(previous, next) {
  return previous.length === next.length && previous.every((id, index) => id === next[index]);
}

export function useClippedTabs(trackRef, tabs, enabled) {
  const [clipped, setClipped] = useState(noClippedTabs);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || !enabled) return undefined;

    let frame = 0;
    function measure() {
      const edge = track.getBoundingClientRect().left + track.clientLeft;
      const end = edge + track.clientWidth;
      const before = [];
      const after = [];
      for (const tab of track.querySelectorAll('[data-tab-id]')) {
        const bounds = tab.getBoundingClientRect();
        if (bounds.left < edge - 1) before.push(tab.dataset.tabId);
        if (bounds.right > end + 1) after.push(tab.dataset.tabId);
      }
      setClipped((current) => sameIds(current.before, before) && sameIds(current.after, after)
        ? current
        : { before, after });
    }

    function scheduleMeasure() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    }

    measure();
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(track);
    const list = track.querySelector('[data-tab-list]');
    if (list) observer.observe(list);
    track.addEventListener('scroll', scheduleMeasure, { passive: true });
    return () => {
      track.removeEventListener('scroll', scheduleMeasure);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [trackRef, tabs, enabled]);

  return enabled ? clipped : noClippedTabs;
}
