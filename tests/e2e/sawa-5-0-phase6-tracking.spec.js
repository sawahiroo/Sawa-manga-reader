import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createIsolatedProfile, launchSawa, readFixtureState, removeIsolatedProfile } from './electronFixture.js';

const redirectUri = 'http://127.0.0.1:41841/sawa/oauth';
const fixtureSecret = 'phase6-fixture-client-secret';

async function installTrackingFixture(application) {
  await application.evaluate(({ shell }) => {
    const fixture = {
      openedUrl: '',
      writes: [],
      aniEntry: { status: 'CURRENT', progress: 3, progressVolumes: 1, score: 80, updatedAt: 1700000000 },
      malEntry: { status: 'reading', num_chapters_read: 2, num_volumes_read: 1, score: 8, updated_at: '2024-01-08T12:00:00Z' }
    };
    globalThis.phase6TrackingFixture = fixture;
    shell.openExternal = async url => { fixture.openedUrl = url; };

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (target, options) => {
      const url = new URL(target);
      const json = (body, status) => Response.json(body, { status });
      if (url.href === 'https://anilist.co/api/v2/oauth/token' || url.href === 'https://myanimelist.net/v1/oauth2/token') {
        const isAniList = url.hostname === 'anilist.co';
        const authorization = new URL(fixture.openedUrl);
        const form = isAniList ? JSON.parse(options.body) : Object.fromEntries(new URLSearchParams(options.body));
        if (options.method !== 'POST' || form.grant_type !== 'authorization_code' || form.code !== 'phase6-fixture-code'
          || form.redirect_uri !== authorization.searchParams.get('redirect_uri')
          || form.client_id !== authorization.searchParams.get('client_id')
          || (!isAniList && (authorization.searchParams.get('code_challenge_method') !== 'plain'
            || form.code_verifier !== authorization.searchParams.get('code_challenge')))) {
          return json({ error: 'invalid_grant' }, 400);
        }
        return json({ access_token: isAniList ? 'phase6-ani-token' : 'phase6-mal-token', token_type: 'Bearer', expires_in: 3600 });
      }

      if (url.origin === 'https://graphql.anilist.co') {
        if (options.headers.Authorization !== 'Bearer phase6-ani-token') return json({}, 401);
        const { query, variables } = JSON.parse(options.body);
        const Viewer = { id: 7, name: 'Compte AniList test' };
        const media = { id: 8, title: { userPreferred: 'Étoile du Matin AniList' }, chapters: 30, volumes: 6 };
        if (query.includes('SaveMediaListEntry')) {
          fixture.writes.push({ providerId: 'anilist', variables });
          fixture.aniEntry.progress = variables.progress;
          return json({ data: { SaveMediaListEntry: { ...fixture.aniEntry, userId: 7, mediaId: 8 } } });
        }
        if (query.includes('mediaListEntry')) return json({ data: { Viewer, Media: { id: 8, mediaListEntry: fixture.aniEntry } } });
        if (query.includes('mediaList(')) {
          return json({ data: { Viewer, Page: { mediaList: [{ ...fixture.aniEntry, media }], pageInfo: { hasNextPage: false } } } });
        }
        if (query.includes('media(')) return json({ data: { Page: { media: [media] } } });
        if (query.includes('Viewer')) return json({ data: { Viewer } });
        return json({}, 400);
      }

      if (url.origin === 'https://api.myanimelist.net') {
        if (options.headers.Authorization !== 'Bearer phase6-mal-token') return json({}, 401);
        if (url.pathname === '/v2/users/@me') return json({ id: 11, name: 'Compte MyAnimeList test' });
        if (url.pathname === '/v2/manga') return json({ data: [{ node: { id: 12, title: 'Étoile du Matin MAL', num_chapters: 25, num_volumes: 5 } }] });
        if (url.pathname === '/v2/manga/12') return json({ id: 12, my_list_status: fixture.malEntry });
        if (url.pathname === '/v2/manga/12/my_list_status' && options.method === 'PATCH') {
          const form = Object.fromEntries(new URLSearchParams(options.body));
          fixture.writes.push({ providerId: 'myanimelist', form });
          fixture.malEntry.num_chapters_read = Number(form.num_chapters_read);
          fixture.malEntry.score = Number(form.score);
          return json(fixture.malEntry);
        }
        return json({}, 400);
      }
      if (['anilist.co', 'myanimelist.net'].includes(url.hostname)) return json({}, 400);
      return originalFetch(target, options);
    };
  });
}

function invoke(page, method, input) {
  return page.evaluate(({ method, input }) => window.mangaAPI[method](input), { method, input });
}

async function result(page, method, input) {
  const response = await invoke(page, method, input);
  expect(response, method).toMatchObject({ ok: true });
  return response.data;
}

async function connect(running, providerId, origin) {
  const pending = await result(running.page, 'beginTrackingOAuth', { providerId, clientId: '7654', clientSecret: fixtureSecret, redirectUri });
  expect(pending).toEqual({ pending: true });
  const authorizationUrl = new URL(await running.application.evaluate(() => globalThis.phase6TrackingFixture.openedUrl));
  expect(authorizationUrl.origin).toBe(origin);
  expect(authorizationUrl.searchParams.get('state')).toBeTruthy();
  const callback = new URL(redirectUri);
  callback.searchParams.set('state', authorizationUrl.searchParams.get('state'));
  callback.searchParams.set('code', 'phase6-fixture-code');
  const state = await result(running.page, 'finishTrackingOAuth', { providerId, callbackUrl: callback.href });
  expect(JSON.stringify(state)).not.toMatch(/phase6-(?:ani-token|mal-token|fixture-client-secret)|authorization/);
  return state;
}

