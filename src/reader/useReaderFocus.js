import { useLayoutEffect, useRef } from 'react';

export function hasReaderControlFocus(root) {
  const active = document.activeElement;
  return Boolean(active && active !== root && root?.contains(active) && active.matches(':focus-visible'));
}

export function useReaderFocus(rootRef, { ready, panelId, blocked = false }) {
  const opener = useRef(null);
  const previousPanel = useRef(null);
  const started = useRef(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !ready || blocked) return;
    if (panelId) {
      root.querySelector(`#${panelId} [data-reader-panel-start]`)?.focus({ preventScroll: true });
    } else if (previousPanel.current || !started.current) {
      const target = opener.current?.isConnected ? opener.current : root;
      target.focus({ preventScroll: true });
      opener.current = null;
    }
    previousPanel.current = panelId;
    started.current = true;
  }, [rootRef, ready, panelId, blocked]);

  return function rememberOpener(event) {
    opener.current = event.currentTarget;
  };
}
