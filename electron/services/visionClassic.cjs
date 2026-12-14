const sharp = require('sharp');

const MAX_INPUT_BYTES = 32 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 48 * 1024 * 1024;
const MAX_PIXELS = 32_000_000;
const MAX_DIMENSION = 16_384;
const ANALYSIS_SIDE = 720;
const MAX_PANELS = 24;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'tiff', 'gif', 'heif']);
const DECODE_OPTIONS = { failOn: 'error', limitInputPixels: MAX_PIXELS };

const PRESETS = Object.freeze({
  custom: {},
  'manga-scan': { contrast: 12, denoise: 24, deblock: 20, cropMargins: true, deskew: true },
  'vintage-comics': { contrast: 18, exposure: 4, denoise: 12, deblock: 25, cropMargins: true },
  'webtoon-clean': { contrast: 8, denoise: 34, deblock: 16 },
  'line-art': { contrast: 18, denoise: 14 }
});

function visionError(code, message) {
  return Object.assign(new Error(message), { code });
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isRaster(bytes) {
  const first = bytes.readUInt32BE(0);
  return (first >>> 16) === 0xffd8 || first === 0x89504e47 || first === 0x47494638
    || first === 0x49492a00 || first === 0x4d4d002a
    || (first === 0x52494646 && bytes.toString('ascii', 8, 12) === 'WEBP')
    || (bytes.toString('ascii', 4, 8) === 'ftyp'
      && /^(avif|avis|heic|heix|heim|heis|mif1|msf1)$/.test(bytes.toString('ascii', 8, 12)));
}

function checkSize(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS) {
    throw visionError('VISION_IMAGE_LIMIT', 'Image dimensions exceed the Vision processing limit');
  }
}

async function openPage(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) {
    throw visionError('VISION_INVALID_IMAGE', 'A raster page buffer is required');
  }
  if (bytes.length > MAX_INPUT_BYTES) {
    throw visionError('VISION_IMAGE_LIMIT', 'Image bytes exceed the Vision processing limit');
  }
  if (!isRaster(bytes)) {
    throw visionError('VISION_UNSUPPORTED_IMAGE', 'Vision requires a supported raster page');
  }
  const source = sharp(bytes, DECODE_OPTIONS);
  const metadata = await source.metadata();
  if (!FORMATS.has(metadata.format) || metadata.pages > 1) {
    throw visionError('VISION_UNSUPPORTED_IMAGE', 'Vision requires a single-frame raster page');
  }
  const { width, height } = metadata.autoOrient || metadata;
  checkSize(width, height);
  return { source: source.autoOrient(), width, height };
}

async function analyse(source) {
  const { data: pixels, info: { width, height } } = await source.clone()
    .resize({ width: ANALYSIS_SIDE, height: ANALYSIS_SIDE, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: 'white' }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const histogram = new Uint32Array(256);
  const perimeter = Math.min(7, Math.max(1, Math.round(Math.min(width, height) * 0.02)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < perimeter || y < perimeter || x >= width - perimeter || y >= height - perimeter) {
        histogram[pixels[y * width + x]]++;
      }
    }
  }
  let background = 255;
  let best = 0;
  for (let value = 0; value < 256; value++) {
    let support = 0;
    for (let near = Math.max(0, value - 5); near <= Math.min(255, value + 5); near++) support += histogram[near];
    if (support > best || (support === best && histogram[value] > histogram[background])) {
      best = support;
      background = value;
    }
  }
  const mask = new Uint8Array(width * height);
  const summed = new Uint32Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const position = y * width + x;
      mask[position] = Math.abs(pixels[position] - background) >= 30 ? 1 : 0;
      row += mask[position];
      summed[(y + 1) * stride + x + 1] = summed[y * stride + x + 1] + row;
    }
  }
  return { width, height, background, mask, summed };
}

