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
const catalogue = [
  ['Etoile du Matin', 'Chroniques des îles', 'Fantaisie, Aventure'],
  ['Etoile du Matin - Edition Couleur', 'Les Carnets du juge', 'Mystère, Policier'],
  ['Secret du Coffre', 'Les Lettres scellées', 'Ésotérisme'],
  ['Serie Fixture 004', 'Atelier orbital', 'Science-fiction'],
  ['Serie Fixture 005', 'Balade sur le quai', 'Romance'],
  ['Serie Fixture 006', 'Les Îles de brume', 'Fantaisie, Aventure'],
  ['Serie Fixture 007', 'L’Énigme du canal', 'Mystère, Policier'],
  ['Serie Fixture 008', 'Orbite basse', 'Science-fiction'],
  ['Serie Fixture 009', 'Une lettre en hiver', 'Romance'],
  ['Serie Fixture 010', 'Le Buteur', 'Sport'],
  ['Serie Fixture 011', 'Un grimoire entrouvert', 'Ésotérisme'],
  ['Serie Fixture 012', 'Terres dérobées', 'Fantaisie'],
  ['Serie Fixture 013', 'La Forêt des songes', 'Fantaisie'],
  ['Serie Fixture 014', 'Le Train disparu', 'Mystere']
];
const [paper, detective, secret, scienceHistory, romanceHistory, island, investigation, orbit, winter,
  , , privateCandidate, forest, train] = catalogue.map(([, title]) => title);
const reader = '.reader-shell, .kv-reader-shell';

async function prepare(workspace, config) {
  const state = readFixtureState(workspace);
  const ids = Object.keys(state.metadata);
  Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: 'single', autoNextChapter: false });
  Object.assign(state, { workGroups: {}, progress: {}, recents: [], favorites: { [ids[2]]: true } });
  state.vault.privateMangaIds.push(ids[11]);
  const workspaceTabs = state.session.workspaces[0].tabs;
  workspaceTabs.push({ ...workspaceTabs[0], id: 'fixture-incognito', incognito: true });
  for (const [index, [folder, title, genre]] of catalogue.entries()) {
    state.metadata[ids[index]].title = title;
    const series = path.join(fixtureLibraryRoot(workspace), folder);
    const first = path.join(series, 'Chapitre 01');
    if (title === scienceHistory || title === romanceHistory) await fs.cp(first, path.join(series, 'Chapitre 02'), { recursive: true });
    if (genre) await fs.writeFile(path.join(first, 'ComicInfo.xml'), `<ComicInfo><Genre>${genre}</Genre></ComicInfo>`);
  }
  const guestDir = path.join(workspace, 'profiles', 'guest');
  await fs.mkdir(guestDir, { recursive: true });
  await fs.writeFile(path.join(workspace, 'state.json'), JSON.stringify(state));
  await fs.writeFile(path.join(guestDir, 'state.json'), JSON.stringify(state));
}

function navigate(page, config, dashboard) {
  const kavita = config.interfaceMode === 'kavita';
  const nav = page.locator(kavita ? '.kv-sidebar' : '.sawa-sidebar-nav-shell');
  const label = dashboard ? (kavita ? 'Accueil' : 'Dashboard') : (kavita ? 'Toutes les series' : 'Bibliotheque');
  return nav.getByText(label, { exact: true }).click();
}

function suggestions(page) {
  return page.getByRole('region', { name: 'Suggestions de lecture' });
}

async function readHabit(running, config, db, profileId, manga) {
  const { page, librarySelector } = running;
  const observations = db.prepare(`
    SELECT COUNT(*) AS pages, MAX(active_ms) AS activeMs FROM reading_events WHERE profile_id = ? AND chapter_ref = ?
  `);
  for (const chapter of manga.chapters) {
    await navigate(page, config, false);
    const card = page.locator(`${librarySelector} [data-manga-id="${manga.id}"]`);
    await card.click();
    await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: chapter.name }).click();
    await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
    await expect(page.locator(reader).getByAltText('Page 1', { exact: true })).toBeVisible();
    await running.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(reader).getByAltText('Page 2', { exact: true })).toBeVisible();
    await expect.poll(() => observations.get(profileId, chapter.id).pages).toBeGreaterThan(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(reader).getByAltText('Page 3', { exact: true })).toBeVisible();
    await expect.poll(() => observations.get(profileId, chapter.id).activeMs).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(page.locator(reader)).toHaveCount(0);
  }
}

async function publishedLibrary(page) {
  return page.evaluate(async () => (await window.mangaAPI.bootstrap()).library.allMangas.map(manga => ({
    title: manga.displayTitle, id: manga.id, path: manga.path, isPrivate: manga.isPrivate,
    chapters: manga.chapters.map(({ id, name }) => ({ id, name }))
  })));
}

