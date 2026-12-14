import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, fixtureLibraryRoot, launchSawa, removeIsolatedProfile } from './electronFixture.js';

const connectorId = 'sawa.mangadex:mangadex';
const title = 'Les étoiles de Sawa';
const seriesId = '7fe8254a-9bea-4b9b-a5a2-60958887ca53';
const chapterId = 'da773318-8332-4e27-a5ca-10889f4ddcbf';
const nextChapterId = 'a0f75b8b-bbc5-454b-8487-0bd64e09e67e';
const input = { connectorId, seriesId, chapterIds: [chapterId], destinationCategoryId: 'category-e2e' };

function ipc(page, method, ...args) {
  return page.evaluate(({ method, args }) => window.mangaAPI[method](...args), { method, args });
}

test('démarre Suwayomi, importe un chapitre de test et vérifie les mises à jour de la série associée', async () => {
  test.skip(!process.env.SAWA_SUWAYOMI_JAR, 'Renseigner le JAR Suwayomi local de qualification.');
  test.setTimeout(150_000);
  const profile = createIsolatedProfile({ interfaceMode: 'classic', mangaCount: 6 });
  let running;
  try {
    const root = fixtureLibraryRoot(profile);
    const png = await fs.readFile(path.join(root, 'Etoile du Matin', 'Chapitre 01', '001.png'));
    running = await launchSawa(profile);
    const { application, page } = running;
    await application.evaluate((_electron, fixture) => {
      const originalFetch = globalThis.fetch;
      const state = { release: false, requestedLanguages: [] };
      globalThis.phase6Sources = state;
      globalThis.fetch = async (target, options) => {
        const url = new URL(target);
        if (url.hostname === 'fixture.invalid') return new Response(Buffer.from(fixture.image, 'base64'), {
          headers: { 'Content-Type': 'image/png' }
        });
        if (url.hostname !== 'api.mangadex.org') return originalFetch(target, options);
        if (url.pathname === `/manga/${fixture.seriesId}`) return Response.json({
          data: { id: fixture.seriesId, attributes: { title: { fr: fixture.title }, originalLanguage: 'ja' }, relationships: [] }
        });
        if (url.pathname === '/chapter') {
          state.requestedLanguages = url.searchParams.getAll('translatedLanguage[]');
          const chapter = (id, number) => ({ id, attributes: { volume: '1', chapter: number, translatedLanguage: 'fr', pages: 1 } });
          const data = [chapter(fixture.chapterId, '1')];
          if (state.release) data.push(chapter(fixture.nextChapterId, '2'));
          return Response.json({ data, total: data.length });
        }
        if (url.pathname === `/at-home/server/${fixture.chapterId}`) return Response.json({
          baseUrl: 'https://fixture.invalid', chapter: { hash: 'test', data: ['fixture.png'] }
        });
        return Response.json({}, { status: 404 });
      };
    }, { image: png.toString('base64'), seriesId, chapterId, nextChapterId, title });
    expect(await ipc(page, 'installPlugin', 'sources-web')).toMatchObject({ ok: true });
    expect(await ipc(page, 'setPluginEnabled', 'sources-web', true)).toMatchObject({ ok: true });
    const started = (await ipc(page, 'getSourceRuntimeStatus')).runtime;
    expect(started).toMatchObject({ state: 'running', healthy: true, port: expect.any(Number) });
    const list = await ipc(page, 'listSourceConnectors');
    expect(list.connectors.find(item => item.id === connectorId)?.capabilities).toMatchObject({
      catalogue: true, search: true, checkUpdates: true, download: true
    });
    const enqueued = await ipc(page, 'enqueueSourceImport', input);
    expect(enqueued).toMatchObject({ ok: true });
    await expect.poll(async () => (await ipc(page, 'listSourceImports')).imports.find(job => job.id === enqueued.job.id)?.status, {
      timeout: 45_000
    }).toBe('done');
    const imported = path.join(root, title);
    const chapter = (await fs.readdir(imported, { withFileTypes: true })).find(entry => entry.isDirectory());
    const images = await fs.readdir(path.join(imported, chapter.name));
    const file = path.join(imported, chapter.name, images.find(name => name.endsWith('.png')));
    expect(await fs.readFile(file)).toEqual(png);

    await application.evaluate(() => { globalThis.phase6Sources.release = true; });
    await ipc(page, 'setConnectedView', true);
    expect(await ipc(page, 'configureSourceUpdates', { languages: ['fr'], connectorIds: [connectorId] })).toMatchObject({ ok: true });
    await expect.poll(async () => (await ipc(page, 'getConnectedLibrary')).data?.works?.some(work => work.title === title), {
      timeout: 20_000
    }).toBe(true);
    const checked = await ipc(page, 'checkAllSourceUpdates');
    expect(checked).toMatchObject({ ok: true });
    const updated = await ipc(page, 'getSourceUpdates');
    expect(updated.data.entries).toMatchObject([{ connectorId, seriesId, newCount: 1 }]);
    expect(updated.data.history[0]).toMatchObject({ checked: 1, succeeded: 1, failed: 0 });
    expect(await application.evaluate(() => globalThis.phase6Sources.requestedLanguages)).toEqual(['fr']);

    const stopped = await ipc(page, 'stopSourceRuntime');
    expect(stopped).toMatchObject({ ok: true, runtime: { state: 'stopped', healthy: false, port: null } });
    await expect.poll(async () => {
      try { await fetch(`http://127.0.0.1:${started.port}/api/graphql`, { signal: AbortSignal.timeout(1000) }); return true; }
      catch { return false; }
    }).toBe(false);
  } finally {
    if (running) {
      await ipc(running.page, 'stopSourceRuntime').catch(() => {});
      await running.application.close();
    }
    await removeIsolatedProfile(profile);
  }
});
