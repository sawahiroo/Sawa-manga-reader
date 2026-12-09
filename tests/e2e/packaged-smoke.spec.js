import fs from 'node:fs';
import path from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, removeIsolatedProfile } from './electronFixture.js';

const executablePath = String(process.env.SAWA_PACKAGED_EXE || '').trim();

test('l executable empaquete migre un profil historique vers v7', async () => {
  test.skip(!executablePath, 'Definir SAWA_PACKAGED_EXE pour le smoke test du paquet.');
  const profile = createIsolatedProfile({
    interfaceMode: 'sawa',
    mangaCount: 40,
    vaultUnlocked: true,
    vaultMangaCount: 12,
    workbenchMangaCount: 20
  });
  let application = null;
  try {
    application = await electron.launch({
      executablePath: path.resolve(executablePath),
      env: {
        ...process.env,
        SAWA_USER_DATA_PATH: profile,
        SAWA_PERF_DIAGNOSTICS: '1'
      }
    });
    await application.firstWindow();
    await expect.poll(() => application.windows().some((window) => window.url().startsWith('file:')), {
      timeout: 20_000,
      message: 'La fenêtre principale empaquetée doit remplacer le splash screen.'
    }).toBe(true);
    const page = application.windows().find((window) => window.url().startsWith('file:'));
    await expect(page.locator('.app-shell')).toBeVisible({ timeout: 20_000 });
    const snapshot = await page.evaluate(() => window.mangaAPI.bootstrap());
    expect(snapshot.persisted).toMatchObject({ version: 7, stateVersion: 7 });
    expect(snapshot.library.allMangas.length).toBeGreaterThan(0);
    const providers = await page.evaluate(() => window.mangaAPI.listMetadataProviders());
    expect(providers.map((provider) => provider.id)).toEqual(expect.arrayContaining(['mangadex', 'anilist', 'nhentai', 'imhentai', 'hentaiera']));
    await page.locator('.sawa-sidebar-nav-menu .ps-menu-button').filter({ hasText: /Atelier/i }).click();
    await expect(page.locator('.workbench-v2')).toBeVisible();
  } finally {
    await application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});

test('le paquet importe une bibliothèque neuve et ouvre un chapitre', async () => {
  test.skip(!executablePath, 'Definir SAWA_PACKAGED_EXE pour le smoke test du paquet.');
  const profile = createIsolatedProfile({ mangaCount: 6 });
  fs.unlinkSync(path.join(profile, 'state.json'));
  let application;
  try {
    application = await electron.launch({
      executablePath: path.resolve(executablePath),
      env: { ...process.env, SAWA_USER_DATA_PATH: profile }
    });
    await expect.poll(() => application.windows().some((window) => window.url().startsWith('file:'))).toBe(true);
    const page = application.windows().find((window) => window.url().startsWith('file:'));
    await expect(page.locator('.app-shell, .kv-app').first()).toBeVisible();
    const initial = await page.evaluate(() => window.mangaAPI.bootstrap());
    expect(initial.persisted.categories).toHaveLength(0);

    await application.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, fixtureLibraryRoot(profile));
    await page.evaluate(() => window.mangaAPI.addCategories());
    const imported = await page.evaluate(() => window.mangaAPI.bootstrap());
    expect(imported.persisted.categories).toHaveLength(1);
    const chapter = imported.library.allMangas[0].chapters[0];
    const pages = await page.evaluate((chapterPath) => window.mangaAPI.getChapterPages(chapterPath), chapter.path);
    expect(pages).toHaveLength(4);
    const imageLoaded = await page.evaluate((url) => new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image.naturalWidth > 0);
      image.onerror = () => resolve(false);
      image.src = url;
    }), pages[0].src);
    expect(imageLoaded).toBe(true);
    const addon = await page.evaluate(() => window.mangaAPI.installPlugin('sources-web'));
    expect(addon.ok, addon.error).toBe(true);
  } finally {
    await application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});
