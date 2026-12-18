import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { expect } from '@playwright/test';
import sharp from 'sharp';
import { ZipFile } from 'yazl';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import {
  createIsolatedProfile, fixtureLibraryRoot, launchSawa, makeFixtureId, readFixtureState, removeIsolatedProfile
} from '../tests/e2e/electronFixture.js';

const execute = promisify(execFile);
const [mode, ...options] = process.argv.slice(2);
const identicalImages = options.includes('--identical-images');
const refreshLibrary = options.includes('--refresh-library');
const requestedSizes = options.filter(option => !['--identical-images', '--refresh-library'].includes(option));
const sizes = requestedSizes.length ? requestedSizes.map(Number) : [100, 500, 1000, 5000, 10000];
const reader = '.reader-stage';
const shelf = '.library-view .manga-grid-virtual [data-manga-id]';
const chapters = '.chapter-grid .chapter-card';
const report = entry => console.log(JSON.stringify(entry));

assert.equal(process.platform, 'win32', 'Cette campagne utilise les compteurs WDDM et Win32.');
assert.ok(['library', 'reader'].includes(mode), 'Utiliser library [100 500 1000 5000 10000] ou reader.');
assert.ok(sizes.every(size => [100, 500, 1000, 5000, 10000].includes(size)));

async function snapshot(app) {
  const rootPid = app.process().pid;
  const census = `
    $tree = @(${rootPid})
    $processes = @(Get-CimInstance Win32_Process)
    do {
      $count = $tree.Count
      $tree = @($tree + @($processes | Where-Object { $_.ParentProcessId -in $tree -and $_.ProcessId -notin $tree } | ForEach-Object ProcessId))
    } while ($tree.Count -gt $count)
    $pattern = '^pid_(' + ($tree -join '|') + ')_'
    $members = @($processes | Where-Object ProcessId -In $tree | ForEach-Object {
      $native = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue
      if ($native) {
        [pscustomobject]@{ pid=$_.ProcessId; parent=$_.ParentProcessId; name=$_.Name; starts=[string]$native.StartTime.Ticks;
          rss=$native.WorkingSet64; privateBytes=$native.PrivateMemorySize64; cpuSeconds=$native.CPU }
      }
    })
    $gpu = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction SilentlyContinue | Where-Object Name -Match $pattern | Select-Object Name,UtilizationPercentage)
    $vram = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory -ErrorAction SilentlyContinue | Where-Object Name -Match $pattern | Select-Object Name,DedicatedUsage,SharedUsage)
    [pscustomobject]@{ members=$members; gpu=$gpu; vram=$vram; time=(Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Depth 4 -Compress
  `;
  const { stdout } = await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', census], { windowsHide: true });
  return JSON.parse(stdout);
}

function cpuInterval(before, after) {
  const earlier = new Map(before.members.map(item => [`${item.pid}:${item.starts}`, item.cpuSeconds]));
  const seconds = after.members.reduce((sum, item) => {
    const previous = earlier.get(`${item.pid}:${item.starts}`) || 0;
    return sum + Math.max(0, item.cpuSeconds - previous);
  }, 0);
  return 100 * seconds / ((Date.parse(after.time) - Date.parse(before.time)) / 1000);
}

async function profileSizes(dir) {
  const bytes = {};
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'fixture-library') continue;
    const filename = path.join(dir, entry.name);
    const descendants = entry.isDirectory() ? await fs.readdir(filename, { recursive: true, withFileTypes: true }) : [entry];
    let total = 0;
    for (const descriptor of descendants) {
      if (!descriptor.isFile()) continue;
      const location = path.join(descriptor.parentPath ?? dir, descriptor.name);
      total += (await fs.stat(location).catch(error => { if (error.code !== 'ENOENT') throw error; }))?.size ?? 0;
    }
    bytes[entry.name] = total;
  }
  return bytes;
}

async function stopMeasured(app, members) {
  const start = performance.now();
  await app.close();
  const closeMs = Math.round(performance.now() - start);
  await delay(1500);
  const known = members.map(({ pid, starts }) => `@{id=${pid}; starts='${starts}'}`).join(',');
  const command = `$known=@(${known}); $survivors=@(foreach ($entry in $known) { $p=Get-Process -Id $entry.id -ErrorAction SilentlyContinue; if ($p -and [string]$p.StartTime.Ticks -eq $entry.starts) { $p.Id } }); ConvertTo-Json -InputObject $survivors -Compress`;
  const { stdout } = await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true });
  return { closeMs, survivingPids: JSON.parse(stdout) };
}

