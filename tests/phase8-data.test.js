import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import coreStore from '../electron/services/coreStore.cjs';
import readingProfile from '../electron/services/readingProfile.cjs';
import storage from '../electron/services/storage.cjs';
import migrationSnapshot from '../electron/services/migrationSnapshot.cjs';
import connectedLibrary from '../electron/services/connectedLibrary.cjs';
import visionPages from '../electron/services/visionPageService.cjs';

const { CORE_DB_FILE, createCoreStore } = coreStore;
const { openReadingProfile, resolveReadingProfile } = readingProfile;
const { readLegacyProgress, readLegacyProfileState } = storage;
const { captureMigrationSnapshot, restoreMigrationSnapshot, verifyMigrationSnapshot } = migrationSnapshot;
const { createConnectedLibrary } = connectedLibrary;
const { findManualPage, saveManualPage } = visionPages;
const execute = promisify(execFile);

const chapter = { id: 'fixture-chapter', contentId: 'old-fixture-chapter' };
const panel = { id: 'first-panel', x: 2, y: 3, width: 30, height: 20 };
const guide = { guidedView: { panelMaps: { [chapter.contentId]: { pages: { 0: [panel] } } } } };
const progress = {
  [chapter.id]: { chapterId: chapter.id, mangaId: 'series', pageIndex: 2, furthestPageIndex: 5,
    anchorPageIndex: 1, intraPageOffset: 0.4, lastReadAt: '2026-03-01T12:00:00.000Z' }
};
const vault = { privateMangaIds: ['private-fixture'], locked: true, pinProtectedBlob: 'opaque-fixture-blob' };
const sources = { pinnedConnectors: ['fixture-source'] };
const originalPage = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';

let root;
let source;
let media;
let sidecar;

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.isBuffer(value) ? value : JSON.stringify(value));
}

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

async function migrationCommand(command, input, output) {
  const { stdout } = await execute(process.execPath, ['scripts/data-migration.cjs', command, input, output]);
  return JSON.parse(stdout);
}

async function openProfile(workspace, id = 'main', migratePersonal = true) {
  const profile = resolveReadingProfile(workspace, [`--sawa-profile=${id}`]);
  vi.stubEnv('SAWA_USER_DATA_PATH', profile.directory);
  return openReadingProfile(profile, { migratePersonal });
}

