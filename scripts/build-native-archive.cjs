const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const libraries = {
  win32: 'sawa_archive_napi.dll',
  linux: 'libsawa_archive_napi.so',
  darwin: 'libsawa_archive_napi.dylib'
};
const library = libraries[process.platform];
if (!library) throw new Error(`Plateforme native non prise en charge : ${process.platform}.`);

const project = path.resolve(__dirname, '..');
const target = path.join(project, 'target');
const buildEnvironment = { ...process.env };
if (process.platform === 'win32') {
  // The installed addon must load on Windows without the MSVC redistributable.
  const staticRuntimeFlags = ['-C', 'target-feature=+crt-static'];
  if (buildEnvironment.CARGO_ENCODED_RUSTFLAGS !== undefined) {
    buildEnvironment.CARGO_ENCODED_RUSTFLAGS = [
      buildEnvironment.CARGO_ENCODED_RUSTFLAGS, ...staticRuntimeFlags
    ].filter(Boolean).join('\u001f');
  } else {
    buildEnvironment.RUSTFLAGS = [
      buildEnvironment.RUSTFLAGS, ...staticRuntimeFlags
    ].filter(Boolean).join(' ');
  }
}
const result = spawnSync('cargo', [
  'build', '--locked', '--release', '--package', 'sawa-archive-napi', '--target-dir', target
], { cwd: project, stdio: 'inherit', env: buildEnvironment });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const destination = path.join(project, 'packages', 'native', 'archive.node');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.copyFileSync(path.join(target, 'release', library), destination);
const addon = require(destination);
const { ARCHIVE_API_VERSION } = require('../packages/contracts/archive.cjs');
if (addon.apiVersion() !== ARCHIVE_API_VERSION
    || ['catalog', 'catalogFormat', 'extractFormatPage', 'verifyFormat'].some(name => typeof addon[name] !== 'function')) {
  throw new Error('Contrat du module natif incompatible.');
}

const metadata = spawnSync('cargo', ['metadata', '--locked', '--format-version', '1'], {
  cwd: project, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
});
if (metadata.error || metadata.status !== 0) throw metadata.error || new Error(metadata.stderr);
const dependencies = JSON.parse(metadata.stdout).packages
  .filter(pkg => pkg.source)
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
const notices = dependencies.map(pkg => {
  const root = path.dirname(pkg.manifest_path);
  const names = new Set(fs.readdirSync(root).filter(name =>
    /^(?:licen[cs]e|copying|notice|copyright)(?:[._-]|$)/i.test(name)
    && fs.statSync(path.join(root, name)).isFile()));
  if (pkg.license_file) names.add(pkg.license_file);
  const files = [...names].sort().map(name => `--- ${name} ---\n${fs.readFileSync(path.join(root, name), 'utf8')}`);
  if (!files.length && pkg.repository === 'https://github.com/napi-rs/napi-rs' && pkg.license === 'MIT') {
    files.push(fs.readFileSync(path.join(project, 'licenses/napi-rs-MIT.txt'), 'utf8'));
  }
  if (!files.length) throw new Error(`Licence introuvable pour ${pkg.name} ${pkg.version}.`);
  return [`${pkg.name} ${pkg.version} — ${pkg.license || pkg.license_file}`, pkg.repository || '', ...files].join('\n');
});
fs.writeFileSync(path.join(path.dirname(destination), 'RUST-LICENSES.txt'), notices.join('\n\n'));
process.stdout.write(`Module N-API ${ARCHIVE_API_VERSION} : ${destination}\n`);