async function expectRank(page, library, orderedTitles) {
  const expected = orderedTitles.map(title => library.find(manga => manga.title === title).id);
  await expect.poll(() => page.evaluate(async () => (await window.mangaAPI.listRecommendations()).map(result => result.mangaId))).toEqual(expected);
  const region = suggestions(page);
  await expect(region).toBeVisible();
  try {
    await expect.poll(() => region.locator('[data-manga-id]').evaluateAll(nodes => nodes.map(node => node.dataset.mangaId))).toEqual(expected);
  } catch (error) {
    await test.info().attach('recommendation-display', { body: await region.innerText(), contentType: 'text/plain' });
    throw error;
  }
}

for (const config of interfaces) {
  test(`COL-002 · ${config.name} recommande et explique des lectures différentes pour deux profils`, async () => {
    const workspace = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: catalogue.length, vaultMangaCount: 1 });
    let running;
    let db;
    const open = async (id) => {
      running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' }, id);
      return running.page;
    };
    const close = async () => {
      await running.application.close();
      running = null;
    };

    try {
      await prepare(workspace, config);
      let page = await open('main');
      const mainCatalogue = await publishedLibrary(page);
      expect(mainCatalogue.some(manga => manga.title === secret)).toBe(false);
      await navigate(page, config, true);
      await expect(suggestions(page)).toContainText('Les suggestions apparaissent');
      await expectRank(page, mainCatalogue, []);
      const mainFavorite = mainCatalogue.find(manga => manga.title === paper);
      await page.evaluate(id => window.mangaAPI.toggleFavorite(id), mainFavorite.id);
      await page.reload();
      await navigate(page, config, true);
      await expectRank(page, mainCatalogue, [island, forest]);

      db = new Database(path.join(workspace, CORE_DB_FILE), { readonly: true });
      await readHabit(running, config, db, 'main', mainCatalogue.find(manga => manga.title === scienceHistory));
      await navigate(page, config, true);
      await expectRank(page, mainCatalogue, [island, forest, orbit]);
      await expect(suggestions(page)).toContainText(`Aventure · Genre partagé avec ton favori « ${paper} »`);
      await expect(suggestions(page)).toContainText('Science-fiction · Genre de tes lectures régulières récentes');

      const unlocked = await page.evaluate(async () => {
        const api = window.mangaAPI;
        const result = await api.setVaultPin('7624');
        return { visiblePrivate: result.payload?.library.allMangas.filter(manga => manga.isPrivate).map(manga => manga.displayTitle),
          recommendations: await api.listRecommendations() };
      });
      expect(unlocked.visiblePrivate).toEqual(expect.arrayContaining([secret, privateCandidate]));
      expect(unlocked.recommendations.map(entry => entry.mangaId)).toEqual(
        [island, forest, orbit].map(title => mainCatalogue.find(manga => manga.title === title).id)
      );
      await page.locator('[data-tab-id="fixture-incognito"]').click();
      await navigate(page, config, true);
      await expect(suggestions(page)).toHaveCount(0);
      await page.locator('[data-tab-id="e2e-tab"]').click();
      await expectRank(page, mainCatalogue, [island, forest, orbit]);
      await navigate(page, config, false);
      await close();

      page = await open('guest');
      const guestCatalogue = await publishedLibrary(page);
      expect(guestCatalogue.map(({ id, path }) => [id, path])).toEqual(mainCatalogue.map(({ id, path }) => [id, path]));
      await navigate(page, config, true);
      await expect(suggestions(page)).toContainText('Les suggestions apparaissent');
      await expectRank(page, guestCatalogue, []);
      await page.evaluate(id => window.mangaAPI.toggleFavorite(id), guestCatalogue.find(manga => manga.title === detective).id);
      await page.reload();
      await readHabit(running, config, db, 'guest', guestCatalogue.find(manga => manga.title === romanceHistory));
      await navigate(page, config, true);
      await expectRank(page, guestCatalogue, [investigation, train, winter]);
      await expect(suggestions(page)).toContainText(`Genre partagé avec ton favori « ${detective} »`);
      await expect(suggestions(page)).toContainText('Romance · Genre de tes lectures régulières récentes');
      await expect(suggestions(page)).not.toContainText(paper);
      await suggestions(page).locator('[data-manga-id]').first().click();
      await expect(page.getByRole('heading', { name: investigation, exact: true })).toBeVisible();
      await navigate(page, config, false);
      await close();

      const records = db.prepare(`
        SELECT DISTINCT profile_id, series_ref FROM reading_events WHERE active_ms > 0 ORDER BY profile_id
      `).all();
      expect(records).toEqual([
        { profile_id: 'guest', series_ref: guestCatalogue.find(manga => manga.title === romanceHistory).id },
        { profile_id: 'main', series_ref: mainCatalogue.find(manga => manga.title === scienceHistory).id }
      ]);
      page = await open('main');
      await navigate(page, config, true);
      await expectRank(page, mainCatalogue, [island, forest, orbit]);
    } finally {
      db?.close();
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(workspace);
    }
  });
}
