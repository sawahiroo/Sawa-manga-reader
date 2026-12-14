import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, makeFixtureId, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');
const title = 'ORG-002 Étoiles 月';
const movedTitle = 'ORG-002 Déplacé 月';
const volume = process.env.SAWA_ORG002_SECOND_VOLUME;

function tree(root) {
  return fs.readdirSync(root, { recursive: true }).sort().map((relative) => {
    const fullPath = path.join(root, relative);
    return fs.statSync(fullPath).isDirectory() ? [relative] : [relative, createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex')];
  });
}

async function selectedEdition(page, name) {
  return page.evaluate(async (title) => {
    const { library, persisted } = await window.mangaAPI.bootstrap();
    const manga = library.allMangas.find(entry => entry.name === title);
    if (!manga) return null;
    const reader = persisted.session.workspaces?.flatMap(workspace => workspace.tabs).find(tab => tab.id === 'organizer-reader');
    return { manga, progress: persisted.progress[manga.chapters[0].id], alias: persisted.identityAliases, reader: reader?.stack?.at(-1) };
  }, name);
}

test(`exécute et annule un plan ${volume ? 'entre deux volumes' : 'sur le même volume'} en sauvegardant les références`, async () => {
  test.skip(process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1', 'Compiler le module natif de déplacement.');
  test.setTimeout(110_000);
  const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  const targetRoot = fs.mkdtempSync(path.join(volume || profile, 'sawa-org002-e2e-'));
  let running;
  try {
    const seed = readFixtureState(profile);
    const source = path.join(seed.categories[0].path, title);
    const target = path.join(targetRoot, movedTitle);
    expect(fs.statSync(seed.categories[0].path).dev !== fs.statSync(targetRoot).dev).toBe(Boolean(volume));
    const pages = path.join(source, 'Chapitre 1');
    fs.mkdirSync(pages, { recursive: true });
    for (let index = 1; index <= 3; index += 1) fs.writeFileSync(path.join(pages, `${index}.png`), png);
    fs.writeFileSync(path.join(source, 'notes.txt'), 'Unicode et empreinte de série 日本語');
    fs.mkdirSync(path.join(source, 'Annexes vides'));
    seed.categories.push({ id: 'organizer-target', name: 'Destination ORG-002', path: targetRoot });
    const workspace = seed.session.workspaces[0];
    workspace.tabs.push({ ...workspace.tabs[0], id: 'organizer-reader', stack: [...workspace.tabs[0].stack, {
      screen: 'reader', mangaId: makeFixtureId('manga', source), chapterId: makeFixtureId('chapter', pages), pageIndex: 1
    }] });
    fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(seed));
    const original = tree(source);
    running = await launchSawa(profile);
    const { page } = running;
    const before = await selectedEdition(page, title);
    const firstChapter = before.manga.chapters.find(chapter => chapter.name === 'Chapitre 1');
    await page.evaluate(async ({ mangaId, chapterId }) => {
      await window.mangaAPI.toggleFavoriteLight(mangaId);
      await window.mangaAPI.updateProgressLight({ mangaId, chapterId, pageIndex: 1, pageCount: 3 });
    }, { mangaId: before.manga.id, chapterId: firstChapter.id });
    const guarded = await page.evaluate(() => window.mangaAPI.runNamingOperation({ mode: 'execute', fingerprint: '0'.repeat(64) }));
    expect(guarded.ok).toBe(false);
    expect(fs.existsSync(source)).toBe(true);

    await page.locator('.sawa-sidebar-nav-menu .ps-menu-button').filter({ hasText: 'Entretien' }).click();
    const panel = page.getByRole('region', { name: 'Plan de nommage' });
    await panel.getByLabel('Série', { exact: true }).selectOption({ label: `${title} · Bibliothèque E2E` });
    await panel.getByLabel('Périmètre').selectOption('series');
    await panel.getByLabel('Catégorie de destination').selectOption('organizer-target');
    await panel.getByLabel('Modèle de nom').fill(movedTitle);
    await panel.getByRole('button', { name: 'Simuler le plan' }).click();
    await panel.getByRole('button', { name: 'Valider la simulation' }).click();
    await panel.getByRole('button', { name: 'Exécuter le plan validé' }).click();
    expect(fs.existsSync(target)).toBe(false);
    await panel.getByRole('button', { name: 'Confirmer le déplacement des fichiers' }).click();
    await expect(panel.getByText('Terminé', { exact: true })).toBeVisible({ timeout: 25_000 });
    await expect.poll(() => selectedEdition(page, movedTitle)).toMatchObject({ manga: { isFavorite: true }, progress: { pageIndex: 1 } });
    const moved = await selectedEdition(page, movedTitle);
    expect(moved.alias[before.manga.id]).toBe(moved.manga.id);
    expect(moved.manga.id).not.toBe(before.manga.id);
    await expect.poll(async () => (await selectedEdition(page, movedTitle))?.reader)
      .toMatchObject({ mangaId: moved.manga.id, chapterId: moved.manga.chapters[0].id, pageIndex: 1 });
    expect(tree(target)).toEqual(original);
    expect(fs.existsSync(source)).toBe(false);
    const journal = await page.evaluate(() => window.mangaAPI.listNamingOperations());
    expect(journal.records[0].retainedOriginals).toBe(volume ? 1 : 0);

    await running.application.close();
    running = await launchSawa(profile);
    await expect.poll(() => selectedEdition(running.page, movedTitle)).toMatchObject({ manga: { isFavorite: true }, progress: { pageIndex: 1 },
      reader: { mangaId: moved.manga.id, chapterId: moved.manga.chapters[0].id, pageIndex: 1 } });
    const undone = await running.page.evaluate((id) => window.mangaAPI.runNamingOperation({ mode: 'undo', id }), journal.records[0].id);
    expect(undone.ok).toBe(true);
    await expect.poll(async () => (await running.page.evaluate(() => window.mangaAPI.listNamingOperations())).records[0].status,
      { timeout: 25_000 }).toBe('undone');
    expect(tree(source)).toEqual(original);
    expect(fs.existsSync(target)).toBe(false);
    const restored = await selectedEdition(running.page, title);
    expect(restored).toMatchObject({ manga: { id: before.manga.id, isFavorite: true }, progress: { chapterId: firstChapter.id, pageIndex: 1 } });
    expect(restored.alias[moved.manga.id]).toBe(before.manga.id);
    await expect.poll(async () => (await selectedEdition(running.page, title))?.reader)
      .toMatchObject({ mangaId: before.manga.id, chapterId: firstChapter.id });
  } finally {
    await running?.application?.close().catch(() => {});
    if (path.basename(targetRoot).startsWith('sawa-org002-e2e-') && path.dirname(targetRoot) === path.resolve(volume || profile)) {
      fs.rmSync(targetRoot, { recursive: true, force: true, maxRetries: 3 });
    }
    await removeIsolatedProfile(profile);
  }
});

test(`récupère automatiquement un plan ${volume ? 'intervolume' : 'local'} après l’arrêt du processus Electron`, async () => {
  test.skip(process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1', 'Compiler le module natif de déplacement.');
  test.setTimeout(110_000);
  const profile = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  const targetRoot = fs.mkdtempSync(path.join(volume || profile, 'sawa-org002-e2e-'));
  let running;
  try {
    const seed = readFixtureState(profile);
    const source = path.join(seed.categories[0].path, title);
    const target = path.join(targetRoot, movedTitle);
    expect(fs.statSync(seed.categories[0].path).dev !== fs.statSync(targetRoot).dev).toBe(Boolean(volume));
    fs.mkdirSync(path.join(source, 'Chapitre 1'), { recursive: true });
    fs.writeFileSync(path.join(source, 'Chapitre 1', '01.png'), png);
    const original = tree(source);
    seed.categories.push({ id: 'organizer-target', name: 'Destination ORG-002', path: targetRoot });
    fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(seed));
    running = await launchSawa(profile);
    const { manga } = await selectedEdition(running.page, title);
    const input = { mangaId: manga.id, scope: 'series', template: movedTitle, destinationCategoryId: 'organizer-target' };
    const confirmed = await running.page.evaluate(async (draft) => {
      const { plan } = await window.mangaAPI.simulateNaming(draft);
      return window.mangaAPI.simulateNaming({ ...draft, confirmationFingerprint: plan.fingerprint });
    }, input);
    expect(confirmed.validation).toBe('validated');
    const renamed = path.join(profile, 'interrupted-after-native-rename');
    await running.application.evaluate(({ app }, marker) => {
      const require = process.getBuiltinModule('module').createRequire(`${app.getAppPath()}/package.json`);
      const { writeFileSync } = require('node:fs');
      const native = require('./packages/native/archive.node');
      const move = native.renameWithoutReplace;
      native.renameWithoutReplace = async (from, to) => {
        await move(from, to);
        writeFileSync(marker, 'Renommage effectué avant publication du journal.');
        await new Promise(() => {});
      };
    }, renamed);
    const appProcess = running.application.process();
    const execution = running.page.evaluate((fingerprint) => window.mangaAPI.runNamingOperation({ mode: 'execute', fingerprint }), confirmed.plan.fingerprint)
      .catch(() => {});
    await expect.poll(() => fs.existsSync(renamed), { timeout: 25_000 }).toBe(true);
    const exited = new Promise((resolve) => appProcess.once('exit', resolve));
    if (process.platform === 'win32') {
      execFileSync('taskkill.exe', ['/PID', String(appProcess.pid), '/T', '/F'], { windowsHide: true });
    } else {
      expect(appProcess.kill('SIGKILL')).toBe(true);
    }
    await exited;
    await execution;
    running = null;
    expect(fs.existsSync(source)).toBe(false);
    expect(fs.existsSync(target)).toBe(false);

    running = await launchSawa(profile);
    await expect.poll(async () => (await running.page.evaluate(() => window.mangaAPI.listNamingOperations())).records[0]?.status).toBe('interrupted');
    expect(tree(source)).toEqual(original);
    expect(fs.existsSync(target)).toBe(false);
    expect((await selectedEdition(running.page, title)).manga.id).toBe(manga.id);
  } finally {
    await running?.application?.close().catch(() => {});
    if (path.basename(targetRoot).startsWith('sawa-org002-e2e-') && path.dirname(targetRoot) === path.resolve(volume || profile)) {
      fs.rmSync(targetRoot, { recursive: true, force: true, maxRetries: 3 });
    }
    await removeIsolatedProfile(profile);
  }
});
