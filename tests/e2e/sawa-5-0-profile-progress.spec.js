import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const { CORE_DB_FILE, createCoreStore } = require('../../electron/services/coreStore.cjs');
const { captureMigrationSnapshot, restoreMigrationSnapshot } = require('../../electron/services/migrationSnapshot.cjs');

async function observe(page, reference) {
  return page.evaluate(async ({ mangaId, chapterId }) => {
    const api = window.mangaAPI;
    const payload = await api.bootstrap();
    const manga = payload.library.allMangas.find((item) => item.id === mangaId);
    const chapter = manga?.chapters?.find((item) => item.id === chapterId);
    const detail = await api.getChapterDetail(chapterId);
    return {
      chapterPath: chapter?.path,
      progress: chapter?.progress,
      detailProgress: detail.chapter?.payload?.progress,
      recents: payload.persisted.recents,
      favorites: payload.persisted.favorites,
      collections: Object.values(payload.persisted.collections).map((collection) => collection.name),
      theme: payload.persisted.ui.theme,
      status: await api.getMigrationStatus()
    };
  }, reference);
}

test('isolates SQLite progress and personal state across two profiles sharing a chapter', async () => {
  const workspace = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  const guestId = 'guest';
  const guestDirectory = path.join(workspace, 'profiles', guestId);
  const snapshot = workspace + '-snapshot';
  const restored = workspace + '-restored';
  const original = readFixtureState(workspace);
  const savedProgress = Object.values(original.progress)[0];
  const reference = { mangaId: savedProgress.mangaId, chapterId: savedProgress.chapterId };
  const historicalCore = createCoreStore({ dbPath: path.join(workspace, CORE_DB_FILE) });
  try {
    historicalCore.migrateLegacySnapshot({ migrationId: 'stale-projection' });
  } finally {
    historicalCore.close();
  }
  fs.mkdirSync(guestDirectory, { recursive: true });
  fs.writeFileSync(path.join(guestDirectory, 'state.json'), JSON.stringify({
    stateVersion: 7,
    categories: original.categories,
    ui: { theme: 'dark-night' }
  }));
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
    let page = await open('main');
    const mainBefore = await observe(page, reference);
    expect(mainBefore.status).toMatchObject({
      activeProfileId: 'main', readingProgressBackend: 'sqlite', profileStateBackend: 'sqlite'
    });
    expect(mainBefore.progress.pageIndex).toBe(savedProgress.pageIndex);
    expect(mainBefore.detailProgress.pageIndex).toBe(savedProgress.pageIndex);
    expect(mainBefore.chapterPath).toBeTruthy();
    await running.application.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getFocusedWindow()?.focus();
    });
    await page.evaluate(async (ids) => {
      window.mangaAPI.setReaderTracking(ids);
      const progress = { ...ids, pageIndex: 1, pageCount: 4, mode: 'single', eventId: crypto.randomUUID() };
      await window.mangaAPI.updateProgressLight(progress);
      await window.mangaAPI.updateProgressLight(progress);
      window.mangaAPI.setReaderTracking(null);
      await window.mangaAPI.createCollection('Collection du profil principal');
    }, reference);
    const mainAfter = await observe(page, reference);
    expect(mainAfter.progress).toMatchObject({ pageIndex: 1, furthestPageIndex: 2 });
    expect(mainAfter.detailProgress.pageIndex).toBe(1);
    expect(mainAfter.recents[0]).toMatchObject({ ...reference, pageIndex: 1 });
    expect(mainAfter.favorites[reference.mangaId]).toBeTruthy();
    expect(mainAfter.collections).toContain('Collection du profil principal');
    const mainBackup = await page.evaluate(async () => (await window.mangaAPI.createBackup('main-fixture')).backup.path);
    await close();

    page = await open(guestId);
    const guestBefore = await observe(page, reference);
    expect(guestBefore.status).toMatchObject({
      activeProfileId: guestId, readingProgressBackend: 'sqlite', profileStateBackend: 'sqlite'
    });
    expect(guestBefore.chapterPath).toBe(mainBefore.chapterPath);
    expect(guestBefore.progress).toBeNull();
    expect(guestBefore.detailProgress).toBeNull();
    expect(guestBefore.favorites).toEqual({});
    expect(guestBefore.recents).toEqual([]);
    expect(guestBefore.collections).toEqual([]);
    const denied = await page.evaluate((file) => window.mangaAPI.restoreMigrationBackup(file), mainBackup);
    expect(denied.ok).toBe(false);
    await page.evaluate(async (ids) => {
      window.mangaAPI.setReaderTracking({ ...ids, incognito: true });
      await window.mangaAPI.saveReaderProgressV2({
        ...ids, profileId: 'main', pageIndex: 3, pageCount: 4, mode: 'single',
        anchorPageIndex: 2, intraPageOffset: 0.4, eventId: crypto.randomUUID()
      });
      window.mangaAPI.setReaderTracking(null);
      await window.mangaAPI.createCollection('Collection du profil invité');
      await window.mangaAPI.updateSettingsLight({ theme: 'sepia' });
    }, reference);
    const guestAfter = await observe(page, reference);
    expect(guestAfter.progress).toMatchObject({ pageIndex: 3, anchorPageIndex: 2, intraPageOffset: 0.4 });
    expect(guestAfter.recents[0]).toMatchObject({ ...reference, pageIndex: 3 });
    expect(guestAfter.collections).toEqual(['Collection du profil invité']);
    expect(guestAfter.theme).toBe('sepia');
    await close();

    const db = new Database(path.join(workspace, CORE_DB_FILE), { readonly: true });
    try {
      const readback = db.prepare(`
        SELECT profile_id, json_extract(payload_json, '$.pageIndex') AS page
        FROM profile_reading_progress WHERE chapter_ref = ? ORDER BY profile_id
      `).all(reference.chapterId);
      expect(readback).toEqual([{ profile_id: guestId, page: 3 }, { profile_id: 'main', page: 1 }]);
      expect(db.prepare('SELECT profile_id, version, page_index, active_ms FROM reading_events').all())
        .toEqual([{ profile_id: 'main', version: 1, page_index: 1, active_ms: 0 }]);
    } finally {
      db.close();
    }
    for (const directory of [workspace, guestDirectory]) {
      const readerFile = path.join(directory, 'user-data/reader.json');
      if (fs.existsSync(readerFile)) expect(JSON.parse(fs.readFileSync(readerFile, 'utf8'))).not.toHaveProperty('progress');
    }

    await captureMigrationSnapshot(workspace, snapshot, '5.0.2');
    await restoreMigrationSnapshot(snapshot, restored);
    running = await launchSawa(restored, { SAWA_PACKAGED_EXE: '' }, guestId);
    const guestRestored = await observe(running.page, reference);
    expect(guestRestored.progress).toMatchObject({ pageIndex: 3, intraPageOffset: 0.4 });
    expect(guestRestored.collections).toEqual(guestAfter.collections);
    expect(guestRestored.theme).toBe(guestAfter.theme);
    await close();

    page = await open(guestId);
    await page.evaluate((chapterId) => window.mangaAPI.resetChapterProgress(chapterId), reference.chapterId);
    expect((await observe(page, reference)).progress).toBeNull();
    await close();
    page = await open('main');
    const mainReopened = await observe(page, reference);
    expect(mainReopened.progress).toEqual(mainAfter.progress);
    expect(mainReopened.recents).toEqual(mainAfter.recents);
    expect(mainReopened.collections).toEqual(mainAfter.collections);
    expect(mainReopened.theme).toBe(mainAfter.theme);
    expect(mainReopened.theme).not.toBe(guestAfter.theme);
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(restored);
    await removeIsolatedProfile(snapshot);
    await removeIsolatedProfile(workspace);
  }
});

