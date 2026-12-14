import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const { ZipFile } = require('yazl');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');

for (const backend of ['node', 'native']) {
  test(`lists and displays CBZ pages in Electron with the ${backend} catalog`, async () => {
    test.skip(backend === 'native' && process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1', 'Compile the optional archive addon.');
    const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
    let running;
    try {
      const { categories } = readFixtureState(profile);
      const seriesPath = path.join(categories[0].path, 'Archive 日本語');
      fs.mkdirSync(seriesPath);
      const chapterPath = path.join(seriesPath, 'Chapitre 日本語.cbz');
      const zip = new ZipFile();
      const written = pipeline(zip.outputStream, fs.createWriteStream(chapterPath));
      zip.addBuffer(png, 'pages/10.png');
      zip.addBuffer(png, 'pages/2.png');
      zip.addBuffer(Buffer.from('<ComicInfo/>'), 'ComicInfo.xml');
      zip.end();
      await written;

      running = await launchSawa(profile, { SAWA_NATIVE_ARCHIVE: backend === 'native' ? '1' : '0' });
      const selectedCatalog = await running.application.evaluate(({ app }, archivePath) => {
        const require = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
        return require('./electron/services/archiveWorkerClient.cjs').catalogArchive(archivePath);
      }, chapterPath);
      expect(selectedCatalog).toMatchObject({ version: 1, backend });
      const rendered = await running.page.evaluate(async (archivePath) => {
        const requestId = crypto.randomUUID();
        const pending = window.mangaAPI.getChapterPages(archivePath, { requestId, priority: 'background' });
        await window.mangaAPI.cancelChapterPages(requestId);
        const cancelled = await pending;
        const pages = await window.mangaAPI.getChapterPages(archivePath, { requestId: crypto.randomUUID() });
        const image = new Image();
        image.src = pages[0]?.src;
        await image.decode();
        const preview = new Image();
        const previewUrl = new URL(pages[1].src);
        previewUrl.searchParams.set('thumbnail', '1');
        preview.src = previewUrl.href;
        await preview.decode();
        return { cancelled, names: pages.map((page) => page.archiveEntryName), width: image.naturalWidth, previewWidth: preview.naturalWidth };
      }, chapterPath);
      expect(rendered).toEqual({ cancelled: [], names: ['pages/2.png', 'pages/10.png'], width: 1, previewWidth: 1 });
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
