import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const RENDERER_FILES = [
  'src/components/SettingsDrawer.jsx',
  'installer/ui/src/pages/Welcome.jsx',
  'installer/ui/src/pages/License.jsx',
  'installer/ui/src/pages/Finish.jsx',
  'installer/ui/src/pages/Uninstall.jsx',
  'installer/ui/src/modals/ExistingInstallModal.jsx',
  'installer/ui/src/components/IllustrationPanel.jsx'
];

const read = file => fs.readFileSync(file, 'utf8');

describe('Sawa release version', () => {
  it('keeps application, installer and lockfile metadata aligned', () => {
    const { version } = JSON.parse(read('package.json'));
    expect(JSON.parse(read('installer/package.json')).version).toBe(version);
    for (const file of ['package-lock.json', 'installer/package-lock.json']) {
      const lock = JSON.parse(read(file));
      expect(lock.version, file).toBe(version);
      expect(lock.packages[''].version, file).toBe(version);
    }
    expect(JSON.parse(read('package-lock.json')).packages.installer.version).toBe(version);
    expect(read('build/LICENSE.txt')).toContain(`Version ${version}`);
    expect(read('installer/build/sfx-config.txt')).toContain(`v${version}`);
  });

  it('takes product labels from the build version in both renderers', () => {
    for (const config of ['vite.config.js', 'vite.installer.config.js']) {
      expect(read(config), config).toContain("import product from './package.json' with { type: 'json' }");
      expect(read(config), config).toContain('__SAWA_VERSION__: JSON.stringify(product.version)');
    }
    for (const file of RENDERER_FILES) expect(read(file), file).toContain('__SAWA_VERSION__');
  });
});
