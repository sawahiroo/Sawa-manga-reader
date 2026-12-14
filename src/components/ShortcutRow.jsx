import { useEffect, useRef, useState } from 'react';
import { getEventShortcutTokens, splitShortcut } from '../utils/shortcuts.js';

export default function ShortcutRow({ id, shortcut, customKeys, onRecord }) {
  const [recording, setRecording] = useState(false);
  const stopRecording = useRef(null);
  const displayKeys = customKeys ? splitShortcut(customKeys) : shortcut.keys;

  useEffect(() => () => stopRecording.current?.(), []);

  function startRecording() {
    if (stopRecording.current) return;
    setRecording(true);
    const finish = () => {
      stopRecording.current?.();
      setRecording(false);
    };
    const handler = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return;
      const keys = getEventShortcutTokens(event);
      if (keys.length) onRecord(id, keys);
      finish();
    };
    const timeout = setTimeout(finish, 5000);
    stopRecording.current = () => {
      clearTimeout(timeout);
      window.removeEventListener('keydown', handler, true);
      stopRecording.current = null;
    };
    window.addEventListener('keydown', handler, true);
  }

  return (
    <div className="shortcut-row">
      <span className="shortcut-label">{shortcut.label}</span>
      <div className="shortcut-key-wrap">
        {displayKeys.map((k, i) => (
          <span key={i} className={`shortcut-key ${recording ? 'shortcut-recording' : ''}`}>{k}</span>
        ))}
        <button className="ghost-button shortcut-edit-btn" onClick={startRecording}>
          {recording ? '...' : 'Modifier'}
        </button>
      </div>
    </div>
  );
}
