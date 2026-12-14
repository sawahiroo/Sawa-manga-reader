import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');
const title = 'ORG-001 Étoiles 月';
const interfaces = [
  { title: 'Horizon', interfaceMode: 'sawa', experience: 'horizon', maintenance: 'Entretien' },
  { title: 'Classique', interfaceMode: 'sawa', experience: 'classic', maintenance: 'Entretien' },
  { title: 'Kavita', interfaceMode: 'kavita', experience: 'horizon', maintenance: 'Maintenance' }
];

function prepare(config, profile) {
  const state = readFixtureState(profile);
  state.ui.sawaExperience = config.experience;
  const edition = path.join(state.categories[0].path, title);
  for (const chapter of ['Chapitre 1.5', 'Chapitre 1,50 - copie']) {
    const directory = path.join(edition, chapter);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, '001.png'), png);
  }
  fs.writeFileSync(path.join(edition, 'CAFE\u0301 1.5'), 'fixture occupée');
  const denied = path.join(profile, 'Destination protégée 月');
  fs.mkdirSync(denied);
  state.categories.push({ id: 'denied', name: 'Destination protégée', path: denied, hidden: false });
  fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(state));
  return { edition, denied };
}

function markReadOnly(directory) {
  if (process.platform !== 'win32') {
    fs.chmodSync(directory, 0o555);
    return () => fs.chmodSync(directory, 0o755);
  }
  const sid = execFileSync('whoami.exe', ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8' }).match(/S-1-[\d-]+/)?.[0];
  if (!sid) throw new Error('SID de la fixture introuvable.');
  execFileSync('icacls.exe', [directory, '/deny', `*${sid}:(WD,AD)`], { windowsHide: true });
  return () => execFileSync('icacls.exe', [directory, '/remove:d', `*${sid}`], { windowsHide: true });
}

function snapshot(root) {
  return fs.readdirSync(root, { recursive: true }).sort().map((relative) => {
    const fullPath = path.join(root, relative);
    const info = fs.statSync(fullPath);
    return info.isDirectory() ? [relative] : [relative, info.mtimeMs, createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex')];
  });
}

for (const config of interfaces) {
  test(`${config.title} simule et valide les chemins sans modifier les dossiers`, async () => {
    const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0 });
    let running;
    let restorePermissions;
    try {
      const { edition, denied } = prepare(config, profile);
      restorePermissions = markReadOnly(denied);
      const editionBefore = snapshot(edition);
      const destinationBefore = snapshot(denied);
      running = await launchSawa(profile);
      const { page } = running;
      const nav = config.interfaceMode === 'kavita' ? '.kv-sidebar .kv-nav-button' : '.sawa-sidebar-nav-menu .ps-menu-button';
      await page.locator(nav).filter({ hasText: config.maintenance }).click();
      const panel = page.getByRole('region', { name: 'Plan de nommage' });
      await panel.getByLabel('Série', { exact: true }).selectOption({ label: `${title} · Bibliothèque E2E` });
      const template = panel.getByLabel('Modèle de nom');
      const simulate = panel.getByRole('button', { name: 'Simuler le plan' });
      const validate = panel.getByRole('button', { name: 'Valider la simulation' });
      await template.fill('Édition 月 - {nom}');
      await simulate.click();
      await expect(panel.getByRole('cell', { name: path.join(edition, 'Édition 月 - Chapitre 1.5'), exact: true })).toBeVisible();
      await expect(panel.getByText('2 prêt(s) · 0 bloqué(s) · 0 identique(s)')).toBeVisible();
      await validate.click();
      await expect(panel.getByRole('status')).toHaveText('Plan validé en simulation.');

      if (config.experience === 'horizon' && config.interfaceMode === 'sawa') {
        await simulate.click();
        await expect(validate).toBeEnabled();
        const lateCollision = path.join(edition, 'Édition 月 - Chapitre 1.5');
        fs.writeFileSync(lateCollision, 'fixture créée entre les deux contrôles');
        await validate.click();
        await expect(panel.getByRole('status')).toContainText('Le plan a changé.');
        fs.unlinkSync(lateCollision);
      }

      await template.fill('Café {numero}');
      await simulate.click();
      await expect(panel.getByText('La destination existe déjà.')).toHaveCount(2);
      await expect(panel.getByText('Plusieurs éléments du plan ont la même destination.')).toHaveCount(2);
      await expect(validate).toHaveCount(0);

      await panel.getByLabel('Périmètre').selectOption('series');
      await panel.getByLabel('Catégorie de destination').selectOption('denied');
      await simulate.click();
      if (process.platform === 'win32' || os.userInfo().uid !== 0) {
        await expect(panel.getByText('Permission refusée sur la destination.')).toBeVisible();
        await expect(validate).toHaveCount(0);
      }
      expect(snapshot(edition)).toEqual(editionBefore);
      expect(snapshot(denied)).toEqual(destinationBefore);
    } finally {
      await running?.application?.close().catch(() => {});
      restorePermissions?.();
      await removeIsolatedProfile(profile);
    }
  });
}
