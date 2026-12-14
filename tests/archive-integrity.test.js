import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { ZipFile } = require('yazl');
const { inspectArchive } = require('../electron/services/archiveWorkerClient.cjs');
const { hashFileStreaming } = require('../electron/services/identityWorker.cjs');

it('distinguishes container bytes from archive integrity without writing the source', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-integrity-'));
  try {
    const file = path.join(root, 'chapitre.zip');
    const zip = new ZipFile();
    const writing = pipeline(zip.outputStream, fs.createWriteStream(file));
    const value = Buffer.from('original fixture data');
    zip.addBuffer(value, 'page.png', { compress: false });
    zip.end();
    await writing;
    const original = await hashFileStreaming(file);
    await expect(inspectArchive(file)).resolves.toEqual({ checkedEntries: 1 });
    expect(await hashFileStreaming(file)).toBe(original);
    const bytes = fs.readFileSync(file);
    const offset = bytes.indexOf(value);
    expect(offset).toBeGreaterThan(0);
    bytes[offset] = 0x71;
    fs.writeFileSync(file, bytes);
    const damaged = await hashFileStreaming(file);
    expect(damaged).not.toBe(original);
    await expect(inspectArchive(file)).rejects.toMatchObject({ code: 'ARCHIVE_CORRUPT' });
    expect(await hashFileStreaming(file)).toBe(damaged);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it.skipIf(process.env.SAWA_TEST_NATIVE_ARCHIVE !== '1')('checks solid RAR and 7z and reports native limits', async () => {
  const fixtures = new URL('./fixtures/archive-formats/', import.meta.url);
  const { fileURLToPath } = await import('node:url');
  for (const suffix of ['rar', '7z']) {
    await expect(inspectArchive(fileURLToPath(new URL(`comic-solid.${suffix}`, fixtures))))
      .resolves.toEqual({ checkedEntries: 3 });
    await expect(inspectArchive(fileURLToPath(new URL(`page-limit.${suffix}`, fixtures))))
      .rejects.toMatchObject({ code: 'ARCHIVE_LIMIT' });
  }
});
