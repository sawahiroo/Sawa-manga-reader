import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { ZipFile } = require('yazl');
const {
  ARCHIVE_WORKER_LIMITS, catalogArchive, createArchiveQueue
} = require('../electron/services/archiveWorkerClient.cjs');
const { CBZ_CACHE_MAX_BYTES } = require('../electron/services/archive.cjs');
const { getActiveHeavyIoWorkerCount } = require('../electron/services/heavyIoClient.cjs');
const MiB = 1024 * 1024;
const roots = [];

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function controlledQueue(options) {
  const starts = [];
  const running = new Map();
  const queue = createArchiveQueue((id, _payload, workerOptions) => new Promise((resolve) => {
    starts.push(id);
    running.set(id, { resolve, ...workerOptions });
  }), options);
  return { queue, starts, running };
}

function createFixturePaths() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-archives-'));
  roots.push(root);
  const cacheDir = path.join(root, 'cache');
  fs.mkdirSync(cacheDir);
  return { archivePath: path.join(root, 'chapitre 日本語.cbz'), cacheDir, scratchPath: path.join(cacheDir, '.archive-test.tmp') };
}

async function writeZip(archivePath, insert) {
  const zip = new ZipFile();
  const written = pipeline(zip.outputStream, fs.createWriteStream(archivePath));
  insert(zip);
  zip.end();
  await written;
}

function addLargePage(zip, mib) {
  const block = Buffer.alloc(MiB, 42);
  function* blocks() {
    for (let i = 0; i < mib; i++) yield block;
  }
  zip.addReadStream(Readable.from(blocks()), 'page.png', { compress: true, size: mib * MiB });
}

