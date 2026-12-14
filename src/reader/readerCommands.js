import { DEFAULT_KEYBOARD_SHORTCUTS, eventMatchesShortcut } from '../utils/shortcuts.js';

const GLOBAL_SHORTCUTS = ['closeTab', 'newTab', 'nextTab', 'prevTab', 'openCommandPalette',
  'toggleReadingQueue', 'panicLock', 'openSettings', 'openSources', 'toggleSidebar', 'goBack'];
const READER_SHORTCUTS = {
  prevChapter: 'previous-chapter',
  nextChapter: 'next-chapter',
  toggleUI: 'toggle-chrome',
  exitReader: 'exit-reader',
  toggleFullscreen: 'toggle-fullscreen',
  toggleAutoPlayback: 'toggle-playback',
  zoomIn: 'zoom-in',
  zoomOut: 'zoom-out',
  zoomReset: 'zoom-reset'
};

export function isEditableTarget(target) {
  return Boolean(target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName));
}

function isPlain(event, key) {
  return event.key === key && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
}

function isHorizontal(event) {
  return event.key === 'ArrowLeft' || event.key === 'ArrowRight';
}

function navigate(mode, direction, { horizontal = false, amount = 'page' } = {}) {
  if (mode === 'webtoon') return { type: 'scroll-webtoon', direction, amount };
  const rtl = mode === 'manga-jp' || mode === 'double-rtl';
  return { type: (horizontal && rtl ? -direction : direction) > 0 ? 'next-page' : 'previous-page' };
}

export function resolveReaderCommand(event, { shortcuts = {}, mode } = {}) {
  if (!event || event.isComposing || isEditableTarget(event.target)) return null;
  const matches = id => eventMatchesShortcut(event, shortcuts[id] || DEFAULT_KEYBOARD_SHORTCUTS[id]);
  if (GLOBAL_SHORTCUTS.some(matches) || ((event.ctrlKey || event.metaKey) && !event.altKey && /^[1-9]$/.test(event.key))) {
    return { type: 'global' };
  }
  for (const [shortcut, type] of Object.entries(READER_SHORTCUTS)) {
    if (matches(shortcut)) return { type };
  }
  if (isPlain(event, '=')
    || ((!shortcuts.zoomIn || shortcuts.zoomIn === '+') && event.key === '+' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey)) {
    return { type: 'zoom-in' };
  }
  if (matches('prevPage')) return navigate(mode, -1, { horizontal: isHorizontal(event) });
  if (matches('nextPage')) return navigate(mode, 1, { horizontal: isHorizontal(event) });
  if (isPlain(event, 'ArrowUp')) return navigate(mode, -1, { amount: 'small' });
  if (isPlain(event, 'ArrowDown')) return navigate(mode, 1, { amount: 'small' });
  if (isPlain(event, 'PageUp')) return navigate(mode, -1);
  if (isPlain(event, 'PageDown') || (isPlain(event, ' ') && !event.target?.closest?.('button, a[href], [role="button"]'))) {
    return navigate(mode, 1);
  }
  return null;
}

const BUTTONS = [9, 14, 15, 12, 13, 4, 5];

export function readGamepadCommand(pads, previous, mode) {
  const heldByPad = new Map();
  let pressed;
  for (const pad of pads) {
    if (!pad?.connected || pad.mapping !== 'standard') continue;
    const identity = `${pad.index}:${pad.id}`;
    const held = BUTTONS.filter(index => pad.buttons[index]?.pressed);
    heldByPad.set(identity, new Set(held));
    const before = previous.get(identity);
    // Discard the first sample, including the press that exposed the pad to Chromium.
    if (before && pressed == null) pressed = held.find(index => !before.has(index));
  }
  let command = null;
  if (pressed === 9) command = { type: 'toggle-playback' };
  if (pressed === 14 || pressed === 15) command = navigate(mode, pressed === 14 ? -1 : 1, { horizontal: true });
  if (pressed === 12 || pressed === 13) command = navigate(mode, pressed === 12 ? -1 : 1, { amount: 'small' });
  if (pressed === 4 || pressed === 5) command = navigate(mode, pressed === 4 ? -1 : 1);
  return { command, heldByPad };
}
