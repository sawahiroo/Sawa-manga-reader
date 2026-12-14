import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { CORE_DB_FILE } = require('../../electron/services/coreStore.cjs');
const interfaces = [['Horizon', 'sawa', 'horizon'], ['Classique', 'sawa', 'classic'], ['Kavita', 'kavita', undefined]];
const selectedPeriod = { from: '2026-03-29', to: '2026-03-29', timeZone: 'Europe/Paris' };

async function prepare(workspace, experience) {
  const state = readFixtureState(workspace);
  state.ui.sawaExperience = experience;
  const { mangaId, chapterId } = Object.values(state.progress)[0];
  const privateId = state.vault.privateMangaIds[0];
  state.metadata[mangaId].genres = ['Aventure', 'Évasion; "Mystère"'];
  state.metadata[privateId].genres = ['Genre confidentiel'];
  const tabs = state.session.workspaces[0].tabs;
  tabs.push({ ...tabs[0], id: 'stats-incognito', incognito: true });
  const guest = path.join(workspace, 'profiles', 'guest');
  await fs.mkdir(guest, { recursive: true });
  await fs.writeFile(path.join(workspace, 'state.json'), JSON.stringify(state));
  await fs.writeFile(path.join(guest, 'state.json'), JSON.stringify(state));
  return { mangaId, chapterId, privateId };
}

function seedEvents(workspace, { mangaId, chapterId, privateId }) {
  const db = new Database(path.join(workspace, CORE_DB_FILE));
  try {
    const insert = db.prepare('INSERT INTO reading_events VALUES (?, ?, 1, ?, ?, ?, ?, ?)');
    db.transaction(() => {
      insert.run('main', randomUUID(), mangaId, chapterId, 0, '2026-03-28T22:59:55.000Z', 0);
      insert.run('main', randomUUID(), mangaId, chapterId, 1, '2026-03-28T23:00:05.000Z', 10_000);
      insert.run('main', randomUUID(), mangaId, chapterId, 2, '2026-03-28T23:00:20.000Z', 15_000);
      insert.run('main', randomUUID(), privateId, 'vault-chapter', 0, '2026-03-28T23:00:30.000Z', 9000);
    })();
  } finally {
    db.close();
  }
}

function navigate(page, mode, dashboard = true) {
  const kavita = mode === 'kavita';
  const nav = page.locator(kavita ? '.kv-sidebar' : '.sawa-sidebar-nav-shell');
  return nav.getByText(dashboard ? (kavita ? 'Accueil' : 'Dashboard') : (kavita ? 'Toutes les series' : 'Bibliotheque'), { exact: true }).click();
}

function panel(page) {
  return page.getByRole('region', { name: 'Statistiques de lecture' });
}

async function selectPeriod(page, { from, to, timeZone }) {
  const report = panel(page);
  await report.getByLabel('Période', { exact: true }).selectOption('custom');
  await report.getByLabel('Du', { exact: true }).fill(from);
  await report.getByLabel('Au', { exact: true }).fill(to);
  await report.getByLabel('Fuseau horaire').selectOption(timeZone);
  await report.getByRole('button', { name: 'Appliquer', exact: true }).click();
}

async function libraryPath(page, id) {
  return page.evaluate(async ref => (await window.mangaAPI.bootstrap()).library.allMangas.find(manga => manga.id === ref)?.path, id);
}