describe('archive worker admission', () => {
  it('reserves capacity for reads and admits queued reads ahead of background work', async () => {
    const { queue, starts, running } = controlledQueue();
    const background = queue.submit('thumbnail', {}, { priority: 'background' });
    const waitingBackground = queue.submit('prefetch', {}, { priority: 'background' });
    expect(starts).toEqual(['thumbnail']);
    const read = queue.submit('visible', {});
    const waitingRead = queue.submit('next-visible', {});
    expect(starts).toEqual(['thumbnail', 'visible']);

    running.get('thumbnail').resolve();
    await background;
    expect(starts).toEqual(['thumbnail', 'visible', 'next-visible']);
    running.get('visible').resolve();
    await read;
    expect(starts).toEqual(['thumbnail', 'visible', 'next-visible', 'prefetch']);
    running.get('next-visible').resolve();
    running.get('prefetch').resolve();
    await Promise.all([waitingRead, waitingBackground]);
  });

  it('bounds both queues, removes cancelled queued work, and rejects new work at shutdown', async () => {
    const { queue, starts, running } = controlledQueue();
    const controller = new AbortController();
    const active = ['first', 'second'].map((id) => queue.submit(id, {}).catch((error) => error));
    const waiting = [0, 1].flatMap((lane) => Array.from({
      length: lane ? ARCHIVE_WORKER_LIMITS.queuedBackground : ARCHIVE_WORKER_LIMITS.queuedRead
    }, (_, i) => queue.submit(`queued-${lane}-${i}`, {}, {
      priority: lane ? 'background' : 'read', signal: lane === 0 && i === 0 ? controller.signal : undefined
    }).catch((error) => error)));
    await expect(queue.submit('overflow-read', {})).rejects.toMatchObject({ code: 'ARCHIVE_BUSY' });
    await expect(queue.submit('overflow-bg', {}, { priority: 'background' })).rejects.toMatchObject({ code: 'ARCHIVE_BUSY' });
    controller.abort();
    await expect(waiting[0]).resolves.toMatchObject({ name: 'AbortError' });
    const replacement = queue.submit('replacement', {}).catch((error) => error);

    const closing = queue.close();
    expect(running.get('first').signal.aborted).toBe(true);
    expect(running.get('second').signal.aborted).toBe(true);
    running.get('first').resolve();
    running.get('second').resolve();
    await closing;
    expect(await Promise.all([...active, ...waiting, replacement])).toEqual(
      Array.from({ length: active.length + waiting.length + 1 }, () => expect.objectContaining({ name: 'AbortError' }))
    );
    expect(starts).toEqual(['first', 'second']);
    await expect(queue.submit('too-late', {})).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('keeps the active slot and its scratch file until the worker has stopped', async () => {
    const { scratchPath } = createFixturePaths();
    fs.writeFileSync(scratchPath, 'in progress');
    const { queue, starts, running } = controlledQueue();
    const controller = new AbortController();
    const active = queue.submit('extract', {}, { priority: 'background', signal: controller.signal, scratchPath });
    const rejected = expect(active).rejects.toMatchObject({ name: 'AbortError' });
    const next = queue.submit('next', {}, { priority: 'background' });
    controller.abort();
    expect(running.get('extract').signal.aborted).toBe(true);
    expect(starts).toEqual(['extract']);
    expect(fs.existsSync(scratchPath)).toBe(true);
    running.get('extract').resolve('late result');
    await rejected;
    expect(fs.existsSync(scratchPath)).toBe(false);
    expect(starts).toEqual(['extract', 'next']);
    running.get('next').resolve();
    await next;
  });

  it('expires requests waiting for capacity', async () => {
    const { queue, starts, running } = controlledQueue({ timeoutMs: 20 });
    const first = queue.submit('started', {}, { priority: 'background' }).catch((error) => error);
    await expect(queue.submit('waiting', {}, { priority: 'background' })).rejects.toMatchObject({ code: 'ARCHIVE_TIMEOUT' });
    expect(running.get('started').signal.aborted).toBe(true);
    expect(starts).toEqual(['started']);
    running.get('started').resolve();
    await expect(first).resolves.toMatchObject({ code: 'ARCHIVE_TIMEOUT' });
  });
});

describe('real archive worker', () => {
  it('catalogues Unicode off thread and publishes only the requested page with bounded cache', async () => {
    const payload = { ...createFixturePaths(), entryName: '日本語/page 2.png' };
    const first = path.join(payload.cacheDir, 'old.png');
    const second = path.join(payload.cacheDir, 'newer.png');
    for (const file of [first, second]) {
      fs.closeSync(fs.openSync(file, 'w'));
      fs.truncateSync(file, 130 * MiB);
    }
    fs.utimesSync(first, new Date(0), new Date(0));
    await writeZip(payload.archivePath, (zip) => {
      zip.addBuffer(Buffer.from('not requested'), '日本語/page 10.png');
      zip.addBuffer(Buffer.from('requested'), payload.entryName);
    });

    const catalogue = await catalogArchive(payload.archivePath);
    expect(catalogue.entries.map(({ fileName }) => fileName)).toEqual([payload.entryName, '日本語/page 10.png']);
    const queue = createArchiveQueue();
    const file = await queue.submit('archive-page', payload, { scratchPath: payload.scratchPath });
    expect(path.dirname(file)).toBe(payload.cacheDir);
    expect(fs.readFileSync(file, 'utf8')).toBe('requested');
    expect(fs.readdirSync(payload.cacheDir).sort()).toEqual([path.basename(file), 'newer.png'].sort());
    expect(fs.statSync(file).size + fs.statSync(second).size).toBeLessThanOrEqual(CBZ_CACHE_MAX_BYTES);
    expect(getActiveHeavyIoWorkerCount()).toBe(0);
  });

  it('rejects a corrupt archive, an oversized catalogue and a page over the inflate limit', async () => {
    const payload = { ...createFixturePaths(), entryName: 'page.png' };
    const queue = createArchiveQueue();
    const extract = () => queue.submit('archive-page', payload, { scratchPath: payload.scratchPath });
    fs.writeFileSync(payload.archivePath, 'invalid ZIP');
    await expect(catalogArchive(payload.archivePath)).resolves.toMatchObject({ entries: [] });
    await expect(extract()).rejects.toThrow();

    const excessiveDirectory = Buffer.alloc(22);
    excessiveDirectory.writeUInt32LE(0x06054b50, 0);
    excessiveDirectory.writeUInt16LE(16_385, 8);
    excessiveDirectory.writeUInt16LE(16_385, 10);
    fs.writeFileSync(payload.archivePath, excessiveDirectory);
    await expect(catalogArchive(payload.archivePath)).rejects.toMatchObject({ code: 'ARCHIVE_LIMIT' });

    await writeZip(payload.archivePath, (zip) => addLargePage(zip, 97));
    expect(fs.statSync(payload.archivePath).size).toBeLessThan(MiB);
    await expect(extract()).rejects.toMatchObject({ code: 'ARCHIVE_LIMIT' });
    expect(fs.readdirSync(payload.cacheDir)).toEqual([]);
    expect(getActiveHeavyIoWorkerCount()).toBe(0);
  });

  it('aborts a real extraction after scratch creation and releases its resources', async () => {
    const payload = { ...createFixturePaths(), entryName: 'page.png' };
    await writeZip(payload.archivePath, (zip) => addLargePage(zip, 92));
    const controller = new AbortController();
    const watcher = fs.watch(payload.cacheDir, (_event, fileName) => {
      if (fileName === path.basename(payload.scratchPath)) controller.abort();
    });
    const queue = createArchiveQueue();
    try {
      const task = queue.submit('archive-page', payload, { signal: controller.signal, scratchPath: payload.scratchPath });
      await expect(task).rejects.toMatchObject({ name: 'AbortError' });
      expect(controller.signal.aborted).toBe(true);
      expect(fs.readdirSync(payload.cacheDir)).toEqual([]);
      expect(getActiveHeavyIoWorkerCount()).toBe(0);
    } finally {
      watcher.close();
      await queue.close();
    }
  });
});