function ink(analysis, { x0, y0, x1, y1 }) {
  const { summed, width } = analysis;
  const stride = width + 1;
  return summed[y1 * stride + x1] - summed[y0 * stride + x1]
    - summed[y1 * stride + x0] + summed[y0 * stride + x0];
}

function contentBounds(analysis, area, minimum = 1) {
  let { x0, y0, x1, y1 } = area;
  while (y0 < y1 && ink(analysis, { x0, x1, y0, y1: y0 + 1 }) < minimum) y0++;
  while (y1 > y0 && ink(analysis, { x0, x1, y0: y1 - 1, y1 }) < minimum) y1--;
  while (x0 < x1 && ink(analysis, { x0, x1: x0 + 1, y0, y1 }) < minimum) x0++;
  while (x1 > x0 && ink(analysis, { x0: x1 - 1, x1, y0, y1 }) < minimum) x1--;
  return { x0, y0, x1, y1 };
}

function imageBounds({ width, height }) {
  return { x0: 0, y0: 0, x1: width, y1: height };
}

function boxArea({ x0, y0, x1, y1 }) {
  return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
}

function gutterCandidates(analysis, box, axis, centerOnly = false) {
  const crossAxis = axis === 'x' ? 'y' : 'x';
  const start = `${axis}0`;
  const end = `${axis}1`;
  const length = box[end] - box[start];
  const crossLength = box[`${crossAxis}1`] - box[`${crossAxis}0`];
  const minSide = Math.ceil(length * (centerOnly ? 0.36 : 0.12));
  const minGap = Math.max(2, Math.ceil(length * (centerOnly ? 0.009 : 0.008)));
  const maxInk = Math.floor(crossLength * 0.016);
  const endAt = box[end] - minSide;
  const candidates = [];
  let gapStart = -1;
  for (let position = box[start] + minSide; position <= endAt; position++) {
    const empty = position < endAt && ink(analysis, { ...box, [start]: position, [end]: position + 1 }) <= maxInk;
    if (empty && gapStart < 0) gapStart = position;
    if (empty || gapStart < 0) continue;
    const gap = position - gapStart;
    if (gap >= minGap && gap <= length * 0.26) {
      const before = contentBounds(analysis, { ...box, [end]: gapStart }, 2);
      const after = contentBounds(analysis, { ...box, [start]: position }, 2);
      const area = boxArea(box);
      const substantial = [before, after].every((part) => boxArea(part) >= area * 0.055
        && ink(analysis, part) >= Math.max(35, boxArea(part) * 0.024));
      if (substantial) {
        const continuity = 1 - ink(analysis, { ...box, [start]: gapStart, [end]: position }) / (gap * crossLength);
        const balance = 1 - Math.abs((gapStart + position) / 2 - (box[start] + box[end]) / 2) / length;
        const score = Math.min(gap / length, 0.08) * 2 + continuity * 0.58 + balance * 0.18;
        candidates.push({ before, after, middle: Math.round((gapStart + position) / 2), score });
      }
    }
    gapStart = -1;
  }
  return candidates;
}

function splitByGutters(analysis, bounds, direction) {
  const result = [];
  const scores = [];
  const pending = [{ box: bounds, depth: 0 }];
  while (pending.length) {
    const { box, depth } = pending.pop();
    const rows = gutterCandidates(analysis, box, 'y').sort((a, b) => b.score - a.score);
    const columns = gutterCandidates(analysis, box, 'x').sort((a, b) => b.score - a.score);
    const useColumns = columns.length && (!rows.length || columns[0].score >= rows[0].score + 0.075);
    const split = useColumns ? columns[0] : rows[0];
    if (!split || depth >= 6 || result.length + pending.length + 2 > MAX_PANELS) {
      result.push(box);
      continue;
    }
    scores.push(split.score);
    const reverse = useColumns && direction === 'rtl';
    pending.push({ box: reverse ? split.before : split.after, depth: depth + 1 });
    pending.push({ box: reverse ? split.after : split.before, depth: depth + 1 });
  }
  return { boxes: result, confidence: scores.length ? Math.min(...scores) : 0 };
}

