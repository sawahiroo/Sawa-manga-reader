import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { createIsolatedProfile, launchSawa, makeFixtureId, readFixtureState, removeIsolatedProfile } from '../tests/e2e/electronFixture.js';

const require = createRequire(import.meta.url);
const { scanLibraryInWorker } = require('../electron/services/libraryScanWorker.cjs');
const execute = promisify(execFile);
const output = process.env.SAWA_FINAL_QA_OUTPUT;
assert.ok(output, 'Define SAWA_FINAL_QA_OUTPUT to keep raw QA evidence.');
await fs.mkdir(output, { recursive: true });
process.env.SAWA_E2E_SOURCE_PROFILE = path.join(output, 'no-existing-profile');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const ms = start => Math.round(performance.now() - start);
const record = async (name, value) => {
  const line = JSON.stringify({ name, ...value });
  console.log(line);
  await fs.appendFile(path.join(output, 'metrics.jsonl'), line + '\n');
};

const tree = (pid) => {
  const script = [
    '$entries = @(Get-CimInstance Win32_Process)',
    `$ids = @(${Number(pid)})`,
    'do { $children=@($entries | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object ProcessId); $ids += $children } while($children.Count)',
    '$rows = @(Get-Process -Id $ids -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ id=$_.Id; name=$_.ProcessName; rss=$_.WorkingSet64; private=$_.PrivateMemorySize64; cpu=$_.CPU } })',
    'ConvertTo-Json -InputObject $rows -Compress'
  ].join('; ');
  const rows = JSON.parse(execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }));
  return {
    pids: rows.map(row => row.id),
    processCount: rows.length,
    summedRssBytes: rows.reduce((sum, row) => sum + row.rss, 0),
    summedPrivateBytes: rows.reduce((sum, row) => sum + row.private, 0),
    cpuSeconds: rows.reduce((sum, row) => sum + row.cpu, 0)
  };
};

async function sizeOf(directory) {
  let total = 0;
  for (const entry of await fs.readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) total += await sizeOf(file);
    else if (entry.isFile()) total += (await fs.stat(file).catch(() => ({ size: 0 }))).size;
  }
  return total;
}

async function openChapter(running) {
  await openChapterPreview(running);
  await running.page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
  await waitForPage(running.page, 1);
}

async function openChapterPreview(running) {
  const { page, librarySelector } = running;
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: 'Chapitre 01' }).click();
  await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().waitFor({ state: 'visible' });
}

async function waitForPage(page, number) {
  const ready = await page.waitForFunction(label => [...document.querySelectorAll('.reader-shell img, .kv-reader-shell img')]
    .some(image => image.alt === label && image.complete && image.naturalWidth > 0), `Page ${number}`);
  await ready.dispose();
}

const scanJobs = page => page.evaluate(async () => (await window.mangaAPI.listJobs()).jobs.filter(job => job.kind === 'scan'));

async function waitForScanJobs(page, accept) {
  const deadline = performance.now() + 30_000;
  let jobs;
  do {
    jobs = await scanJobs(page);
    const result = accept(jobs);
    if (result) return result;
    await delay(20);
  } while (performance.now() < deadline);
  throw new Error(`Scan jobs timed out: ${jobs.map(job => `${job.status}:${job.payload?.source || ''}`).join(', ')}`);
}

