import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const interfaces = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic' },
  { name: 'Kavita', interfaceMode: 'kavita' }
];
const reader = '.reader-shell, .kv-reader-shell';
const newTab = page => page.getByTitle('Nouvel onglet', { exact: true });

async function prepareProfile(config, mode) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0 });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: mode, autoHideReaderUI: false, autoNextChapter: false,
    kavitaReaderSettings: { ...state.ui.kavitaReaderSettings, mode, autoClose: false } });
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
  return profile;
}

function twoPagePdf() {
  const red = '1 0 0 rg 0 0 120 160 re f';
  const green = '0 1 0 rg 0 0 120 160 re f';
  const stream = content => `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 160] /Resources << >> /Contents 5 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 160] /Resources << >> /Contents 6 0 R >>',
    stream(red), stream(green)
  ];
  let document = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = document.length;
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return `${document}xref\n0 7\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${document.length}\n%%EOF\n`;
}

async function openChapter({ page, librarySelector }, chapterName) {
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: chapterName }).click();
  return page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button');
}

async function setPagedMode(page, config, double) {
  if (config.interfaceMode === 'kavita') {
    await page.locator(reader).getByTitle('Reglages', { exact: true }).click();
    await page.locator('.kv-reader-settings select').filter({ has: page.locator('option[value="double-ltr"]') })
      .selectOption(double ? 'double-ltr' : 'single');
    await page.locator(reader).getByTitle('Reglages', { exact: true }).click();
  } else if (config.sawaExperience === 'classic') {
    await page.locator(reader).getByTitle(double ? '2 pages (gauche → droite)' : '1 page', { exact: true }).click();
  } else {
    await page.locator('[data-reader-tool="settings"]').click();
    await page.getByRole('button', { name: double ? 'Double' : 'Simple', exact: true }).click();
    await page.getByRole('button', { name: 'Fermer les reglages', exact: true }).click();
  }
}

async function expectImages(page, numbers) {
  const images = page.locator(reader).locator('img[alt^="Page "]:visible');
  await expect(images).toHaveCount(numbers.length);
  for (const [index, number] of numbers.entries()) {
    const image = images.nth(index);
    await expect(image).toHaveAttribute('alt', `Page ${number}`);
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  }
  if (numbers.length === 2) {
    const boxes = await Promise.all([images.nth(0).boundingBox(), images.nth(1).boundingBox()]);
    expect(boxes[0].x + boxes[0].width).toBeLessThanOrEqual(boxes[1].x + 1);
  }
}

async function expectPdfColor(page, number, rgba) {
  const canvas = page.locator(reader).locator(`canvas[data-pdf-page-number="${number}"]`);
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate(node => Array.from(node.getContext('2d')
    .getImageData(Math.floor(node.width / 2), Math.floor(node.height / 2), 1, 1).data))).toEqual(rgba);
}

function activeTabId(page) {
  return page.locator('.browser-tab-active, .kv-tab.is-active').first().getAttribute('data-tab-id');
}

function webtoon(page) {
  return page.locator('.webtoon-stage, .kv-reader-webtoon');
}

async function readingPosition(stage, index) {
  return stage.evaluate((root, pageIndex) => {
    const target = root.querySelector(`[data-page-index="${pageIndex}"]`);
    if (!target) return null;
    return root.getBoundingClientRect().top + root.clientTop - target.getBoundingClientRect().top;
  }, index);
}

async function setReadingPosition(stage, index, offset) {
  const image = stage.getByAltText(`Page ${index + 1}`, { exact: true });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(node => node.naturalHeight)).toBe(900);
  await stage.evaluate((root, { index, offset }) => {
    const target = root.querySelector(`[data-page-index="${index}"]`);
    const top = root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientTop;
    root.scrollTo({ top: top + offset, behavior: 'instant' });
  }, { index, offset });
  await expectReadingPosition(stage, index, offset);
  await stage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

function expectReadingPosition(stage, index, offset) {
  return expect.poll(async () => {
    const position = await readingPosition(stage, index);
    return position == null ? Infinity : Math.abs(position - offset);
  }).toBeLessThanOrEqual(2);
}

async function waitForSavedPosition(page, tabId, anchor, offset) {
  await expect.poll(async () => {
    const state = await page.evaluate(async (id) => {
      const { persisted } = await window.mangaAPI.bootstrap();
      const tab = persisted.session.workspaces.flatMap(workspace => workspace.tabs).find(tab => tab.id === id);
      return tab?.stack.at(-1)?.readerState;
    }, tabId);
    return [state?.anchorPageIndex, Math.round(state?.intraPageOffset)];
  }).toEqual([anchor, offset]);
}

for (const config of interfaces) {
  test(`${config.name} displays single pages, correctly paired spreads and two rendered PDF pages`, async () => {
    const profile = await prepareProfile(config, 'single');
    let running;
    try {
      const pdf = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin', 'Chapitre 04 PDF é.pdf');
      await fs.writeFile(pdf, twoPagePdf());
      running = await launchSawa(profile);
      const { page } = running;
      const images = await openChapter(running, 'Chapitre 01');
      await images.first().click();
      await expectImages(page, [1]);
      await page.keyboard.press('ArrowRight');
      await expectImages(page, [2]);
      await setPagedMode(page, config, true);
      const kavita = config.interfaceMode === 'kavita';
      await expectImages(page, kavita ? [1, 2] : [2, 3]);
      await page.keyboard.press('ArrowRight');
      await expectImages(page, kavita ? [3, 4] : [4]);
      await page.keyboard.press('ArrowLeft');
      await expectImages(page, kavita ? [1, 2] : [2, 3]);
      await setPagedMode(page, config, false);

      await newTab(page).click();
      const pdfPages = await openChapter(running, 'Chapitre 04 PDF');
      await expect(pdfPages).toHaveCount(2);
      await pdfPages.first().click();
      await expectPdfColor(page, 1, [255, 0, 0, 255]);
      await page.keyboard.press('ArrowRight');
      await expectPdfColor(page, 2, [0, 255, 0, 255]);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });

  test(`${config.name} restores two independent Webtoon positions in the same chapter after tab switching and restart`, async () => {
    const profile = await prepareProfile(config, 'webtoon');
    let running;
    try {
      const chapter = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin', 'Chapitre 01');
      await Promise.all(Array.from({ length: 4 }, (_, index) => sharp({
        create: { width: 360, height: 900, channels: 3, background: { r: 30 + index * 45, g: 90, b: 160 } }
      }).png().toFile(path.join(chapter, `00${index + 1}.png`))));
      running = await launchSawa(profile);
      let { page } = running;
      let previews = await openChapter(running, 'Chapitre 01');
      await previews.first().click();
      const firstTab = await activeTabId(page);
      await setReadingPosition(webtoon(page), 1, 145);

      await newTab(page).click();
      await waitForSavedPosition(page, firstTab, 1, 145);
      previews = await openChapter(running, 'Chapitre 01');
      await previews.first().click();
      const secondTab = await activeTabId(page);
      expect(secondTab).not.toBe(firstTab);
      await setReadingPosition(webtoon(page), 0, 310);

      const activateTab = (id) => page.locator(`[data-tab-id="${id}"]`).click();
      await activateTab(firstTab);
      await expectReadingPosition(webtoon(page), 1, 145);
      await waitForSavedPosition(page, secondTab, 0, 310);
      await activateTab(secondTab);
      await expectReadingPosition(webtoon(page), 0, 310);
      await newTab(page).click();
      await expect(page.locator(running.librarySelector)).toBeVisible();
      await running.application.close();

      running = await launchSawa(profile);
      ({ page } = running);
      await activateTab(firstTab);
      await expectReadingPosition(webtoon(page), 1, 145);
      await activateTab(secondTab);
      await expectReadingPosition(webtoon(page), 0, 310);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
