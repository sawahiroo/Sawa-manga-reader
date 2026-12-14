import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { CORE_DB_FILE } = require('../../electron/services/coreStore.cjs');

const interfaces = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic' },
  { name: 'Kavita', interfaceMode: 'kavita' }
];
const guest = 'guest';
const paper = 'Etoile du Matin';
const color = 'Etoile du Matin - Edition Couleur';
const customName = 'Mes lectures à terminer';

async function observe(page) {
  return page.evaluate(async () => {
    const { library, persisted } = await window.mangaAPI.bootstrap();
    return {
      mangas: library.allMangas.map(manga => ({
        id: manga.id, path: manga.path, percent: manga.progressPercent,
        chapters: manga.chapters.map(({ id, path }) => ({ id, path })),
        gaps: manga.chapterNumbering.gaps
      })),
      custom: Object.values(persisted.smartCollections).filter(collection => !collection.builtIn),
      status: await window.mangaAPI.getMigrationStatus()
    };
  });
}

async function writeProgress(page, manga, pageIndices) {
  await page.evaluate(async ({ mangaId, chapters, indices }) => {
    for (const [index, pageIndex] of indices.entries()) {
      const { ok } = await window.mangaAPI.saveReaderProgressV2({
        mangaId, chapterId: chapters[index].id, eventId: crypto.randomUUID(), pageCount: 4, pageIndex, mode: 'single'
      });
      if (!ok) throw new Error('Écriture de progression refusée');
    }
  }, { mangaId: manga.id, chapters: manga.chapters, indices: pageIndices });
  await page.reload();
}

async function openCollections(page, config) {
  const nav = page.locator(config.interfaceMode === 'kavita' ? '.kv-sidebar' : '.sawa-sidebar-nav-shell');
  await nav.getByText('Collections', { exact: true }).click();
  if (config.interfaceMode === 'sawa') await page.getByRole('button', { name: 'Collections intelligentes', exact: true }).click();
}

function card(page, id) {
  return page.locator(`[data-collection-id="${id}"]`);
}

async function checkCollection(page, id, expectedIds, leaveOpen = false) {
  const entry = card(page, id);
  await expect(entry).toContainText(`${expectedIds.length} manga`);
  await entry.getByRole('button').first().click();
  const entries = page.locator('[data-collection-results] [data-manga-id]');
  await expect(entries).toHaveCount(expectedIds.length);
  expect(await entries.evaluateAll(nodes => nodes.map(node => node.dataset.mangaId))).toEqual(expectedIds);
  if (!leaveOpen) await page.getByRole('button', { name: /^Retour(?: aux collections)?$/ }).click();
}

