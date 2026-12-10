import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron, expect, test } from '@playwright/test';

const { version } = createRequire(import.meta.url)('../../package.json');
const scope = process.env.SAWA_NSIS_INSTALL_SCOPE;
const installedName = 'Sawa Manga Library.exe';

test('NSIS installe, inscrit et démarre Sawa sur un Windows vierge', async () => {
  test.skip(process.platform !== 'win32' || !['currentUser', 'allUsers'].includes(scope),
    'Réservé aux VM Windows jetables et activé explicitement.');
  test.setTimeout(240_000);
  const wizardPath = process.env.SAWA_INSTALLER_UI_EXE;
  expect(wizardPath, 'Assistant extrait du programme NSIS').toBeTruthy();

  const scratch = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sawa-nsis-e2e-'));
  const libraryPath = path.join(scratch, 'Bibliotheque de test');
  fs.mkdirSync(libraryPath);
  const wizard = await electron.launch({ executablePath: wizardPath });
  let application;
  try {
    const page = await wizard.firstWindow();
    const defaults = await page.evaluate(() => window.installerAPI.defaults());
    const defaultInstallPath = scope === 'allUsers' ? defaults.machineInstallPath : defaults.userInstallPath;
    const installPath = path.join(path.dirname(defaultInstallPath), 'Sawa qualification');
    expect(await page.evaluate(() => window.installerAPI.detectExistingInstall())).toBeNull();
    expect(fs.existsSync(installPath)).toBe(false);

    const next = page.getByRole('button', { name: /Suivant/ });
    await next.click();
    await page.getByText("J'accepte les termes du contrat de licence", { exact: true }).click();
    await page.getByRole('button', { name: /J'accepte/ }).click();
    await next.click({ timeout: 45_000 });
    await next.click();
    if (scope === 'allUsers') await page.getByRole('button', { name: /Machine \/ Admin/ }).click();
    await page.locator('.field input').nth(0).fill(installPath);
    await page.locator('.field input').nth(1).fill(libraryPath);
    await next.click();
    await page.getByRole('button', { name: /Installer/ }).click();

    const finish = page.getByRole('button', { name: 'Terminer', exact: true });
    try {
      await expect(next).toBeEnabled({ timeout: 120_000 });
      await next.click();
      await expect(finish).toBeVisible();
    } catch (failure) {
      console.error(await page.locator('body').innerText());
      throw failure;
    }

    const hive = scope === 'allUsers' ? 'HKLM' : 'HKCU';
    const executablePath = path.join(installPath, installedName);
    expect(await page.evaluate(() => window.installerAPI.detectExistingInstall())).toEqual({ version, hive });
    const registry = execFileSync('reg', ['query', `${hive}\\Software\\Sawa\\Setup`], { encoding: 'utf8' });
    expect(registry).toContain(installPath);
    expect(registry).toContain(libraryPath);
    expect(registry).toContain(scope);
    const location = scope === 'allUsers' ? process.env.ProgramData : process.env.APPDATA;
    expect(fs.existsSync(path.join(location, 'Microsoft', 'Windows', 'Start Menu', 'Programs',
      'Sawa Manga Library', 'Sawa Manga Library.lnk'))).toBe(true);
    expect(fs.existsSync(path.join(installPath, 'uninstall', 'installer-ui.exe'))).toBe(true);

    await page.getByText('Lancer Sawa Manga Library maintenant', { exact: true }).click();
    await page.getByText('Lancer un scan initial de la bibliothèque', { exact: true }).click();
    await finish.click();
    application = await electron.launch({
      executablePath,
      env: { ...process.env, SAWA_USER_DATA_PATH: path.join(scratch, 'profile') }
    });
    await expect.poll(() => application.windows().some((window) => window.url().startsWith('file:')),
      { timeout: 30_000 }).toBe(true);
    const desktop = application.windows().find((window) => window.url().startsWith('file:'));
    await expect(desktop.locator('.app-shell, .kv-app').first()).toBeVisible();
    expect(await desktop.evaluate(async () => (await window.mangaAPI.bootstrap()).persisted.version)).toBe(7);
    console.log(`NSIS installation succeeded for ${scope} in ${hive}. Sawa ${version} bootstrapped.`);
  } finally {
    await application?.close().catch(() => {});
    await wizard.close().catch(() => {});
  }
});