async function elapsed(action) {
  const start = performance.now();
  await action();
  return Math.round(performance.now() - start);
}

async function grow(profile, size) {
  const state = readFixtureState(profile);
  const library = fixtureLibraryRoot(profile);
  const repeatedImage = identicalImages ? await fs.readFile(path.join(library, 'Etoile du Matin', 'Chapitre 01', '001.png')) : null;
  for (let group = 6; group < size; group += 32) {
    await Promise.all(Array.from({ length: Math.min(32, size - group) }, async (_, offset) => {
      const index = group + offset;
      const series = path.join(library, `Série Mesure ${String(index + 1).padStart(5, '0')}`);
      const chapter = path.join(series, 'Chapitre 01');
      await fs.mkdir(chapter, { recursive: true });
      const page = path.join(chapter, '001.png');
      if (repeatedImage) {
        await fs.writeFile(page, repeatedImage);
      } else {
        const background = { r: (index >> 8) & 255, g: index & 255, b: (index * 19) & 255 };
        await sharp({ create: { width: 48, height: 72, channels: 3, background } }).png().toFile(page);
      }
      state.metadata[makeFixtureId('manga', series)] = { title: path.basename(series), author: `Aoi ${index % 11}`, genres: [index % 3 === 0 ? 'Aventure' : 'Mystère'] };
    }));
  }
  state.metadata[makeFixtureId('manga', path.join(library, 'Etoile du Matin'))].genres = ['Aventure'];
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
}

async function readyImage(image) {
  await image.waitFor({ timeout: 15_000 });
  await image.evaluate(node => node.decode());
  return image.evaluate(node => node.naturalWidth);
}

async function libraryInteractions(page) {
  const sort = page.locator('.sort-select').first();
  const sorted = [];
  const search = [];
  const select = [];
  let sortsDuringIdentityAnalysis = 0;
  const ipc = { recommendations: [], statistics: [] };
  const input = page.locator('.search-experience input[role="combobox"]');
  const suggestions = page.locator('.search-suggestions [role="option"]').first();
  const selection = page.getByRole('toolbar', { name: 'Actions sur la selection' });
  for (let index = 0; index < 5; index++) {
    const previous = await page.locator(shelf).first().getAttribute('data-manga-id');
    const identityPending = identicalImages && await page.evaluate(() => window.finalQaIdentityResult === null);
    sorted.push(await elapsed(async () => {
      await sort.selectOption(index % 2 === 0 ? 'title-desc' : 'title-asc');
      await expect(page.locator(shelf).first()).not.toHaveAttribute('data-manga-id', previous);
    }));
    if (identityPending && await page.evaluate(() => window.finalQaIdentityResult === null)) sortsDuringIdentityAnalysis++;
    search.push(await elapsed(async () => {
      await input.fill('Étoile');
      await suggestions.waitFor();
    }));
    await input.fill('');
    await suggestions.waitFor({ state: 'hidden' });
    select.push(await elapsed(async () => {
      await page.locator(shelf).first().click({ modifiers: ['Control'] });
      await selection.waitFor();
    }));
    await page.keyboard.press('Escape');
    await selection.waitFor({ state: 'hidden' });
    ipc.recommendations.push(await page.evaluate(async () => {
      const start = performance.now();
      const items = await window.mangaAPI.listRecommendations();
      return { ms: Math.round(performance.now() - start), items: items.length };
    }));
    ipc.statistics.push(await page.evaluate(async () => {
      const start = performance.now();
      const value = await window.mangaAPI.getReadingStatistics({ from: '2026-12-01', to: '2026-12-14', timeZone: 'Europe/Paris' });
      return { ms: Math.round(performance.now() - start), status: value?.ok ?? null };
    }));
  }
  return { sorted, search, select, ipc, sortsDuringIdentityAnalysis };
}