async function createCustom(page, config) {
  await page.getByRole('button', { name: config.interfaceMode === 'kavita' ? 'Nouvelle collection intelligente' : 'Smart collection', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom', { exact: true }).fill(customName);
  await dialog.getByLabel('Règle 1', { exact: true }).selectOption('nearly-finished');
  await dialog.getByLabel('Progression minimale (%)').fill('80');
  await dialog.getByRole('button', { name: 'Ajouter une regle' }).click();
  await dialog.getByLabel('Règle 2', { exact: true }).selectOption('completeness');
  await dialog.getByLabel('État de la numérotation locale').selectOption('continuous');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(customName, { exact: true })).toBeVisible();
}

for (const config of interfaces) {
  test(`COL-001 · ${config.name} répartit la reprise et la progression sur deux profils partageant les mêmes éditions`, async () => {
    const workspace = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 1 });
    const find = (snapshot, name) => snapshot.mangas.find(manga => path.basename(manga.path) === name);
    let running;
    const open = async (profileId) => {
      running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' }, profileId);
      return running.page;
    };
    const close = async () => {
      await running.application.close();
      running = null;
    };

    try {
      const state = readFixtureState(workspace);
      Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: 'single', autoNextChapter: false });
      state.progress = {};
      const guestDir = path.join(workspace, 'profiles', guest);
      await fs.mkdir(guestDir, { recursive: true });
      for (const series of [color, 'Secret du Coffre']) {
        const directory = path.join(fixtureLibraryRoot(workspace), series);
        await fs.rename(path.join(directory, 'Chapitre 02'), path.join(directory, 'Chapitre 04'));
      }
      await fs.writeFile(path.join(workspace, 'state.json'), JSON.stringify(state));
      await fs.writeFile(path.join(guestDir, 'state.json'), JSON.stringify({
        stateVersion: 7, categories: state.categories, ui: state.ui, workGroups: state.workGroups, vault: state.vault
      }));

      let page = await open('main');
      const first = await observe(page);
      const mainPaper = find(first, paper);
      const sharedColor = find(first, color);
      expect(find(first, 'Secret du Coffre')).toBeUndefined();
      expect(mainPaper.percent).toBe(0);
      expect(sharedColor.gaps).toEqual([{ from: 2, to: 2, volume: null, language: null }]);
      await writeProgress(page, mainPaper, [3, 3, 1]);
      const main = await observe(page);
      expect(main.status).toMatchObject({ activeProfileId: 'main', readingProgressBackend: 'sqlite', profileStateBackend: 'sqlite' });
      expect(find(main, paper).percent).toBe(83);

      await openCollections(page, config);
      await checkCollection(page, 'smart-nearly-finished', [mainPaper.id]);
      await checkCollection(page, 'smart-to-complete', [sharedColor.id]);
      await createCustom(page, config);
      const [custom] = (await observe(page)).custom;
      expect(custom).toMatchObject({ name: customName, rules: { conditions: [
        { key: 'nearly-finished', value: 80 }, { key: 'completeness', value: 'continuous' }
      ] } });
      await checkCollection(page, custom.id, [mainPaper.id]);
      await checkCollection(page, 'smart-continue', [mainPaper.id], true);
      await page.locator(`[data-collection-results] [data-manga-id="${mainPaper.id}"]`).click();
      const image = page.locator('.reader-shell, .kv-reader-shell').getByAltText('Page 2', { exact: true });
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.reader-shell, .kv-reader-shell')).toHaveCount(0);
      const kavita = config.interfaceMode === 'kavita';
      await page.locator(kavita ? '.kv-sidebar' : '.sawa-sidebar-nav-shell')
        .getByText(kavita ? 'Toutes les series' : 'Bibliotheque', { exact: true }).click();
      await close();

      page = await open(guest);
      const guestBefore = await observe(page);
      expect(guestBefore.status).toMatchObject({ activeProfileId: guest, readingProgressBackend: 'sqlite', profileStateBackend: 'sqlite' });
      expect(find(guestBefore, paper).chapters).toEqual(mainPaper.chapters);
      expect(find(guestBefore, color).chapters).toEqual(sharedColor.chapters);
      expect(find(guestBefore, 'Secret du Coffre')).toBeUndefined();
      expect(find(guestBefore, paper).percent).toBe(0);
      expect(guestBefore.custom).toEqual([]);
      await writeProgress(page, sharedColor, [1]);
      expect(find(await observe(page), color).percent).toBe(17);
      await openCollections(page, config);
      await checkCollection(page, 'smart-continue', [sharedColor.id]);
      await checkCollection(page, 'smart-nearly-finished', []);
      await checkCollection(page, 'smart-to-complete', [sharedColor.id]);
      await expect(card(page, custom.id)).toHaveCount(0);
      await close();

      page = await open('main');
      expect(find(await observe(page), color).percent).toBe(0);
      await openCollections(page, config);
      await checkCollection(page, 'smart-nearly-finished', [mainPaper.id]);
      await checkCollection(page, custom.id, [mainPaper.id], true);
      await page.getByRole('button', { name: 'Modifier', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const threshold = dialog.getByLabel('Progression minimale (%)');
      await threshold.fill('90');
      await expect(threshold).toHaveValue('90');
      await dialog.getByRole('button', { name: 'Enregistrer' }).click();
      await expect.poll(async () => (await observe(page)).custom.find(collection => collection.id === custom.id)?.rules.conditions[0].value).toBe(90);
      await expect(page.locator('[data-collection-results] [data-manga-id]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
      await expect(card(page, custom.id)).toHaveCount(0);
      expect((await observe(page)).custom).toEqual([]);
      await close();

      const db = new Database(path.join(workspace, CORE_DB_FILE), { readonly: true });
      try {
        const rows = db.prepare('SELECT profile_id, chapter_ref FROM profile_reading_progress ORDER BY profile_id, chapter_ref').all();
        expect(rows.filter(row => row.profile_id === 'main').map(row => row.chapter_ref)).toEqual(mainPaper.chapters.map(chapter => chapter.id).sort());
        expect(rows.filter(row => row.profile_id === guest).map(row => row.chapter_ref)).toEqual([sharedColor.chapters[0].id]);
      } finally {
        db.close();
      }
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(workspace);
    }
  });
}
