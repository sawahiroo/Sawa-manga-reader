import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron, expect, test } from '@playwright/test';

const executablePath = String(process.env.SAWA_INSTALLER_UI_EXE || '').trim();
const { version } = createRequire(import.meta.url)('../../package.json');

test('l assistant d installation empaquete charge sa version et ses valeurs par defaut', async () => {
  test.skip(!executablePath, 'Definir SAWA_INSTALLER_UI_EXE pour tester l assistant empaquete.');
  let application = null;
  try {
    application = await electron.launch({ executablePath: path.resolve(executablePath) });
    const page = await application.firstWindow();
    await expect(page.locator('.nsis-window')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Sawa Manga Library/i).first()).toBeVisible();
    await expect(page.getByText(new RegExp(`v\\s*${version.replaceAll('.', '\\.')}\\b`, 'i')).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Suivant/i })).toBeEnabled();
    const defaults = await page.evaluate(() => window.installerAPI.defaults());
    expect(defaults.installPath).toBeTruthy();
    const sandbox = await application.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences().sandbox
    );
    expect(sandbox).toBe(true);
  } finally {
    await application?.close().catch(() => {});
  }
});
