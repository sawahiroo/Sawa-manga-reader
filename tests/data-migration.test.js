import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const execute = promisify(execFile);
const Database = require('better-sqlite3');
const { CORE_DB_FILE, createCoreStore } = require('../electron/services/coreStore.cjs');
const { readLegacyProgress, readLegacyProfileState } = require('../electron/services/storage.cjs');
const { openReadingProfile, resolveReadingProfile } = require('../electron/services/readingProfile.cjs');
const { createReadingEventTracker } = require('../electron/services/readingEvents.cjs');
const {
  captureMigrationSnapshot,
  restoreMigrationSnapshot
} = require('../electron/services/migrationSnapshot.cjs');

let root;
let profile;
let snapshot;
let restored;

function writeJson(file, value) {
  const target = path.join(profile, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(value));
}

function legacyCore(profileRoot) {
  const core = createCoreStore({ dbPath: path.join(profileRoot, CORE_DB_FILE) });
  try {
    core.migrateLegacySnapshot({ migrationId: 'original-legacy-migration' });
  } finally {
    core.close();
  }
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sawa-data-'));
  profile = path.join(root, 'profile');
  snapshot = path.join(root, 'snapshot');
  restored = path.join(root, 'restored');
  fs.mkdirSync(profile);
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('migration snapshot', () => {
  it('restores committed WAL data, legacy cover files and source settings to a new directory', async () => {
    legacyCore(profile);
    writeJson('state.json', { stateVersion: 7, vault: { pinProtectedBlob: 'synthetic-blob' } });
    writeJson('managed-covers/日本語/cover.json', { cover: 'fixture' });
    writeJson('user-data/sources.json', { repositories: ['fixture'] });
    writeJson('cache/page.json', {});
    const derivedDir = path.join(profile, 'derived');
    fs.mkdirSync(derivedDir);
    const databasePath = path.join(derivedDir, 'library.db');
    const writer = new Database(databasePath);
    try {
      writer.pragma('journal_mode = WAL');
      writer.pragma('wal_autocheckpoint = 0');
      writer.exec(`
        CREATE TABLE jobs (id TEXT PRIMARY KEY, status TEXT);
        INSERT INTO jobs VALUES ('fixture-job', 'interrupted');
        CREATE TABLE ocr_pages (body TEXT);
        INSERT INTO ocr_pages VALUES ('resultat de lecture');
      `);
      expect(fs.statSync(databasePath + '-wal').size).toBeGreaterThan(32);
      await captureMigrationSnapshot(profile, snapshot, '5.0.2');
      expect(fs.readdirSync(path.join(snapshot, 'derived'))).toEqual(['library.db']);
      expect(await restoreMigrationSnapshot(snapshot, restored)).toMatchObject({ fileCount: 5 });
      expect(fs.readdirSync(path.join(restored, 'derived'))).toEqual(['library.db']);
      const derivedCopy = new Database(path.join(restored, 'derived', 'library.db'), { readonly: true });
      try {
        expect(derivedCopy.prepare('SELECT * FROM jobs').all()).toEqual([{ id: 'fixture-job', status: 'interrupted' }]);
        expect(derivedCopy.prepare('SELECT * FROM ocr_pages').get().body).toBe('resultat de lecture');
      } finally {
        derivedCopy.close();
      }
      for (const file of ['state.json', 'managed-covers/日本語/cover.json', 'user-data/sources.json']) {
        expect(fs.readFileSync(path.join(restored, file))).toEqual(fs.readFileSync(path.join(profile, file)));
      }
      expect(fs.existsSync(path.join(restored, 'cache'))).toBe(false);
    } finally {
      writer.close();
    }
  });

  it('refuses incomplete captures, altered files and existing restore destinations', async () => {
    writeJson('backup-import-transaction.json', { phase: 'prepared' });
    await expect(captureMigrationSnapshot(profile, snapshot, '5.0.2')).rejects.toThrow('encore signalé');
    expect(fs.existsSync(snapshot)).toBe(false);
    fs.rmSync(path.join(profile, 'backup-import-transaction.json'));
    writeJson('progress-sqlite.json', { phase: 'prepared' });
    await expect(captureMigrationSnapshot(profile, snapshot, '5.0.2')).rejects.toThrow('Activation de la progression');
    fs.rmSync(path.join(profile, 'progress-sqlite.json'));
    writeJson('state.json', { stateVersion: 7 });
    await captureMigrationSnapshot(profile, snapshot, '5.0.2');
    fs.mkdirSync(restored);
    await expect(restoreMigrationSnapshot(snapshot, restored)).rejects.toMatchObject({ code: 'EEXIST' });
    fs.rmdirSync(restored);
    fs.writeFileSync(path.join(snapshot, 'state.json'), '{}');
    await expect(restoreMigrationSnapshot(snapshot, restored)).rejects.toThrow('empreintes');
    expect(fs.existsSync(restored)).toBe(false);
    fs.rmSync(path.join(snapshot, 'manifest.json'));
    await expect(restoreMigrationSnapshot(snapshot, restored)).rejects.toThrow('Manifeste');
    expect(fs.existsSync(restored)).toBe(false);
  });
});

describe('profile progress import', () => {
  const entry = {
    chapterId: 'legacy-chapter-ref',
    mangaId: 'offline-series',
    pageIndex: 4,
    furthestPageIndex: 9,
    anchorPageIndex: 3,
    intraPageOffset: 0.35,
    lastReadAt: '2026-01-01T10:00:00.000Z'
  };
  const progress = { 'legacy-chapter-ref': entry };

  it.each([
    ['empty', []],
    ['v1', [['sawa-manga-state.json', { progress }]]],
    ['v2', [['sawa-manga-state-v2.json', { progress }], ['sawa-manga-state.json', { progress: {} }]]],
    ['split-v7', [['state.json', { stateVersion: 7, progress: {} }], ['user-data/reader.json', { progress }]]]
  ])('prepares %s through the CLI and preserves source files and legacy Core projection', async (format, files) => {
    for (const [file, value] of files) writeJson(file, value);
    if (format === 'split-v7') legacyCore(profile);
    await captureMigrationSnapshot(profile, snapshot, '5.0.2');
    const command = execFileSync(process.execPath, ['scripts/data-migration.cjs', 'prepare-progress', snapshot, restored], {
      encoding: 'utf8'
    });
    const count = format === 'empty' ? 0 : 1;
    expect(JSON.parse(command)).toMatchObject({ count, format, profileId: 'main', imported: true });
    const db = path.join(restored, CORE_DB_FILE);
    const core = createCoreStore({ dbPath: db });
    try {
      expect(core.getMigrationStatus().schemaVersion).toBe(2);
      if (format === 'split-v7') expect(core.getMigrationStatus().latestMigration.id).toBe('original-legacy-migration');
      expect(core.readingProgress.read('main')).toEqual(count ? progress : {});
      expect(core.readingProgress.read('other')).toEqual({});
      expect(core.readingProgress.importLegacy(readLegacyProgress(restored))).toEqual({
        imported: false, count, profileId: 'main'
      });
      if (count) {
        core.migrateLegacySnapshot({ migrationId: 'rebuild-legacy-projection' });
        expect(core.readingProgress.read('main')).toEqual(progress);
      }
    } finally {
      core.close();
    }
    for (const [file, value] of files) {
      expect(JSON.parse(fs.readFileSync(path.join(profile, file), 'utf8'))).toEqual(value);
    }
    expect(fs.existsSync(path.join(profile, CORE_DB_FILE))).toBe(format === 'split-v7');
  });

  it('rolls back data and the import marker if a row violates a schema constraint', () => {
    const core = createCoreStore({ dbPath: path.join(profile, CORE_DB_FILE), prepareProfileProgress: true });
    const invalid = { ...progress, broken: { pageIndex: 5, furthestPageIndex: 1 } };
    try {
      expect(() => core.readingProgress.importLegacy({
        format: 'v1', rawProgress: invalid, progress: invalid
      })).toThrow(/CHECK constraint/);
      expect(core.readingProgress.read('main')).toEqual({});
      expect(core.readingProgress.importLegacy({ format: 'v1', rawProgress: progress, progress })).toMatchObject({
        imported: true, count: 1
      });
      expect(() => core.readingProgress.importLegacy({ format: 'v1', rawProgress: {}, progress: {} })).toThrow('diffère');
      expect(core.readingProgress.read('main')).toEqual(progress);
    } finally {
      core.close();
    }
  });

  it('serializes competing imports into a single committed result', async () => {
    writeJson('state.json', { stateVersion: 7, progress });
    const worker = `
      const path = require('node:path');
      const { CORE_DB_FILE, createCoreStore } = require('./electron/services/coreStore.cjs');
      const { readLegacyProgress } = require('./electron/services/storage.cjs');
      const profile = process.argv[1];
      const core = createCoreStore({ dbPath: path.join(profile, CORE_DB_FILE), prepareProfileProgress: true });
      try {
        console.log(JSON.stringify(core.readingProgress.importLegacy(readLegacyProgress(profile))));
      } finally {
        core.close();
      }
    `;
    const results = await Promise.all(
      [1, 2].map(() => execute(process.execPath, ['-e', worker, profile]))
    );
    const outcomes = results.map(({ stdout }) => JSON.parse(stdout));
    expect(outcomes.map((item) => item.imported).sort()).toEqual([false, true]);
    expect(outcomes.map((item) => item.count)).toEqual([1, 1]);
  });

  it('resumes a prepared cutover from the verified backup rather than changed legacy files', async () => {
    const backupPath = path.join('migration-backups', 'pre-progress-1234');
    fs.mkdirSync(path.join(profile, 'migration-backups'));
    writeJson('sawa-manga-state-v2.json', { progress });
    await captureMigrationSnapshot(profile, path.join(profile, backupPath), '5.0.2', { internalCapture: true });
    writeJson('progress-sqlite.json', { version: 1, phase: 'prepared', backupPath });
    writeJson('sawa-manga-state-v2.json', { progress: {} });

    const runtime = await openReadingProfile(resolveReadingProfile(profile, []));
    try {
      expect(runtime.repository.read()).toEqual(progress);
      runtime.repository.write(progress, {});
    } finally {
      runtime.close();
    }

    writeJson('sawa-manga-state-v2.json', { progress });
    const reopened = await openReadingProfile(resolveReadingProfile(profile, []));
    try {
      expect(reopened.repository.read()).toEqual({});
    } finally {
      reopened.close();
    }

    fs.rmSync(path.join(profile, CORE_DB_FILE));
    await expect(openReadingProfile(resolveReadingProfile(profile, []))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(fs.existsSync(path.join(profile, CORE_DB_FILE))).toBe(false);
  });
});

describe('canonical personal state', () => {
  const personal = {
    categories: [{ id: 'public-library', path: 'fixture-library' }],
    favorites: { 'fixture-series': true },
    collections: { mine: { name: 'Mes séries', mangaIds: ['fixture-series'] } },
    metadata: { 'fixture-series': { title: 'Une série' } },
    annotations: { 'fixture-series': [{ chapterId: 'chapter', pageIndex: 2, note: 'fixture' }] },
    recents: [{ chapterId: 'chapter', mangaId: 'fixture-series', pageIndex: 2 }],
    ui: { theme: 'light-paper' }
  };

  it('backs up current Core 2 personal data before activating Core 3', async () => {
    writeJson('state.json', { stateVersion: 7, ...personal });
    const selection = resolveReadingProfile(profile, []);
    const v2 = await openReadingProfile(selection);
    v2.repository.write({}, { chapter: { pageIndex: 2, furthestPageIndex: 2 } });
    v2.close();
    writeJson('user-data/organization.json', { favorites: { 'after-core-two': true } });
    const v3 = await openReadingProfile(selection, { migratePersonal: true });
    try {
      expect(v3.repository.read()).toEqual({ chapter: { pageIndex: 2, furthestPageIndex: 2 } });
      expect(v3.personalState.read().favorites).toEqual({ 'after-core-two': true });
      const marker = JSON.parse(fs.readFileSync(path.join(profile, 'progress-sqlite.json'), 'utf8'));
      expect(marker.personalBackup).toMatch(/pre-profile-state-/);
      expect(readLegacyProfileState(path.join(profile, marker.personalBackup)).state.favorites)
        .toEqual({ 'after-core-two': true });
    } finally {
      v3.close();
    }
  });

  it.each(['v1', 'v2', 'split-v7'])('imports %s personal fields with Sources and preserves the snapshot', async (format) => {
    if (format === 'split-v7') {
      const { categories, ui, metadata, recents, ...organization } = personal;
      writeJson('state.json', { stateVersion: 7, categories, ui });
      writeJson('user-data/organization.json', organization);
      writeJson('user-data/metadata.json', { metadata });
      writeJson('user-data/reader.json', { recents });
    } else {
      writeJson(format === 'v1' ? 'sawa-manga-state.json' : 'sawa-manga-state-v2.json', personal);
    }
    writeJson('user-data/sources.json', { pinnedConnectors: ['fixture-source'] });
    const selection = resolveReadingProfile(profile, []);
    const runtime = await openReadingProfile(selection, { migratePersonal: true });
    try {
      expect(runtime.personalState.read()).toEqual(personal);
      expect(runtime.personalState.readSources()).toEqual({ pinnedConnectors: ['fixture-source'] });
      const marker = JSON.parse(fs.readFileSync(path.join(profile, 'progress-sqlite.json'), 'utf8'));
      expect(readLegacyProfileState(path.join(profile, marker.personalBackup))).toMatchObject({ format, state: personal });
      runtime.personalState.write({ ...personal, progress: {} }, {
        ...personal, progress: {}, favorites: {}, ui: { theme: 'dark-night' }
      });
    } finally {
      runtime.close();
    }
    const reopened = await openReadingProfile(selection, { migratePersonal: true });
    try {
      expect(reopened.personalState.read()).toMatchObject({ favorites: {}, ui: { theme: 'dark-night' } });
      expect(readLegacyProfileState(profile).state.favorites).toEqual(personal.favorites);
    } finally {
      reopened.close();
    }
  });

  it('commits progress, profile data and idempotent reading events together', () => {
    const databasePath = path.join(profile, CORE_DB_FILE);
    const core = createCoreStore({ dbPath: databasePath, prepareProfileState: true });
    const progress = core.readingProgress.openProfile('main');
    core.profileState.activate('main', { format: 'fixture', state: {} });
    const repository = core.profileState.openProfile('main', ['favorites'], progress);
    const previous = { progress: {} };
    const updated = { progress: { chapter: { pageIndex: 1, furthestPageIndex: 1 } }, favorites: { series: true } };
    const event = { id: 'one', mangaId: 'series', chapterId: 'chapter', pageIndex: 1, occurredAt: '2026-01-01', activeMs: 2000 };
    try {
      expect(() => repository.write(previous, updated, { ...event, activeMs: -1 })).toThrow(/CHECK constraint/);
      expect(progress.read()).toEqual({});
      expect(repository.read()).toEqual({});
      repository.write(previous, updated, event);
      repository.write(updated, updated, event);
      const guest = core.profileState.create({ name: 'Invité', avatar: '🌙' }, { categories: personal.categories });
      const guestProgress = core.readingProgress.openProfile(guest.id);
      const guestRepository = core.profileState.openProfile(guest.id, ['favorites'], guestProgress);
      repository.writeSources({ pinnedConnectors: ['main-source'], runtime: { port: 11001 } });
      expect(guestRepository.readSources()).toBeNull();
      guestRepository.writeSources({ pinnedConnectors: ['guest-source'], runtime: { port: 11002 } });
      expect(repository.readSources()).toMatchObject({ pinnedConnectors: ['main-source'], runtime: { port: 11001 } });
      expect(repository.read()).not.toHaveProperty('sources');
      guestRepository.write(previous, previous, event);
      expect(guestRepository.read()).toEqual({ categories: personal.categories });
      const reader = new Database(databasePath, { readonly: true });
      try {
        const events = reader.prepare('SELECT profile_id, active_ms FROM reading_events ORDER BY profile_id').all();
        expect(events).toHaveLength(2);
        expect(events.map((row) => row.profile_id)).toEqual([guest.id, 'main'].sort());
      } finally {
        reader.close();
      }
      core.profileState.archive(guest.id, 'main');
      expect(core.profileState.find(guest.id)).toBeNull();
      expect(core.profileState.list().map((entry) => entry.id)).toEqual(['main']);
      expect(() => core.profileState.archive('main', 'main')).toThrow('principal');
    } finally {
      core.close();
    }
  });

  it('keeps elapsed reading time within continuous visible activity and drops incognito events', () => {
    let time = 0;
    const tracker = createReadingEventTracker({ now: () => time, utcNow: () => '2026-01-01' });
    const input = {
      mangaId: 'series', chapterId: 'chapter', pageIndex: 1,
      eventId: '00000000-0000-4000-8000-000000000001'
    };
    tracker.setContext(input);
    const first = tracker.observe(input);
    expect(first.activeMs).toBe(0);
    tracker.committed(first);
    expect(tracker.observe(input)).toBeNull();
    time = 3000;
    expect(tracker.observe({ ...input, eventId: '00000000-0000-4000-8000-000000000002' })).toBeNull();
    const second = tracker.observe({ ...input, pageIndex: 2, eventId: '00000000-0000-4000-8000-000000000002' });
    expect(second.activeMs).toBe(3000);
    tracker.committed(second);
    time = 35001;
    expect(tracker.observe({ ...input, eventId: '00000000-0000-4000-8000-000000000003' }).activeMs).toBe(0);
    tracker.pause();
    expect(tracker.observe({ ...input, eventId: '00000000-0000-4000-8000-000000000004' }).activeMs).toBe(0);
    tracker.setContext({ ...input, incognito: true });
    expect(tracker.observe({ ...input, eventId: '00000000-0000-4000-8000-000000000005' })).toBeNull();
  });
});
