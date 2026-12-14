import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const platforms = [
  { name: 'Horizon', interfaceMode: 'sawa', sawaExperience: 'horizon' },
  { name: 'Classique', interfaceMode: 'sawa', sawaExperience: 'classic' },
  { name: 'Kavita', interfaceMode: 'kavita' }
];
const nativeGamepad = process.platform === 'win32' && process.env.SAWA_E2E_GAMEPAD_EXE;

async function prepareProfile(config, mode) {
  const profile = createIsolatedProfile({ interfaceMode: config.interfaceMode, mangaCount: 6, vaultMangaCount: 0 });
  const state = readFixtureState(profile);
  Object.assign(state.ui, { sawaExperience: config.sawaExperience, readerMode: mode,
    autoHideReaderUI: false, readerFocusMode: 'off', autoNextChapter: false,
    kavitaReaderSettings: { ...state.ui.kavitaReaderSettings, mode, autoClose: false },
    keyboardShortcuts: { toggleAutoPlayback: 'J', nextPage: 'D', prevPage: 'A' } });
  await fs.writeFile(path.join(profile, 'state.json'), JSON.stringify(state));
  if (mode === 'webtoon') {
    const chapter = path.join(fixtureLibraryRoot(profile), 'Etoile du Matin', 'Chapitre 01');
    await Promise.all(Array.from({ length: 6 }, (_, index) => sharp({
      create: { width: 360, height: 1400, channels: 3, background: { r: 30 + index * 35, g: 90, b: 160 } }
    }).png().toFile(path.join(chapter, `00${index + 1}.png`))));
  }
  return profile;
}

async function openFirstPage({ page, librarySelector }) {
  await page.locator(`${librarySelector} [data-manga-id]`).first().click();
  await page.locator('.chapter-grid .chapter-card, .kv-chapter-tile').filter({ hasText: 'Chapitre 01' }).click();
  await page.locator('.page-preview-grid .page-thumb, .kv-page-preview-grid button').first().click();
  await expect(page.locator('.reader-shell, .kv-reader-shell')).toBeVisible();
}

const playback = page => page.locator('.reader-playback-button');
const view = page => page.locator('.webtoon-stage, .kv-reader-webtoon');
const scrollTop = stage => stage.evaluate(node => node.scrollTop);
const expectPage = (page, number) => expect(page.locator('.reader-shell, .kv-reader-shell')
  .getByAltText(`Page ${number}`, { exact: true })).toBeVisible();
const expectPlaying = (page, enabled) => expect(playback(page)).toHaveAttribute('aria-pressed', String(enabled));
const nextTab = page => page.keyboard.press('Control+t');
const firstTab = page => page.keyboard.press('Control+1');

async function setSpeed(page, config, speed) {
  const settings = config.interfaceMode === 'kavita'
    ? page.locator('.kv-reader-shell').getByTitle('Reglages', { exact: true })
    : page.locator('[data-reader-tool="settings"]');
  if (config.sawaExperience !== 'classic') await settings.click();
  const field = page.getByLabel('Vitesse de lecture automatique', { exact: true });
  await field.selectOption(String(speed));
  await expect(field).toHaveValue(String(speed));
  if (config.interfaceMode === 'kavita') await settings.click();
  else if (config.sawaExperience === 'horizon') await page.getByRole('button', { name: 'Fermer les reglages' }).click();
  await page.evaluate(() => document.activeElement?.blur());
}