function splitByComponents(analysis, direction) {
  const { width, height, mask } = analysis;
  const visited = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  const boxes = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || visited[start]) continue;
    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    let tail = 1;
    queue[0] = start;
    visited[start] = 1;
    for (let head = 0; head < tail; head++) {
      const position = queue[head];
      const x = position % width;
      const y = Math.floor(position / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const next = ny * width + nx;
          if (mask[next] && !visited[next]) {
            visited[next] = 1;
            queue[tail++] = next;
          }
        }
      }
    }
    const box = { x0: left, y0: top, x1: right + 1, y1: bottom + 1 };
    if (right - left >= width * 0.12 && bottom - top >= height * 0.08
      && boxArea(box) >= width * height * 0.04 && tail >= Math.max(45, boxArea(box) * 0.024)) {
      boxes.push(box);
      if (boxes.length > MAX_PANELS * 2) return [];
    }
  }
  const outer = boxes.filter((box) => !boxes.some((other) => boxArea(other) > boxArea(box) * 2.3
    && box.x0 >= other.x0 && box.y0 >= other.y0 && box.x1 <= other.x1 && box.y1 <= other.y1));
  if (outer.length < 2 || outer.length > MAX_PANELS
    || outer.reduce((area, box) => area + boxArea(box), 0) < width * height * 0.25) return [];
  const rows = [];
  for (const box of outer.sort((a, b) => a.y0 - b.y0)) {
    const row = rows.at(-1);
    if (row && box.y0 - row[0].y0 <= height * 0.06) row.push(box);
    else rows.push([box]);
  }
  return rows.flatMap((row) => row.sort((a, b) => direction === 'rtl' ? b.x0 - a.x0 : a.x0 - b.x0));
}

function toPanels(boxes, { width, height }, confidence) {
  const round = (value) => Number(value.toFixed(2));
  return boxes.map((box, index) => {
    const x = round(box.x0 / width * 100);
    const y = round(box.y0 / height * 100);
    return { id: `page-panel-${box.x0}-${box.y0}-${box.x1}-${box.y1}`, label: `Case ${index + 1}`, x, y,
      width: round(round(box.x1 / width * 100) - x), height: round(round(box.y1 / height * 100) - y), confidence };
  });
}

async function detectPanels(bytes, options = {}) {
  const { source, width, height } = await openPage(bytes);
  const analysis = await analyse(source);
  const direction = options?.direction === 'rtl' ? 'rtl' : 'ltr';
  const bounds = contentBounds(analysis, imageBounds(analysis), 2);
  const fallback = { panels: [], confidence: 0, method: 'fallback', width, height };
  if (boxArea(bounds) < analysis.width * analysis.height * 0.08) return fallback;
  const { boxes, confidence } = splitByGutters(analysis, bounds, direction);
  if (boxes.length > 1) {
    const rounded = Number(confidence.toFixed(2));
    return { panels: toPanels(boxes, analysis, rounded), confidence: rounded, method: 'gutters', width, height };
  }
  const components = splitByComponents(analysis, direction);
  if (components.length > 1) {
    return { panels: toPanels(components, analysis, 0.64), confidence: 0.64, method: 'components', width, height };
  }
  return fallback;
}

function normalizeEnhancementOptions(input = {}) {
  const preset = typeof input?.preset === 'string' && Object.hasOwn(PRESETS, input.preset) ? input.preset : 'custom';
  const defaults = PRESETS[preset];
  const numeric = (key, min, max) => Number.isFinite(input?.[key])
    ? clamp(input[key], min, max) : defaults[key] ?? 0;
  const enabled = (key) => typeof input?.[key] === 'boolean' ? input[key] : defaults[key] === true;
  return {
    preset, exposure: numeric('exposure', -50, 50), contrast: numeric('contrast', -50, 50),
    cropMargins: enabled('cropMargins'), deskew: enabled('deskew'), denoise: numeric('denoise', 0, 100),
    deblock: numeric('deblock', 0, 100), splitDoublePage: enabled('splitDoublePage'),
    preserveLines: input?.preserveLines !== false,
    upscale: [1.5, 2].includes(input?.upscale) ? input.upscale : 1,
    direction: input?.direction === 'rtl' ? 'rtl' : 'ltr'
  };
}

