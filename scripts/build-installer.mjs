// Three-stage installer build:
//
//   Stage A — silent NSIS backend (electron-builder, dedicated config)
//   Stage B — Electron UI shell (vite build of installer/ui + electron-builder --dir)
//   Stage C — NSIS wrapper that produces Sawa-Setup-<version>.exe
//
// The output of Stage A is consumed by Stage B as `extraResources/backend/`.
// The output of Stage B is consumed by Stage C as the bundle to wrap.

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const requireFromBuilder = createRequire(require.resolve('electron-builder/package.json'));
const { getMakeNsisPath } = requireFromBuilder('app-builder-lib/out/toolsets/windows.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PKG = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')
);
const VERSION = PKG.version || '0.0.0';
const OUTPUT_ROOT = process.env.SAWA_INSTALLER_OUTPUT
  ? path.resolve(REPO_ROOT, process.env.SAWA_INSTALLER_OUTPUT)
  : REPO_ROOT;
const BACKEND_OUTPUT = path.join(OUTPUT_ROOT, 'release-backend');
const INSTALLER_OUTPUT = path.join(OUTPUT_ROOT, 'release-installer');

function run(cmd, opts = {}) {
  console.log(`\n$ ${cmd}\n`);
  execSync(cmd, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    ...opts,
  });
}

function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

function stageA() {
  console.log('\n=== Stage A — silent NSIS backend ===');
  run('npm run build:native');
  // Build the main app first (vite) so the backend has the asar to package.
  run('npm run build:web');
  const outputOption = `--config.directories.output=${BACKEND_OUTPUT}`;
  run(
    `npx electron-builder --win nsis -c installer/build/nsis-backend.yml "${outputOption}" --publish never`
  );
  const backendOut = BACKEND_OUTPUT;
  // electron-builder will place an `installer-backend.exe` here. Locate it.
  const candidates = fs.existsSync(backendOut)
    ? fs
        .readdirSync(backendOut)
        .filter((f) => /installer-backend.*\.exe$/i.test(f))
    : [];
  if (!candidates.length) {
    throw new Error(
      'Stage A failed: installer-backend.exe not found in release-backend/'
    );
  }
  const backendExe = path.join(backendOut, candidates[0]);
  console.log(`Stage A: backend → ${backendExe}`);
  return backendExe;
}

function stageB(backendExe) {
  console.log('\n=== Stage B — Electron UI shell ===');
  // Vite build of the installer UI.
  run('npx vite build -c vite.installer.config.js');

  // Build a minimal electron-builder config on the fly.
  const uiBuilderConfig = {
    appId: 'com.sawahiro.mangalibrary.installer',
    productName: 'Sawa Installer',
    // executableName drives the .exe filename; mainCJS / NSIS wrapper / and
    // the uninstall flow all reference 'installer-ui.exe'.
    executableName: 'installer-ui',
    copyright: `© 2025 Sawahiro`,
    directories: {
      output: INSTALLER_OUTPUT,
      app: path.join(REPO_ROOT, 'installer'),
    },
    files: [
      'main/**/*',
      'dist-ui/**/*',
      'package.json',
    ],
    extraResources: [
      { from: backendExe, to: 'backend/installer-backend.exe' },
      { from: 'build/LICENSE.txt', to: 'LICENSE.txt' },
      { from: 'README.md', to: 'README.md' },
      { from: 'THIRD_PARTY_NOTICES.md', to: 'licenses/THIRD_PARTY_NOTICES.md' },
      { from: 'licenses/BodoniModa-OFL.txt', to: 'licenses/BodoniModa-OFL.txt' },
      { from: 'licenses/Quicksand-OFL.txt', to: 'licenses/Quicksand-OFL.txt' },
      { from: 'licenses/JetBrainsMono-OFL.txt', to: 'licenses/JetBrainsMono-OFL.txt' },
      { from: 'electron/services', to: 'services' },
      { from: 'electron/ipc/rendererBoundary.cjs', to: 'desktop-ipc/rendererBoundary.cjs' },
    ],
    win: {
      target: 'dir',
      icon: path.join(REPO_ROOT, 'build', 'icon.ico'),
      requestedExecutionLevel: 'asInvoker',
      artifactName: 'installer-ui-${version}.${ext}',
    },
    asar: true,
  };
  fs.mkdirSync(INSTALLER_OUTPUT, { recursive: true });
  const cfgPath = path.join(INSTALLER_OUTPUT, 'ui-builder.json');
  fs.writeFileSync(cfgPath, JSON.stringify(uiBuilderConfig, null, 2));

  run(`npx electron-builder --win --dir -c "${cfgPath}" --publish never`);

  const out = path.join(INSTALLER_OUTPUT, 'win-unpacked');
  if (!exists(out)) {
    throw new Error('Stage B failed: release-installer/win-unpacked missing');
  }
  console.log(`Stage B: UI bundle → ${out}`);
  return out;
}

async function stageC(uiUnpacked) {
  console.log('\n=== Stage C — NSIS wrapper ===');
  // Resolve the same compiler and cache configuration as the backend build.
  const { path: makensis, env } = await getMakeNsisPath();
  console.log(`Using makensis: ${makensis}`);

  const wrapperNsi = path.join(REPO_ROOT, 'installer', 'build', 'sfx-wrapper.nsi');
  const iconFile = path.join(REPO_ROOT, 'build', 'icon.ico');
  const outFile = path.join(
    INSTALLER_OUTPUT,
    `Sawa-Setup-${VERSION}.exe`
  );
  const defines = [
    `/DPAYLOAD_DIR=${uiUnpacked}`,
    `/DOUTPUT_FILE=${outFile}`,
    `/DPRODUCT_VERSION=${VERSION}`,
    `/DICON_FILE=${iconFile}`,
  ];
  execFileSync(makensis, ['/V2', ...defines, wrapperNsi], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit'
  });

  if (!exists(outFile)) {
    throw new Error('Stage C failed: makensis did not produce the output file');
  }
  console.log(`Stage C: final installer → ${outFile}`);
  return outFile;
}

try {
  const backendExe = stageA();
  const uiUnpacked = stageB(backendExe);
  const sfxExe = await stageC(uiUnpacked);
  console.log('\n=== Done ===');
  console.log(`Output: ${sfxExe}`);
} catch (err) {
  console.error('\n[build-installer] FAILED:', err.message);
  process.exit(1);
}
