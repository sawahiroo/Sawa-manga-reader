import { describe, expect, it } from 'vitest';
import { readGamepadCommand, resolveReaderCommand } from '../src/reader/readerCommands.js';
import { getPlaybackSpeed } from '../src/reader/readerPlayback.js';

const shortcuts = {
  nextPage: 'ArrowRight',
  prevPage: 'ArrowLeft',
  nextChapter: 'Ctrl+ArrowRight',
  prevChapter: 'Ctrl+ArrowLeft',
  toggleFullscreen: 'F',
  toggleUI: 'H',
  zoomIn: '+',
  zoomOut: '-',
  zoomReset: '0',
  exitReader: 'Escape',
  closeTab: 'Ctrl+W',
  newTab: 'Ctrl+T',
  nextTab: 'Ctrl+Tab',
  prevTab: 'Ctrl+Shift+Tab'
};

function keyEvent(key, patch = {}) {
  return { key, target: null, ...patch };
}

describe('shared reader command resolver', () => {
  it('leaves global tab shortcuts to the application listener', () => {
    expect(resolveReaderCommand(keyEvent('w', { ctrlKey: true }), { shortcuts, mode: 'single' })).toEqual({ type: 'global' });
    expect(resolveReaderCommand(keyEvent('Tab', { ctrlKey: true }), { shortcuts, mode: 'single' })).toEqual({ type: 'global' });
    expect(resolveReaderCommand(keyEvent('9', { ctrlKey: true }), { shortcuts, mode: 'single' })).toEqual({ type: 'global' });
  });

  it('maps vertical keys to page navigation in paginated modes', () => {
    expect(resolveReaderCommand(keyEvent('ArrowUp'), { shortcuts, mode: 'single' })).toEqual({ type: 'previous-page' });
    expect(resolveReaderCommand(keyEvent('PageUp'), { shortcuts, mode: 'double-ltr' })).toEqual({ type: 'previous-page' });
    expect(resolveReaderCommand(keyEvent('ArrowDown'), { shortcuts, mode: 'single' })).toEqual({ type: 'next-page' });
    expect(resolveReaderCommand(keyEvent('PageDown'), { shortcuts, mode: 'double-rtl' })).toEqual({ type: 'next-page' });
    expect(resolveReaderCommand(keyEvent(' '), { shortcuts, mode: 'single' })).toEqual({ type: 'next-page' });
  });

  it('maps vertical keys to viewport scrolling in Webtoon mode', () => {
    expect(resolveReaderCommand(keyEvent('ArrowUp'), { shortcuts, mode: 'webtoon' })).toEqual({ type: 'scroll-webtoon', direction: -1, amount: 'small' });
    expect(resolveReaderCommand(keyEvent('ArrowDown'), { shortcuts, mode: 'webtoon' })).toEqual({ type: 'scroll-webtoon', direction: 1, amount: 'small' });
    expect(resolveReaderCommand(keyEvent('PageUp'), { shortcuts, mode: 'webtoon' })).toEqual({ type: 'scroll-webtoon', direction: -1, amount: 'page' });
    expect(resolveReaderCommand(keyEvent('PageDown'), { shortcuts, mode: 'webtoon' })).toEqual({ type: 'scroll-webtoon', direction: 1, amount: 'page' });
  });

  it('keeps chapter, chrome and zoom commands configurable', () => {
    expect(resolveReaderCommand(keyEvent('ArrowRight', { ctrlKey: true }), { shortcuts, mode: 'webtoon' })).toEqual({ type: 'next-chapter' });
    expect(resolveReaderCommand(keyEvent('ArrowLeft', { ctrlKey: true }), { shortcuts, mode: 'single' })).toEqual({ type: 'previous-chapter' });
    expect(resolveReaderCommand(keyEvent('h'), { shortcuts, mode: 'single' })).toEqual({ type: 'toggle-chrome' });
    expect(resolveReaderCommand(keyEvent('+'), { shortcuts, mode: 'single' })).toEqual({ type: 'zoom-in' });
  });

  it('accepts key combinations persisted by the settings panel', () => {
    expect(resolveReaderCommand(keyEvent('ArrowRight', { ctrlKey: true }), {
      shortcuts: { nextChapter: ['Ctrl', 'ArrowRight'] },
      mode: 'single'
    })).toEqual({ type: 'next-chapter' });
  });

  it('ignores reader navigation from editable controls', () => {
    const target = { tagName: 'INPUT', isContentEditable: false };
    expect(resolveReaderCommand(keyEvent('ArrowDown', { target }), { shortcuts, mode: 'single' })).toBeNull();
  });

  it('resolves a custom playback shortcut and reverses only horizontal RTL navigation', () => {
    expect(resolveReaderCommand(keyEvent('j'), { shortcuts: { toggleAutoPlayback: 'J' } })).toEqual({ type: 'toggle-playback' });
    expect(resolveReaderCommand(keyEvent('ArrowLeft'), { mode: 'manga-jp' })).toEqual({ type: 'next-page' });
    expect(resolveReaderCommand(keyEvent('PageDown'), { mode: 'double-rtl' })).toEqual({ type: 'next-page' });
    expect(resolveReaderCommand(keyEvent(' ', { target: { closest: () => ({}) } }), { mode: 'single' })).toBeNull();
  });

  it('filters non-standard pads and only issues a command on a new button press', () => {
    const pad = (buttons, mapping = 'standard') => ({
      id: 'Xbox', index: 0, connected: true, mapping,
      buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: buttons.includes(index) }))
    });
    let result = readGamepadCommand([null, pad([15])], new Map(), 'single');
    expect(result.command).toBeNull();
    result = readGamepadCommand([pad([15])], result.heldByPad, 'single');
    expect(result.command).toBeNull();
    result = readGamepadCommand([pad([])], result.heldByPad, 'single');
    result = readGamepadCommand([pad([15])], result.heldByPad, 'manga-jp');
    expect(result.command).toEqual({ type: 'previous-page' });
    result = readGamepadCommand([pad([13])], result.heldByPad, 'webtoon');
    expect(result.command).toEqual({ type: 'scroll-webtoon', direction: 1, amount: 'small' });
    result = readGamepadCommand([pad([9])], result.heldByPad, 'webtoon');
    expect(result.command).toEqual({ type: 'toggle-playback' });
    expect(readGamepadCommand([pad([], '')], result.heldByPad, 'single').heldByPad.size).toBe(0);
  });

  it('keeps elapsed time and scroll speed separate and applies safe bounds', () => {
    expect(getPlaybackSpeed('single')).toMatchObject({ key: 'readerAutoTurnSeconds', value: 5, unit: 's/page' });
    expect(getPlaybackSpeed('webtoon', { readerAutoTurnSeconds: 1 })).toMatchObject({ value: 120, unit: 'px/s' });
    expect(getPlaybackSpeed('double-ltr', { readerAutoTurnSeconds: -10 }).value).toBe(1);
    expect(getPlaybackSpeed('webtoon', { readerAutoScrollSpeed: 12345 }).value).toBe(900);
  });
});