for (const [name, mode, experience] of interfaces) {
  test(`STAT-002 · ${name} affiche et exporte uniquement les statistiques du profil`, async () => {
    const workspace = createIsolatedProfile({ interfaceMode: mode, mangaCount: 6, vaultMangaCount: 1 });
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
      const fixture = await prepare(workspace, experience);
      let page = await open('main');
      const sharedPath = await libraryPath(page, fixture.mangaId);
      seedEvents(workspace, fixture);

      const unlock = await page.evaluate(() => window.mangaAPI.setVaultPin('7624'));
      expect(unlock.payload.library.allMangas.some(manga => manga.id === fixture.privateId && manga.isPrivate)).toBe(true);
      await page.reload();
      await navigate(page, mode);
      const report = panel(page);
      await expect(report).toContainText('Aucune activité observée pour cette période');
      await expect(report.getByRole('button', { name: 'Exporter en CSV' })).toBeDisabled();

      await selectPeriod(page, selectedPeriod);
      await expect(report).toContainText('Du 29 mars 2026 au 29 mars 2026 · Europe/Paris');
      await expect(report.locator('.reading-statistics-totals').first().locator('dd')).toHaveText(['20 s', '1', '2', '1', '1']);
      await expect(report).toContainText('15 s de lecture en plus');
      const genres = report.getByRole('region', { name: 'Temps par genre' });
      await expect(genres.locator('li > span')).toHaveText(['Aventure', 'Évasion; "Mystère"']);
      await expect(genres.locator('li > strong')).toHaveText(['10 s', '10 s']);

      await selectPeriod(page, { ...selectedPeriod, from: '2026-03-28' });
      const calendar = report.getByRole('region', { name: 'Calendrier d’activité' });
      const march29 = calendar.getByRole('button', { name: '29 mars 2026 · 20 s' });
      await march29.focus();
      await page.keyboard.press('ArrowLeft');
      const march28 = calendar.getByRole('button', { name: '28 mars 2026 · 5 s' });
      await expect(march28).toBeFocused();
      await expect(march28).toHaveAttribute('aria-pressed', 'true');
      await expect(calendar.locator('.reading-statistics-day-detail dd')).toHaveText(['5 s', '1', '1', '1', '1']);

      const horizontalOverflow = () => report.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return [el, ...el.querySelectorAll('div, button, select, input, label, strong, span, section')]
          .filter(node => node.getBoundingClientRect().right > bounds.right + 2 || node.scrollWidth > node.clientWidth + 2)
          .slice(0, 6).map(node => `${node.tagName}.${node.className} ${node.scrollWidth}/${node.clientWidth}`);
      });
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 760 });
        await expect.poll(horizontalOverflow).toEqual([]);
      }
      for (const width of [375, 414]) {
        await report.evaluate((el, size) => { el.style.maxWidth = `${size}px`; }, width);
        await expect.poll(horizontalOverflow).toEqual([]);
      }
      await report.evaluate(el => { el.style.removeProperty('max-width'); });
      await selectPeriod(page, { ...selectedPeriod, timeZone: 'UTC' });
      await expect(report).toContainText('Aucune activité observée pour cette période');
      await expect(report.getByRole('button', { name: 'Exporter en CSV' })).toBeDisabled();
      await selectPeriod(page, selectedPeriod);

      const file = path.join(workspace, 'lecture.csv');
      const exportButton = report.getByRole('button', { name: 'Exporter en CSV' });
      await running.application.evaluate(({ dialog }) => {
        dialog.showSaveDialog = async () => ({ canceled: true });
      });
      await exportButton.click();
      await expect(report.getByRole('status')).toHaveText('Export annulé.');
      await expect(fs.stat(file)).rejects.toMatchObject({ code: 'ENOENT' });
      await running.application.evaluate(({ dialog }, target) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
      }, file);
      await exportButton.click();
      await expect(report.getByRole('status')).toHaveText('Export enregistré · lecture.csv');
      const csv = await fs.readFile(file, 'utf8');
      expect(csv.startsWith('\uFEFF"type";')).toBe(true);
      expect(csv.match(/\r\n/g)).toHaveLength(5);
      expect(csv).toContain('"total";"2026-03-29";"2026-03-29";"Europe/Paris";;;20000;2;1;1;1');
      expect(csv).toContain('"Évasion; ""Mystère""";10000');
      for (const privateValue of ['Genre confidentiel', fixture.privateId, fixture.mangaId, sharedPath]) expect(csv).not.toContain(privateValue);

      const deniedFile = path.join(workspace, 'lecture-invalidee.csv');
      await running.application.evaluate(({ dialog }, target) => {
        dialog.showSaveDialog = () => new Promise(resolve => {
          globalThis.finishStatisticsDialog = () => resolve({ canceled: false, filePath: target });
        });
      }, deniedFile);
      await exportButton.click();
      await expect.poll(() => running.application.evaluate(() => typeof globalThis.finishStatisticsDialog)).toBe('function');
      await page.locator('[data-tab-id="stats-incognito"]').click();
      await navigate(page, mode);
      await expect(panel(page)).toHaveCount(0);
      await running.application.evaluate(() => globalThis.finishStatisticsDialog());
      expect(await page.evaluate(period => window.mangaAPI.exportReadingStatistics(period), selectedPeriod)).toMatchObject({ ok: false });
      await expect(fs.stat(deniedFile)).rejects.toMatchObject({ code: 'ENOENT' });
      await navigate(page, mode, false);
      await close();

      page = await open('guest');
      expect(await libraryPath(page, fixture.mangaId)).toBe(sharedPath);
      await navigate(page, mode);
      await expect(panel(page)).toContainText('Aucune activité observée');
      await selectPeriod(page, selectedPeriod);
      await expect(panel(page)).toContainText('29 mars 2026');
      await expect(panel(page).locator('.reading-statistics-totals').first().locator('dd')).toHaveText(['0 s', '0', '0', '0', '0']);
      await expect(panel(page).getByRole('button', { name: 'Exporter en CSV' })).toBeDisabled();
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(workspace);
    }
  });
}
