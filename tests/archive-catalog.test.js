import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createArchiveEngine } = require('../electron/services/archiveEngine.cjs');

const {
  listCbzImageEntriesSync,
  loadComicInfoForSource,
  loadComicInfoForSourceSync
} = require('../electron/services/archive.cjs');

const tempDirs = [];

function dosDateTime() {
  return { time: 0, date: 0 };
}

function makeStoredZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { time, date } = dosDateTime();

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, 'utf8');
    const dataBuffer = Buffer.from(entry.data, 'utf8');
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(dataBuffer.length, 18);
    localHeader.writeUInt32LE(dataBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuffer, dataBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(0, 16);
    centralHeader.writeUInt32LE(dataBuffer.length, 20);
    centralHeader.writeUInt32LE(dataBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + dataBuffer.length;
  }

  const centralOffset = offset;
  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function writeCbzFixture(comicInfo = '<ComicInfo><Series>Fast Manga</Series><Title>Chapter 1</Title></ComicInfo>') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-cbz-'));
  tempDirs.push(root);
  const cbzPath = path.join(root, 'Chapter 01.cbz');
  fs.writeFileSync(cbzPath, makeStoredZip([
    { name: '002.png', data: 'two' },
    { name: 'ComicInfo.xml', data: comicInfo },
    { name: '001.jpg', data: 'one' }
  ]));
  return cbzPath;
}

afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('CBZ archive catalog', () => {
  it('keeps the existing catalog when the native addon is missing or incompatible', async () => {
    const fixture = writeCbzFixture();
    const disabled = createArchiveEngine({ useNative: false, loadBinding: () => { throw new Error('unexpected load'); } });
    const baseline = await disabled.catalogCbz(fixture);
    expect(baseline).toEqual({
      version: 1,
      backend: 'node',
      entries: [
        { fileName: '001.jpg', compressedSize: 3, uncompressedSize: 3 },
        { fileName: '002.png', compressedSize: 3, uncompressedSize: 3 }
      ]
    });
    const missing = createArchiveEngine({ useNative: true, loadBinding: () => { throw new Error('missing'); } });
    const incompatible = createArchiveEngine({
      useNative: true, loadBinding: () => ({ apiVersion: () => 99, catalog: () => [] })
    });
    await expect(missing.catalogCbz(fixture)).resolves.toEqual({ ...baseline, nativeError: 'NATIVE_UNAVAILABLE' });
    await expect(incompatible.catalogCbz(fixture)).resolves.toEqual({ ...baseline, nativeError: 'NATIVE_INCOMPATIBLE' });
  });

  it.skipIf(process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1')('runs the compiled binding on Unicode and corrupt fixtures', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-native-node-'));
    tempDirs.push(root);
    const fixture = path.join(root, 'Chapitre 日本語.cbz');
    fs.writeFileSync(fixture, makeStoredZip([
      { name: '日本語/10.png', data: 'ten' },
      { name: '日本語/2.jpg', data: 'two' },
      { name: 'ComicInfo.xml', data: '<ComicInfo />' }
    ]));
    const nodeEngine = createArchiveEngine({ useNative: false });
    const nativeEngine = createArchiveEngine({ useNative: true });
    const baseline = await nodeEngine.catalogCbz(fixture);
    await expect(nativeEngine.catalogCbz(fixture)).resolves.toEqual({ ...baseline, backend: 'native' });
    expect(baseline.entries.map((entry) => entry.fileName)).toEqual(['日本語/2.jpg', '日本語/10.png']);
    const invalid = path.join(root, 'truncated.cbz');
    fs.writeFileSync(invalid, fs.readFileSync(fixture).subarray(0, 50));
    await expect(nativeEngine.catalogCbz(invalid)).resolves.toMatchObject({
      version: 1, backend: 'node', nativeError: 'ARCHIVE_CORRUPT', entries: []
    });
  });

  it('lists images and reads ComicInfo without reading the full archive buffer', () => {
    const cbzPath = writeCbzFixture();
    const originalReadFileSync = fs.readFileSync;
    fs.readFileSync = function patchedReadFileSync(target, ...args) {
      if (path.resolve(String(target)) === path.resolve(cbzPath)) {
        throw new Error('full archive read is not allowed');
      }
      return originalReadFileSync.call(this, target, ...args);
    };

    try {
      expect(listCbzImageEntriesSync(cbzPath)).toEqual(['001.jpg', '002.png']);
      expect(loadComicInfoForSourceSync(cbzPath)).toMatchObject({
        series: 'Fast Manga',
        title: 'Chapter 1'
      });
    } finally {
      fs.readFileSync = originalReadFileSync;
    }
  });

  it('skips oversized ComicInfo files without discarding the chapter images', async () => {
    const comicInfo = `<ComicInfo><Title>${'A'.repeat(4 * 1024 * 1024)}</Title></ComicInfo>`;
    const cbzPath = writeCbzFixture(comicInfo);
    const sourcePath = path.join(path.dirname(cbzPath), 'Chapter 02');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'ComicInfo.xml'), comicInfo);

    expect(listCbzImageEntriesSync(cbzPath)).toEqual(['001.jpg', '002.png']);
    expect(loadComicInfoForSourceSync(cbzPath)).toBeNull();
    expect(loadComicInfoForSourceSync(sourcePath)).toBeNull();
    await expect(loadComicInfoForSource(cbzPath)).resolves.toBeNull();
  });
});
