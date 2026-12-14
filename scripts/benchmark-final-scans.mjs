import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const { scanLibraryInWorker } = require('../electron/services/libraryScanWorker.cjs');
const scales = [100, 500, 1000, 5000, 10000];
const sizes = process.argv.length > 2 ? process.argv.slice(2).map(Number) : scales;
assert.ok(sizes.every(size => scales.includes(size)), 'Choisir parmi 100, 500, 1000, 5000, 10000.');

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sawa-perf-scans-'));
const library = path.join(root, 'Catalogue');
const pages = 4;
const samples = 5;
const png = await sharp({
  create: { width: 48, height: 72, channels: 3, background: '#ce75bc' }
}).png().toBuffer();
const categories = [{ id: 'performance-synthetic', name: 'Catalogue de mesure', path: library }];
const options = { userDataPath: root, skipUnchanged: true };

function chapter(index) {
  return path.join(library, `Série ${String(index + 1).padStart(5, '0')}`, 'Chapitre 01');
}

async function seed(start, end) {
  for (let group = start; group < end; group += 24) {
    await Promise.all(Array.from({ length: Math.min(24, end - group) }, async (_, offset) => {
      const directory = chapter(group + offset);
      await fs.mkdir(directory, { recursive: true });
      await Promise.all(Array.from({ length: pages }, (_, index) => fs.writeFile(path.join(directory, `${index + 1}.png`), png)));
    }));
  }
}

async function measure(state) {
  const started = performance.now();
  const result = await scanLibraryInWorker(state, options);
  return { result, ms: Math.round(performance.now() - started) };
}

let seeded = 0;
const deadline = setTimeout(() => { throw new Error('Délai de la campagne de scan dépassé.'); }, 30 * 60_000);
try {
  for (const size of [...new Set(sizes)].sort((left, right) => left - right)) {
    await seed(seeded, size);
    seeded = size;
    const cold = [];
    const unchanged = [];
    const changed = [];
    const additionalPage = path.join(chapter(size - 1), `${pages + 1}.png`);
    for (let attempt = 0; attempt < samples; attempt++) {
      const firstScan = await measure({ categories, scanIndex: { entries: [] } });
      assert.equal(firstScan.result.allMangas.length, size);
      cold.push(firstScan.ms);

      const indexed = { categories, scanIndex: firstScan.result.scanIndex };
      const sameScan = await measure(indexed);
      assert.equal(sameScan.result.unchanged, true);
      unchanged.push(sameScan.ms);

      await fs.writeFile(additionalPage, png);
      const nextScan = await measure(indexed);
      assert.equal(nextScan.result.allMangas.length, size);
      assert.equal(nextScan.result.allMangas.find(manga => manga.path === path.dirname(chapter(size - 1)))?.chapters[0].pageCount, pages + 1);
      changed.push(nextScan.ms);
      await fs.unlink(additionalPage);
    }
    console.log(JSON.stringify({ kind: 'scan', size, physicalPages: pages * size, pngBytes: png.length, cold, unchanged, changed }));
  }
} finally {
  clearTimeout(deadline);
  await fs.rm(root, { force: true, recursive: true, maxRetries: 6, retryDelay: 200 });
}
