import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  createIsolatedProfile,
  fixtureLibraryRoot,
  launchSawa,
  makeFixtureId,
  readFixtureState,
  removeIsolatedProfile
} from './electronFixture.js';

const match = '[data-manga-tab-match]';

function prepareProfile(profile, mode) {
  const state = readFixtureState(profile);
  const root = fixtureLibraryRoot(profile);
  const paperPath = path.join(root, 'Etoile du Matin');
  const colorPath = path.join(root, 'Etoile du Matin - Edition Couleur');
  const paper = makeFixtureId('manga', paperPath);
  const color = makeFixtureId('manga', colorPath);
  const vault = makeFixtureId('manga', path.join(root, 'Secret du Coffre'));
  const other = makeFixtureId('manga', path.join(root, 'Serie Fixture 004'));
  const paperChapter = makeFixtureId('chapter', path.join(paperPath, 'Chapitre 01'));
  const colorChapter = makeFixtureId('chapter', path.join(colorPath, 'Chapitre 02'));

  const tab = (id, screen, mangaId = null, chapterId = null, incognito = false) => ({
    id, incognito, screen: 'library', stack: [{ screen, mangaId, chapterId, pageIndex: 0 }]
  });
  state.ui.sawaExperience = mode;
  state.recents = [{ mangaId: paper, chapterId: paperChapter, lastReadAt: new Date().toISOString() }];
  state.session.workspaces[0].tabs.push(
    tab('paper-detail', 'manga', paper),
    tab('color-preview', 'preview', color, colorChapter),
    tab('incognito-library', 'library', null, null, true),
    tab('vault-detail', 'manga', vault),
    tab('unrelated-detail', 'manga', other),
    ...Array.from({ length: 10 }, (_, index) => tab(`filler-${index}`, 'library')),
    tab('color-reader', 'reader', color, colorChapter),
    tab('incognito-reader', 'reader', color, colorChapter, true)
  );
  state.session.workspaces.push({
    id: 'alternate-workspace', name: 'Autre espace', iconKey: 'library', activeTabId: 'alternate-library',
    tabs: [tab('alternate-library', 'library'), tab('alternate-match', 'manga', paper)]
  });
  fs.writeFileSync(path.join(profile, 'state.json'), JSON.stringify(state));
  return { paper, vault, other };
}