test('manages profiles in settings and restores a locked vault from the workspace snapshot', async () => {
  const workspace = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  const snapshot = workspace + '-snapshot';
  const restored = workspace + '-restored';
  let running;
  const pin = '7624';

  try {
    running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' });
    const { page } = running;
    await page.getByRole('button', { name: /Parametres/i }).last().click();
    const profiles = page.getByRole('region', { name: 'Profils' });
    await expect(profiles).toBeVisible();
    await profiles.getByRole('combobox', { name: 'Profil', exact: true }).selectOption('');
    await profiles.getByLabel('Nom du profil').fill('Invité de test');
    await profiles.getByLabel('Avatar').selectOption('🌙');
    await profiles.getByRole('button', { name: 'Créer le profil' }).click();
    await expect(profiles.getByRole('option', { name: '🌙 Invité de test' })).toHaveCount(1);
    const profileId = await profiles.getByRole('combobox', { name: 'Profil', exact: true }).inputValue();
    await profiles.getByLabel('Nom du profil').fill('Invité modifié');
    await profiles.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(profiles.getByRole('option', { name: '🌙 Invité modifié' })).toHaveCount(1);
    const configured = await page.evaluate((value) => window.mangaAPI.setVaultPin(value), pin);
    expect(configured.ok).toBe(true);
    const expectedMode = process.platform === 'win32' ? 'system' : 'basic';
    expect(configured.payload.persisted.vault.securityMode).toBe(expectedMode);
    await page.evaluate(() => window.mangaAPI.lockVault());

    await running.application.evaluate(({ app }) => {
      const require = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      require('./electron/services/derivedStore.cjs').upsertJob({
        id: 'profile-switch-job', status: 'running', kind: 'scan'
      });
    });
    const blockedSwitch = await page.evaluate((id) => window.mangaAPI.switchProfile(id), profileId);
    expect(blockedSwitch).toMatchObject({ ok: false, error: expect.stringContaining('tâches en cours') });
    const relaunchRequest = path.join(workspace, 'test-relaunch.json');
    await running.application.evaluate(({ app }, output) => {
      const require = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      require('./electron/services/derivedStore.cjs').removeJob('profile-switch-job');
      app.relaunch = (options) => process.getBuiltinModule('fs').writeFileSync(output, JSON.stringify(options));
    }, relaunchRequest);
    const switched = new Promise((resolve) => running.application.process().once('exit', resolve));
    await profiles.getByRole('button', { name: 'Ouvrir ce profil' }).click();
    await switched;
    const { args } = JSON.parse(fs.readFileSync(relaunchRequest, 'utf8'));
    expect(args).toContain(`--sawa-profile=${profileId}`);
    const nextProfile = args.find((entry) => entry.startsWith('--sawa-profile=')).split('=')[1];
    running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' }, nextProfile);
    expect(await running.page.evaluate(async () => (await window.mangaAPI.bootstrap()).persisted.vault.configured))
      .toBe(false);
    await running.application.close();
    running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' });
    const denied = await running.page.evaluate(() => window.mangaAPI.archiveProfile('main'));
    expect(denied.ok).toBe(false);
    await running.page.getByRole('button', { name: /Parametres/i }).last().click();
    const reopenedProfiles = running.page.getByRole('region', { name: 'Profils' });
    await reopenedProfiles.getByRole('combobox', { name: 'Profil', exact: true }).selectOption(profileId);
    running.page.once('dialog', (dialog) => dialog.accept());
    await reopenedProfiles.getByRole('button', { name: 'Retirer le profil' }).click();
    await expect(reopenedProfiles.getByRole('option', { name: '🌙 Invité modifié' })).toHaveCount(0);
    expect((await running.page.evaluate((id) => window.mangaAPI.switchProfile(id), profileId)).ok).toBe(false);
    await running.application.close();
    running = null;

    await captureMigrationSnapshot(workspace, snapshot, '5.0.2');
    await restoreMigrationSnapshot(snapshot, restored);
    running = await launchSawa(restored, { SAWA_PACKAGED_EXE: '' });
    const unlocked = await running.page.evaluate(async (value) => {
      const api = window.mangaAPI;
      const before = (await api.bootstrap()).persisted.vault;
      const bad = await api.unlockVault('0000');
      const good = await api.unlockVault(value);
      return { before, bad: bad.ok, unlocked: good.ok, mode: good.payload?.persisted.vault.securityMode };
    }, pin);
    expect(unlocked).toMatchObject({ before: { configured: true, locked: true }, bad: false, unlocked: true, mode: expectedMode });
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(restored);
    await removeIsolatedProfile(snapshot);
    await removeIsolatedProfile(workspace);
  }
});