async function connectGamepad(page) {
  if (!nativeGamepad) {
    await page.evaluate(() => {
      window.testGamepadButtons = [];
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => [null, { connected: true, mapping: 'standard', index: 1, id: 'Reader test gamepad',
          buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: window.testGamepadButtons.includes(index) })) }]
      });
    });
    await page.waitForTimeout(120);
    return {
      hold: (...buttons) => page.evaluate((pressed) => { window.testGamepadButtons = pressed; }, buttons),
      close: async () => {}
    };
  }
  const helper = spawn(nativeGamepad, [], { windowsHide: true });
  const closed = new Promise(resolve => helper.once('close', resolve));
  let diagnostics = '';
  let responses = 0;
  const lines = createInterface({ input: helper.stdout });
  helper.on('error', error => { diagnostics += String(error); });
  helper.stderr.on('data', data => { diagnostics += data.toString(); });
  lines.on('line', line => {
    if (line === 'ready' || line === 'ok') responses++;
    else diagnostics += line;
  });
  async function hold(...buttons) {
    const expected = responses + 1;
    helper.stdin.write(buttons.join(',') + '\n');
    await expect.poll(() => diagnostics || responses).toBe(expected);
  }
  async function close() {
    helper.stdin.end();
    await closed;
    lines.close();
  }
  try {
    await expect.poll(() => diagnostics || responses).toBe(1);
    await expect.poll(async () => {
      await hold();
      await hold(0);
      return page.evaluate(() => Array.from(navigator.getGamepads()).filter(Boolean).map(pad => ({
        mapping: pad.mapping, activated: Boolean(pad.buttons[0]?.pressed)
      })));
    }).toEqual(expect.arrayContaining([{ mapping: 'standard', activated: true }]));
    await hold();
    await page.waitForTimeout(120);
    return { hold, close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function release(page, pad) {
  await pad.hold();
  await page.waitForTimeout(120);
}

for (const config of platforms) {
  test(`${config.name} règle, arrête et reprend le tourne-page au clavier et à la manette`, async () => {
    const profile = await prepareProfile(config, 'single');
    let running;
    let pad;
    try {
      running = await launchSawa(profile);
      const { page } = running;
      await openFirstPage(running);
      await expectPage(page, 1);
      await setSpeed(page, config, 2);
      await page.keyboard.press('j');
      await expectPlaying(page, true);
      await page.waitForTimeout(1150);
      await expectPage(page, 1);
      await page.keyboard.press('j');
      await expectPlaying(page, false);
      await page.waitForTimeout(1100);
      await expectPage(page, 1);

      await setSpeed(page, config, 1);
      await playback(page).click();
      await expectPage(page, 2);
      await page.keyboard.press('j');
      await expectPlaying(page, false);

      pad = await connectGamepad(page);
      await pad.hold(14);
      await expectPage(page, 1);
      await page.waitForTimeout(250);
      await expectPage(page, 1);
      await release(page, pad);
      await page.keyboard.press('d');
      await expectPage(page, 2);
      await pad.hold(15);
      await expectPage(page, 3);
      await page.waitForTimeout(250);
      await expectPage(page, 3);
      await release(page, pad);

      await pad.hold(9);
      await expectPlaying(page, true);
      await nextTab(page);
      await openFirstPage(running);
      await expectPage(page, 1);
      await expectPlaying(page, false);
      await firstTab(page);
      await expectPage(page, 3);
      await expectPlaying(page, false);
      await release(page, pad);
      await pad.hold(9);
      await expectPlaying(page, true);
      await expectPage(page, 4);
      await expectPlaying(page, false);
      await release(page, pad);
      await page.waitForTimeout(1050);
      await expectPage(page, 4);
    } finally {
      await pad?.close();
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });

  test(`${config.name} règle la vitesse Webtoon et conserve sa position en pause entre onglets`, async () => {
    const profile = await prepareProfile(config, 'webtoon');
    let running;
    let pad;
    try {
      running = await launchSawa(profile);
      const { page } = running;
      await openFirstPage(running);
      const stage = view(page);
      await expect.poll(() => stage.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(2000);
      await setSpeed(page, config, 120);
      await page.keyboard.press('j');
      await expectPlaying(page, true);
      await page.waitForTimeout(500);
      await page.keyboard.press('j');
      const slow = await scrollTop(stage);
      expect(slow).toBeGreaterThan(20);

      await setSpeed(page, config, 900);
      await playback(page).click();
      await expectPlaying(page, true);
      await page.waitForTimeout(500);
      await playback(page).click();
      const fast = await scrollTop(stage);
      expect(fast - slow).toBeGreaterThan(slow * 3);
      await page.waitForTimeout(300);
      expect(await scrollTop(stage)).toBe(fast);

      await page.keyboard.press('PageDown');
      await expect.poll(() => scrollTop(stage)).toBeGreaterThan(fast + 100);
      const stepped = await scrollTop(stage);
      pad = await connectGamepad(page);
      await pad.hold(12);
      await expect.poll(() => scrollTop(stage)).toBeLessThan(stepped - 50);
      await release(page, pad);

      await pad.hold(9);
      await expectPlaying(page, true);
      await nextTab(page);
      await openFirstPage(running);
      await expectPlaying(page, false);
      await expect.poll(() => scrollTop(stage)).toBe(0);
      await firstTab(page);
      await expect.poll(() => scrollTop(stage)).toBeGreaterThan(stepped - 75);
      await expectPlaying(page, false);
      const restored = await scrollTop(stage);
      await release(page, pad);
      await page.waitForTimeout(300);
      expect(await scrollTop(stage)).toBe(restored);

      await stage.evaluate(node => node.scrollTo({ top: node.scrollHeight - node.clientHeight - 100, behavior: 'instant' }));
      await page.keyboard.press('j');
      await expectPlaying(page, true);
      await expectPlaying(page, false);
      await expect.poll(() => stage.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop))
        .toBeLessThanOrEqual(2);
      await expect(page.locator('.reader-horizon-chapter-capsule select option:checked, .reader-chapter-select option:checked, .kv-reader-title span').first())
        .toContainText('Chapitre 01');
      await expect.poll(() => page.evaluate(async () => (await window.mangaAPI.bootstrap()).persisted.ui.readerAutoScrollSpeed))
        .toBe(900);
    } finally {
      await pad?.close();
      await running?.application?.close().catch(() => {});
      await removeIsolatedProfile(profile);
    }
  });
}
