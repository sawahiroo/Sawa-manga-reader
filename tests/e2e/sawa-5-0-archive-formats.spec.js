import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const { ZipFile } = require('yazl');
const fixtureDir = fileURLToPath(new URL('../fixtures/archive-formats/', import.meta.url));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');
const naturalOrder = ['pages 日本語/2 é.png', 'pages 日本語/10 é.png'];
const MiB = 1024 * 1024;
const limitMessage = 'Cette archive dépasse les limites de lecture de Sawa.';

async function writeZip(output, addEntries) {
  const zip = new ZipFile();
  const written = pipeline(zip.outputStream, fs.createWriteStream(output));
  addEntries(zip);
  zip.end();
  await written;
}

function openArchiveSeries(running) {
  return running.page.locator(`${running.librarySelector} [data-manga-id]`)
    .filter({ hasText: 'Archives 日本語' }).click();
}

function openChapter(running, label) {
  return running.page.locator('.chapter-grid .chapter-card').filter({ hasText: label }).click();
}

function verifyPages(page, archivePath, expected) {
  return expect(page.evaluate(async (file) => {
    const pages = await window.mangaAPI.getChapterPages(file);
    const widths = [];
    for (const { src } of pages) {
      const image = new Image();
      image.src = src;
      await image.decode();
      widths.push(image.naturalWidth);
    }
    return { names: pages.map((item) => item.archiveEntryName), widths };
  }, archivePath)).resolves.toEqual(expected);
}

async function expectPageLimit(running, archivePath) {
  const [src] = await running.page.evaluate(async (file) => {
    const pages = await window.mangaAPI.getChapterPages(file);
    return pages.map((page) => page.src);
  }, archivePath);
  expect(src).toBeTruthy();
  const status = await running.application.evaluate(async ({ net }, url) => {
    const response = await net.fetch(url);
    await response.body?.cancel();
    return response.status;
  }, src);
  expect(status).toBe(413);
}

for (const variant of ['zip', 'native']) {
  test(`imports, reads Unicode pages and enforces limits in the ${variant} archive reader`, async () => {
    test.skip(variant === 'native' && process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1', 'Compile the archive addon.');
    const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
    const { categories } = readFixtureState(profile);
    const series = path.join(categories[0].path, 'Archives 日本語');
    let running;
    try {
      fs.mkdirSync(series);
      if (variant === 'zip') {
        const archive = path.join(series, 'Chapitre ZIP 日本語.ZIP');
        const oversized = path.join(series, 'Limite ZIP 日本語.zip');
        await writeZip(archive, (zip) => {
          zip.addBuffer(png, naturalOrder[1]);
          zip.addBuffer(Buffer.from('notes'), 'notes.txt');
          zip.addBuffer(png, naturalOrder[0]);
        });
        await writeZip(oversized, (zip) => {
          const block = Buffer.alloc(MiB);
          function* blocks() {
            for (let i = 0; i < 97; i++) yield block;
          }
          zip.addReadStream(Readable.from(blocks()), 'large.png', { size: 97 * MiB });
        });
        running = await launchSawa(profile, { SAWA_NATIVE_ARCHIVE: '0' });
        await openArchiveSeries(running);
        await openChapter(running, 'Limite ZIP');
        await expect(running.page.getByText(limitMessage)).toBeVisible();
        await running.page.getByRole('button', { name: 'Retour aux chapitres' }).click();
        await openChapter(running, 'Chapitre ZIP');
        await expect(running.page.locator('.page-preview-grid .page-thumb')).toHaveCount(2);
        await running.page.locator('.page-preview-grid .page-thumb').first().click();
        await expect(running.page.locator('.reader-stage img.reader-page')).toBeVisible();
        await verifyPages(running.page, archive, { names: naturalOrder, widths: [1, 1] });
        await expectPageLimit(running, oversized);
        return;
      }

      const readable = [
        ['comic-solid.rar', '1 CBR 日本語.cbr', naturalOrder],
        ['comic-solid.7z', '2 CB7 日本語.cb7', naturalOrder],
        ['comic-rar4.rar', '3 RAR4 日本語.rar', naturalOrder],
        ['comic-solid.7z', '4 7z 日本語.7z', naturalOrder]
      ];
      const rejected = [
        ['page-limit.rar', '5 Limite RAR 日本語.rar'],
        ['page-limit.7z', '6 Limite 7z 日本語.7z'],
        ['encrypted-header.7z', '7 Archive chiffrée.cb7']
      ];
      for (const [fixture, destination] of [...readable, ...rejected]) {
        fs.copyFileSync(path.join(fixtureDir, fixture), path.join(series, destination));
      }

      running = await launchSawa(profile, { SAWA_NATIVE_ARCHIVE: '0' });
      await openArchiveSeries(running);
      await expect(running.page.locator('.chapter-grid .chapter-card')).toHaveCount(readable.length + rejected.length);
      for (const [, destination, names] of readable) {
        await verifyPages(running.page, path.join(series, destination), { names, widths: [2, 10] });
      }
      for (const [, destination] of rejected.slice(0, 2)) {
        await expectPageLimit(running, path.join(series, destination));
      }

      await openChapter(running, '5 Limite RAR');
      await expect(running.page.getByText(limitMessage)).toBeVisible();
      await running.page.getByRole('button', { name: 'Retour aux chapitres' }).click();
      await openChapter(running, '7 Archive chiffrée');
      await expect(running.page.getByText(/archive est chiffrée/)).toBeVisible();
      await running.page.getByRole('button', { name: 'Retour aux chapitres' }).click();
      for (const chapter of ['2 CB7', '1 CBR']) {
        await openChapter(running, chapter);
        await expect(running.page.locator('.page-preview-grid .page-thumb')).toHaveCount(2);
        await running.page.locator('.page-preview-grid .page-thumb').first().click();
        const image = running.page.locator('.reader-stage img.reader-page');
        await expect(image).toBeVisible();
        await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(2);
        await running.page.keyboard.press('Escape');
        await running.page.getByRole('button', { name: 'Retour aux chapitres' }).click();
      }
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