function estimateDeskew({ width, height, mask }) {
  const horizontal = [];
  const vertical = [];
  const interval = Math.max(1, Math.floor(Math.hypot(width, height) / 270));
  for (let y = 1; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const position = y * width + x;
      if (x % interval === 0 && mask[position] !== mask[position - width]) horizontal.push([x, y]);
      if (y % interval === 0 && mask[position] !== mask[position - 1]) vertical.push([x, y]);
    }
  }
  if (horizontal.length + vertical.length < 60) return 0;
  const radius = Math.ceil(Math.hypot(width, height));
  const bins = new Uint32Array(radius * 2 + 1);
  const scoreAt = (angle) => {
    const radians = angle * Math.PI / 180;
    const sine = Math.sin(radians);
    const cosine = Math.cos(radians);
    bins.fill(0);
    for (const [x, y] of horizontal) bins[radius + Math.round(y * cosine + x * sine)]++;
    let score = bins.reduce((total, count) => total + count * count, 0);
    bins.fill(0);
    for (const [x, y] of vertical) bins[radius + Math.round(x * cosine - y * sine)]++;
    score += bins.reduce((total, count) => total + count * count, 0);
    return score;
  };
  const zero = scoreAt(0);
  let best = zero;
  let correction = 0;
  for (let angle = -4; angle <= 4; angle += 0.25) {
    const score = scoreAt(angle);
    if (score > best) {
      best = score;
      correction = angle;
    }
  }
  return best >= zero * 1.18 && Math.abs(correction) >= 0.5 && Math.abs(correction) < 4 ? correction : 0;
}

function restorationBounds(analysis) {
  const bounds = contentBounds(analysis, imageBounds(analysis));
  if (boxArea(bounds) < analysis.width * analysis.height * 0.16) return imageBounds(analysis);
  const { width, height } = analysis;
  const xPadding = Math.max(2, Math.ceil(width * 0.015));
  const yPadding = Math.max(2, Math.ceil(height * 0.015));
  return {
    x0: clamp(bounds.x0 - xPadding, 0, Math.floor(width * 0.2)),
    y0: clamp(bounds.y0 - yPadding, 0, Math.floor(height * 0.2)),
    x1: clamp(bounds.x1 + xPadding, Math.ceil(width * 0.8), width),
    y1: clamp(bounds.y1 + yPadding, Math.ceil(height * 0.8), height)
  };
}

function extraction(box, analysis, width, height) {
  const left = Math.floor(box.x0 * width / analysis.width);
  const top = Math.floor(box.y0 * height / analysis.height);
  const right = Math.ceil(box.x1 * width / analysis.width);
  const bottom = Math.ceil(box.y1 * height / analysis.height);
  return { left, top, width: right - left, height: bottom - top };
}

function rgbSource(bytes, width, height) {
  return sharp(bytes, { ...DECODE_OPTIONS, raw: { width, height, channels: 3 } });
}

function luminance(bytes, index) {
  return (54 * bytes[index] + 183 * bytes[index + 1] + 19 * bytes[index + 2]) >> 8;
}