async function benchmarkLibrary(size) {
  const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  let running;
  try {
    await grow(profile, size);
    running = await launchSawa(profile, { SAWA_PACKAGED_EXE: '' });
    const { page, application, usableMs } = running;
    const categoryTag = page.locator('.category-count').filter({ hasText: new RegExp(`^${size}$`) }).first();
    await categoryTag.waitFor();
    const actual = Number(await categoryTag.textContent());
    assert.equal(actual, size);
    if (identicalImages) {
      await page.evaluate(() => {
        const start = performance.now();
        window.finalQaIdentityResult = null;
        void window.mangaAPI.analyzeIdentities().then(result => {
          window.finalQaIdentityResult = { ok: result?.ok, stale: result?.stale,
            elapsedMs: Math.round(performance.now() - start), suggestions: result?.suggestions?.length };
        }, () => { window.finalQaIdentityResult = { ok: false }; });
      });
    }
    const timings = await libraryInteractions(page);
    report({ kind: 'libraryInteractions', size, ...timings });
    if (identicalImages) {
      const completed = await page.waitForFunction(() => window.finalQaIdentityResult, undefined, { timeout: 90_000 });
      const analysis = await completed.jsonValue();
      await completed.dispose();
      assert.equal(analysis.ok, true, JSON.stringify(analysis));
      assert.ok(analysis.suggestions > 0 && analysis.suggestions <= 256, JSON.stringify(analysis));
      assert.ok(timings.sortsDuringIdentityAnalysis > 0, 'No sort completed while the identity request was pending.');
      report({ kind: 'identityStress', size, ...analysis, sortsDuringIdentityAnalysis: timings.sortsDuringIdentityAnalysis });
    }
    if (refreshLibrary) {
      const refreshed = await page.evaluate(async () => {
        const startedAt = performance.now();
        const scan = await window.mangaAPI.forceRescan();
        const scanMs = Math.round(performance.now() - startedAt);
        const refreshStartedAt = performance.now();
        const payload = await window.mangaAPI.bootstrap();
        return { scanOk: scan?.ok, scanMs, refreshMs: Math.round(performance.now() - refreshStartedAt),
          works: payload?.library?.allMangas?.length };
      });
      assert.equal(refreshed.scanOk, true);
      assert.equal(refreshed.works, size);
      report({ kind: 'libraryRefresh', size, ...refreshed });
    }
    const idle = [];
    for (let sample = 0; sample < 3; sample++) {
      await delay(1500);
      idle.push(await snapshot(application));
    }
    report({ kind: 'libraryResources', size, usableMs: Math.round(usableMs), idle, idleCpuPercentOfOneCore: idle.slice(1).map((current, index) => cpuInterval(idle[index], current)) });
    await page.locator('.sort-select').first().selectOption('title-asc');
    const thumbnail = page.locator(shelf).first().locator('img').first();
    const visibleThumbnailMs = await elapsed(() => readyImage(thumbnail));
    const detailMs = await elapsed(async () => {
      await page.locator(shelf).first().click();
      await page.locator(chapters).first().waitFor();
    });
    await page.getByText('Collections', { exact: true }).first().click();
    await page.locator('.collections-view').waitFor();
    const cache = await profileSizes(profile);
    const closed = await stopMeasured(application, (await snapshot(application)).members);
    running = null;
    running = await launchSawa(profile, { SAWA_PACKAGED_EXE: '' });
    const warmUsableMs = Math.round(running.usableMs);
    const warmClosed = await stopMeasured(running.application, (await snapshot(running.application)).members);
    running = null;
    report({ kind: 'library', size, actual, warmUsableMs, ...timings, visibleThumbnailMs, detailMs, cache, closed, warmClosed });
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

async function makeReaderFixture(profile) {
  const library = fixtureLibraryRoot(profile);
  const series = path.join(library, 'Etoile du Matin');
  const chapter = path.join(series, 'Chapitre 01');
  const archive = path.join(series, 'Chapitre 04 CBZ Grande image.cbz');
  const zip = new ZipFile();
  const written = pipeline(zip.outputStream, createWriteStream(archive));
  for (let page = 1; page <= 4; page++) {
    await sharp({ create: { width: 2400, height: 3600, channels: 3, background: `hsl(${page * 47},50%,55%)` } })
      .jpeg({ quality: 92 }).toFile(path.join(chapter, `00${page}.jpg`));
    await fs.unlink(path.join(chapter, `00${page}.png`));
    zip.addFile(path.join(chapter, `00${page}.jpg`), `00${page}.jpg`, { compress: false });
  }
  zip.end();
  await written;
  const fixture = path.resolve('tests/fixtures/archive-formats');
  await fs.copyFile(path.join(fixture, 'comic-solid.rar'), path.join(series, 'Chapitre 05 CBR.cbr'));
  await fs.copyFile(path.join(fixture, 'comic-solid.7z'), path.join(series, 'Chapitre 06 CB7.cb7'));
  const state = readFixtureState(profile);
  state.progress = {};
  Object.assign(state.ui, { autoHideReaderUI: false, autoNextChapter: false });
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
}

async function openReader(page, chapter) {
  await page.locator(shelf).first().click();
  const openStarted = performance.now();
  await page.locator(chapters).filter({ hasText: chapter }).first().click();
  const preview = page.locator('.page-preview-grid .page-thumb').first();
  await preview.waitFor();
  const catalogMs = Math.round(performance.now() - openStarted);
  const imageStarted = performance.now();
  await preview.click();
  const width = await readyImage(page.locator(reader).getByAltText('Page 1', { exact: true }));
  return { catalogMs, firstPageMs: Math.round(performance.now() - imageStarted), width };
}

async function turnPages(page, count) {
  const times = [];
  let pageNumber = 1;
  for (let index = 0; index < count; index++) {
    const key = pageNumber === 1 ? 'ArrowRight' : 'ArrowLeft';
    pageNumber = pageNumber === 1 ? 2 : 1;
    times.push(await elapsed(async () => {
      await page.keyboard.press(key);
      await readyImage(page.locator(reader).getByAltText(`Page ${pageNumber}`, { exact: true }));
    }));
  }
  return times;
}

async function backToLibrary(page) {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Retour aux chapitres' }).click();
  await page.getByText('Bibliotheque', { exact: true }).first().click();
  await page.locator(shelf).first().waitFor();
}

async function benchmarkReader() {
  const profile = createIsolatedProfile({ mangaCount: 100, vaultMangaCount: 0 });
  let running;
  try {
    await makeReaderFixture(profile);
    running = await launchSawa(profile, { SAWA_PACKAGED_EXE: '', SAWA_NATIVE_ARCHIVE: '1' });
    const { page, application } = running;
    for (const [label, chapter] of [['CBZ', 'Chapitre 04'], ['CBR', 'Chapitre 05'], ['CB7', 'Chapitre 06']]) {
      const samples = [];
      for (let attempt = 0; attempt < 5; attempt++) {
        const opening = await openReader(page, chapter);
        samples.push({ ...opening, pages: await turnPages(page, 4) });
        await backToLibrary(page);
      }
      report({ kind: 'format', label, samples });
    }
    const tabCounts = new Set([1, 5, 10, 20]);
    for (let tab = 1; tab <= 20; tab++) {
      if (tab > 1) await page.getByTitle('Nouvel onglet', { exact: true }).click();
      const opening = await openReader(page, 'Chapitre 01');
      if (!tabCounts.has(tab)) continue;
      const before = await snapshot(application);
      const pageTimes = await turnPages(page, 16);
      const after = await snapshot(application);
      report({ kind: 'tabs', tabs: tab, opening, pageTimes, before, after, readingCpuPercentOfOneCore: cpuInterval(before, after) });
    }
    const contention = await page.evaluate(() => {
      window.sawaPerformanceOperations = Promise.all([
        window.mangaAPI.forceRescan(), window.mangaAPI.createBackup('Qualification performance isolée')
      ]);
      return true;
    });
    const pageTimes = await turnPages(page, 30);
    const operations = await page.evaluate(async () => {
      const [scan, backup] = await window.sawaPerformanceOperations;
      const { jobs } = await window.mangaAPI.listJobs();
      return { scan: scan?.ok ?? null, backup: Boolean(backup?.backup), jobs: jobs.map(({ kind, status }) => ({ kind, status })) };
    });
    assert.ok(contention && operations.scan && operations.backup);
    report({ kind: 'contention', pageTimes, operations });
    for (let batch = 0; batch < 4; batch++) {
      const samples = [];
      for (let cycle = 0; cycle < 10; cycle++) {
        await backToLibrary(page);
        const opening = await openReader(page, 'Chapitre 01');
        samples.push({ ...opening, pages: await turnPages(page, 8) });
      }
      const tree = await snapshot(application);
      const cache = await profileSizes(profile);
      report({ kind: 'endurance', cycle: (batch + 1) * 10, samples, tree, cache });
    }
    await backToLibrary(page);
    await delay(2500);
    const settled = await snapshot(application);
    const closed = await stopMeasured(application, settled.members);
    running = null;
    report({ kind: 'readerClosed', settled, closed });
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

if (mode === 'library') {
  for (const size of sizes) await benchmarkLibrary(size);
} else {
  await benchmarkReader();
}
