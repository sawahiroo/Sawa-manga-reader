const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { version } = require('../../package.json');
const { createCoreStore, CORE_DB_FILE } = require('./coreStore.cjs');
const { captureMigrationSnapshot, verifyMigrationSnapshot } = require('./migrationSnapshot.cjs');
const { MAIN_PROFILE_ID } = require('./readingProgressStore.cjs');
const {
  readLegacyProgress, readLegacyProfileState, recoverIncompleteBackupImport, SQLITE_PROFILE_STATE_KEYS
} = require('./storage.cjs');

const PROFILE_OPTION = '--sawa-profile=';
const CUTOVER_MARKER = 'progress-sqlite.json';
const PERSONAL_BACKUP_PATTERN = /^migration-backups[\\/]pre-(profile-state|progress)-[a-f0-9-]+$/;

function resolveReadingProfile(workspace, args) {
  const options = args.filter((arg) => arg.startsWith(PROFILE_OPTION));
  const id = options.length ? options[0].slice(PROFILE_OPTION.length) : MAIN_PROFILE_ID;
  if (options.length > 1 || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id)
    || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id)) {
    throw new Error('Identifiant de profil Sawa invalide.');
  }
  return {
    id,
    workspace,
    directory: id === MAIN_PROFILE_ID ? workspace : path.join(workspace, 'profiles', id)
  };
}

async function readCutoverMarker(file) {
  let contents;
  try {
    contents = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const marker = JSON.parse(contents);
  if (marker?.version !== 1 || !['prepared', 'active'].includes(marker.phase)
    || !/^migration-backups[\\/]pre-progress-[a-f0-9-]+$/.test(marker.backupPath)
    || (marker.personalBackup && !PERSONAL_BACKUP_PATTERN.test(marker.personalBackup))) {
    throw new Error('Marqueur de progression SQLite incompatible.');
  }
  return marker;
}

async function writeCutoverMarker(file, marker) {
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(marker), { mode: 0o600 });
  await fs.rename(temporary, file);
}

async function openReadingProfile(profile, { safeMode = false, migratePersonal = false } = {}) {
  const markerFile = path.join(profile.workspace, CUTOVER_MARKER);
  let marker = await readCutoverMarker(markerFile);
  if (!marker && safeMode) return null;

  const dbPath = path.join(profile.workspace, CORE_DB_FILE);
  let source;
  if (!marker) {
    let snapshot;
    try {
      if (profile.directory === profile.workspace) recoverIncompleteBackupImport();
      const backupDirectory = path.join(profile.workspace, 'migration-backups');
      await fs.mkdir(backupDirectory, { mode: 0o700, recursive: true });
      snapshot = await captureMigrationSnapshot(
        profile.workspace,
        path.join(backupDirectory, `pre-progress-${randomUUID()}`),
        version,
        { internalCapture: true }
      );
      source = readLegacyProgress(snapshot.path);
    } catch (error) {
      return { deferred: error.message };
    }
    marker = { version: 1, phase: 'prepared', backupPath: path.relative(profile.workspace, snapshot.path) };
    await writeCutoverMarker(markerFile, marker);
  }

  if (marker.phase === 'active') await fs.access(dbPath);
  let core = createCoreStore({ dbPath, prepareProfileProgress: true });
  try {
    if (marker.phase === 'prepared') {
      if (!core.readingProgress.isActive()) {
        if (!source) {
          const backup = path.join(profile.workspace, marker.backupPath);
          await verifyMigrationSnapshot(backup);
          source = readLegacyProgress(backup);
        }
        core.readingProgress.activate(source);
      }
      marker = { ...marker, phase: 'active' };
      await writeCutoverMarker(markerFile, marker);
    } else if (!core.readingProgress.isActive()) {
      throw new Error('Activation de la progression absente de la base SQLite.');
    }
    let runtime = { repository: core.readingProgress.openProfile(profile.id), close: core.close };
    if (!migratePersonal) return runtime;
    if (core.profileState && !core.profileState.find(profile.id)) throw new Error('Ce profil Sawa a été retiré.');

    if (!core.profileState?.hasImport(profile.id) && !safeMode) {
      try {
        let freshBackup = Boolean(source);
        const previousBackup = core.profileState && marker.personalBackup && path.join(profile.workspace, marker.personalBackup);
        const backupStillAvailable = previousBackup && await fs.stat(previousBackup).then(
          (stats) => stats.isDirectory(),
          (error) => { if (error.code === 'ENOENT') return false; throw error; }
        );
        if (!backupStillAvailable) {
          if (freshBackup) {
            marker.personalBackup = marker.backupPath;
          } else {
            const backupDirectory = path.join(profile.workspace, 'migration-backups');
            await fs.mkdir(backupDirectory, { mode: 0o700, recursive: true });
            const snapshot = await captureMigrationSnapshot(
              profile.workspace, path.join(backupDirectory, `pre-profile-state-${randomUUID()}`),
              version, { internalCapture: true }
            );
            marker.personalBackup = path.relative(profile.workspace, snapshot.path);
            freshBackup = true;
          }
          await writeCutoverMarker(markerFile, marker);
        }
        const backup = path.join(profile.workspace, marker.personalBackup);
        if (!freshBackup) await verifyMigrationSnapshot(backup);
        const profileBackup = path.join(backup, path.relative(profile.workspace, profile.directory));
        const personalSource = readLegacyProfileState(profileBackup);
        if (!core.profileState) {
          // Keep the rollback snapshot on Core 2 until the personal source is ready.
          const upgradedCore = createCoreStore({ dbPath, prepareProfileState: true });
          core.close();
          core = upgradedCore;
          runtime = { repository: core.readingProgress.openProfile(profile.id), close: core.close };
        }
        core.profileState.activate(profile.id, personalSource);
      } catch (error) {
        return { ...runtime, deferred: error.message };
      }
    }

    if (core.profileState?.hasImport(profile.id)) {
      runtime.personalState = core.profileState.openProfile(profile.id, SQLITE_PROFILE_STATE_KEYS, runtime.repository);
      runtime.profiles = core.profileState;
      runtime.remapOtherProfiles = (references) => core.profileState.remapOtherProfiles(profile.id, core.readingProgress, references);
    }
    return runtime;
  } catch (error) {
    core.close();
    throw error;
  }
}

module.exports = { openReadingProfile, resolveReadingProfile };
