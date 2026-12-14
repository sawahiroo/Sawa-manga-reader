import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { organizerTransactions } = require('../electron/services/organizerTransaction.cjs');
const { loadExclusiveRename } = require('../electron/services/organizerFilesystem.cjs');
const { remapOrganizerReferences } = require('../electron/services/organizerReferences.cjs');
const { createCoreStore } = require('../electron/services/coreStore.cjs');
const native = process.env.SAWA_TEST_NATIVE_ARCHIVE === '1';
const undoFixture = 'Étoiles 月';
const bytes = Buffer.from('Pages témoins 日本語');
let root;
let source;
let destination;
let input;

async function renameFixture(from, to) {
  if (native) return loadExclusiveRename()(from, to);
  // Only for the unit fixture when the optional binding has not been built.
  await expect(fs.lstat(to)).rejects.toMatchObject({ code: 'ENOENT' });
  await fs.rename(from, to);
}

function manager(remap = async () => {}) {
  return organizerTransactions({ workspace: root, owner: 'main', validateRoots: async () => {}, rename: renameFixture, remap });
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'sawa-org002-'));
  const first = path.join(root, 'Bibliothèque');
  const second = path.join(root, 'Destination');
  source = path.join(first, undoFixture);
  destination = path.join(second, 'Volume 月');
  await fs.mkdir(path.join(source, 'Chapitre 1'), { recursive: true });
  await fs.mkdir(path.join(source, 'Bonus vide'));
  await fs.mkdir(second);
  await fs.writeFile(path.join(source, 'Chapitre 1', '01.png'), bytes);
  const stat = await fs.lstat(source);
  input = {
    roots: { source: first, destination: second }, sourceCategoryId: 'original', destinationCategoryId: 'target',
    references: [
      { kind: 'manga', fromId: 'm-old', toId: 'm-new', fromPath: source, toPath: destination },
      { kind: 'chapter', fromId: 'c-old', toId: 'c-new', fromPath: path.join(source, 'Chapitre 1'), toPath: path.join(destination, 'Chapitre 1') }
    ],
    operations: [{ source, destination, directory: true, crossVolume: true, stamp: [stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeMs, stat.ctimeMs] }]
  };
});

afterEach(async () => fs.rm(root, { recursive: true, force: true, maxRetries: 5 }));

async function expectOriginal() {
  expect(await fs.readFile(path.join(source, 'Chapitre 1', '01.png'))).toEqual(bytes);
  await expect(fs.lstat(destination)).rejects.toMatchObject({ code: 'ENOENT' });
}

async function killAt(id, point, mode = 'execute') {
  const modulePath = require.resolve('../electron/services/organizerTransaction.cjs');
  const script = `
    const fs = require('node:fs/promises');
    const [modulePath, root, id, point, mode, native] = process.argv.slice(1);
    const { organizerTransactions } = require(modulePath);
    const move = native === 'true' ? require(require('node:path').join(require('node:path').dirname(modulePath), 'organizerFilesystem.cjs')).loadExclusiveRename()
      : async (a, b) => { if (await fs.lstat(b).then(() => true, error => { if (error.code !== 'ENOENT') throw error; return false; })) throw new Error('collision'); await fs.rename(a,b); };
    let count = 0;
    const die = () => process.exit(87);
    const manager = organizerTransactions({ workspace: root, owner: 'main', validateRoots: async () => {},
      remap: async () => { if (point === 'commit') die(); }, rename: async (a,b) => { await move(a,b); if (++count === Number(point)) die(); } });
    manager.run(id, mode, { progress: ({phase}) => { if (point === phase) die(); } }).catch(error => { console.error(error); process.exitCode = 1; });
  `;
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', script, modulePath, root, id, String(point), mode, String(native)], { windowsHide: true });
    let error = '';
    child.stderr.on('data', chunk => { error += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, error }));
  });
  expect(result).toEqual({ code: 87, error: '' });
}

