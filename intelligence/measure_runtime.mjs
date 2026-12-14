import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import classic from '../electron/services/visionClassic.cjs';
import visionWorker from '../electron/services/visionPageWorker.cjs';
import { orderVisionPanels } from '../src/utils/guidedView.js';

const root = path.resolve(process.argv[2] || 'intelligence/generated/corpus');
const modelDir = process.argv[3] && path.resolve(process.argv[3]);
const { pages } = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
const detection = { expected: 0, predicted: 0, matched: 0, exact: 0, fallback: 0, milliseconds: [] };
const measures = ['input', 'classic', ...(modelDir ? ['onnx'] : [])];
const restoration = Object.fromEntries(measures.map(name => [name, {
  squaredError: 0, pixels: 0, ink: 0, expectedInk: 0, matchedInk: 0, milliseconds: []
}]));

function intersectionOverUnion(a, b) {
  const overlap = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))
    * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const area = rect => (rect[2] - rect[0]) * (rect[3] - rect[1]);
  return overlap / Math.max(1, area(a) + area(b) - overlap);
}

function measureBoxes(result, entry) {
  const boxes = orderVisionPanels(result.panels, entry.direction).map(box => [
    box.x * entry.width / 100, box.y * entry.height / 100,
    (box.x + box.width) * entry.width / 100, (box.y + box.height) * entry.height / 100
  ]);
  const matched = new Map();
  const claimed = new Set();
  const overlaps = boxes.flatMap((box, predicted) => entry.panels.map(({ bbox }, expected) =>
    ({ predicted, expected, score: intersectionOverUnion(box, bbox) })));
  for (const pair of overlaps.sort((a, b) => b.score - a.score)) {
    if (pair.score < 0.5) break;
    if (matched.has(pair.predicted) || claimed.has(pair.expected)) continue;
    matched.set(pair.predicted, pair.expected);
    claimed.add(pair.expected);
  }
  detection.expected += entry.panels.length;
  detection.predicted += boxes.length;
  detection.matched += matched.size;
  detection.fallback += Number(result.method === 'fallback');
  if (boxes.length === entry.panels.length && boxes.every((_, index) => matched.get(index) === index)) detection.exact += 1;
}

async function grayscale(bytes) {
  return sharp(bytes).toColourspace('b-w').raw().toBuffer();
}

async function measurePixels(bytes, reference, ink, accumulator) {
  const actual = await grayscale(bytes);
  if (actual.length !== reference.length) throw new Error('Résolution inattendue dans le lot de restauration.');
  accumulator.pixels += actual.length;
  for (let index = 0; index < actual.length; index += 1) {
    accumulator.squaredError += (actual[index] - reference[index]) ** 2;
    accumulator.ink += Number(actual[index] < 128);
    accumulator.expectedInk += Number(ink[index] >= 128);
    accumulator.matchedInk += Number(actual[index] < 128 && ink[index] >= 128);
  }
}

const options = { preset: 'line-art', cropMargins: false, deskew: false, splitDoublePage: false, upscale: 1 };
for (const entry of pages) {
  const scanPath = path.join(root, entry.scan);
  const scan = await fs.readFile(scanPath);
  const hash = () => createHash('sha256').update(scan).digest('hex');
  if (hash() !== entry.sha256.scan) throw new Error('Le scan ne correspond pas au corpus annoté.');
  let started = performance.now();
  const result = await classic.detectPanels(scan, { direction: entry.direction });
  detection.milliseconds.push(performance.now() - started);
  measureBoxes(result, entry);
  const [clean, ink] = await Promise.all(['clean', 'ink'].map(key => grayscale(path.join(root, entry[key]))));
  await measurePixels(scan, clean, ink, restoration.input);
  started = performance.now();
  const restored = await classic.enhancePage(scan, options);
  restoration.classic.milliseconds.push(performance.now() - started);
  await measurePixels(restored.images[0].bytes, clean, ink, restoration.classic);
  if (modelDir) {
    started = performance.now();
    const workerResult = await visionWorker.runVisionPage({ file: scanPath, operation: 'restore', options,
      model: { enabled: true, modelDir, provider: 'cpu' } }, new AbortController().signal);
    restoration.onnx.milliseconds.push(performance.now() - started);
    if (workerResult.inference?.status !== 'ok') throw new Error(`Repli ONNX inattendu. ${workerResult.inference?.reason}`);
    await measurePixels(workerResult.images[0].bytes, clean, ink, restoration.onnx);
  }
  if (hash() !== entry.sha256.scan) throw new Error('Image source modifiée en mémoire.');
  if (createHash('sha256').update(await fs.readFile(scanPath)).digest('hex') !== entry.sha256.scan) throw new Error('Fichier source modifié.');
}

function p95(values) {
  return values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] : null;
}

console.log(JSON.stringify({
  pages: pages.length,
  detection: {
    expected: detection.expected, predicted: detection.predicted, matched: detection.matched,
    exact: detection.exact, fallback: detection.fallback,
    f1: 2 * detection.matched / (detection.expected + detection.predicted), millisecondsP95: p95(detection.milliseconds)
  },
  restoration: Object.fromEntries(Object.entries(restoration).map(([name, value]) => [name, {
    psnr: 10 * Math.log10(255 ** 2 / (value.squaredError / value.pixels)),
    inkF1: 2 * value.matchedInk / (value.ink + value.expectedInk), millisecondsP95: p95(value.milliseconds)
  }])),
  peakRssMiB: process.resourceUsage().maxRSS / 1024
}, null, 2));