function blockSeams(bytes, width, height, vertical) {
  const length = vertical ? width : height;
  const cross = vertical ? height : width;
  const delta = vertical ? 3 : width * 3;
  if (length < 48 || cross < 16) return false;
  let boundary = 0;
  let interior = 0;
  let valid = 0;
  let jumps = 0;
  for (let line = 8; line + 2 < length; line += 8) {
    for (let sample = 2; sample + 2 < cross; sample += Math.max(2, Math.floor(cross / 170))) {
      const index = (vertical ? sample * width + line : line * width + sample) * 3;
      const current = luminance(bytes, index);
      const prior = luminance(bytes, index - delta);
      const seamDifference = Math.abs(current - prior);
      if (seamDifference > 32) continue;
      const adjacent = Math.abs(luminance(bytes, index + delta) - current)
        + Math.abs(prior - luminance(bytes, index - delta * 2));
      boundary += seamDifference;
      interior += adjacent * 0.5;
      if (seamDifference >= 3 && adjacent <= 4) jumps++;
      valid++;
    }
  }
  return valid > 0 && jumps >= valid * 0.045 && boundary >= Math.max(valid * 1.4, interior * 1.5);
}

function seamCorrection(input, index, line, length, delta, strength, maximum) {
  if (line < 2 || line + 2 >= length || (line % 8 !== 0 && line % 8 !== 7)) return 0;
  const step = line % 8 === 0 ? delta : -delta;
  const center = luminance(input, index);
  const other = luminance(input, index - step);
  const difference = other - center;
  if (Math.abs(difference) < 3 || Math.abs(difference) > maximum
    || Math.abs(center - luminance(input, index + step)) > 4
    || Math.abs(other - luminance(input, index - step * 2)) > 4) return 0;
  return difference * strength * 0.45;
}

function isolatedNoise(input, index, row, cutoff, limit) {
  const center = luminance(input, index);
  const left = luminance(input, index - 3);
  const right = luminance(input, index + 3);
  if (Math.abs(left - right) > 14 || Math.abs((left + right) * 0.5 - center) < cutoff * 0.65) return 0;
  let sum = left + right;
  for (let offset = -3; offset <= 3; offset += 3) {
    const above = luminance(input, index - row + offset);
    const below = luminance(input, index + row + offset);
    if (Math.abs(above - left) > 14 || Math.abs(below - left) > 14) return 0;
    sum += above + below;
  }
  const difference = sum * 0.125 - center;
  return Math.abs(difference) >= cutoff && Math.abs(difference) <= limit ? difference : 0;
}

async function restoreNoise(source, options) {
  const { data: input, info: { width, height } } = await source.clone().flatten({ background: 'white' })
    .toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const vertical = Boolean(options.deblock && blockSeams(input, width, height, true));
  const horizontal = Boolean(options.deblock && blockSeams(input, width, height, false));
  if (!options.denoise && !vertical && !horizontal) return { source, denoised: 0, deblocked: 0 };
  const output = Buffer.from(input);
  const row = width * 3;
  const maximum = options.preserveLines ? 22 : 32;
  const noiseLimit = options.preserveLines ? 105 : 255;
  const cutoff = 24 - options.denoise * 0.16;
  const noiseStrength = 0.45 + options.denoise * 0.0055;
  const blockStrength = options.deblock * 0.01;
  let denoised = 0;
  let deblocked = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * row + x * 3;
      const noise = options.denoise ? isolatedNoise(input, index, row, cutoff, noiseLimit) : 0;
      const seams = (vertical ? seamCorrection(input, index, x, width, 3, blockStrength, maximum) : 0)
        + (horizontal ? seamCorrection(input, index, y, height, row, blockStrength, maximum) : 0);
      const adjustment = Math.round(noise * noiseStrength + seams);
      if (noise && adjustment) denoised++;
      if (seams && adjustment) deblocked++;
      if (!adjustment) continue;
      for (let channel = 0; channel < 3; channel++) {
        output[index + channel] = clamp(input[index + channel] + adjustment, 0, 255);
      }
    }
  }
  return { source: denoised || deblocked ? rgbSource(output, width, height) : source, denoised, deblocked };
}

function pageParts(analysis, box, options) {
  if (!options.splitDoublePage || box.x1 - box.x0 < (box.y1 - box.y0) * 1.23) return [{ box }];
  const [seam] = gutterCandidates(analysis, box, 'x', true).sort((a, b) => b.score - a.score);
  if (!seam) return [{ box }];
  const parts = [{ box: { ...box, x1: seam.middle }, part: 'left' }, { box: { ...box, x0: seam.middle }, part: 'right' }];
  return options.direction === 'rtl' ? parts.reverse() : parts;
}

