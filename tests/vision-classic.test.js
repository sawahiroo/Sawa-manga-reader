import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const { detectPanels, enhancePage, MAX_INPUT_BYTES, normalizeEnhancementOptions } = require('../electron/services/visionClassic.cjs');

function raster(width, height, body, background = 'white') {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="${background}"/>${body}</svg>`)).png().toBuffer();
}

function frame(x, y, width, height, stroke = 'black', fill = 'white') {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" stroke="${stroke}" stroke-width="5"/>
    <path d="M${x + 12} ${y + 22} h${width - 24} l-${width / 5} ${height - 46}" fill="none" stroke="${stroke}" stroke-width="4"/>`;
}

function sha(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function positions(panels) {
  return panels.map(({ x, y }) => [Math.round(x), Math.round(y)]);
}

describe('classical Vision panel detection', () => {
  it('orders rows and columns per reading direction and detects a spanning panel', async () => {
    const mixed = await raster(400, 600, frame(19, 20, 171, 556) + frame(209, 20, 172, 260) + frame(209, 309, 172, 267));
    const ltr = await detectPanels(mixed, { direction: 'ltr' });
    const rtl = await detectPanels(mixed, { direction: 'rtl' });
    expect(ltr).toMatchObject({ method: 'gutters', width: 400, height: 600 });
    expect(ltr.confidence).toBeGreaterThan(0.75);
    expect(positions(ltr.panels)).toEqual([[4, 3], [52, 3], [52, 51]]);
    expect(positions(rtl.panels)).toEqual([[52, 3], [52, 51], [4, 3]]);
    expect(ltr.panels[0].height).toBeGreaterThan(90);

    const grid = await raster(400, 600, frame(18, 19, 172, 251) + frame(210, 19, 172, 251)
      + frame(18, 320, 172, 251) + frame(210, 320, 172, 251));
    const gridRtl = await detectPanels(grid, { direction: 'rtl' });
    expect(positions(gridRtl.panels)).toEqual([[52, 3], [4, 3], [52, 53], [4, 53]]);
    expect(await detectPanels(grid, { direction: 'rtl' })).toEqual(gridRtl);
  });

  it('recognizes dark gutters and non-rectangular frames', async () => {
    const dark = await raster(400, 600,
      frame(18, 22, 363, 256, 'white', '#aaa') + frame(18, 313, 363, 257, 'white', '#999'), 'black');
    expect((await detectPanels(dark)).panels).toHaveLength(2);

    const unusual = await raster(420, 400, `<path d="M22 22 H395 L24 374 Z M49 374 L396 44 V374 Z"
      fill="none" stroke="black" stroke-width="5"/>`);
    const result = await detectPanels(unusual);
    expect(result.panels).toHaveLength(2);
    expect(result.method).toBe('components');
    expect(result.confidence).toBeLessThan(0.75);
  });

  it('returns a manual fallback for weak, blank and full-bleed pages', async () => {
    // Keep the weak marks independent of system font discovery on the test runner.
    const weak = await raster(400, 600, '<path d="M80 200h18m5 0h8m5 0h14m-45 8h12m5 0h22" stroke="#ebebeb" stroke-width="2"/>');
    const blank = await raster(400, 600, '');
    const splash = await raster(400, 600, '<circle cx="200" cy="300" r="250" fill="black"/>');
    for (const page of [weak, blank, splash]) {
      expect(await detectPanels(page)).toMatchObject({ method: 'fallback', confidence: 0, panels: [] });
    }
  });
});

describe('classical Vision restoration', () => {
  it('keeps distinct colours on an illustrated page with an inset panel and lettering', async () => {
    const page = await raster(480, 720,
      frame(24, 24, 432, 286, '#283747', '#5082bd')
      + frame(283, 125, 144, 151, '#283747', '#e7aa65')
      + frame(24, 340, 432, 346, '#283747', '#73ad8a')
      + '<path d="M70 595h14v8H70zm18 0h8v8h-8zm12 0h18v8h-18zm22 0h10v8h-10z" fill="#253f36"/>');
    const sourceHash = sha(page);
    const { images } = await enhancePage(page, { exposure: 8, contrast: 12, denoise: 18 });
    expect(images).toHaveLength(1);
    const variant = images[0];
    expect(await sharp(variant.bytes).metadata()).toMatchObject({ format: 'png', width: 480, height: 720, channels: 3 });
    const pixel = (left, top) => sharp(variant.bytes).extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
    const [blue, amber, green] = await Promise.all([pixel(100, 150), pixel(380, 185), pixel(240, 475)]);
    expect(blue[2]).toBeGreaterThan(blue[0] + 35);
    expect(amber[0]).toBeGreaterThan(amber[2] + 50);
    expect(green[1]).toBeGreaterThan(green[0] + 25);
    expect(sha(page)).toBe(sourceHash);
  });

  it('creates a PNG variant after exposure, crop, contrast and upscale while preserving the original', async () => {
    const page = await raster(400, 600, frame(55, 60, 287, 475, '#282828', '#9d8680'));
    const originalHash = sha(page);
    const result = await enhancePage(page, { exposure: 12, contrast: 19, cropMargins: true, upscale: 1.5 });
    expect(result.images).toHaveLength(1);
    const [image] = result.images;
    expect(image.width).toBeGreaterThan(430);
    expect(image.width).toBeLessThan(500);
    expect(image.height).toBeGreaterThan(700);
    expect(image.height).toBeLessThan(770);
    expect(await sharp(image.bytes).metadata()).toMatchObject({ format: 'png', width: image.width, height: image.height });
    const expectedPixel = 1.19 * 157 + 128 * (1 - 1.19) + 12 * 1.28;
    const pixel = await sharp(image.bytes).extract({ left: Math.floor(image.width / 2), top: Math.floor(image.height / 2), width: 1, height: 1 }).raw().toBuffer();
    expect(pixel[0]).toBeCloseTo(expectedPixel, -1);
    expect(sha(page)).toBe(originalHash);
    expect(result.applied).toMatchObject({ cropMargins: true, upscale: 1.5 });
    expect(normalizeEnhancementOptions({ preset: 'manga-scan', contrast: 0, cropMargins: false }))
      .toMatchObject({ contrast: 0, cropMargins: false, deskew: true, denoise: 24 });
  });

  it('creates a grayscale line-art variant with stronger lines', async () => {
    const page = await raster(200, 200, frame(10, 10, 180, 180, '#404040', '#d2ad98'));
    const result = await enhancePage(page, { preset: 'line-art' });
    const [image] = result.images;
    expect(await sharp(image.bytes).metadata()).toMatchObject({ format: 'png', space: 'b-w', channels: 1 });
    const stroke = await sharp(image.bytes).extract({ left: 10, top: 100, width: 1, height: 1 }).raw().toBuffer();
    expect(stroke[0]).toBeLessThan(64);
  });

  it('corrects confident skew and splits a spread only around a supported centre seam', async () => {
    const flat = await raster(800, 500, frame(27, 21, 343, 451) + frame(429, 21, 344, 451));
    const rotated = await sharp(flat).rotate(2.5, { background: 'white' }).png().toBuffer();
    const result = await enhancePage(rotated, { deskew: true, splitDoublePage: true, direction: 'rtl' });
    expect(result.applied.deskewAngle).toBeCloseTo(-2.5, 0);
    expect(result.applied.splitDoublePage).toBe(true);
    expect(result.images.map((image) => image.part)).toEqual(['right', 'left']);
    expect(result.images.map((image) => image.width)).toEqual([expect.any(Number), expect.any(Number)]);
    expect(Math.abs(result.images[0].width - result.images[1].width)).toBeLessThan(5);

    const splash = await raster(800, 500, '<rect x="8" y="8" width="784" height="484" fill="#888"/>');
    const uncertain = await enhancePage(splash, { deskew: true, splitDoublePage: true });
    expect(uncertain.images).toHaveLength(1);
    expect(uncertain.applied).toMatchObject({ deskewAngle: 0, splitDoublePage: false });
  });

  it('removes isolated noise and corroborated block seams while keeping connected ink', async () => {
    const width = 128;
    const height = 96;
    const original = Buffer.alloc(width * height * 3);
    const paint = (x, y, value) => original.fill(value, (y * width + x) * 3, (y * width + x) * 3 + 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) paint(x, y, (Math.floor(x / 8) % 2) === 0 ? 216 : 228);
    }
    paint(18, 21, 180);
    for (let y = 12; y <= 75; y++) paint(37, y, 35);
    const page = await sharp(original, { raw: { width, height, channels: 3 } }).png().toBuffer();
    const restored = await enhancePage(page, { denoise: 90, deblock: 100 });
    const actual = await sharp(restored.images[0].bytes).raw().toBuffer();
    const pixel = (x, y) => actual[(y * width + x) * 3];
    expect(restored.applied.denoisedPixels).toBeGreaterThan(0);
    expect(restored.applied.deblockedPixels).toBeGreaterThan(0);
    expect(pixel(18, 21)).toBeGreaterThan(208);
    expect(pixel(8, 24) - pixel(7, 24)).toBeLessThan(6);
    expect(pixel(37, 32)).toBe(35);
  });

  it('respects orientated dimensions, rejects non-raster inputs, and bounds input and output', async () => {
    const page = await raster(400, 600, frame(18, 40, 363, 530));
    const rotated = await sharp(page).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    expect(await detectPanels(rotated)).toMatchObject({ width: 600, height: 400 });
    expect((await enhancePage(rotated)).images[0]).toMatchObject({ width: 600, height: 400 });
    await expect(detectPanels(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))
      .rejects.toMatchObject({ code: 'VISION_UNSUPPORTED_IMAGE' });
    await expect(detectPanels(Buffer.alloc(MAX_INPUT_BYTES + 1)))
      .rejects.toMatchObject({ code: 'VISION_IMAGE_LIMIT' });
    const tooWide = await sharp({ create: { width: 16_390, height: 2, channels: 3, background: 'white' } }).png().toBuffer();
    await expect(detectPanels(tooWide)).rejects.toMatchObject({ code: 'VISION_IMAGE_LIMIT' });
    const oversizedVariant = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: 'white' } }).png().toBuffer();
    await expect(enhancePage(oversizedVariant, { upscale: 2 })).rejects.toMatchObject({ code: 'VISION_IMAGE_LIMIT' });
  });
});
