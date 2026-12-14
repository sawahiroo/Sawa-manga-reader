export const READER_PAUSE_EVENT = 'sawa:pause-reader';

export function pauseReaderForNavigation() {
  window.dispatchEvent(new Event(READER_PAUSE_EVENT));
}

const TURN_SECONDS = [1, 2, 3, 5, 8, 12, 20, 30, 45, 60];
const SCROLL_PIXELS = [30, 60, 120, 180, 240, 360, 600, 900];

export function getPlaybackSpeed(mode, settings = {}) {
  const webtoon = mode === 'webtoon';
  const key = webtoon ? 'readerAutoScrollSpeed' : 'readerAutoTurnSeconds';
  const options = webtoon ? SCROLL_PIXELS : TURN_SECONDS;
  const fallback = webtoon ? 120 : 5;
  const requested = Number(settings[key]) || fallback;
  const value = Math.min(options.at(-1), Math.max(options[0], Math.round(requested)));
  return { key, options, value, unit: webtoon ? 'px/s' : 's/page' };
}
