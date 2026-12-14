import { useEffect, useRef } from 'react';
import { isEditableTarget, readGamepadCommand, resolveReaderCommand } from './readerCommands.js';
import { READER_PAUSE_EVENT } from './readerPlayback.js';

export function useReaderCommands({ mode, shortcuts, blocked, panelOpen, gamepadBlocked, actions }) {
  const current = useRef(null);
  current.current = { mode, shortcuts, blocked, panelOpen, gamepadBlocked, actions };

  useEffect(() => {
    let held = new Map();
    let changingView = false;
    const reset = () => { held = new Map(); };
    const onNavigation = () => {
      changingView = true;
      reset();
    };

    function onKeyDown(event) {
      if (changingView || current.current.blocked || event.defaultPrevented) return;
      const command = resolveReaderCommand(event, current.current);
      if (current.current.panelOpen) {
        if (event.key === 'Escape' && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey) {
          event.preventDefault();
          event.stopImmediatePropagation();
          current.current.actions['exit-reader']?.();
        }
        return;
      }
      if (!command || command.type === 'global') return;
      const action = current.current.actions[command.type];
      if (!action) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (command.type === 'toggle-playback' && event.repeat) return;
      action(command);
    }

    function poll() {
      const { mode, blocked, panelOpen, gamepadBlocked, actions } = current.current;
      if (blocked || panelOpen || gamepadBlocked || changingView || document.hidden || !document.hasFocus()
        || isEditableTarget(document.activeElement)) {
        reset();
        return;
      }
      let pads;
      try {
        pads = navigator.getGamepads?.();
      } catch {
        return;
      }
      if (!pads) return;
      const sample = readGamepadCommand(pads, held, mode);
      held = sample.heldByPad;
      if (sample.command && actions[sample.command.type]) {
        window.mangaAPI?.markReadingActivity?.();
        actions[sample.command.type](sample.command);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(READER_PAUSE_EVENT, onNavigation);
    window.addEventListener('blur', reset);
    const pollTimer = typeof navigator.getGamepads === 'function' ? setInterval(poll, 32) : null;
    return () => {
      clearInterval(pollTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(READER_PAUSE_EVENT, onNavigation);
      window.removeEventListener('blur', reset);
    };
  }, []);
}
