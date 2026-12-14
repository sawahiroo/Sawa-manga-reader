import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const require = createRequire(import.meta.url);
const { ZipFile } = require('yazl');
const sharp = require('sharp');

async function writeBook(file, assets, { fixed = true } = {}) {
  const zip = new ZipFile();
  const written = pipeline(zip.outputStream, fs.createWriteStream(file));
  const add = (name, content) => zip.addBuffer(Buffer.from(content), name, { compress: name !== 'mimetype' });
  add('mimetype', 'application/epub+zip');
  add('META-INF/container.xml', '<container><rootfiles><rootfile full-path="Comic 日本語/pack.opf"/></rootfiles></container>');
  add('Comic 日本語/pack.opf', `<package version="3.0">
    <metadata><meta property="rendition:layout">${fixed ? 'pre-paginated' : 'reflowable'}</meta></metadata>
    <manifest>
      <item id="first" href="20.xhtml" media-type="application/xhtml+xml"/>
      <item id="second" href="02.svg" media-type="image/svg+xml"/>
      <item id="art" href="illustration.webp" media-type="image/webp"/>
      <item id="style" href="page.css" media-type="text/css"/>
    </manifest><spine><itemref idref="first"/><itemref idref="second"/></spine></package>`);
  add('Comic 日本語/20.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml">
    <head><meta name="viewport" content="width=120,height=80"/><link rel="stylesheet" href="page.css"/></head>
    <body><script>window.sawaFixtureScript = true</script><img src="https://invalid.example/remote.png"/>
      <img class="art" src="illustration.webp"/>
      <p style="left:25px;top:56px;font-size:10px">Texte fixe</p>
    </body></html>`);
  add('Comic 日本語/02.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 64 96">
    <image href="illustration.webp" x="10" y="32" width="64" height="48"/>
    <rect x="14" y="92" width="16" height="12" fill="#4040ff"/>
    <image href="../../outside.webp"/>
  </svg>`);
  add('Comic 日本語/page.css', '.art { left: 20px; top: 10px; width: 40px; height: 40px; }');
  add('Comic 日本語/illustration.webp', assets.webp);
  zip.end();
  await written;
}

test('reads static EPUB in spine order, verifies integrity and decodes AVIF and WebP', async () => {
  const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  let running;
  try {
    const root = path.join(readFixtureState(profile).categories[0].path, 'Format fixe 日本語');
    fs.mkdirSync(root);
    const pipeline = sharp({ create: { width: 20, height: 20, channels: 3, background: '#ef2020' } });
    const webp = await pipeline.clone().webp({ lossless: true }).toBuffer();
    const fixed = path.join(root, '1 EPUB fixe.epub');
    await writeBook(fixed, { webp });
    await writeBook(path.join(root, '2 EPUB ajustable.epub'), { webp }, { fixed: false });
    const images = path.join(root, '3 Images');
    fs.mkdirSync(images);
    fs.writeFileSync(path.join(images, '01.webp'), webp);
    await pipeline.clone().avif().toFile(path.join(images, '02.avif'));

    running = await launchSawa(profile);
    const { page, application, librarySelector } = running;
    await page.locator(`${librarySelector} [data-manga-id]`).filter({ hasText: 'Format fixe' }).click();
    const chapter = label => page.locator('.chapter-grid .chapter-card').filter({ hasText: label });
    await chapter('2 EPUB ajustable').click();
    await expect(page.getByText(/Ce livre EPUB utilise une mise en page ajustable/)).toBeVisible();
    await page.getByRole('button', { name: 'Retour aux chapitres' }).click();
    await chapter('1 EPUB fixe').click();
    await expect(page.locator('.page-preview-grid .page-thumb')).toHaveCount(2);
    await page.getByRole('button', { name: 'Vérifier l’archive' }).click();
    await expect(page.getByText('Intégrité vérifiée. 7 entrées contrôlées.')).toBeVisible();
    const pages = await page.evaluate(file => window.mangaAPI.getChapterPages(file), fixed);
    expect(pages.map(item => item.archiveEntryName)).toEqual(['Comic 日本語/20.xhtml', 'Comic 日本語/02.svg']);
    const renderRaster = async (url) => {
      const sample = await application.evaluate(async ({ net }, resource) => {
        const response = await net.fetch(resource);
        return [...new Uint8Array(await response.arrayBuffer())];
      }, url);
      return sharp(Buffer.from(sample)).raw().toBuffer({ resolveWithObject: true });
    };
    const raster = await renderRaster(pages[0].src);
    expect([raster.info.width, raster.info.height]).toEqual([120, 80]);
    const pixel = (raster, x, y) => {
      const offset = (y * raster.info.width + x) * raster.info.channels;
      return [...raster.data.subarray(offset, offset + 3)];
    };
    expect(pixel(raster, 5, 5)).toEqual([255, 255, 255]);
    expect(pixel(raster, 30, 20)).toEqual([239, 32, 32]);
    expect(pixel(await renderRaster(pages[1].src), 8, 75)).toEqual([64, 64, 255]);
    await page.locator('.page-preview-grid .page-thumb').nth(1).click();
    const reader = page.locator('.reader-stage img.reader-page');
    await expect.poll(() => reader.evaluate(image => [image.naturalWidth, image.naturalHeight])).toEqual([64, 96]);
    expect(await page.evaluate(() => globalThis.sawaFixtureScript)).toBeUndefined();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Retour aux chapitres' }).click();
    await chapter('3 Images').click();
    const media = await page.evaluate(async file => {
      const result = [];
      for (const { src, name } of await window.mangaAPI.getChapterPages(file)) {
        const image = new Image();
        image.src = src;
        await image.decode();
        result.push([name, image.naturalWidth]);
      }
      return result;
    }, images);
    expect(media).toEqual([['01.webp', 20], ['02.avif', 20]]);
  } finally {
    await running?.application?.close().catch(() => {});
    await removeIsolatedProfile(profile);
  }
});