async function gpuSamples(pids) {
  const pattern = `^pid_(${pids.join('|')})_`;
  const script = [
    '$ErrorActionPreference = "Stop"',
    `$pattern = '${pattern}'`,
    '$rows = foreach ($sample in 1..8) { $engines = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object Name -Match $pattern); $memory = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -Match $pattern); [pscustomobject]@{ sample=$sample; engineCount=$engines.Count; busyEngineMax=($engines | Measure-Object UtilizationPercentage -Maximum).Maximum; dedicatedBytes=($memory | Measure-Object DedicatedUsage -Sum).Sum; sharedBytes=($memory | Measure-Object SharedUsage -Sum).Sum }; Start-Sleep -Milliseconds 500 }',
    'ConvertTo-Json -InputObject @($rows) -Compress'
  ].join('; ');
  try {
    const { stdout } = await execute('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true });
    return JSON.parse(stdout);
  } catch {
    return [];
  }
}

const titles = [
  'Atlas des marées', 'Cartographe de l’aube', 'Cité d’opale', 'Courrier des étoiles',
  'Escale sur Io', 'Forêt de verre', 'L’archipel du silence', 'La dernière orbite',
  'Le phare des comètes', 'Les jardins de Minuit', 'Marée de Saturne', 'Traversée boréale'
];
const palettes = [
  ['111839', '47285c', 'e9956e'], ['0b263e', '216260', '96d7b4'],
  ['160d31', '593c88', 'eccc87'], ['1f1231', '773f5b', 'faacac'],
  ['051b29', '30557b', '7bdddb'], ['123038', '585282', 'efcabe']
];

function poster(title, index, page = null) {
  const [ink, dusk, halo] = palettes[index % palettes.length];
  const stars = Array.from({ length: 60 }, (_, star) => {
    const x = (star * 137 + index * 97) % 600;
    const y = (star * 83 + index * 173) % 840;
    return `<circle cx="${x}" cy="${y}" r="${star % 5 === 0 ? 2 : 1}" fill="#f3eef9" opacity="${0.25 + (star % 6) * 0.1}"/>`;
  }).join('');
  const center = 190 + (index * 71) % 220;
  const starfield = `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#${ink}"/><stop offset="1" stop-color="#${dusk}"/></linearGradient><radialGradient id="sun"><stop stop-color="#fff5c8"/><stop offset="1" stop-color="#${halo}"/></radialGradient></defs>
    <rect width="600" height="900" fill="url(#sky)"/>
    ${stars}
    <circle cx="${center}" cy="346" r="${100 + index * 11 % 82}" fill="url(#sun)" opacity=".91"/>
    <ellipse cx="${center}" cy="357" rx="220" ry="43" fill="none" stroke="#${halo}" opacity=".72" stroke-width="2" transform="rotate(-17 ${center} 357)"/>
    <path d="M0 675L95 572 183 682 295 550 428 672 540 565 600 642V900H0Z" fill="#${ink}" opacity=".88"/>
    <path d="M0 765L120 672 220 755 327 654 434 759 558 700 600 751V900H0Z" fill="#${ink}"/>
    <path d="M291 687l13 -24 13 24 -13 21z" fill="#fdf9f2"/> `;
  const heading = page === null
    ? `<text x="41" y="107" fill="#fff3e6" font-family="Georgia" font-size="33">${title}</text><text x="42" y="150" fill="#${halo}" font-family="Arial" font-size="16" letter-spacing="3">BIBLIOTHÈQUE DE DÉMONSTRATION</text>`
    : `<rect x="39" y="39" width="522" height="822" fill="none" stroke="#${halo}" stroke-width="2"/><text x="63" y="120" fill="#fff3e6" font-family="Georgia" font-size="27">En route vers l’aube</text><text x="64" y="814" fill="#${halo}" font-family="Arial" font-size="14" letter-spacing="4">PLANCHE ${page}</text>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">${starfield}${heading}</svg>`);
}

async function visualProfile(mode) {
  const profile = createIsolatedProfile({ interfaceMode: mode === 'kavita' ? 'kavita' : 'sawa', mangaCount: titles.length, vaultMangaCount: 0 });
  try {
    const state = readFixtureState(profile);
    state.ui.sawaExperience = mode;
    state.ui.kavitaReaderSettings = { mode: 'single', autoClose: false };
    state.ui.autoHideReaderUI = false;
    state.categories[0].name = 'Constellations';
    const source = state.categories[0].path;
    const folders = (await fs.readdir(source)).sort();
    for (const [index, folder] of folders.entries()) {
      const directory = path.join(source, folder);
      const coverPath = path.join(directory, 'cover.png');
      await sharp(poster(titles[index], index)).png().toFile(coverPath);
      const id = makeFixtureId('manga', directory);
      Object.assign(state.metadata[id], { title: titles[index], author: 'Collection de démonstration', description: 'Une bibliothèque de démonstration composée de titres et d’images originaux.', coverPath });
      if (index === 0) {
        const chapter = path.join(directory, 'Chapitre 01');
        for (let pageIndex = 1; pageIndex <= 4; pageIndex++) {
          await sharp(poster(titles[index], index + pageIndex, pageIndex)).png()
            .toFile(path.join(chapter, `${String(pageIndex).padStart(3, '0')}.png`));
        }
      }
    }
    state.collections = {};
    state.workGroups = {};
    state.favorites = {};
    state.progress = {};
    state.recents = [];
    await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
    return profile;
  } catch (error) {
    await removeIsolatedProfile(profile);
    throw error;
  }
}

