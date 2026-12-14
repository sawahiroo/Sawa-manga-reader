import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');
const interfaces = [
  { title: 'Horizon', interfaceMode: 'sawa', experience: 'horizon' },
  { title: 'Classique', interfaceMode: 'sawa', experience: 'classic' },
  { title: 'Kavita', interfaceMode: 'kavita', experience: 'horizon' }
];
const seriesTitle = 'Séquence LIB-001 日本語';
const groups = {
  'Tome 01': ['Chapitre 4', 'Bonus 3', 'Chapitre 2', 'Chapitre 1.5', 'Chapitre 1,50 - copie', 'Chapitre 1,05', 'Chapitre 01', 'Prologue'],
  'Volume 02': ['Chapitre 01']
};
const expected = ['Prologue', 'Chapitre 01', 'Chapitre 1,05', 'Chapitre 1,50 - copie', 'Chapitre 1.5', 'Chapitre 2', 'Bonus 3', 'Chapitre 4', 'Chapitre 01'];
const cards = '.chapter-grid .chapter-card, .kv-chapter-grid .kv-chapter-tile';
const readerTitle = '.reader-horizon-chapter-capsule select option:checked, .reader-chapter-select option:checked, .kv-reader-title span';

function prepare(config) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0 });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience: config.experience, readerMode: 'single' });
  state.ui.kavitaReaderSettings = { ...state.ui.kavitaReaderSettings, mode: 'single' };
  fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(state));
  const series = path.join(state.categories[0].path, seriesTitle);
  for (const [volume, names] of Object.entries(groups)) {
    for (const name of names) {
      const directory = path.join(series, volume, name);
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(path.join(directory, '001.png'), png);
    }
  }
  return profile;
}

for (const config of interfaces) {
  test(`${config.title} classe les chapitres par volume et lit les entrées de numéro partagé séparément`, async () => {
    const profile = prepare(config);
    let running;
    try {
      running = await launchSawa(profile);
      const { page, librarySelector } = running;
      await page.locator(`${librarySelector} [data-manga-id]`).filter({ hasText: seriesTitle }).click();
      await expect(page.locator(`${cards.split(', ').map(card => card + ' strong').join(', ')}`)).toHaveText(expected);
      await expect(page.locator('.chapter-volume-heading')).toHaveText(['Tome 1', 'Tome 2']);
      await expect(page.getByText('Doublon possible · 2 chapitres', { exact: true })).toHaveCount(2);
      await page.getByText('Ruptures de numérotation locales (1)', { exact: true }).click();
      await expect(page.getByText('Tome 1 · Numéro 3 sans chapitre reconnu', { exact: true })).toBeVisible();

      if (config.interfaceMode === 'kavita') {
        await page.getByRole('button', { name: 'Spéciaux', exact: true }).click();
        await expect(page.locator('.kv-chapter-tile strong')).toHaveText(['Prologue', 'Bonus 3']);
        await page.getByRole('button', { name: 'Storyline', exact: true }).click();
      }

      const pair = await page.evaluate(async (title) => {
        const { library } = await window.mangaAPI.bootstrap();
        const selected = library.allMangas.find(manga => manga.name === title).chapters;
        return selected.filter(chapter => chapter.numbering.duplicateCount === 2);
      }, seriesTitle);
      expect(pair.map(chapter => chapter.numbering.number)).toEqual(['1.5', '1.5']);
      expect(pair[0].id).not.toEqual(pair[1].id);
      expect(pair[0].contentId).toBe(pair[1].contentId);

      const secondCopy = page.locator(cards).filter({ hasText: 'Chapitre 1.5' });
      await secondCopy.click({ button: 'right', position: { x: 20, y: 20 } });
      await page.getByText('Ajouter à la file d’attente', { exact: true }).click();
      await expect.poll(async () => page.evaluate(async () => {
        const { persisted } = await window.mangaAPI.bootstrap();
        return persisted.readingQueue.at(-1)?.chapterId;
      })).toBe(pair[1].id);

      await secondCopy.click();
      await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
      await expect(page.locator(readerTitle).first()).toHaveText(/Chapitre 1\.5/);
      if (config.interfaceMode === 'kavita') {
        await page.keyboard.press('Control+ArrowRight');
      } else {
        await page.getByTitle('Chapitre suivant : Chapitre 2', { exact: true }).click();
      }
      await expect(page.locator(readerTitle).first()).toHaveText(/Chapitre 2/);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
