import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  readAllowedPdfBuffer,
  resolveAllowedPdfPath,
  resolveRealPathWithinRoots
} = require('../electron/services/mediaFileAccess.cjs');
const { registerMediaHandlers } = require('../electron/ipc/mediaHandlers.cjs');
const { createMediaPolicy } = require('../electron/services/mediaPolicy.cjs');
const { registerRemoteImage, openRemoteImage } = require('../electron/services/remoteMedia.cjs');
const tempDirs = [];

afterEach(() => {
  tempDirs.splice(0).forEach((directory) => fs.rmSync(directory, { recursive: true, force: true }));
});

describe('registered remote catalog images', () => {
  const imageId = new URL(registerRemoteImage('https://catalog.example/cover.png')).pathname.slice(1);

  it('only fetches registered images and rejects redirects to other origins', async () => {
    const calls = [];
    const fetchImage = async (url) => {
      calls.push(url);
      return Response.redirect('https://other.example/cover.png');
    };
    expect(await openRemoteImage('unknown', fetchImage, 'Sawa')).toHaveProperty('status', 404);
    expect(calls).toEqual([]);
    expect(await openRemoteImage(imageId, fetchImage, 'Sawa')).toHaveProperty('status', 502);
    expect(calls).toEqual(['https://catalog.example/cover.png']);
  });

  it('rejects other content types and large images, and accepts a bounded image', async () => {
    const open = (response) => openRemoteImage(imageId, async () => response, 'Sawa');
    expect(await open(new Response('text', { headers: { 'Content-Type': 'text/plain' } })))
      .toHaveProperty('status', 502);
    expect(await open(new Response('image', { headers: { 'Content-Type': 'image/png', 'Content-Length': '40000000' } })))
      .toHaveProperty('status', 502);
    const accepted = await open(new Response(new Uint8Array([5, 6]), { headers: { 'Content-Type': 'image/png' } }));
    expect(accepted.headers.get('Cache-Control')).toBe('no-store');
    expect(new Uint8Array(await accepted.arrayBuffer())).toEqual(new Uint8Array([5, 6]));
  });
});

describe('bounded local PDF access', () => {
  it('discards an asynchronous archive catalogue if access was revoked before it resolved', async () => {
    const callbacks = new Map();
    let allowed = true;
    let finish;
    registerMediaHandlers({ handle: (name, handler) => callbacks.set(name, handler) }, {
      policy: { resolve: (file) => allowed ? file : null },
      loadState: () => ({}),
      isPdfFile: () => false,
      getChapterPages: () => new Promise((resolve) => { finish = resolve; })
    });

    const pending = callbacks.get('library:getChapterPages')(null, 'chapter.cbz');
    expect(typeof finish).toBe('function');
    allowed = false;
    finish([{ archiveEntryName: 'page.png' }]);
    await expect(pending).resolves.toEqual([]);
  });

  it('refuses a PDF outside every configured media root', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-media-root-'));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-media-outside-'));
    tempDirs.push(root, outside);
    const outsidePdf = path.join(outside, 'private.pdf');
    fs.writeFileSync(outsidePdf, '%PDF-private');

    expect(resolveRealPathWithinRoots(outsidePdf, [root])).toBeNull();
    expect(resolveAllowedPdfPath(outsidePdf, { roots: [root] })).toBeNull();
    await expect(readAllowedPdfBuffer(outsidePdf, { roots: [root] })).resolves.toBeNull();
  });

  it('reads an allowed PDF but rejects it before reading when its size exceeds the bound', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-media-bounded-'));
    tempDirs.push(root);
    const pdfPath = path.join(root, 'chapter.pdf');
    fs.writeFileSync(pdfPath, '%PDF-allowed');

    await expect(readAllowedPdfBuffer(pdfPath, { roots: [root], maxBytes: 64 }))
      .resolves.toMatchObject({ resolvedPath: fs.realpathSync(pdfPath) });
    await expect(readAllowedPdfBuffer(pdfPath, { roots: [root], maxBytes: 4 }))
      .resolves.toBeNull();
    expect(resolveAllowedPdfPath(pdfPath, { roots: [root], maxBytes: 4 })).toBeNull();
  });

  it('protects the locked library across media, chapter and PDF IPC', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-media-vault-'));
    tempDirs.push(root);
    const libraryPath = path.join(root, 'library');
    const managedPath = path.join(root, 'managed-covers');
    const privatePath = path.join(libraryPath, 'coffre');
    fs.mkdirSync(privatePath, { recursive: true });
    fs.mkdirSync(managedPath);
    const privatePdf = path.join(privatePath, 'chapter.pdf');
    const cover = path.join(managedPath, 'private.png');
    const publicFile = path.join(libraryPath, 'public.jpg');
    const profileSecret = path.join(root, 'settings.json');
    for (const file of [privatePdf, cover, publicFile, profileSecret]) fs.writeFileSync(file, 'fixture');
    const library = { allMangas: [{ id: 'manga', path: privatePath, coverFilePath: cover }] };
    let state = { categories: [{ path: libraryPath }], vault: { locked: true, privateMangaIds: ['manga'] } };
    const policy = createMediaPolicy({
      getState: () => state, getLibrary: () => library, getManagedCoverDir: () => managedPath,
      getUserDataPath: () => root, isVaultLocked: (value) => value.vault.locked
    });
    const channels = new Map();
    registerMediaHandlers({ handle: (name, handler) => channels.set(name, handler) }, {
      policy, loadState: () => state, updateState: () => {},
      getChapterPages: () => [{ path: privatePdf }], isPdfFile: (file) => file.endsWith('.pdf'),
      readPdfPageCount: async () => {
        state = { ...state, vault: { ...state.vault, locked: true } };
        return 1;
      },
      recordMeasurement: () => {}, measureSync: (_name, run) => run()
    });

    expect(policy.resolve(publicFile)).toBe(fs.realpathSync(publicFile));
    expect(policy.resolve(profileSecret)).toBeNull();
    expect(policy.resolve(cover)).toBeNull();
    await expect(channels.get('library:getChapterPages')(null, privatePdf)).resolves.toEqual([]);
    await expect(channels.get('library:readPdfData')(null, privatePdf)).resolves.toBeNull();
    state = { ...state, vault: { ...state.vault, locked: false } };
    expect(policy.resolve(cover)).toBe(fs.realpathSync(cover));
    await expect(channels.get('library:readPdfData')(null, privatePdf))
      .resolves.toEqual({ base64: Buffer.from('fixture').toString('base64') });
    await expect(channels.get('library:getChapterPages')(null, privatePdf)).resolves.toEqual([]);
  });
});