async function screenshots() {
  for (const mode of ['horizon', 'classic', 'kavita']) {
    const profile = await visualProfile(mode);
    let running;
    try {
      running = await launchSawa(profile);
      const { page } = running;
      await page.setViewportSize({ width: 1440, height: 990 });
      if (mode === 'kavita') await openChapter(running);
      const selector = mode === 'kavita' ? '.kv-reader-shell img[alt="Page 1"]' : '.manga-grid-virtual [data-manga-id] img';
      await page.waitForFunction(({ selector, count }) => [...document.querySelectorAll(selector)]
        .filter(image => image.complete && image.naturalWidth > 0 && image.getBoundingClientRect().top < innerHeight).length >= count,
      { selector, count: mode === 'kavita' ? 1 : 3 });
      const file = `sawa-5.1-${mode}-${mode === 'kavita' ? 'reader' : 'library'}.png`;
      await page.screenshot({ path: path.join(output, file), animations: 'disabled', timeout: 30_000 });
      const measurements = await page.evaluate(() => ({
        deviceScale: devicePixelRatio,
        viewport: [innerWidth, innerHeight],
        horizontalBodyOverflow: document.body.scrollWidth - innerWidth
      }));
      await record('screenshot', { mode, file, ...measurements });
    } finally {
      await running?.application.close();
      await removeIsolatedProfile(profile);
    }
  }
}