function inspectCore(workspace, schemaVersion) {
  const db = new Database(path.join(workspace, CORE_DB_FILE), { readonly: true, fileMustExist: true });
  try {
    expect(db.prepare("SELECT value FROM core_meta WHERE key = 'schema_version'").pluck().get()).toBe(String(schemaVersion));
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally {
    db.close();
  }
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sawa-phase8-data-'));
  source = path.join(root, 'profile');
  media = path.join(root, 'bibliothèque originale', 'édition 日本語', '01.png');
  sidecar = path.join(path.dirname(media), 'ComicInfo.xml');
  fs.mkdirSync(source);
  write(media, Buffer.from(originalPage, 'base64'));
  write(sidecar, Buffer.from('<ComicInfo><Title>Original</Title></ComicInfo>'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('REL-001 migration et restauration isolées', () => {
  it.each(['capture', 'restauration'])('retire la destination incomplète si la %s rencontre un disque plein', async (stage) => {
    const rootState = path.join(source, 'state.json');
    const firstRun = path.join(source, 'first-run-scan.json');
    write(rootState, { stateVersion: 7, progress });
    write(firstRun, { pending: true });
    const originalHashes = [rootState, firstRun, media].map(sha256);
    const portable = path.join(root, 'portable');
    const target = path.join(root, 'candidate');
    if (stage === 'restauration') await captureMigrationSnapshot(source, portable, '5.1.0');
    const operation = stage === 'capture'
      ? () => captureMigrationSnapshot(source, target, '5.1.0')
      : () => restoreMigrationSnapshot(portable, target);

    const copyFile = fs.promises.copyFile;
    const failure = vi.spyOn(fs.promises, 'copyFile').mockImplementation(async (from, to) => {
      if (path.basename(to) === 'state.json') {
        expect(fs.existsSync(path.join(target, 'first-run-scan.json'))).toBe(true);
        throw Object.assign(new Error('Disque plein dans la fixture.'), { code: 'ENOSPC' });
      }
      return copyFile(from, to);
    });
    try {
      await expect(operation()).rejects.toMatchObject({ code: 'ENOSPC' });
      expect(fs.existsSync(target)).toBe(false);
      expect([rootState, firstRun, media].map(sha256)).toEqual(originalHashes);
      if (stage === 'restauration') await expect(verifyMigrationSnapshot(portable)).resolves.toMatchObject({ files: ['first-run-scan.json', 'state.json'] });
    } finally {
      failure.mockRestore();
    }

    await expect(operation()).resolves.toMatchObject({ fileCount: 2 });
    expect(sha256(path.join(target, 'state.json'))).toBe(originalHashes[0]);
  });

  it.each(['v1', 'v2', 'split-v7'])('restaure %s avant activation, active le Core 3 et revient au format de départ', async (format) => {
    const categories = [{ id: 'shared-library', path: path.dirname(media) }];
    const reader = { progress, readerPrefs: guide };
    const organization = { favorites: { series: true }, annotations: { series: [{ chapterId: chapter.id, pageIndex: 2, note: 'fixture' }] } };
    const legacy = format === 'split-v7' ? {
      'state.json': { stateVersion: 7, categories, vault },
      'user-data/reader.json': reader,
      'user-data/organization.json': organization
    } : {
      [format === 'v1' ? 'sawa-manga-state.json' : 'sawa-manga-state-v2.json']: { categories, vault, ...reader, ...organization }
    };
    const profileFiles = { ...legacy, 'user-data/sources.json': sources };
    for (const [file, value] of Object.entries(profileFiles)) write(path.join(source, file), value);
    if (format === 'split-v7') createCoreStore({ dbPath: path.join(source, CORE_DB_FILE) }).close();
    const sourceFiles = Object.keys(profileFiles).map(file => path.join(source, file));
    if (format === 'split-v7') sourceFiles.push(path.join(source, CORE_DB_FILE));
    const originals = [...sourceFiles, media, sidecar];
    const originalHashes = originals.map(sha256);
    const snapshot = path.join(root, 'snapshot');
    const candidate = path.join(root, 'candidate');
    const rolledBack = path.join(root, 'rollback');

    await migrationCommand('backup', source, snapshot);
    await migrationCommand('restore', snapshot, candidate);
    const current = await openProfile(candidate);
    try {
      expect(current.repository.read()).toEqual(progress);
      expect(current.personalState.read()).toMatchObject({ categories, readerPrefs: guide, vault, ...organization });
      expect(current.personalState.readSources()).toEqual(sources);
      current.repository.write(progress, {});
      const personal = current.personalState.read();
      current.personalState.write(personal, { ...personal, favorites: {} });
    } finally {
      current.close?.();
    }
    inspectCore(candidate, 3);

    const marker = JSON.parse(fs.readFileSync(path.join(candidate, 'progress-sqlite.json'), 'utf8'));
    expect(marker).toMatchObject({ phase: 'active', backupPath: expect.stringContaining('pre-progress-') });
    await migrationCommand('restore', path.join(candidate, marker.backupPath), rolledBack);
    expect(readLegacyProgress(rolledBack)).toMatchObject({ format, progress });
    expect(readLegacyProfileState(rolledBack)).toEqual({
      format, state: { categories, readerPrefs: guide, vault, sources, ...organization }
    });
    expect(fs.existsSync(path.join(rolledBack, 'progress-sqlite.json'))).toBe(false);
    if (format === 'split-v7') inspectCore(rolledBack, 1);
    else expect(fs.existsSync(path.join(rolledBack, CORE_DB_FILE))).toBe(false);
    for (const file of Object.keys(profileFiles)) expect(sha256(path.join(rolledBack, file))).toBe(sha256(path.join(source, file)));
    expect(originals.map(sha256)).toEqual(originalHashes);
  });

  it('revient du Core 3 au Core 2 en conservant la progression enregistrée avant la bascule personnelle', async () => {
    const updatedProgress = {
      [chapter.id]: { ...progress[chapter.id], pageIndex: 4, anchorPageIndex: 3, intraPageOffset: 0.75 }
    };
    write(path.join(source, 'state.json'), { stateVersion: 7, progress, vault });
    const core2 = await openProfile(source, 'main', false);
    try {
      core2.repository.write(progress, updatedProgress);
    } finally {
      core2.close?.();
    }
    inspectCore(source, 2);

    const markerFile = path.join(source, 'progress-sqlite.json');
    const previousBackup = path.join('migration-backups', 'pre-profile-state-1');
    await captureMigrationSnapshot(source, path.join(source, previousBackup), 'fixture', { internalCapture: true });
    write(markerFile, { ...JSON.parse(fs.readFileSync(markerFile, 'utf8')), personalBackup: previousBackup });
    const latestProgress = { [chapter.id]: { ...updatedProgress[chapter.id], pageIndex: 5 } };
    const interruptedCore2 = await openProfile(source, 'main', false);
    try {
      interruptedCore2.repository.write(updatedProgress, latestProgress);
    } finally {
      interruptedCore2.close?.();
    }

    const processMarker = path.join(source, 'user-data/source-runtime/suwayomi/sawa-runtime-process.json');
    write(processMarker, { fixture: true });
    const deferred = await openProfile(source);
    try {
      expect(deferred.deferred).toContain('encore signalé');
      expect(deferred.repository.read()).toEqual(latestProgress);
    } finally {
      deferred.close?.();
    }
    inspectCore(source, 2);
    fs.unlinkSync(processMarker);

    const core3 = await openProfile(source);
    try {
      expect(core3.repository.read()).toEqual(latestProgress);
      expect(core3.personalState.read()).toMatchObject({ vault });
      core3.repository.write(latestProgress, {});
    } finally {
      core3.close?.();
    }
    inspectCore(source, 3);

    const marker = JSON.parse(fs.readFileSync(markerFile, 'utf8'));
    expect(marker.personalBackup).toContain('pre-profile-state-');
    expect(marker.personalBackup).not.toBe(previousBackup);
    const rolledBack = path.join(root, 'rollback-core2');
    await migrationCommand('restore', path.join(source, marker.personalBackup), rolledBack);
    inspectCore(rolledBack, 2);
    const restoredCore2 = await openProfile(rolledBack, 'main', false);
    try {
      expect(restoredCore2.repository.read()).toEqual(latestProgress);
      expect(readLegacyProfileState(rolledBack)).toMatchObject({ state: { vault } });
    } finally {
      restoredCore2.close?.();
    }
  });

  it('restaure les corrections Vision et les connexions avec leurs périmètres SQLite respectifs', async () => {
    const originalHashes = [media, sidecar].map(sha256);
    const categories = [{ id: 'shared-library', path: path.dirname(media) }];
    write(path.join(source, 'state.json'), { stateVersion: 7, categories, vault });
    write(path.join(source, 'user-data/reader.json'), { readerPrefs: guide });
    const snapshot = path.join(root, 'snapshot');
    const restored = path.join(root, 'restored');
    const cleartexts = new Map();
    const protectedStorage = {
      isAsyncEncryptionAvailable: async () => true,
      async encryptStringAsync(value) {
        const key = `opaque-test-${cleartexts.size}`;
        cleartexts.set(key, value);
        return Buffer.from(key);
      },
      async decryptStringAsync(bytes) { return { result: cleartexts.get(bytes.toString()) }; }
    };
    const unprotectedStorage = { isAsyncEncryptionAvailable: async () => false };
    const remote = (profileId, repository, safeStorage) => createConnectedLibrary({
      profileId, repository, safeStorage, platform: 'win32',
      mayOperate: () => true, listWorks: () => [],
      createRemoteLibrary: (options) => ({ capabilities: {}, list: async () => options.url })
    });
    const mainInput = { kind: 'opds', label: 'Catalogue du principal', url: 'https://main-fixture.invalid', password: 'main-clear-fixture' };
    const guestInput = { kind: 'webdav', label: 'Catalogue invité', url: 'https://guest-fixture.invalid', password: 'guest-clear-fixture' };
    const main = await openProfile(source);
    const services = [];
    let guest;
    let guestId;
    let mainId;
    let guestRemoteId;
    const mainCorrection = { panels: [], revision: 1, manualOrder: true };
    const guestCorrection = { panels: [panel], revision: 1, manualOrder: false };

    try {
      guestId = main.profiles.create({ name: 'Invité' }, { categories }).id;
      guest = await openProfile(source, guestId);
      expect(guest.personalState.read()).toEqual({ categories });
      expect(findManualPage(guest.personalState.read(), chapter, 0)).toBeNull();
      expect(findManualPage(main.personalState.read(), chapter, 0)).toEqual({ panels: [panel], revision: 0, manualOrder: false });
      for (const [runtime, correction] of [[main, mainCorrection], [guest, guestCorrection]]) {
        const before = runtime.personalState.read();
        const after = structuredClone(before);
        expect(saveManualPage(after, chapter, 0, { ...correction, revision: 0 })).toEqual(correction);
        runtime.personalState.write(before, after);
      }

      const mainRemote = remote('main', main.personalState, protectedStorage);
      const guestRemote = remote(guestId, guest.personalState, unprotectedStorage);
      services.push(mainRemote, guestRemote);
      expect((await mainRemote.status()).remotes).toEqual([]);
      [mainId] = (await mainRemote.saveRemote(mainInput)).remotes.map(entry => entry.id);
      expect((await guestRemote.status()).remotes).toEqual([]);
      [guestRemoteId] = (await guestRemote.saveRemote(guestInput)).remotes.map(entry => entry.id);
      expect(await guestRemote.browseRemote({ id: guestRemoteId })).toBe(guestInput.url);
      expect(guest.personalState.readConnected().secrets).toEqual({});
    } finally {
      for (const service of services) await service.stop();
      guest?.close();
      main.close?.();
    }

    await migrationCommand('backup', source, snapshot);
    await migrationCommand('restore', snapshot, restored);
    inspectCore(restored, 3);
    const copiedDb = fs.readFileSync(path.join(restored, CORE_DB_FILE));
    for (const input of [mainInput, guestInput]) {
      expect(copiedDb.includes(input.url)).toBe(false);
      expect(copiedDb.includes(input.password)).toBe(false);
    }

    const original = await openProfile(restored);
    const originalRemote = remote('main', original.personalState, protectedStorage);
    let visitor;
    let visitorRemote;
    try {
      visitor = await openProfile(restored, guestId);
      visitorRemote = remote(guestId, visitor.personalState, unprotectedStorage);
      expect(original.personalState.read()).toMatchObject({ categories, vault });
      expect(visitor.personalState.read().vault).toBeUndefined();
      expect(original.personalState.read().connectedLibrary).toBeUndefined();
      expect(visitor.personalState.read().connectedLibrary).toBeUndefined();
      expect(findManualPage(original.personalState.read(), chapter, 0)).toEqual(mainCorrection);
      expect(findManualPage(visitor.personalState.read(), chapter, 0)).toEqual(guestCorrection);
      expect((await originalRemote.status()).remotes).toEqual([{ id: mainId, label: mainInput.label, kind: mainInput.kind, capabilities: {} }]);
      expect((await visitorRemote.status()).remotes).toEqual([{ id: guestRemoteId, label: guestInput.label, kind: guestInput.kind, capabilities: {} }]);
      await expect(originalRemote.browseRemote({ id: mainId })).resolves.toBe(mainInput.url);
      await expect(originalRemote.browseRemote({ id: guestRemoteId })).rejects.toThrow('introuvable');
      await expect(visitorRemote.browseRemote({ id: mainId })).rejects.toThrow('introuvable');
      await expect(visitorRemote.browseRemote({ id: guestRemoteId })).rejects.toThrow('Reconnecte');
      expect([media, sidecar].map(sha256)).toEqual(originalHashes);
    } finally {
      await originalRemote.stop();
      await visitorRemote?.stop();
      visitor?.close?.();
      original.close?.();
    }
  });
});