for (const mode of ['horizon', 'classic', 'kavita']) {
  test(`${mode} signale les onglets au survol dans les cinq vues`, async ({}, testInfo) => {
    const kavita = mode === 'kavita';
    const profile = createIsolatedProfile({ interfaceMode: kavita ? 'kavita' : 'sawa', mangaCount: 48, vaultUnlocked: true });
    const { paper, vault, other } = prepareProfile(profile, mode);
    let running;

    try {
      running = await launchSawa(profile);
      const { page, librarySelector } = running;
      await running.application.evaluate(async ({ BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows().find((candidate) => candidate.webContents.getURL().startsWith('file:'));
        if (window.isMaximized()) {
          await new Promise((resolve) => {
            window.once('unmaximize', resolve);
            window.unmaximize();
          });
        }
        window.setContentSize(1160, 780);
      });
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1160, 780]);
      const nav = page.locator(kavita ? '.kv-sidebar' : '.sawa-sidebar-nav-shell');
      const bar = page.locator(kavita ? '.kv-tabsbar' : '.titlebar-tabs-layout');
      const track = bar.locator(kavita ? '.kv-tabs-scroll' : '.tabsbar-main');
      const tab = (id) => bar.locator(`[data-tab-id="${id}"]`);
      const highlightedTabs = () => bar.locator(`[data-tab-id]${match}`).evaluateAll((items) => items.map((item) => item.dataset.tabId));
      const overflow = bar.getByTitle(kavita ? 'Onglets suivants' : 'Onglets masqués', { exact: true });
      const card = (id) => page.locator(`[data-manga-id="${id}"]`).first();
      const libraryName = kavita ? 'Toutes les series' : 'Bibliotheque';
      const publicMatches = ['paper-detail', 'color-preview', 'color-reader'];

      await expect(tab('e2e-tab')).toHaveClass(kavita ? /is-active/ : /browser-tab-active/);
      const initialScroll = await track.evaluate((node) => node.scrollLeft);
      await page.mouse.move(8, 8);
      await card(paper).hover();
      await expect.poll(highlightedTabs).toEqual(publicMatches);
      await expect(overflow).toHaveAttribute('data-manga-tab-match', 'true');
      await expect(tab('paper-detail')).toHaveCSS('box-shadow', /inset/);
      await expect(overflow).toHaveCSS('box-shadow', /inset/);
      expect(await track.evaluate((node) => node.scrollLeft)).toBe(initialScroll);
      await expect(tab('e2e-tab')).toHaveClass(kavita ? /is-active/ : /browser-tab-active/);
      await bar.screenshot({ path: testInfo.outputPath(`${mode}-halos.png`) });

      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await expect(bar.locator(match)).toHaveCount(0);
      await card(other).hover();
      await expect.poll(highlightedTabs).toEqual(['unrelated-detail']);
      await card(vault).hover();
      await expect.poll(highlightedTabs).toEqual(['vault-detail']);
      await card(paper).hover();
      await page.keyboard.press('Alt+2');
      await expect(tab('alternate-library')).toBeVisible();
      await expect(bar.locator(match)).toHaveCount(0);
      await card(other).hover();
      await card(paper).hover();
      await expect.poll(highlightedTabs).toEqual(['alternate-match']);
      await page.keyboard.press('Alt+1');
      await expect(tab('e2e-tab')).toBeVisible();
      await expect(bar.locator(match)).toHaveCount(0);

      await nav.getByText('Favoris', { exact: true }).hover();
      await expect(bar.locator(match)).toHaveCount(0);

      for (const screen of ['Favoris', kavita ? 'Lectures recentes' : 'Recents', 'Collections']) {
        await nav.getByText(screen, { exact: true }).click();
        if (screen === 'Collections' && kavita) {
          await page.locator(`.kv-collection-showcase [data-manga-tab-hover="${paper}"]`).first().hover();
        } else {
          if (screen === 'Collections') await page.getByText('Collection E2E', { exact: true }).first().click();
          await card(paper).hover();
        }
        await expect.poll(highlightedTabs).toEqual(publicMatches);
      }

      await nav.getByText('Coffre', { exact: true }).click();
      await card(vault).hover();
      await expect.poll(highlightedTabs).toEqual(['vault-detail']);
      await page.getByRole('button', { name: /^(Re)?verrouiller$/i }).click();
      await expect(card(vault)).toHaveCount(0);
      await expect(bar.locator(match)).toHaveCount(0);

      await tab('incognito-library').click();
      await expect(page.locator(librarySelector)).toBeVisible();
      await card(paper).hover();
      await expect.poll(highlightedTabs).toEqual(['incognito-reader']);
      await expect(overflow).toHaveAttribute('data-manga-tab-match', 'true');

      await tab('e2e-tab').click();
      await nav.getByText(libraryName, { exact: true }).click();
      await card(paper).hover();
      await expect.poll(highlightedTabs).toEqual(publicMatches);

      if (kavita) {
        await track.evaluate((node) => { node.scrollLeft = node.scrollWidth; });
        await expect(bar.getByTitle('Onglets precedents')).toHaveAttribute('data-manga-tab-match', 'true');
        await expect(overflow).not.toHaveAttribute('data-manga-tab-match');
        await tab('color-reader').click();
      } else {
        await overflow.click();
        const hidden = page.locator('#hidden-tabs:popover-open');
        await expect(hidden).toBeVisible();
        await overflow.click();
        await expect(hidden).toHaveCount(0);
        await overflow.click();
        await hidden.getByRole('button', { name: /Étoile du Matin — Édition couleur.*Chapitre 02/ }).first().click();
      }
      await expect(bar.locator(match)).toHaveCount(0);
      await expect(page.locator('[data-tab-id="color-reader"]').first()).toHaveClass(kavita ? /is-active/ : /browser-tab-active/);

      await page.locator('[data-tab-id="e2e-tab"]').first().click();
      await card(paper).hover();
      await expect.poll(highlightedTabs).toEqual(publicMatches);
      await page.mouse.wheel(0, 3300);
      await expect(card(paper)).toHaveCount(0);
      await expect(tab('paper-detail')).not.toHaveAttribute('data-manga-tab-match');
    } finally {
      await running?.application.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
