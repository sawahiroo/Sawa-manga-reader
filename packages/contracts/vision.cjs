const VISION_MAX_PAGES = 10_000;
const VISION_MAX_INPUT_BYTES = 32 * 1024 * 1024;
const VISION_MAX_PREVIEW_BYTES = 16 * 1024 * 1024;
const VISION_MAX_PANELS = 64;
const VISION_PRESETS = Object.freeze(['manga-scan', 'vintage-comics', 'webtoon-clean', 'line-art', 'custom']);

const isPageIndex = value => Number.isSafeInteger(value) && value >= 0 && value < VISION_MAX_PAGES;
const isVisionId = value => typeof value === 'string' && /^[a-z0-9_-]{1,200}$/i.test(value);

function option(value, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined;
}

function visionOptions(input = {}) {
  const options = { direction: input.direction === 'rtl' ? 'rtl' : 'ltr' };
  if (VISION_PRESETS.includes(input.preset)) options.preset = input.preset;
  for (const key of ['cropMargins', 'deskew', 'splitDoublePage', 'preserveLines', 'useModel']) {
    if (typeof input[key] === 'boolean') options[key] = input[key];
  }
  for (const key of ['denoise', 'deblock', 'exposure', 'contrast']) {
    const level = key === 'contrast' || key === 'exposure';
    const value = option(input[key], level ? -50 : 0, level ? 50 : 100);
    if (value !== undefined) options[key] = value;
  }
  if ([1, 1.5, 2].includes(input.upscale)) options.upscale = input.upscale;
  return options;
}

function parsePanels(panels) {
  if (!Array.isArray(panels) || panels.length > VISION_MAX_PANELS) return null;
  const ids = new Set();
  const cleaned = [];
  for (const panel of panels) {
    if (!isVisionId(panel?.id) || ids.has(panel.id)) return null;
    const { x, y, width, height } = panel;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width < 1 || height < 1
      || x + width > 100.01 || y + height > 100.01) return null;
    ids.add(panel.id);
    cleaned.push({
      id: panel.id,
      label: typeof panel.label === 'string' ? panel.label.replace(/[\u0000-\u001f]/g, '').slice(0, 100) : '',
      x, y, width, height
    });
  }
  return cleaned;
}

module.exports = {
  VISION_MAX_PAGES, VISION_MAX_INPUT_BYTES, VISION_MAX_PREVIEW_BYTES, VISION_MAX_PANELS, VISION_PRESETS,
  isPageIndex, isVisionId, parsePanels, visionOptions
};
