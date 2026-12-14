import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { CORE_DB_FILE } = require('../../electron/services/coreStore.cjs');
const reader = '.reader-shell, .kv-reader-shell';
const zero = { activeMs: 0, pages: 0, chapters: 0, works: 0, sessions: 0 };
const interfaces = [
  ['Horizon', 'sawa', 'horizon'], ['Classique', 'sawa', 'classic'], ['Kavita', 'kavita', undefined]
];

function statistics(page, period = { timeZone: 'Europe/Paris' }) {
  return page.evaluate(input => window.mangaAPI.getReadingStatistics(input), period);
}

async function prepare(workspace, sawaExperience) {
  const state = readFixtureState(workspace);
  Object.assign(state.ui, { sawaExperience, readerMode: 'single', autoNextChapter: false });
  const initial = Object.values(state.progress)[0];
  state.metadata[initial.mangaId].genres = ['Aventure', 'Fantaisie'];
  const tabs = state.session.workspaces[0].tabs;
  tabs.push({ ...tabs[0], id: 'alternate' }, { ...tabs[0], id: 'private-test', incognito: true });
  const guest = path.join(workspace, 'profiles', 'guest');
  await fs.mkdir(guest, { recursive: true });
  await fs.writeFile(path.join(workspace, 'state.json'), JSON.stringify(state));
  await fs.writeFile(path.join(guest, 'state.json'), JSON.stringify(state));
  return { ...initial, privateId: state.vault.privateMangaIds[0] };
}

async function openFirstPage(running, mangaId) {
  const { page, librarySelector } = running;
  await page.locator(`${librarySelector} [data-manga-id="${mangaId}"]`).click();
  await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: 'Chapitre 01' }).click();
  await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
  await expect(page.locator(reader).getByAltText('Page 1', { exact: true })).toBeVisible();
  await running.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
}

async function turnPage(page, number) {
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(reader).getByAltText(`Page ${number}`, { exact: true })).toBeVisible();
}

async function selectTab(page, index, id, librarySelector) {
  await page.keyboard.press(`Control+${index}`);
  await expect(page.locator(`[data-tab-id="${id}"]`)).toHaveClass(/browser-tab-active|is-active/);
  await expect(page.locator(`${librarySelector} [data-manga-id]`).first()).toBeVisible();
}

for (const [name, interfaceMode, sawaExperience] of interfaces) {
  test(`STAT-001 · ${name} ne cumule que la lecture publique active du profil courant`, async () => {
    const workspace = createIsolatedProfile({ interfaceMode, mangaCount: 6, vaultMangaCount: 1 });
    let running;
    const open = async (id) => {
      running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' }, id);
      return running.page;
    };
    const close = async () => {
      await running.application.close();
      running = null;
    };
    try {
      const { mangaId, chapterId, privateId } = await prepare(workspace, sawaExperience);
      let page = await open('main');
      const physicalPath = await page.evaluate(id => window.mangaAPI.bootstrap().then(data => data.library.allMangas.find(manga => manga.id === id)?.path), mangaId);
      expect(await statistics(page)).toMatchObject({ ok: true, available: true, totals: zero });
      expect(await statistics(page, { timeZone: 'Moon/Base' })).toMatchObject({ ok: false });

      await openFirstPage(running, mangaId);
      await expect.poll(async () => (await statistics(page)).totals.pages).toBe(1);
      await turnPage(page, 2);
      await expect.poll(async () => (await statistics(page)).totals.activeMs).toBeGreaterThan(0);
      const beforeBlur = (await statistics(page)).totals;
      await running.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].emit('blur'));
      await turnPage(page, 3);
      await expect.poll(async () => (await statistics(page)).totals).toEqual({
        activeMs: beforeBlur.activeMs, pages: 3, chapters: 1, works: 1, sessions: 2
      });

      await selectTab(page, 2, 'alternate', running.librarySelector);
      await openFirstPage(running, mangaId);
      await expect.poll(async () => (await statistics(page)).totals.sessions).toBe(3);
      await turnPage(page, 2);
      await expect.poll(async () => (await statistics(page)).totals.activeMs).toBeGreaterThan(beforeBlur.activeMs);
      const main = await statistics(page);
      expect(main.totals).toMatchObject({ pages: 3, chapters: 1, works: 1, sessions: 3 });
      expect(main.genres.map(row => row.genre).sort()).toEqual(['Aventure', 'Fantaisie']);
      expect(main.genres.reduce((sum, genre) => sum + genre.activeMs, 0)).toBe(main.totals.activeMs);

      await selectTab(page, 3, 'private-test', running.librarySelector);
      await openFirstPage(running, mangaId);
      await turnPage(page, 2);
      await page.keyboard.press('Escape');
      await expect(page.locator(reader)).toHaveCount(0);
      expect((await statistics(page)).totals).toEqual(main.totals);
      await close();

      // Vintage v1 rows on either side of midnight in Paris, plus a now-private work.
      const db = new Database(path.join(workspace, CORE_DB_FILE));
      try {
        const insert = db.prepare('INSERT INTO reading_events VALUES (?, ?, 1, ?, ?, ?, ?, ?)');
        insert.run('main', randomUUID(), mangaId, chapterId, 0, '2026-03-28T22:59:55.000Z', 0);
        insert.run('main', randomUUID(), mangaId, chapterId, 1, '2026-03-28T23:00:05.000Z', 10_000);
        insert.run('main', randomUUID(), privateId, 'vault-chapter', 1, '2026-03-28T23:00:10.000Z', 4000);
      } finally {
        db.close();
      }

      page = await open('guest');
      expect(await page.evaluate(id => window.mangaAPI.bootstrap().then(data => data.library.allMangas.find(manga => manga.id === id)?.path), mangaId)).toBe(physicalPath);
      expect((await statistics(page)).totals).toEqual(zero);
      await openFirstPage(running, mangaId);
      await expect.poll(async () => (await statistics(page)).totals.pages).toBe(1);
      expect((await statistics(page)).totals).toEqual({ activeMs: 0, pages: 1, chapters: 1, works: 1, sessions: 1 });
      await page.keyboard.press('Escape');
      await expect(page.locator(reader)).toHaveCount(0);
      await close();

      page = await open('main');
      expect((await statistics(page)).totals).toEqual(main.totals);
      const day = { from: '2026-03-29', to: '2026-03-29', timeZone: 'Europe/Paris' };
      const unlocked = await page.evaluate(() => window.mangaAPI.setVaultPin('7624'));
      expect(unlocked.payload.library.allMangas.some(manga => manga.id === privateId && manga.isPrivate)).toBe(true);
      expect((await statistics(page, day)).totals).toEqual({ activeMs: 5000, pages: 1, chapters: 1, works: 1, sessions: 1 });
      expect((await statistics(page, { ...day, timeZone: 'UTC' })).totals).toEqual(zero);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(workspace);
    }
  });
}
