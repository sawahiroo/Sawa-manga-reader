import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const interfaces = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon', readerMode: 'single' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic', readerMode: 'double' },
  { name: 'Kavita', interfaceMode: 'kavita', readerMode: 'webtoon' }
];

function prepareProfile(config, autoNextChapter = false) {
  const { interfaceMode, sawaExperience, readerMode } = config;
  const profile = createIsolatedProfile({ interfaceMode, mangaCount: 6 });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience, readerMode, autoNextChapter });
  state.ui.kavitaReaderSettings = { ...state.ui.kavitaReaderSettings, mode: readerMode };
  fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(state));
  return profile;
}

function findChapter(page, name) {
  return page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: name }).first();
}

async function openSeries({ page, librarySelector }) {
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  await expect(findChapter(page, 'Chapitre 01')).toBeVisible();
}

async function openFirstPage(page) {
  await findChapter(page, 'Chapitre 01').click();
  await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
  await expect(page.locator('.reader-shell, .kv-reader-shell').first()).toBeVisible();
}

function chapterTitle(page) {
  return page.locator('.reader-horizon-chapter-capsule select option:checked, .reader-chapter-select option:checked, .kv-reader-title span').first();
}

for (const config of interfaces) {
  test(`${config.name} conserve la file d’attente après réorganisation et relance`, async () => {
    const profile = prepareProfile(config);
    let running;
    try {
      running = await launchSawa(profile);
      let { page } = running;
      await openSeries(running);
      for (const chapter of ['Chapitre 01', 'Chapitre 02']) {
        const card = findChapter(page, chapter);
        await card.scrollIntoViewIfNeeded();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await card.click({ button: 'right', position: { x: 24, y: 24 } });
        if (config.interfaceMode === 'sawa') await page.locator('.detail-view').dispatchEvent('scroll');
        const addToQueue = page.getByText('Ajouter à la file d’attente', { exact: true });
        await expect(addToQueue).toBeVisible();
        await addToQueue.click();
      }
      await page.getByRole('button', { name: 'File d’attente', exact: true }).click();
      let drawer = page.getByRole('dialog', { name: 'File d’attente' });
      await expect(drawer.locator('.queue-item-copy small')).toHaveText(['Chapitre 02', 'Chapitre 01']);
      await drawer.getByRole('button', { name: /Réordonner.*Chapitre 02/ }).focus();
      await page.keyboard.press('Space');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      await expect(drawer.locator('.queue-item-copy small')).toHaveText(['Chapitre 01', 'Chapitre 02']);
      await running.application.close();

      running = await launchSawa(profile);
      ({ page } = running);
      await page.getByRole('button', { name: 'File d’attente', exact: true }).click();
      drawer = page.getByRole('dialog', { name: 'File d’attente' });
      await expect(drawer.locator('.queue-item-copy small')).toHaveText(['Chapitre 01', 'Chapitre 02']);
      await drawer.locator('.queue-item-card').last().getByRole('button', { name: 'Épingler' }).click();
      await expect(drawer.locator('.queue-item-copy small')).toHaveText(['Chapitre 02', 'Chapitre 01']);
      await drawer.locator('.queue-item-card').last().getByRole('button', { name: 'Retirer' }).click();
      await expect(drawer.locator('.queue-item-card')).toHaveCount(1);
      await drawer.getByRole('button', { name: 'Ouvrir', exact: true }).click();
      await expect(chapterTitle(page)).toContainText('Chapitre 02');
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });

  test(`${config.name} enchaîne au dernier écran en mode ${config.readerMode}`, async () => {
    const profile = prepareProfile(config, true);
    let running;
    try {
      running = await launchSawa(profile);
      const { page } = running;
      await openSeries(running);
      if (config.readerMode === 'webtoon') {
        await page.addStyleTag({ content: '.kv-reader-webtoon .kv-reader-page { height: 1100px !important; width: 650px !important; object-fit: contain; }' });
      }
      await openFirstPage(page);
      await expect(chapterTitle(page)).toContainText('Chapitre 01');
      if (config.readerMode === 'webtoon') {
        const help = page.getByRole('button', { name: 'Aide', exact: true });
        await help.click();
        await expect(page.getByText('Raccourcis de lecture', { exact: true })).toBeVisible();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await help.press('Escape');
        await expect(page.getByText('Raccourcis de lecture', { exact: true })).toHaveCount(0);
        const webtoon = page.locator('.kv-reader-webtoon');
        await expect.poll(() => webtoon.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(2000);
        await webtoon.evaluate((element) => { element.scrollTop = element.scrollHeight - element.clientHeight - 200; });
        await expect(chapterTitle(page)).toContainText('Chapitre 01');
        await webtoon.evaluate((element) => { element.scrollTop = element.scrollHeight; });
      } else {
        await page.keyboard.press('ArrowRight');
        await expect(page.getByAltText('Page 2', { exact: true })).toBeVisible();
        if (config.readerMode === 'single') {
          await page.keyboard.press('ArrowRight');
          await expect(page.getByAltText('Page 3', { exact: true })).toBeVisible();
        }
        await page.keyboard.press('ArrowRight');
      }
      await expect(chapterTitle(page)).toContainText('Chapitre 02');
      await expect(page.getByAltText('Page 1', { exact: true }).first()).toBeVisible();
      await expect.poll(async () => {
        const snapshot = await page.evaluate(() => window.mangaAPI.bootstrap());
        return Object.values(snapshot.persisted.progress).some((entry) => entry.pageIndex === 3 && entry.pageCount === 4);
      }).toBe(true);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}

test('sans lecture continue, le lecteur conserve la dernière page du chapitre', async () => {
  const profile = prepareProfile(interfaces[0]);
  let running;
  try {
    running = await launchSawa(profile);
    const { page } = running;
    await openSeries(running);
    await openFirstPage(page);
    for (const pageNumber of [2, 3, 4]) {
      await page.keyboard.press('ArrowRight');
      await expect(page.getByAltText(`Page ${pageNumber}`, { exact: true })).toBeVisible();
    }
    await expect(chapterTitle(page)).toContainText('Chapitre 01');
    await page.getByRole('button', { name: 'Chapitre suivant', exact: true }).last().click();
    await expect(chapterTitle(page)).toContainText('Chapitre 02');
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});

test('la lecture continue enregistre un chapitre d’une page et s’arrête en fin de série', async () => {
  const profile = prepareProfile(interfaces[0], true);
  const seriesPath = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin');
  for (const chapter of ['Chapitre 02', 'Chapitre 03']) {
    for (const filename of ['002.png', '003.png', '004.png']) {
      fs.unlinkSync(path.join(seriesPath, chapter, filename));
    }
  }
  let running;
  try {
    running = await launchSawa(profile);
    const { page } = running;
    await openSeries(running);
    await openFirstPage(page);
    for (const pageNumber of [2, 3]) {
      await page.keyboard.press('ArrowRight');
      await expect(page.getByAltText(`Page ${pageNumber}`, { exact: true })).toBeVisible();
    }
    await page.keyboard.press('ArrowRight');
    await expect(chapterTitle(page)).toContainText('Chapitre 03');
    await expect(page.getByAltText('Page 1', { exact: true }).first()).toBeVisible();
    await expect(page.locator('[title="Aucun chapitre suivant"]').first()).toBeDisabled();
    await expect.poll(async () => page.evaluate(() => {
      return window.mangaAPI.bootstrap().then(({ library, persisted }) => {
        const chapters = library.allMangas[0].chapters;
        return persisted.progress[chapters.find((chapter) => chapter.name === 'Chapitre 02').id]?.pageCount;
      });
    })).toBe(1);
    await expect(chapterTitle(page)).toContainText('Chapitre 03');
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});
