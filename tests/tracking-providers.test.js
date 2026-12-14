import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createTrackingProvider } = require('../packages/providers/trackingProviders.cjs');

const config = { clientId: '55', clientSecret: 'fixture-secret', redirectUri: 'http://127.0.0.1:60101/callback?application=sawa' };
const json = (data, options) => Response.json(data, options);
const callback = (url, state) => `${url}&code=callback-code&state=${state}`;

describe('adaptateurs de suivi', () => {
  it('uses the AniList authorization code grant and refuses expired, cross-provider, mismatched and transformed callbacks', async () => {
    let time = 20_000;
    const fetchImpl = vi.fn(async () => json({ token_type: 'Bearer', access_token: 'fixture-token', expires_in: 3600 }));
    const provider = createTrackingProvider('anilist', { fetchImpl, now: () => time });
    const pending = provider.beginOAuth(config);
    const authorization = new URL(pending.authorizationUrl);
    expect(authorization.origin + authorization.pathname).toBe('https://anilist.co/api/v2/oauth/authorize');
    expect(authorization.searchParams.get('state')).toBe(pending.state);
    expect(authorization.searchParams.has('client_secret')).toBe(false);
    expect(authorization.searchParams.has('code_challenge')).toBe(false);
    for (const bad of [callback(config.redirectUri, 'incorrect'), callback(config.redirectUri.replace('/callback', '/other'), pending.state),
      `${callback(config.redirectUri, pending.state)}&code=duplicate`, `${callback(config.redirectUri, pending.state)}#unexpected`]) {
      await expect(provider.completeOAuth(pending, bad)).rejects.toThrow();
    }
    await expect(provider.completeOAuth({ ...pending, providerId: 'myanimelist' }, callback(config.redirectUri, pending.state))).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
    const tokens = await provider.completeOAuth(pending, callback(config.redirectUri, pending.state));
    expect(tokens).toEqual({ accessToken: 'fixture-token', refreshToken: null, expiresAt: time + 3_600_000 });
    expect(fetchImpl.mock.calls[0][0]).toBe('https://anilist.co/api/v2/oauth/token');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ client_id: '55', client_secret: 'fixture-secret',
      grant_type: 'authorization_code', redirect_uri: config.redirectUri, code: 'callback-code' });
    time += 300_000;
    await expect(provider.completeOAuth(pending, callback(config.redirectUri, pending.state))).rejects.toThrow(/expiré/);
    await expect(provider.refreshOAuth(config, tokens)).rejects.toMatchObject({ code: 'auth' });
  });

  it('uses the MAL-supported PKCE mode and reads the rotated refresh token', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'mal-token', refresh_token: 'older-refresh', expires_in: 12 }))
      .mockResolvedValueOnce(json({ access_token: 'rotated-token', refresh_token: 'rotated-refresh', expires_in: 12 }));
    const provider = createTrackingProvider('myanimelist', { fetchImpl, now: () => 1 });
    expect(() => provider.beginOAuth({ ...config, redirectUri: 'http://example.test/callback' })).toThrow(/retour OAuth/);
    const pending = provider.beginOAuth({ ...config, clientSecret: '' });
    const authorization = new URL(pending.authorizationUrl);
    expect(authorization.searchParams.get('code_challenge_method')).toBe('plain');
    expect(authorization.searchParams.get('code_challenge')).toBe(pending.verifier);
    expect(pending.verifier.length).toBeGreaterThanOrEqual(43);
    const initial = await provider.completeOAuth(pending, callback(config.redirectUri, pending.state));
    const received = await provider.refreshOAuth(pending.config, initial);
    expect(received).toEqual({ accessToken: 'rotated-token', refreshToken: 'rotated-refresh', expiresAt: 12_001 });
    expect(Object.fromEntries(new URLSearchParams(fetchImpl.mock.calls[0][1].body))).toEqual({ client_id: '55',
      grant_type: 'authorization_code', redirect_uri: config.redirectUri, code: 'callback-code', code_verifier: pending.verifier });
    expect(Object.fromEntries(new URLSearchParams(fetchImpl.mock.calls[1][1].body))).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'older-refresh' });
  });

  it('normalizes AniList results, enforces the active account and sends only intended mutation fields', async () => {
    const media = { id: 8, title: { userPreferred: 'L’Œuvre' }, chapters: 30, volumes: null };
    const entry = { status: 'CURRENT', progress: 5, progressVolumes: 1, score: 85, updatedAt: 100 };
    const fetchImpl = vi.fn(async (_url, request) => {
      const { query } = JSON.parse(request.body);
      if (query.includes('SaveMediaListEntry')) return json({ data: { SaveMediaListEntry: { ...entry, userId: 7, mediaId: 8, progress: 6 } } });
      if (query.includes('mediaListEntry')) return json({ data: { Viewer: { id: 7 }, Media: { ...media, mediaListEntry: entry } } });
      if (query.includes('mediaList(')) return json({ data: { Viewer: { id: 7 }, Page: { mediaList: [{ ...entry, media }], pageInfo: { hasNextPage: true } } } });
      if (query.includes('Page(')) return json({ data: { Page: { media: [media] } } });
      return json({ data: { Viewer: { id: 7, name: 'Lecteur' } } });
    });
    const provider = createTrackingProvider('anilist', { fetchImpl });
    await expect(provider.getAccount('token')).resolves.toEqual({ id: '7', name: 'Lecteur' });
    await expect(provider.search('token', 'œuvre')).resolves.toEqual([{ id: '8', title: 'L’Œuvre', chapters: 30, volumes: null }]);
    await expect(provider.list('token', '7', { page: 2 })).resolves.toMatchObject({ entries: [{ media: { id: '8' }, entry: { chapters: 5 } }], nextPage: 3 });
    await expect(provider.getEntry('token', '2', '8')).rejects.toMatchObject({ code: 'auth' });
    await expect(provider.getEntry('token', '7', '8')).resolves.toEqual({ status: 'reading', chapters: 5, volumes: 1, score: 85, updatedAt: '1970-01-01T00:01:40.000Z' });
    const reads = fetchImpl.mock.calls.length;
    await expect(provider.updateEntry('token', '2', '8', { chapters: 6 })).rejects.toMatchObject({ code: 'auth' });
    expect(fetchImpl).toHaveBeenCalledTimes(reads);
    await expect(provider.updateEntry('token', '7', '8', { chapters: 6 })).resolves.toMatchObject({ chapters: 6 });
    const { query, variables } = JSON.parse(fetchImpl.mock.calls.at(-1)[1].body);
    expect(query).toContain('SaveMediaListEntry(mediaId:$mediaId,progress:$progress)');
    expect(variables).toEqual({ mediaId: 8, progress: 6 });
  });

  it('uses official MAL manga fields, PATCH, explicit account identity, and rate-limit backoff', async () => {
    let time = 1000;
    const entry = { status: 'reading', is_rereading: false, num_chapters_read: 3, num_volumes_read: 0, score: 8, updated_at: '2026-01-01T00:00:00Z' };
    const fetchImpl = vi.fn(async (url, request) => {
      const target = new URL(url);
      expect(target.origin).toBe('https://api.myanimelist.net');
      expect(request.redirect).toBe('error');
      expect(request.headers.Authorization).toBe('Bearer token');
      if (target.pathname.endsWith('/@me')) return json({ id: 5, name: 'Lectrice' });
      if (target.pathname.endsWith('/my_list_status')) {
        expect(request.method).toBe('PATCH');
        expect(Object.fromEntries(request.body)).toEqual({ score: '9', num_volumes_read: '3' });
        return json({ ...entry, num_volumes_read: 3, score: 9 });
      }
      if (target.pathname.endsWith('/manga')) return json({ detail: 'not logged with secret' }, { status: 429, headers: { 'Retry-After': '90' } });
      return json({ id: 6, my_list_status: entry });
    });
    const provider = createTrackingProvider('myanimelist', { fetchImpl, now: () => time });
    await expect(provider.getEntry('token', '9', '6')).rejects.toMatchObject({ code: 'auth' });
    await expect(provider.getEntry('token', '5', '6')).resolves.toMatchObject({ score: 80, volumes: 0, chapters: 3 });
    await expect(provider.updateEntry('token', '5', '6', { score: 95 })).rejects.toThrow('note entière');
    await expect(provider.updateEntry('token', '5', '6', { score: 90, volumes: 3 })).resolves.toMatchObject({ score: 90, volumes: 3 });
    await expect(provider.search('token', 'œuvre')).rejects.toMatchObject({ code: 'rate-limit', retryAt: 91_000 });
    const calls = fetchImpl.mock.calls.length;
    time = 90_999;
    await expect(provider.getAccount('token')).rejects.toMatchObject({ code: 'rate-limit', retryAt: 91_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(calls);
    await expect(provider.getAccount('')).rejects.toMatchObject({ code: 'auth' });
  });
});