async function enhancePage(bytes, input = {}) {
  const options = normalizeEnhancementOptions(input);
  const opened = await openPage(bytes);
  let { source, width, height } = opened;
  const { upscale, contrast, exposure } = options;
  const restored = options.denoise || options.deblock ? await restoreNoise(source, options) : null;
  source = restored?.source || source;
  let analysis = options.deskew || options.cropMargins || options.splitDoublePage ? await analyse(source) : null;
  const deskewAngle = options.deskew ? estimateDeskew(analysis) : 0;
  if (deskewAngle) {
    const background = analysis.background;
    const color = { r: background, g: background, b: background };
    const radians = Math.abs(deskewAngle) * Math.PI / 180;
    checkSize(Math.ceil(Math.cos(radians) * width + Math.sin(radians) * height),
      Math.ceil(Math.cos(radians) * height + Math.sin(radians) * width));
    const deskewed = await source.flatten({ background: color }).rotate(deskewAngle, { background: color })
      .toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    ({ width, height } = deskewed.info);
    source = rgbSource(deskewed.data, width, height);
    analysis = options.cropMargins || options.splitDoublePage ? await analyse(source) : null;
  }
  const box = options.cropMargins ? restorationBounds(analysis) : imageBounds(analysis || { width, height });
  const targets = pageParts(analysis, box, options).map(({ box: partBox, part }) => ({
    region: extraction(partBox, analysis || { width, height }, width, height), part
  }));
  // Round the shared split boundary consistently when the analysis raster was resized.
  if (targets.length === 2) {
    const left = targets.find((target) => target.part === 'left').region;
    const right = targets.find((target) => target.part === 'right').region;
    left.width = right.left - left.left;
  }
  let totalPixels = 0;
  for (const target of targets) {
    target.width = Math.round(target.region.width * upscale);
    target.height = Math.round(target.region.height * upscale);
    checkSize(target.width, target.height);
    totalPixels += target.width * target.height;
  }
  if (totalPixels > MAX_PIXELS) throw visionError('VISION_IMAGE_LIMIT', 'Restored pages exceed the processing limit');

  const images = [];
  let totalBytes = 0;
  for (const target of targets) {
    const { region, part } = target;
    let pipeline = source.clone().flatten({ background: 'white' });
    if (region.left || region.top || region.width !== width || region.height !== height) {
      pipeline = pipeline.extract(region);
    }
    if (upscale !== 1) pipeline = pipeline.resize(target.width, target.height, { kernel: sharp.kernel.lanczos3 });
    if (contrast || exposure) {
      const gain = 1 + contrast / 100;
      pipeline = pipeline.toColourspace('srgb').linear(gain, 128 * (1 - gain) + exposure * 1.28);
    }
    if (options.preset === 'line-art') pipeline = pipeline.toColourspace('b-w');
    const png = await pipeline.png({ compressionLevel: 3 }).toBuffer({ resolveWithObject: true });
    totalBytes += png.data.length;
    if (totalBytes > MAX_OUTPUT_BYTES) throw visionError('VISION_IMAGE_LIMIT', 'Restored image bytes exceed the cache limit');
    images.push({ bytes: png.data, width: png.info.width, height: png.info.height, ...(part ? { part } : {}) });
  }
  return {
    images, width: opened.width, height: opened.height,
    applied: {
      preset: options.preset, contrast, exposure, upscale, deskewAngle,
      cropMargins: Boolean(analysis && boxArea(box) < analysis.width * analysis.height),
      splitDoublePage: targets.length === 2, denoisedPixels: restored?.denoised || 0, deblockedPixels: restored?.deblocked || 0
    }
  };
}

module.exports = { detectPanels, enhancePage, normalizeEnhancementOptions, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, MAX_PIXELS };