describe('journal et intégrité des déplacements', () => {
  it.skipIf(!native)('does not replace an occupied target at the native rename boundary', async () => {
    await fs.mkdir(destination);
    await expect(loadExclusiveRename()(source, destination)).rejects.toThrow();
    expect(await fs.readdir(destination)).toEqual([]);
    expect(await fs.readFile(path.join(source, 'Chapitre 1', '01.png'))).toEqual(bytes);
  });

  it('moves an edition with its empty directories, retains the original, then reverses references and paths', async () => {
    const updates = [];
    const service = manager(async (record, reverse) => { updates.push([record.references, reverse]); });
    const { id } = await service.prepare(input);
    expect(await service.run(id)).toMatchObject({ status: 'completed', retainedOriginals: 1 });
    expect(await fs.readFile(path.join(destination, 'Chapitre 1', '01.png'))).toEqual(bytes);
    expect(await fs.readdir(path.join(destination, 'Bonus vide'))).toEqual([]);
    const holding = path.join(input.roots.source, '.sawa-organisateur', id, 'original-0', 'Chapitre 1', '01.png');
    expect(await fs.readFile(holding)).toEqual(bytes);
    await expect(fs.lstat(source)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await service.run(id, 'undo')).toMatchObject({ status: 'undone' });
    await expectOriginal();
    expect(updates).toEqual([[input.references, false], [input.references, true]]);
  });

  it.each(['verified-copy', 'published'])('cancels after %s and restores the original with no reference update', async (phase) => {
    let cancelled = false;
    const service = manager(async () => { throw new Error('unexpected remap'); });
    const { id } = await service.prepare(input);
    await expect(service.run(id, 'execute', { isCancelled: () => cancelled, progress: (progress) => {
      if (progress.phase === phase) cancelled = true;
    } })).rejects.toMatchObject({ interrupted: true });
    expect(await manager().get(id)).toMatchObject({ status: 'cancelled' });
    await expectOriginal();
  });

  it.each(['verified-copy', 1, 2])('recovers after a real process exit at %s before the reference commit', async (point) => {
    const { id } = await manager().prepare(input);
    await killAt(id, point);
    expect(await manager().run(id, 'recover')).toMatchObject({ status: 'interrupted' });
    await expectOriginal();
  });

  it('finishes the reference commit after a process exit and recovers an interrupted undo', async () => {
    const { id } = await manager().prepare(input);
    await killAt(id, 'commit');
    const updates = [];
    const service = manager(async (_record, reverse) => { updates.push(reverse); });
    expect(await service.run(id, 'recover')).toMatchObject({ status: 'completed' });
    await killAt(id, 1, 'undo');
    expect(await service.run(id, 'recover')).toMatchObject({ status: 'undone' });
    expect(updates).toEqual([false, true]);
    await expectOriginal();
  });

  it('refuses a corrupted copy and preserves a conflicting target created after the simulation', async () => {
    const service = manager();
    const first = await service.prepare(input);
    await expect(service.run(first.id, 'execute', { progress: async ({ phase }) => {
      if (phase === 'verified-copy') await fs.writeFile(path.join(input.roots.destination, '.sawa-organisateur', first.id, 'copy-0', 'Chapitre 1', '01.png'), 'corruption');
    } })).rejects.toThrow('a changé');
    await expectOriginal();
    const second = await service.prepare(input);
    await expect(service.run(second.id, 'execute', { progress: async ({ phase }) => {
      if (phase === 'verified-copy') await fs.mkdir(destination);
    } })).rejects.toThrow('occupée');
    expect(await fs.readdir(destination)).toEqual([]);
    expect(await fs.readFile(path.join(source, 'Chapitre 1', '01.png'))).toEqual(bytes);
  });

  it('preserves both copies if the destination was edited after publication', async () => {
    const service = manager();
    const { id } = await service.prepare(input);
    await service.run(id);
    const edited = path.join(destination, 'Chapitre 1', '01.png');
    await fs.writeFile(edited, 'Édition plus récente');
    await expect(service.run(id, 'undo')).rejects.toThrow('a changé');
    expect(await service.get(id)).toMatchObject({ status: 'completed' });
    expect(await fs.readFile(edited, 'utf8')).toBe('Édition plus récente');
    expect(await fs.readFile(path.join(input.roots.source, '.sawa-organisateur', id, 'original-0', 'Chapitre 1', '01.png'))).toEqual(bytes);
  });

  it('remaps SQLite progress and Sources independently for an inactive profile', () => {
    const core = createCoreStore({ dbPath: path.join(root, 'qa-core.sqlite3'), prepareProfileProgress: true, prepareProfileState: true });
    try {
      const state = { favorites: { 'm-old': true }, collections: { custom: { mangaIds: ['m-old'] } },
        sources: { seriesLinks: [{ localMangaId: 'm-old', localSeriesPath: source }], importHistory: [] } };
      const { id } = core.profileState.create({ name: 'Invité' }, state);
      const progress = core.readingProgress.openProfile(id);
      progress.write({}, { 'c-old': { mangaId: 'm-old', chapterId: 'c-old', pageIndex: 2, furthestPageIndex: 2 } });
      const repo = core.profileState.openProfile(id, [], progress);
      const record = { ...input, categoryIds: ['original', 'target'] };
      const forward = remapOrganizerReferences(record, false);
      core.profileState.remapOtherProfiles('main', core.readingProgress, forward);
      core.profileState.remapOtherProfiles('main', core.readingProgress, forward);
      expect(progress.read()).toEqual({ 'c-new': { mangaId: 'm-new', chapterId: 'c-new', pageIndex: 2, furthestPageIndex: 2 } });
      expect(repo.read().collections.custom.mangaIds).toEqual(['m-new']);
      expect(repo.readSources().seriesLinks[0]).toMatchObject({ localMangaId: 'm-new', localSeriesPath: destination, destinationCategoryId: 'target' });
      core.profileState.remapOtherProfiles('main', core.readingProgress, remapOrganizerReferences(record, true));
      expect(progress.read()['c-old'].pageIndex).toBe(2);
      expect(repo.read().identityAliases).toEqual({ 'm-new': 'm-old' });
    } finally { core.close(); }
  });
});
