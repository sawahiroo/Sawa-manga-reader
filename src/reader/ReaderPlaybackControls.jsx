import { Pause, Play } from 'lucide-react';
import { formatShortcutLabel } from '../utils/shortcuts.js';
import './readerPlayback.css';

export function ReaderPlaybackButton({ playback, className = '', shortcut }) {
  const label = playback.playing ? 'Mettre la lecture automatique en pause' : 'Lancer la lecture automatique';
  const Icon = playback.playing ? Pause : Play;
  return (
    <button
      type="button"
      className={`reader-playback-button ${className}`}
      aria-label="Lecture automatique"
      aria-pressed={playback.playing}
      title={`${label} (${formatShortcutLabel(shortcut || 'P')}, Menu sur la manette)`}
      disabled={!playback.available && !playback.playing}
      onClick={playback.toggle}
    ><Icon aria-hidden="true" size={17} /></button>
  );
}

export function ReaderPlaybackSpeed({ playback }) {
  const { options, value, unit } = playback.speed;
  const values = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <select
      className="reader-playback-speed"
      aria-label="Vitesse de lecture automatique"
      title="Vitesse de lecture automatique"
      value={value}
      onChange={event => playback.setSpeed(Number(event.target.value))}
    >
      {values.map(speed => <option key={speed} value={speed}>{speed} {unit}</option>)}
    </select>
  );
}
