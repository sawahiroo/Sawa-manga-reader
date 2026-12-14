const fs = require('node:fs/promises');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const Database = require('better-sqlite3');
const { sha256File } = require('./backupPackage.cjs');
const { CORE_DB_FILE } = require('./coreStore.cjs');

const FORMAT = 'sawa-migration-snapshot';
const VERSION = 1;
const MANIFEST = 'manifest.json';
const DATABASES = new Set([CORE_DB_FILE, 'derived/library.db']);
const ROOT_FILES = new Set([
  CORE_DB_FILE, 'state.json', 'sawa-manga-state.json', 'sawa-manga-state-v2.json',
  'first-run-scan.json', 'Local State', 'progress-sqlite.json'
]);
const TREES = new Set(['user-data', 'managed-covers', 'plugins', 'backups']);
const UNFINISHED = [
  'backup-import-transaction.json',
  'managed-covers.import-transaction.json',
  'user-data/source-runtime/suwayomi/sawa-runtime-process.json'
];

async function statIfPresent(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function isProfileDatabase(relative) {
  const parts = relative.split('/');
  return DATABASES.has(parts[0] === 'profiles' ? parts.slice(2).join('/') : relative);
}

async function listProfileFiles(root, includeProfiles = true) {
  const files = [];
  async function visit(relative, descend) {
    const stats = await statIfPresent(path.join(root, relative));
    if (!stats) return;
    if (stats.isFile()) {
      files.push(relative);
    } else if (stats.isDirectory() && descend) {
      for (const entry of await fs.readdir(path.join(root, relative))) {
        await visit(`${relative}/${entry}`, true);
      }
    } else {
      throw new Error(`Type de fichier inattendu dans le profil (${relative}).`);
    }
  }

  for (const relative of UNFINISHED) {
    if (await statIfPresent(path.join(root, relative))) {
      throw new Error(`Opération ou processus encore signalé (${path.basename(relative)}).`);
    }
  }
  const cutoverMarker = path.join(root, 'progress-sqlite.json');
  if ((await statIfPresent(cutoverMarker))?.isFile()) {
    const marker = JSON.parse(await fs.readFile(cutoverMarker, 'utf8'));
    if (marker.phase === 'prepared') throw new Error('Activation de la progression encore signalée.');
  }
  for (const entry of await fs.readdir(root)) {
    if (ROOT_FILES.has(entry) || /^sawa-background\.[a-z0-9]+$/i.test(entry)) {
      await visit(entry, false);
    } else if (TREES.has(entry)) {
      await visit(entry, true);
    }
  }
  for (const [directory, name] of [
    ['derived', 'library.db'],
    ['diagnostics', 'last-valid-state.json'],
    ['diagnostics', 'last-shutdown-diagnostic.json']
  ]) {
    const stats = await statIfPresent(path.join(root, directory));
    if (stats && !stats.isDirectory()) throw new Error(`Répertoire de profil invalide (${directory}).`);
    if (stats) await visit(`${directory}/${name}`, false);
  }
  const profilesDir = path.join(root, 'profiles');
  const profiles = includeProfiles && await statIfPresent(profilesDir);
  if (profiles) {
    if (!profiles.isDirectory()) throw new Error('Répertoire des profils invalide.');
    for (const entry of await fs.readdir(profilesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) throw new Error('Dossier de profil secondaire invalide.');
      const personalFiles = await listProfileFiles(path.join(profilesDir, entry.name), false);
      files.push(...personalFiles.map((file) => `profiles/${entry.name}/${file}`));
    }
  }
  return files.sort();
}

function openReadOnly(file) {
  return new Database(file, { readonly: true, fileMustExist: true });
}

function makeStandaloneDatabase(file) {
  const db = new Database(file, { fileMustExist: true });
  try {
    if (db.pragma('journal_mode = DELETE', { simple: true }) !== 'delete') {
      throw new Error(`Impossible de consolider la copie SQLite (${path.basename(file)}).`);
    }
  } finally {
    db.close();
  }
}

function verifyDatabase(file) {
  const db = openReadOnly(file);
  try {
    const integrity = db.pragma('integrity_check');
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || db.pragma('foreign_key_check').length) {
      throw new Error(`Échec de la vérification SQLite (${path.basename(file)}).`);
    }
  } finally {
    db.close();
  }
}

async function checksums(root, files) {
  const entries = [];
  for (const relative of files) entries.push([relative, await sha256File(path.join(root, relative))]);
  return Object.fromEntries(entries);
}

async function copyFile(source, target, relative) {
  const destination = path.join(target, relative);
  await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
  await fs.copyFile(path.join(source, relative), destination);
}