async function scaledLayouts() {
  for (const mode of ['horizon', 'classic', 'kavita']) {
    const profile = await visualProfile(mode);
    let running;
    try {
      running = await launchSawa(profile);
      const { page, librarySelector } = running;
      const session = await page.context().newCDPSession(page);
      const viewport = { width: 1100, height: 740 };
      for (const phase of ['library', 'reader']) {
        if (phase === 'reader') await openChapter(running);
        const selector = phase === 'library' ? `${librarySelector} [data-manga-id]`
          : '.reader-shell img[alt="Page 1"], .kv-reader-shell img[alt="Page 1"]';
        for (const factor of [1.25, 1.5]) {
          await session.send('Emulation.setDeviceMetricsOverride', {
            ...viewport, deviceScaleFactor: factor, mobile: false
          });
          if (phase === 'reader') {
            await page.keyboard.press('ArrowRight');
            await waitForPage(page, 2);
            await page.keyboard.press('ArrowLeft');
            await waitForPage(page, 1);
          }
          const ready = await page.waitForFunction(({ selector, factor, phase }) => {
            const element = document.querySelector(selector);
            if (!element || devicePixelRatio !== factor) return null;
            if (element instanceof HTMLImageElement && (!element.complete || element.naturalWidth === 0)) return null;
            if (phase === 'library' && [...document.querySelectorAll(`${selector} img`)]
              .filter(image => image.complete && image.naturalWidth > 0 && image.getBoundingClientRect().top < innerHeight).length < 3) return null;
            const rect = element.getBoundingClientRect();
            if (rect.height === 0 || rect.width === 0) return null;
            return {
              scale: devicePixelRatio,
              viewport: [innerWidth, innerHeight],
              horizontalOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
              left: Math.floor(rect.left),
              right: Math.ceil(rect.right),
              top: Math.floor(rect.top),
              bottom: Math.ceil(rect.bottom)
            };
          }, { selector, factor, phase });
          const layout = await ready.jsonValue();
          await ready.dispose();
          assert.equal(layout.scale, factor);
          assert.deepEqual(layout.viewport, [viewport.width, viewport.height]);
          assert.ok(layout.horizontalOverflow <= 1, JSON.stringify(layout));
          assert.ok(layout.left >= -1 && layout.right <= viewport.width + 1, JSON.stringify(layout));
          assert.ok(layout.bottom > 0 && layout.top < viewport.height, JSON.stringify(layout));
          const file = `${mode}-${phase}-${factor * 100}.png`;
          const { data } = await session.send('Page.captureScreenshot', { captureBeyondViewport: false });
          const screenshot = Buffer.from(data, 'base64');
          const { width, height } = await sharp(screenshot).metadata();
          assert.deepEqual([width, height], [viewport.width * factor, viewport.height * factor]);
          await fs.writeFile(path.join(output, file), screenshot);
          await record('scaled-layout', { mode, phase, file, ...layout });
        }
      }
    } finally {
      await running?.application.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  }
}

async function classicToolbar() {
  const profile = await visualProfile('classic');
  let running;
  try {
    running = await launchSawa(profile);
    const { application, page } = running;
    const inspect = async (label, requestedWidth) => {
      const bounds = await application.evaluate(({ BrowserWindow }, width) => {
        const window = BrowserWindow.getAllWindows().find(item => item.webContents.getURL().startsWith('file:'));
        window.unmaximize();
        const minimum = window.getMinimumSize();
        window.setContentSize(Math.max(width, minimum[0]), 740);
        return { minimum, contentSize: window.getContentSize() };
      }, requestedWidth);
      const ready = await page.waitForFunction(([width, height]) => innerWidth === width && innerHeight === height, bounds.contentSize);
      await ready.dispose();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const geometry = await page.evaluate(() => {
        const root = document.querySelector('.topbar-shell');
        const layout = [root, root.querySelector('.topbar-left'), root.querySelector('.topbar-right')].map(node => {
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return { className: node.className, display: style.display, flexDirection: style.flexDirection,
            alignItems: style.alignItems, flex: style.flex, left: Math.round(rect.left), right: Math.round(rect.right),
            width: Math.round(rect.width), clientWidth: node.clientWidth, scrollWidth: node.scrollWidth, scrollLeft: node.scrollLeft };
        });
        const controls = [...root.querySelectorAll('.search-experience-scope select, .search-experience-tool, .topbar-right > select, .topbar-right > button')];
        return {
          viewport: [innerWidth, innerHeight],
          layout,
          sidebarCollapsed: document.querySelector('.layout-shell').classList.contains('layout-shell-sidebar-collapsed'),
          controls: controls.map(element => {
            const rect = element.getBoundingClientRect();
            let left = Math.max(0, rect.left);
            let right = Math.min(innerWidth, rect.right);
            const clipping = [];
            for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
              const { overflowX } = getComputedStyle(ancestor);
              if (!['auto', 'scroll', 'hidden', 'clip'].includes(overflowX)) continue;
              const clip = ancestor.getBoundingClientRect();
              left = Math.max(left, clip.left);
              right = Math.min(right, clip.right);
              clipping.push({ element: ancestor.className || ancestor.localName, overflowX,
                left: Math.round(clip.left), right: Math.round(clip.right),
                width: ancestor.clientWidth, scrollWidth: ancestor.scrollWidth, scrollLeft: ancestor.scrollLeft });
            }
            return { label: element.getAttribute('aria-label') || element.title || element.className || element.parentElement.className,
              left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width),
              visibleWidth: Math.round(Math.max(0, right - left)), clipping };
          })
        };
      });
      const file = `classic-toolbar-${label}.png`;
      await page.screenshot({path: path.join(output, file), animations: 'disabled'});
      await record('classic-toolbar', { label, requestedWidth, file, ...bounds, ...geometry });
      assert.equal(geometry.controls.length, 8);
      assert.ok(geometry.controls.every(control => control.width > 0 && control.visibleWidth >= control.width - 1),
        `A Classic toolbar control is clipped in ${label}.`);
    };
    await inspect('minimum', 1100);
    await inspect('1280', 1280);
    const collapse = page.locator('.titlebar-sidebar-toggle[aria-label="Replier la barre laterale"]');
    await collapse.click({ timeout: 5000 });
    await inspect('collapsed', 1160);
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

async function catalogues() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sawa-final-catalogue-'));
  const library = path.join(root, 'collection');
  await fs.mkdir(library);
  const png = await sharp({ create: { width: 48, height: 72, channels: 3, background: '#6c6388' } }).png().toBuffer();
  let produced = 0;
  try {
    for (const count of [100, 500, 1000, 5000, 10000]) {
      for (; produced < count; produced++) {
        const chapter = path.join(library, `Série ${String(produced + 1).padStart(5, '0')}`, 'Chapitre 01');
        await fs.mkdir(chapter, { recursive: true });
        await Promise.all(['001.png', '002.png'].map(file => fs.writeFile(path.join(chapter, file), png)));
      }
      for (let sample = 1; sample <= 3; sample++) {
        const state = { categories: [{ id: 'scale', name: 'Échelle', path: library, unavailable: false }] };
        const options = { userDataPath: root };
        const start = performance.now();
        const scanned = await scanLibraryInWorker(state, options);
        const noIndexMs = ms(start);
        assert.equal(scanned.allMangas.length, count);
        state.scanIndex = scanned.scanIndex;
        const unchangedStart = performance.now();
        const unchanged = await scanLibraryInWorker(state, { ...options, skipUnchanged: true });
        const unchangedMs = ms(unchangedStart);
        assert.equal(unchanged.unchanged, true);
        const added = path.join(library, 'Série 00001', 'Chapitre 01', '003.png');
        await fs.writeFile(added, png);
        const changedStart = performance.now();
        const changed = await scanLibraryInWorker(state, { ...options, skipUnchanged: true });
        const changedMs = ms(changedStart);
        assert.equal(changed.allMangas.length, count);
        assert.notDeepEqual(changed.scanIndex, scanned.scanIndex);
        await fs.unlink(added);
        await record('catalogue', { count, files: count * 2, sample, noIndexMs, unchangedMs, changedMs });
      }
    }
  } finally {
    assert.ok(path.basename(root).startsWith('sawa-final-catalogue-') && path.dirname(root) === os.tmpdir());
    await fs.rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function readers() {
  for (const count of [1, 5, 10, 20]) {
    const profile = createIsolatedProfile({ interfaceMode: 'sawa', diagnostics: true, mangaCount: 100, vaultMangaCount: 0 });
    let running;
    try {
      const state = readFixtureState(profile);
      const workspace = state.session.workspaces[0];
      const { mangaId, chapterId } = Object.values(state.progress)[0];
      state.ui.autoHideReaderUI = false;
      state.ui.autoNextChapter = false;
      for (let index = 1; index < count; index++) {
        workspace.tabs.push({ ...workspace.tabs[0], id: `reader-scale-${index}`, stack: [
          ...workspace.tabs[0].stack,
          { screen: 'reader', mangaId, chapterId, pageIndex: 0 }
        ] });
      }
      await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
      running = await launchSawa(profile);
      const pid = running.application.process().pid;
      const start = performance.now();
      await openChapter(running);
      const openToFirstPageMs = ms(start);
      const { page } = running;
      const observedTabs = await page.evaluate(async () => (await window.mangaAPI.bootstrap()).persisted.session.workspaces[0].tabs.length);
      assert.equal(observedTabs, count);
      const before = tree(pid);
      const idleStart = performance.now();
      await delay(2500);
      const afterIdle = tree(pid);
      const idleRate = (afterIdle.cpuSeconds - before.cpuSeconds) * 100_000 / (performance.now() - idleStart);
      const readingStart = performance.now();
      const samples = [];
      for (let index = 0; index < 30; index++) {
        const turnStart = performance.now();
        await page.keyboard.press(index % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
        await waitForPage(page, index % 2 === 0 ? 2 : 1);
        samples.push(ms(turnStart));
      }
      const afterReading = tree(pid);
      const readingRate = (afterReading.cpuSeconds - afterIdle.cpuSeconds) * 100_000 / (performance.now() - readingStart);
      const cacheBytes = await sizeOf(path.join(profile, 'cache'));
      const chromeCacheBytes = await sizeOf(path.join(profile, 'Cache'));
      const closeStart = performance.now();
      await running.application.close();
      const closeMs = ms(closeStart);
      const remaining = tree(pid);
      await record('reader', { count, usableMs: Math.round(running.usableMs), openToFirstPageMs, timingsMs: samples, idleRate, readingRate, before, afterReading, cacheBytes, chromeCacheBytes, closeMs, remaining });
      running = null;
    } finally {
      await running?.application.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  }
}

async function endurance(cycles) {
  assert.ok(Number.isInteger(cycles) && cycles > 0, 'Specify a positive number of endurance cycles.');
  const profile = createIsolatedProfile({ interfaceMode: 'sawa', diagnostics: true, mangaCount: 1000, vaultMangaCount: 0 });
  let running;
  try {
    const state = readFixtureState(profile);
    state.ui.autoHideReaderUI = false;
    state.ui.autoNextChapter = false;
    const workspace = state.session.workspaces[0];
    const { mangaId, chapterId } = Object.values(state.progress)[0];
    workspace.tabs.push({ ...workspace.tabs[0], id: 'endurance-reader', stack: [
      ...workspace.tabs[0].stack,
      { screen: 'reader', mangaId, chapterId, pageIndex: 0 }
    ] });
    const chapter = path.join(state.categories[0].path, 'Etoile du Matin', 'Chapitre 01');
    for (let pageIndex = 1; pageIndex <= 4; pageIndex++) {
      await sharp(poster(titles[0], pageIndex, pageIndex)).resize(1800, 2700).png()
        .toFile(path.join(chapter, `${String(pageIndex).padStart(3, '0')}.png`));
    }
    await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
    running = await launchSawa(profile);
    const usableMs = Math.round(running.usableMs);
    const { page, application, librarySelector } = running;
    const pid = application.process().pid;
    assert.equal(await page.evaluate(async () => (await window.mangaAPI.bootstrap()).library.allMangas.length), 1000);
    await openChapter(running);
    const before = tree(pid);
    const gpu = gpuSamples(before.pids);
    const last = performance.now();
    for (let phase = 1; phase <= cycles; phase++) {
      const switchedStart = performance.now();
      const target = phase % 2 === 1 ? 'endurance-reader' : 'e2e-tab';
      await page.locator(`[data-tab-id="${target}"]`).click();
      const activeReader = await page.waitForFunction(target => document.querySelector('.browser-tab-active')?.getAttribute('data-tab-id') === target
        && [...document.querySelectorAll('.reader-shell img')].some(image => image.complete && image.naturalWidth), target);
      await activeReader.dispose();
      const switchMs = ms(switchedStart);
      const progress = await page.locator('.reader-shell img[alt^="Page "]:visible').first().getAttribute('alt');
      let forward = progress === 'Page 1';
      await waitForScanJobs(page, jobs => !jobs.some(job => job.status === 'running'));
      const request = await page.evaluate(() => window.mangaAPI.forceRescan());
      assert.equal(request.ok, true);
      const queued = (await scanJobs(page)).find(job => job.status === 'queued');
      assert.ok(queued, 'Reader must keep the requested scan queued.');
      const pageMs = [];
      for (let step = 0; step < 15; step++) {
        const start = performance.now();
        await page.keyboard.press(forward ? 'ArrowRight' : 'ArrowLeft');
        await waitForPage(page, forward ? 2 : 1);
        pageMs.push(ms(start));
        forward = !forward;
        await delay(350);
      }
      assert.equal((await scanJobs(page)).find(job => job.id === queued.id)?.status, 'queued');
      const leaveStart = performance.now();
      await page.keyboard.press('Escape');
      await page.locator('.reader-shell').waitFor({ state: 'hidden' });
      const completed = await waitForScanJobs(page, jobs => jobs.find(job => job.id === queued.id && job.status === 'done'));
      const leaveToScanCompletedMs = ms(leaveStart);
      const reopenStart = performance.now();
      if (!await page.locator(librarySelector).isVisible()) {
        await page.getByText('Bibliotheque', { exact: true }).first().click();
      }
      await openChapter(running);
      const reopenMs = ms(reopenStart);
      const resources = tree(pid);
      await record('endurance-phase', { phase, switchMs, pageMs, reopenMs, leaveToScanCompletedMs, scanStatus: completed.status,
        processCount: resources.processCount, summedRssBytes: resources.summedRssBytes, summedPrivateBytes: resources.summedPrivateBytes });
    }
    const end = tree(pid);
    const cacheBytes = await sizeOf(path.join(profile, 'cache'));
    const durationMs = ms(last);
    await delay(15_000);
    const afterCooldown = tree(pid);
    const closeStart = performance.now();
    await application.close();
    running = null;
    await record('endurance', { cycles, pagesTurned: cycles * 15, scannedWorks: 1000, durationMs, usableMs, before, end,
      afterCooldown, cacheBytes, closeMs: ms(closeStart), remaining: tree(pid), gpu: await gpu });
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

async function readerPriority() {
  const profile = createIsolatedProfile({ interfaceMode: 'sawa', mangaCount: 1000, vaultMangaCount: 0 });
  let running;
  try {
    running = await launchSawa(profile);
    const { page } = running;
    await openChapter(running);
    await waitForScanJobs(page, jobs => !jobs.some(job => job.status === 'running'));
    const requested = await page.evaluate(() => window.mangaAPI.forceRescan());
    assert.equal(requested.ok, true);
    const queued = (await scanJobs(page)).find(job => job.status === 'queued');
    assert.ok(queued, 'Reader must keep the requested scan queued.');
    const turnMs = [];
    for (let index = 0; index < 12; index++) {
      const start = performance.now();
      await page.keyboard.press(index % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
      await waitForPage(page, index % 2 === 0 ? 2 : 1);
      turnMs.push(ms(start));
    }
    const during = (await scanJobs(page)).find(job => job.id === queued.id);
    assert.equal(during?.status, 'queued');
    const leaveStart = performance.now();
    await page.keyboard.press('Escape');
    await page.locator('.reader-shell').waitFor({ state: 'hidden' });
    const completed = await waitForScanJobs(page, jobs => jobs.find(job => job.id === queued.id && job.status === 'done'));
    await record('reader-priority', { works: 1000, before: queued.status, during: during.status, after: completed.status, turnMs, leaveToCompletedMs: ms(leaveStart) });
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

async function scanOverlap() {
  const works = 5000;
  const seedWorks = 100;
  const profile = createIsolatedProfile({ interfaceMode: 'sawa', mangaCount: seedWorks, vaultMangaCount: 0 });
  let running;
  try {
    const state = readFixtureState(profile);
    state.ui.autoHideReaderUI = false;
    state.ui.autoNextChapter = false;
    await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
    const root = state.categories[0].path;
    const chapter = path.join(root, 'Etoile du Matin', 'Chapitre 01');
    const seedImage = await fs.readFile(path.join(chapter, '001.png'));
    for (let index = 1; index <= 4; index++) {
      await sharp(poster(titles[0], index, index)).resize(1800, 2700).png()
        .toFile(path.join(chapter, `${String(index).padStart(3, '0')}.png`));
    }
    for (let index = seedWorks; index < works; index++) {
      const directory = path.join(root, `Supplément ${String(index + 1).padStart(5, '0')}`, 'Chapitre 01');
      await fs.mkdir(directory, { recursive: true });
      await Promise.all(['001.png', '002.png'].map(file => fs.writeFile(path.join(directory, file), seedImage)));
    }
    running = await launchSawa(profile);
    const { page } = running;
    assert.equal(await page.evaluate(async () => (await window.mangaAPI.bootstrap()).library.allMangas.length), works);
    await openChapterPreview(running);
    await waitForScanJobs(page, jobs => !jobs.some(job => ['running', 'queued'].includes(job.status)));
    const knownJobs = new Set((await scanJobs(page)).map(job => job.id));
    const started = performance.now();
    await page.evaluate(() => {
      void window.mangaAPI.forceRescan();
    });
    const scan = await waitForScanJobs(page, jobs => jobs
      .find(job => job.status === 'running' && !knownJobs.has(job.id)));
    const status = async () => (await scanJobs(page)).find(job => job.id === scan.id)?.status;
    await page.locator('.page-preview-grid .page-thumb').first().click();
    await waitForPage(page, 1);
    const firstPageSinceRequestMs = ms(started);
    const samples = [];
    for (let index = 0; index < 12; index++) {
      const before = await status();
      const start = performance.now();
      await page.keyboard.press(index % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
      await waitForPage(page, index % 2 === 0 ? 2 : 1);
      const turnMs = ms(start);
      const after = await status();
      samples.push({ turnMs, before, after });
      await delay(80);
    }
    const completed = await waitForScanJobs(page, jobs => jobs.find(job => job.id === scan.id && job.status === 'done'));
    const overlapped = samples.filter(sample => sample.before === 'running' && sample.after === 'running');
    const durationMs = Date.parse(completed.endedAt) - Date.parse(completed.startedAt);
    await record('scan-overlap', { works, firstPageSinceRequestMs, durationMs, overlapped, samples, scanStatus: completed.status });
    assert.ok(overlapped.length > 0, 'No fully overlapping page turn observed.');
  } finally {
    await running?.application.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
}

const command = process.argv[2];
if (command === 'screenshots') await screenshots();
else if (command === 'scaled-layouts') await scaledLayouts();
else if (command === 'classic-toolbar') await classicToolbar();
else if (command === 'catalogues') await catalogues();
else if (command === 'readers') await readers();
else if (command === 'endurance') await endurance(Number(process.argv[3] || 12));
else if (command === 'priority') await readerPriority();
else if (command === 'scan-overlap') await scanOverlap();
else throw new Error('Expected screenshots, scaled-layouts, classic-toolbar, catalogues, readers, endurance, priority or scan-overlap.');
