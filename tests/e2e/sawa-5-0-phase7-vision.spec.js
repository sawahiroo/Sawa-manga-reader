import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import yazl from 'yazl';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const interfaces = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic' },
  { name: 'Kavita', interfaceMode: 'kavita' }
];
const reader = '.reader-shell, .kv-reader-shell';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const modelDir = process.env.SAWA_E2E_VISION_MODEL_DIR;

function panelSvg() {
  const marks = [[36, 36, 348, 445], [408, 36, 356, 445], [36, 520, 348, 445], [408, 520, 356, 445]].map(
    ([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white" stroke="#18181a" stroke-width="8"/>
      <path d="M${x + 24} ${y + 90} l260 30 m-260 51 l232 62 m-215 65 l203 52" stroke="#313136" stroke-width="8"/>`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#faf8ef"/>${marks.join('')}</svg>`;
}

function makePdf() {
  const contents = '0.9 g 0 0 120 160 re f 0 g 14 95 92 44 re S 14 24 92 45 re S';
  const entries = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 160] /Resources << >> /Contents 4 0 R >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`
  ];
  let doc = '%PDF-1.4\n';
  const offsets = entries.map((entry, index) => {
    const position = doc.length;
    doc += `${index + 1} 0 obj\n${entry}\nendobj\n`;
    return position;
  });
  return Buffer.from(`${doc}xref\n0 5\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${doc.length}\n%%EOF\n`);
}

async function prepare(config, incognito = false) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0, incognito });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: 'single', autoHideReaderUI: false,
    autoNextChapter: false, kavitaReaderSettings: { ...state.ui.kavitaReaderSettings, mode: 'single', autoClose: false } });
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
  const series = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin');
  const raster = await sharp(Buffer.from(panelSvg())).png().toBuffer();
  for (let index = 1; index <= 6; index += 1) {
    await fs.writeFile(path.join(series, 'Chapitre 01', `${String(index).padStart(3, '0')}.png`), raster);
  }
  const zip = new yazl.ZipFile();
  zip.addBuffer(raster, '01-étoile.png');
  zip.end();
  const chunks = [];
  for await (const chunk of zip.outputStream) chunks.push(chunk);
  await fs.writeFile(path.join(series, 'Chapitre 04.cbz'), Buffer.concat(chunks));
  await fs.writeFile(path.join(series, 'Chapitre 05.pdf'), makePdf());
  return { profile, file: path.join(series, 'Chapitre 01', '001.png'), originalHash: sha256(raster) };
}

async function openReader(running, chapterName = 'Chapitre 01') {
  const { page, librarySelector } = running;
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: chapterName }).click();
  await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
  await expect(page.locator(reader)).toBeVisible();
}

async function openVision(page) {
  await page.locator(reader).getByRole('button', { name: 'Vision', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Vision' });
  await expect(dialog.getByRole('button', { name: 'Fermer Vision' })).toBeFocused();
  return dialog;
}

async function leaveReader(page) {
  const dialog = page.getByRole('dialog', { name: 'Vision' });
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Fermer Vision' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator(reader)).not.toBeVisible();
}

for (const config of interfaces) {
  test(`Vision ${config.name} · détecte, corrige et restaure sans modifier la page`, async () => {
    const fixture = await prepare(config);
    let running;
    try {
      running = await launchSawa(fixture.profile, { SAWA_VISION_MODEL_DIR: '' });
      await openReader(running);
      const { page } = running;
      const dialog = await openVision(page);
      await dialog.getByRole('button', { name: 'Détecter les cases de la page' }).click();
      await expect(dialog.getByText('Case 1 / 4', { exact: true })).toBeVisible();
      await expect(dialog.getByAltText('Case agrandie')).toBeVisible();
      await dialog.getByLabel('Sens').selectOption('rtl');
      await dialog.getByRole('button', { name: 'Corriger les cases' }).click();
      const right = dialog.getByRole('button', { name: 'Case 1', exact: true });
      expect(parseFloat(await right.evaluate(node => node.style.left))).toBeGreaterThan(45);
      await dialog.getByRole('button', { name: 'Supprimer la case' }).click();
      await expect(dialog.getByText('Correction enregistrée.')).toBeVisible();
      await dialog.getByRole('button', { name: 'Détecter les cases de la page' }).click();
      await expect(dialog.getByRole('status')).toHaveText('1 page(s) traitée(s).');
      await expect(dialog.getByText('Case 1 / 3', { exact: true })).toBeVisible();

      await dialog.getByRole('button', { name: 'Restauration', exact: true }).click();
      await dialog.getByRole('button', { name: 'Restaurer la page', exact: true }).click();
      await expect.poll(() => dialog.getByAltText('Page restaurée').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
      await dialog.getByRole('button', { name: 'Appliquer dans le lecteur' }).click();
      if (config.sawaExperience === 'horizon') {
        await dialog.getByRole('button', { name: 'Restaurer le chapitre' }).click();
        await expect(dialog.getByRole('status')).toHaveText('6 page(s) traitée(s).');
        await dialog.getByRole('button', { name: 'Page suivante dans Vision' }).click();
        await dialog.getByRole('button', { name: 'Restaurer la page', exact: true }).click();
        await expect(dialog.getByText('Variante en cache', { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Page précédente dans Vision' }).click();
        await dialog.getByLabel('Préréglage').selectOption('line-art');
        await dialog.getByText('Ajustements de restauration', { exact: true }).click();
        await dialog.getByLabel('Modèle local', { exact: true }).check();
        await dialog.getByRole('button', { name: 'Restaurer la page', exact: true }).click();
        await expect(dialog.locator('[data-vision-inference]')).toHaveAttribute('data-vision-inference', 'model-unavailable');
      }
      await dialog.getByRole('button', { name: 'Fermer Vision' }).click();
      await expect(page.locator(reader).getByAltText('Page 1', { exact: true })).toHaveAttribute('src', /^blob:/);
      expect(sha256(await fs.readFile(fixture.file))).toBe(fixture.originalHash);
      await leaveReader(page);
      await running.application.close();
      running = await launchSawa(fixture.profile);
      if (!await running.page.locator(reader).isVisible()) await openReader(running);
      await expect((await openVision(running.page)).getByText('Correction manuelle', { exact: true })).toBeVisible();
    } finally {
      await running?.application.close();
      await removeIsolatedProfile(fixture.profile);
    }
  });
}

test('Vision annule un lot et lit réellement les pages CBZ et PDF', async () => {
  const fixture = await prepare(interfaces[0]);
  let running;
  try {
    running = await launchSawa(fixture.profile, { SAWA_VISION_MODEL_DIR: '' });
    await openReader(running);
    let dialog = await openVision(running.page);
    await dialog.getByRole('button', { name: 'Analyser le chapitre' }).click();
    await dialog.getByRole('button', { name: 'Annuler le traitement' }).click();
    await expect(dialog.getByText(/Traitement annulé/)).toBeVisible();
    await leaveReader(running.page);
    await running.application.close();
    running = await launchSawa(fixture.profile, { SAWA_VISION_MODEL_DIR: '' });
    await openReader(running, 'Chapitre 04');
    dialog = await openVision(running.page);
    await dialog.getByRole('button', { name: 'Détecter les cases de la page' }).click();
    await expect(dialog.getByText('Case 1 / 4', { exact: true })).toBeVisible();
    await leaveReader(running.page);
    await running.application.close();
    running = await launchSawa(fixture.profile, { SAWA_VISION_MODEL_DIR: '' });
    await openReader(running, 'Chapitre 05');
    dialog = await openVision(running.page);
    await dialog.getByRole('button', { name: 'Restauration', exact: true }).click();
    await expect(dialog.getByAltText('Page originale')).toBeVisible();
    await dialog.getByRole('button', { name: 'Restaurer la page', exact: true }).click();
    await expect.poll(() => dialog.getByAltText('Page restaurée').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  } finally {
    await running?.application.close();
    await removeIsolatedProfile(fixture.profile);
  }
});

test('Vision reste hors de l’incognito et refuse une demande directe', async () => {
  const fixture = await prepare(interfaces[0], true);
  let running;
  try {
    running = await launchSawa(fixture.profile);
    await openReader(running);
    await expect(running.page.locator(reader).getByRole('button', { name: 'Vision', exact: true })).toHaveCount(0);
    const rejected = await running.page.evaluate(async () => {
      const { library } = await window.mangaAPI.bootstrap();
      return window.mangaAPI.runVisionPage({ requestId: 'private-test', chapterId: library.allMangas[0].chapters[0].id,
        pageIndex: 0, operation: 'panels' });
    });
    expect(rejected).toMatchObject({ ok: false });
  } finally {
    await running?.application.close();
    await removeIsolatedProfile(fixture.profile);
  }
});

test('Vision exécute le modèle approuvé dans Electron', async () => {
  test.skip(!modelDir, 'Modèle local de qualification et ONNX Runtime requis.');
  const fixture = await prepare(interfaces[0]);
  let running;
  try {
    running = await launchSawa(fixture.profile, {
      SAWA_VISION_MODEL_DIR: modelDir, SAWA_VISION_PROVIDER: process.env.SAWA_E2E_VISION_PROVIDER || 'cpu'
    });
    await openReader(running);
    const dialog = await openVision(running.page);
    await dialog.getByRole('button', { name: 'Restauration', exact: true }).click();
    await dialog.getByLabel('Préréglage').selectOption('line-art');
    await dialog.getByText('Ajustements de restauration', { exact: true }).click();
    await dialog.getByLabel('Modèle local', { exact: true }).check();
    await dialog.getByRole('button', { name: 'Restaurer la page', exact: true }).click();
    await expect(dialog.getByText(`Modèle local · ${process.env.SAWA_E2E_VISION_EXPECT_PROVIDER || 'CPU'}`, { exact: true })).toBeVisible();
    expect(sha256(await fs.readFile(fixture.file))).toBe(fixture.originalHash);
  } finally {
    await running?.application.close();
    await removeIsolatedProfile(fixture.profile);
  }
});
