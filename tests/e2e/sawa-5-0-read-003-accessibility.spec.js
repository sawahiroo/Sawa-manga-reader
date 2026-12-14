import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { scoreOcr, writeOcrCorpus } from '../fixtures/reader-accessibility/ocrCorpus.js';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const execFileAsync = promisify(execFile);
const uiaScript = fileURLToPath(new URL('../fixtures/reader-accessibility/read-uia.ps1', import.meta.url));
const interfaces = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic' },
  { name: 'Kavita', interfaceMode: 'kavita' }
];
const fixtureText = 'Écoute bien.\nLa fenêtre est ouverte.';

async function prepareProfile(config, privateSeries = false) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: Number(privateSeries), vaultUnlocked: privateSeries });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: 'single',
    autoHideReaderUI: true, readerFocusMode: 'auto', readerControlsHideMs: 1000, autoNextChapter: false,
    kavitaReaderSettings: { ...state.ui.kavitaReaderSettings, mode: 'single', autoClose: true } });
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
  return profile;
}

async function firstChapter(page, privateSeries = false) {
  return page.evaluate(async (vault) => {
    const snapshot = await window.mangaAPI.bootstrap();
    const library = vault ? snapshot.vaultLibrary : snapshot.library;
    const manga = library?.allMangas.find(item => item.name === (vault ? 'Secret du Coffre' : 'Etoile du Matin')
      || item.displayTitle === (vault ? 'Secret du Coffre' : 'Étoile du Matin'));
    return manga?.chapters?.find(chapter => chapter.name === 'Chapitre 01') || null;
  }, privateSeries);
}

async function seedText(application, chapter, text, pageIndex = 0, locationId = chapter.locationId || chapter.id) {
  await application.evaluate(({ app }, { chapter, text, pageIndex, locationId }) => {
    const require = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
    require('./electron/services/derivedStore.cjs').upsertOcrPage({
      id: 'ocr-test-' + locationId + '-' + pageIndex, itemContentId: chapter.contentId,
      itemLocationId: locationId, pageRef: `${chapter.contentId || chapter.id}:${pageIndex}`,
      langCodes: ['fra'], textBody: text
    });
  }, { chapter, text, pageIndex, locationId });
}

async function openPreview({ page, librarySelector }, config) {
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  const chapter = page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: 'Chapitre 01' });
  const control = config.interfaceMode === 'kavita' ? chapter.getByRole('button', { name: /^Chapitre 01/ }) : chapter;
  await control.press('Enter');
  return page.locator('[data-reader-return-page="0"]');
}