async function withNewDirectory(source, destination, operation, internalCapture = false) {
  const sourcePath = await fs.realpath(source);
  const target = path.resolve(destination);
  const parent = await fs.realpath(path.dirname(target));
  const targetPath = path.join(parent, path.basename(target));
  const relative = path.relative(sourcePath, targetPath);
  const insideSource = !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
  const insideBackupDirectory = internalCapture && path.dirname(relative) === 'migration-backups';
  if (insideSource && !insideBackupDirectory) {
    throw new Error('Choisir une destination en dehors du profil source.');
  }
  await fs.mkdir(targetPath, { mode: 0o700 });
  try {
    return await operation(sourcePath, targetPath);
  } catch (error) {
    await fs.rm(targetPath, { recursive: true, force: true });
    throw error;
  }
}

// Sawa and its services must be stopped before capture. The checks detect
// concurrent changes but do not replace quiescing writers outside SQLite.
async function captureMigrationSnapshot(source, destination, appVersion, { internalCapture = false } = {}) {
  return withNewDirectory(source, destination, async (sourcePath, targetPath) => {
    const files = await listProfileFiles(sourcePath);
    const regularFiles = files.filter((file) => !isProfileDatabase(file));
    const databases = [];
    try {
      for (const relative of files.filter(isProfileDatabase)) {
        const file = path.join(sourcePath, relative);
        const identity = await fs.stat(file, { bigint: true });
        const db = openReadOnly(file);
        const entry = { relative, db, identity };
        databases.push(entry);
        entry.version = db.pragma('data_version', { simple: true });
      }
      const before = await checksums(sourcePath, regularFiles);
      for (const relative of regularFiles) await copyFile(sourcePath, targetPath, relative);
      for (const { relative, db } of databases) {
        const target = path.join(targetPath, relative);
        await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
        await db.backup(target);
        makeStandaloneDatabase(target);
        verifyDatabase(target);
      }
      const copied = await checksums(targetPath, files);
      const after = await checksums(sourcePath, regularFiles);
      for (const { relative, identity } of databases) {
        const current = await fs.stat(path.join(sourcePath, relative), { bigint: true });
        if (identity.ino !== current.ino || identity.dev !== current.dev) {
          throw new Error(`Base SQLite remplacée durant la sauvegarde (${relative}).`);
        }
      }
      if (!isDeepStrictEqual(files, await listProfileFiles(sourcePath))
        || !isDeepStrictEqual(before, after)
        || regularFiles.some((file) => before[file] !== copied[file])
        || databases.some(({ db, version }) => db.pragma('data_version', { simple: true }) !== version)) {
        throw new Error('Le profil a changé durant la sauvegarde. Fermer Sawa et ses services avant de réessayer.');
      }
      const manifest = { format: FORMAT, version: VERSION, appVersion, createdAt: new Date().toISOString(), checksums: copied };
      await fs.writeFile(path.join(targetPath, MANIFEST), JSON.stringify(manifest, null, 2), { mode: 0o600 });
      return { path: targetPath, fileCount: files.length };
    } finally {
      for (const { db } of databases) db.close();
    }
  }, internalCapture);
}

async function verifyMigrationSnapshot(snapshot) {
  const manifestFile = path.join(snapshot, MANIFEST);
  if (!(await statIfPresent(manifestFile))?.isFile()) throw new Error('Manifeste de sauvegarde introuvable.');
  const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
  if (manifest?.format !== FORMAT || manifest?.version !== VERSION) {
    throw new Error('Format de sauvegarde de migration incompatible.');
  }
  const files = await listProfileFiles(snapshot);
  if (!isDeepStrictEqual(manifest.checksums, await checksums(snapshot, files))) {
    throw new Error('Les empreintes de la sauvegarde de migration diffèrent du manifeste.');
  }
  return { manifest, files };
}

async function restoreMigrationSnapshot(snapshot, destination) {
  return withNewDirectory(snapshot, destination, async (sourcePath, targetPath) => {
    const { manifest, files } = await verifyMigrationSnapshot(sourcePath);
    for (const file of files) await copyFile(sourcePath, targetPath, file);
    if (!isDeepStrictEqual(manifest.checksums, await checksums(targetPath, files))) {
      throw new Error('Les empreintes de la copie restaurée diffèrent du manifeste.');
    }
    for (const file of files.filter(isProfileDatabase)) verifyDatabase(path.join(targetPath, file));
    return { path: targetPath, fileCount: files.length };
  });
}

module.exports = { captureMigrationSnapshot, restoreMigrationSnapshot, verifyMigrationSnapshot };
