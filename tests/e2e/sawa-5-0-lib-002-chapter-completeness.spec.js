import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPb0AAAAASUVORK5CYII=', 'base64');
const seriesId = '6473f601-aefe-458e-a22e-9e7fa3a72d64';
const editionTitle = 'Série LIB-002 · Édition liée';
const otherTitle = 'Série LIB-002 · Autre édition';
const interfaces = [
  { title: 'Horizon', interfaceMode: 'sawa', experience: 'horizon' },
  { title: 'Classique', interfaceMode: 'sawa', experience: 'classic' },
  { title: 'Kavita', interfaceMode: 'kavita', experience: 'horizon' }
];

function prepare(config) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0 });
  const state = readFixtureState(profile);
  state.ui.sawaExperience = config.experience;
  state.plugins.enabled['sources-web'] = true;
  fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(state));
  for (const title of [editionTitle, otherTitle]) {
    const edition = path.join(state.categories[0].path, title);
    for (const chapter of ['Tome 1 - Chapitre 1 [FR]', 'Tome 1 - Chapitre 4 [FR]', 'Tome 1 - Chapitre 1 [EN]']) {
      const directory = path.join(edition, chapter);
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(path.join(directory, '001.png'), png);
    }
    if (title === editionTitle) {
      fs.writeFileSync(path.join(edition, 'sawa-source.json'), JSON.stringify({
        version: 1, pluginId: 'sources-web', connectorId: 'sawa.mangadex:mangadex',
        extensionId: 'sawa.mangadex', sourceId: 'mangadex', seriesId, title, chapters: []
      }));
    }
  }
  const userData = path.join(profile, 'user-data');
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(path.join(userData, 'sources.json'), JSON.stringify({ extensions: [{
    id: 'sawa.mangadex', repoId: 'sawa-official', displayName: 'MangaDex', adapterId: 'mangadex',
    installed: true, enabled: true, runtimeKind: 'native', connectors: [{
      sourceId: 'mangadex', displayName: 'MangaDex', adapterId: 'mangadex', runtimeKind: 'native'
    }]
  }] }));
  return profile;
}

for (const config of interfaces) {
  test(`${config.title} distingue le catalogue fiable, absent et contradictoire`, async () => {
    const profile = prepare(config);
    let running;
    try {
      running = await launchSawa(profile);
      const { page, librarySelector, application } = running;
      expect(await page.evaluate(() => window.mangaAPI.installPlugin('sources-web'))).toMatchObject({ ok: true });
      await application.evaluate((_electron, id) => {
        globalThis.lib002CatalogMode = 'reliable';
        globalThis.lib002CatalogRequests = 0;
        const row = (language, chapter, volume = '1') => ({
          id: `${language}-${chapter}`, type: 'chapter', relationships: [{ type: 'manga', id }],
          attributes: { chapter, volume, translatedLanguage: language }
        });
        globalThis.fetch = async (target) => {
          const url = new URL(target);
          if (url.origin !== 'https://api.mangadex.org' || url.pathname !== '/chapter' || url.searchParams.get('manga') !== id) {
            throw new Error('Requête imprévue pour le catalogue de test');
          }
          globalThis.lib002CatalogRequests += 1;
          const mode = globalThis.lib002CatalogMode;
          const data = mode === 'absent' ? [] : [row('fr', '1'), row('fr', '2'),
            row('fr', '4', mode === 'contradictory' ? '2' : '1'), row('en', '1')];
          return new Response(JSON.stringify({ offset: 0, total: mode === 'incomplete' ? 1001 : data.length, data }));
        };
      }, seriesId);
      const variants = await page.evaluate(async (names) => {
        const { library } = await window.mangaAPI.bootstrap();
        return names.map(name => library.allMangas.find(manga => manga.name === name));
      }, [editionTitle, otherTitle]);
      expect(variants[0].contentId).toBe(variants[1].contentId);
      expect(variants[0].id).not.toBe(variants[1].id);
      const unlinked = await page.evaluate((id) => window.mangaAPI.getEditionCompleteness(id), variants[1].id);
      expect(unlinked).toMatchObject({ status: 'absent', reason: 'unlinked' });
      expect(await application.evaluate(() => globalThis.lib002CatalogRequests)).toBe(0);

      await page.locator(`${librarySelector} [data-manga-id]`).filter({ hasText: editionTitle }).click();
      const report = page.getByRole('region', { name: 'Complétude de cette édition' });
      await report.getByText('Complétude de cette édition', { exact: true }).click();
      await report.getByRole('button', { name: 'Comparer au catalogue' }).click();
      await expect(report.getByText(/FR · 2\/3 chapitres numérotés · 67 %/)).toBeVisible();
      await expect(report.getByText(/EN · 1\/1 chapitres numérotés · 100 %/)).toBeVisible();
      await report.getByText('1 chapitre manquant confirmé').click();
      await expect(report.getByText('Tome 1 · Chapitre 2', { exact: true })).toBeVisible();
      await report.getByText('Ruptures de numérotation locales (1)').click();
      await expect(report.getByText('Tome 1 · FR · Numéro 3 sans chapitre reconnu')).toBeVisible();

      const refresh = report.getByRole('button', { name: 'Revérifier le catalogue' });
      await application.evaluate(() => { globalThis.lib002CatalogMode = 'absent'; });
      await refresh.click();
      await expect(report.getByText('Catalogue sans chapitre disponible pour cette édition.')).toBeVisible();
      await expect(report.getByText('1 chapitre manquant confirmé')).toHaveCount(0);
      await expect(report.getByText('Tome 1 · FR · Numéros 2 à 3 sans chapitre reconnu')).toBeVisible();

      await application.evaluate(() => { globalThis.lib002CatalogMode = 'contradictory'; });
      await refresh.click();
      await expect(report.getByText(/FR · Numérotation contradictoire avec le catalogue/)).toBeVisible();
      await expect(report.getByText(/EN · 1\/1 chapitres numérotés · 100 %/)).toBeVisible();
      await expect(report.getByText('1 chapitre manquant confirmé')).toHaveCount(0);

      await application.evaluate(() => { globalThis.lib002CatalogMode = 'incomplete'; });
      await refresh.click();
      await expect(report.getByText('Le catalogue reçu est incomplet. Les ruptures restent estimées.')).toBeVisible();
      await expect(report.getByText('1 chapitre manquant confirmé')).toHaveCount(0);
    } finally {
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
