export const DEFAULT_SHORTCUTS = {
  nextPage: { label: 'Page suivante', keys: ['ArrowRight'] },
  prevPage: { label: 'Page precedente', keys: ['ArrowLeft'] },
  nextChapter: { label: 'Chapitre suivant', keys: ['Ctrl', 'ArrowRight'] },
  prevChapter: { label: 'Chapitre precedent', keys: ['Ctrl', 'ArrowLeft'] },
  toggleFullscreen: { label: 'Plein ecran', keys: ['F'] },
  toggleUI: { label: 'Masquer/Afficher l\'UI', keys: ['H'] },
  toggleAutoPlayback: { label: 'Lancer ou mettre en pause la lecture automatique', keys: ['P'] },
  zoomIn: { label: 'Zoom +', keys: ['+'] },
  zoomOut: { label: 'Zoom -', keys: ['-'] },
  zoomReset: { label: 'Zoom 100%', keys: ['0'] },
  exitReader: { label: 'Quitter la lecture', keys: ['Escape'] },
  openCommandPalette: { label: 'Palette locale', keys: ['Ctrl', 'K'] },
  toggleReadingQueue: { label: 'Queue de lecture', keys: ['Ctrl', 'Shift', 'Q'] },
  newTab: { label: 'Nouvel onglet', keys: ['Ctrl', 'T'] },
  closeTab: { label: 'Fermer l onglet', keys: ['Ctrl', 'W'] },
  goBack: { label: 'Retour navigateur', keys: ['Alt', 'ArrowLeft'] },
  openSettings: { label: 'Ouvrir les parametres', keys: ['Ctrl', ','] },
  openSources: { label: 'Ouvrir Sources web', keys: ['Ctrl', 'Shift', 'S'] },
  toggleSidebar: { label: 'Replier la barre laterale', keys: ['Ctrl', 'B'] },
  panicLock: { label: 'Verrou panique', keys: ['Ctrl', 'Shift', 'L'] },
  nextTab: { label: 'Onglet suivant', keys: ['Ctrl', 'Tab'] },
  prevTab: { label: 'Onglet precedent', keys: ['Ctrl', 'Shift', 'Tab'] }
};

export const DEFAULT_KEYBOARD_SHORTCUTS = Object.fromEntries(
  Object.entries(DEFAULT_SHORTCUTS).map(([id, shortcut]) => [id, shortcut.keys.join('+')])
);

function normalizeShortcutToken(token = '') {
  const value = String(token || '').trim();
  if (!value) return '';
  const lower = value.toLowerCase();
  if (['control', 'ctrl', 'meta', 'cmd', 'command'].includes(lower)) return 'Ctrl';
  if (['shift'].includes(lower)) return 'Shift';
  if (['alt', 'option'].includes(lower)) return 'Alt';
  if (['esc', 'escape'].includes(lower)) return 'Escape';
  if (['arrowleft', 'left'].includes(lower)) return 'ArrowLeft';
  if (['arrowright', 'right'].includes(lower)) return 'ArrowRight';
  if (['arrowup', 'up'].includes(lower)) return 'ArrowUp';
  if (['arrowdown', 'down'].includes(lower)) return 'ArrowDown';
  if (lower === 'browserback') return 'BrowserBack';
  if (lower === 'tab') return 'Tab';
  if (lower === 'space' || lower === 'spacebar') return 'Space';
  if (lower === 'comma') return ',';
  if (lower === 'plus') return '+';
  if (lower === 'minus') return '-';
  if (value.length === 1) return value.toUpperCase();
  return value;
}

export function splitShortcut(shortcut = '') {
  if (shortcut === '+') return ['+'];
  const value = typeof shortcut === 'string' ? shortcut : '';
  const tokens = Array.isArray(shortcut) ? shortcut : value.endsWith('++')
    ? [...value.slice(0, -2).split('+'), '+']
    : value.split('+');
  return tokens
    .map((token) => normalizeShortcutToken(token))
    .filter(Boolean);
}

export function getEventShortcutTokens(event) {
  const tokens = [];
  if (event.ctrlKey || event.metaKey) tokens.push('Ctrl');
  if (event.shiftKey) tokens.push('Shift');
  if (event.altKey) tokens.push('Alt');

  let key = event.key === ' ' ? 'Space' : event.key || event.code || '';
  if (key === '=' && event.shiftKey) key = '+';
  const normalizedKey = normalizeShortcutToken(key);
  if (normalizedKey && !['Ctrl', 'Shift', 'Alt'].includes(normalizedKey)) {
    tokens.push(normalizedKey);
  }
  return tokens;
}

export function eventMatchesShortcut(event, shortcut = '') {
  const expected = splitShortcut(shortcut);
  if (expected.length === 0) return false;
  const actual = getEventShortcutTokens(event);
  if (expected.length !== actual.length) return false;
  return expected.every((token, index) => token === actual[index]);
}

export function formatShortcutLabel(shortcut = '') {
  return splitShortcut(shortcut).join('+');
}