test('isolates tracking accounts, links and outbox jobs across profiles sharing the same manga', async () => {
  test.setTimeout(120_000);
  const workspace = createIsolatedProfile({ mangaCount: 6, vaultMangaCount: 0 });
  const seed = readFixtureState(workspace);
  const { mangaId } = Object.values(seed.progress)[0];
  const guestDirectory = path.join(workspace, 'profiles', 'guest');
  let running;

  const open = async profileId => {
    running = await launchSawa(workspace, { SAWA_PACKAGED_EXE: '' }, profileId);
    await installTrackingFixture(running.application);
    await running.page.evaluate(() => window.mangaAPI.setConnectedView(true));
    return running.page;
  };
  const close = async () => {
    await running.application.close();
    running = null;
  };
  const writes = () => running.application.evaluate(() => globalThis.phase6TrackingFixture.writes);
  const sharedPath = page => page.evaluate(async id => {
    const { library } = await window.mangaAPI.bootstrap();
    return library.allMangas.find(work => work.id === id)?.path;
  }, mangaId);

  try {
    fs.mkdirSync(guestDirectory, { recursive: true });
    fs.writeFileSync(path.join(guestDirectory, 'state.json'), JSON.stringify({ stateVersion: 7, categories: seed.categories }));
    let page = await open('main');
    const mangaPath = await sharedPath(page);
    expect(mangaPath).toBeTruthy();
    const mainAccount = { providerId: 'anilist', id: '7', name: 'Compte AniList test' };
    expect((await connect(running, 'anilist', 'https://anilist.co')).accounts).toEqual([mainAccount]);
    expect(await result(page, 'searchTracking', { providerId: 'anilist', query: 'Étoile' }))
      .toEqual([{ id: '8', title: 'Étoile du Matin AniList', chapters: 30, volumes: 6 }]);
    expect(await result(page, 'listTracking', { providerId: 'anilist', page: 1 })).toMatchObject({
      entries: [{ media: { id: '8' }, entry: { status: 'reading', chapters: 3, score: 80 } }], nextPage: null
    });

    const { links: [mainLink] } = await result(page, 'linkTracking', { providerId: 'anilist', mangaId, remoteId: '8' });
    await running.application.evaluate(() => { globalThis.phase6TrackingFixture.aniEntry.progress = 4; });
    const { jobs: [conflict] } = await result(page, 'queueTracking', { linkId: mainLink.id, desired: { chapters: 5 } });
    expect(conflict).toMatchObject({
      status: 'conflict', baseline: { chapters: 3 }, desired: { chapters: 5 },
      conflict: { fields: ['chapters'], remote: { chapters: 4 } }
    });
    expect(await writes()).toEqual([]);
    const resolved = await result(page, 'resolveTrackingConflict', { jobId: conflict.id, choice: 'keep-remote' });
    expect(resolved.jobs[0]).toMatchObject({ id: conflict.id, status: 'done', result: { chapters: 4 } });
    expect(resolved.links[0].baseline.chapters).toBe(4);
    expect(await writes()).toEqual([]);
    await close();

    page = await open('guest');
    expect(await sharedPath(page)).toBe(mangaPath);
    expect(await result(page, 'getConnectedLibrary')).toMatchObject({ accounts: [], links: [], jobs: [], works: expect.arrayContaining([expect.objectContaining({ id: mangaId })]) });
    expect(await invoke(page, 'queueTracking', { linkId: mainLink.id, desired: { chapters: 8 } })).toMatchObject({ ok: false });
    expect(await invoke(page, 'resolveTrackingConflict', { jobId: conflict.id, choice: 'keep-local' })).toMatchObject({ ok: false });
    expect(await writes()).toEqual([]);

    const guestAccount = { providerId: 'myanimelist', id: '11', name: 'Compte MyAnimeList test' };
    expect((await connect(running, 'myanimelist', 'https://myanimelist.net')).accounts).toEqual([guestAccount]);
    expect(await result(page, 'searchTracking', { providerId: 'myanimelist', query: 'Étoile' }))
      .toEqual([{ id: '12', title: 'Étoile du Matin MAL', chapters: 25, volumes: 5 }]);
    const { links: [guestLink] } = await result(page, 'linkTracking', { providerId: 'myanimelist', mangaId, remoteId: '12' });
    const { jobs: [guestJob] } = await result(page, 'queueTracking', { linkId: guestLink.id, desired: { chapters: 5, score: 90 } });
    expect(guestJob).toMatchObject({ status: 'done', result: { status: 'reading', chapters: 5, volumes: 1, score: 90 } });
    await result(page, 'retryTracking');
    expect(await writes()).toEqual([{ providerId: 'myanimelist', form: { num_chapters_read: '5', score: '9' } }]);
    await close();

    page = await open('main');
    const reopened = await result(page, 'getConnectedLibrary');
    expect(reopened.accounts).toEqual([mainAccount]);
    expect(reopened.links).toMatchObject([{ id: mainLink.id, baseline: { chapters: 4 } }]);
    expect(reopened.jobs).toMatchObject([{ id: conflict.id, status: 'done' }]);
    expect(await writes()).toEqual([]);
  } finally {
    await running?.application.close();
    removeIsolatedProfile(workspace);
  }
});