async function focusViaTab(page, target) {
  for (let count = 0; count < 55; count++) {
    if (await target.evaluate(node => node === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function controlContrast(button) {
  return button.evaluate(node => {
    const brightness = color => color.match(/\d+/g).slice(0, 3).map(Number)
      .map(value => value / 255)
      .map(value => value < 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const { color, backgroundColor } = getComputedStyle(node);
    const values = [brightness(color), brightness(backgroundColor)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  });
}

async function testNativeAccessibility(application, testInfo) {
  if (process.platform !== 'win32' || process.env.SAWA_TEST_READER_UIA !== '1') return;
  const handle = await application.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().find(win => win.webContents.getURL().startsWith('file:')).getNativeWindowHandle().readBigUInt64LE().toString());
  const probe = async () => {
    try {
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', uiaScript, handle, 'Texte OCR de la page'],
        { windowsHide: true, timeout: 5000 });
      return JSON.parse(stdout);
    } catch (error) {
      return String(error.stderr || error.message).trim();
    }
  };
  await expect.poll(probe).toEqual({ type: 'ControlType.Button', keyboard: true, focused: true });
  await testInfo.attach('windows-uia', { contentType: 'application/json', body: JSON.stringify(await probe()) });
}

for (const config of interfaces) {
  test(`${config.name} rend les commandes, les pages et le texte OCR accessibles au clavier`, async ({}, testInfo) => {
    const profile = await prepareProfile(config);
    let running;
    try {
      running = await launchSawa(profile);
      const { page, application } = running;
      await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
      const chapter = await firstChapter(page);
      expect(chapter).toBeTruthy();
      await seedText(application, chapter, fixtureText);
      await seedText(application, chapter, 'AUTRE EXEMPLAIRE', 1, 'other-location');

      const firstThumb = await openPreview(running, config);
      await firstThumb.press('Enter');
      const reader = page.getByRole('region', { name: /Lecteur ·/ });
      await expect(reader).toBeFocused();
      await expect(reader.getByRole('status').filter({ hasText: 'Page 1 sur 4' })).toBeVisible();
      await expect(reader.getByRole('button', { name: 'Lecture automatique' })).toHaveAttribute('aria-pressed', 'false');
      await page.keyboard.press('h');

      const ocr = reader.getByRole('button', { name: 'Texte OCR de la page' });
      await focusViaTab(page, ocr);
      await expect.poll(() => ocr.evaluate(node => {
        const chrome = node.closest('.reader-toolbar, .reader-horizon-tool-rail, .kv-reader-bottom-overlay');
        const { outlineStyle, outlineWidth, transitionDuration } = getComputedStyle(node);
        return { outlineStyle, outlineWidth, transitionDuration, opacity: getComputedStyle(chrome).opacity };
      })).toEqual({ outlineStyle: 'solid', outlineWidth: '2px', transitionDuration: '0s', opacity: '1' });
      expect(await controlContrast(ocr)).toBeGreaterThanOrEqual(4.5);
      await testNativeAccessibility(application, testInfo);

      await ocr.press('Enter');
      const panel = reader.getByRole('complementary', { name: 'Texte OCR · page 1' });
      await expect(ocr).toHaveAttribute('aria-expanded', 'true');
      await expect(panel.getByRole('button', { name: 'Fermer le texte OCR' })).toBeFocused();
      await expect(panel.getByRole('region', { name: 'Transcription automatique' })).toHaveText(fixtureText);
      expect(await panel.ariaSnapshot()).toContain('La fenêtre est ouverte.');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(ocr).toBeFocused();
      await expect(reader.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();

      await page.keyboard.press('ArrowRight');
      await expect(reader.getByRole('status').filter({ hasText: 'Page 2 sur 4' })).toBeVisible();
      await ocr.press('Enter');
      await expect(reader.getByText('Aucun texte indexé pour cette page.', { exact: false })).toBeVisible();
      await expect(reader.getByText('AUTRE EXEMPLAIRE')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(firstThumb).toBeFocused();
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}

test('le texte OCR privé est inaccessible après verrouillage du coffre', async () => {
  const profile = await prepareProfile(interfaces[0], true);
  let running;
  try {
    running = await launchSawa(profile);
    const { page, application } = running;
    const chapter = await firstChapter(page, true);
    expect(chapter).toBeTruthy();
    await seedText(application, chapter, 'ALPHABET PRIVÉ');
    const result = await page.evaluate(async (id) => {
      const api = window.mangaAPI;
      const open = await api.getReaderOcrText(id, 0);
      const badIndex = await api.getReaderOcrText(id, -1);
      await api.lockVault();
      const locked = await api.getReaderOcrText(id, 0);
      return { open, badIndex, locked };
    }, chapter.id);
    expect(result).toEqual({ open: { text: 'ALPHABET PRIVÉ' }, badIndex: null, locked: null });
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});

test('le moteur OCR réel produit un relevé de fiabilité exploitable avant toute lecture vocale', async ({}, testInfo) => {
  test.skip(process.env.SAWA_TEST_READER_OCR !== '1', 'Activez la qualification du moteur OCR local en français.');
  const profile = await prepareProfile(interfaces[0]);
  let running;
  try {
    const corpus = await writeOcrCorpus(path.join(fixtureLibraryRoot(profile), 'Etoile du Matin', 'Chapitre 01'));
    running = await launchSawa(profile);
    const { page } = running;
    const chapter = await firstChapter(page);
    const ocr = await page.evaluate(() => window.mangaAPI.listOcrLanguages());
    const french = ocr.languages.find(language => /^(fr(?:-|$)|fra$)/i.test(language.code));
    expect(french).toBeTruthy();
    const started = await page.evaluate(({ chapterId, language }) => window.mangaAPI.enqueueOcr({
      chapterIds: [chapterId], languages: [language]
    }), { chapterId: chapter.id, language: french.code });
    expect(started.ok).toBe(true);
    await expect.poll(() => page.evaluate(async (jobId) => {
      const { jobs } = await window.mangaAPI.listJobs();
      const job = jobs.find(entry => entry.id === jobId);
      return job?.lastError || job?.status;
    }, started.job.id), { timeout: 45000 }).toBe('done');
    const samples = [];
    for (const [index, fixture] of corpus.entries()) {
      const pageText = await page.evaluate(({ id, index }) => window.mangaAPI.getReaderOcrText(id, index), { id: chapter.id, index });
      const actual = pageText?.text || '';
      samples.push({ sample: fixture.sample, actual, ...scoreOcr(fixture.expected, actual) });
    }
    const speech = await page.evaluate(async () => {
      const recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const readVoices = () => window.speechSynthesis?.getVoices() || [];
      if (window.speechSynthesis && !readVoices().length) {
        await new Promise(resolve => {
          const finish = () => {
            clearTimeout(timer);
            speechSynthesis.removeEventListener('voiceschanged', finish);
            resolve();
          };
          const timer = setTimeout(finish, 1500);
          speechSynthesis.addEventListener('voiceschanged', finish);
        });
      }
      const localRecognition = typeof recognition?.available === 'function'
        ? await Promise.race([
            recognition.available({ langs: ['fr-FR'], processLocally: true }).catch(error => error.name),
            new Promise(resolve => setTimeout(() => resolve('timeout'), 2500))
          ]) : 'api-unavailable';
      return {
        localFrenchVoices: readVoices().filter(voice => voice.localService && /^fr/i.test(voice.lang)).length,
        localRecognition
      };
    });
    const report = { engine: ocr.engineLabel, language: french.code, samples, speech };
    await testInfo.attach('ocr-reliability', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
    console.log(JSON.stringify(report));
    expect(samples[0].cer).toBeLessThanOrEqual(0.10);
    expect(samples[0].actual).toMatch(/étoile/i);
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});
