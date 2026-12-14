const { randomBytes, timingSafeEqual } = require('node:crypto');
const { TRACKING_PROVIDERS, trackingId, normalizeTrackingPatch, normalizeTrackingEntry } = require('./trackingModels.cjs');

const ANILIST_API = 'https://graphql.anilist.co';
const MAL_API = 'https://api.myanimelist.net/v2';
const RESPONSE_LIMIT = 1024 * 1024;
const PAGE_SIZE = 30;
const OAUTH = {
  anilist: { authorize: 'https://anilist.co/api/v2/oauth/authorize', token: 'https://anilist.co/api/v2/oauth/token' },
  myanimelist: { authorize: 'https://myanimelist.net/v1/oauth2/authorize', token: 'https://myanimelist.net/v1/oauth2/token' }
};
const ANILIST_STATUS = { planned: 'PLANNING', reading: 'CURRENT', completed: 'COMPLETED', paused: 'PAUSED', dropped: 'DROPPED', rereading: 'REPEATING' };
const MAL_STATUS = { planned: 'plan_to_read', reading: 'reading', completed: 'completed', paused: 'on_hold', dropped: 'dropped', rereading: 'reading' };
const ANILIST_MEDIA = 'id title { userPreferred romaji } chapters volumes';
const ANILIST_ENTRY = 'status progress progressVolumes score(format: POINT_100) updatedAt';

class TrackingProviderError extends Error {
  constructor(code, message, retryAt = null) {
    super(message);
    this.name = 'TrackingProviderError';
    this.code = code;
    this.retryAt = retryAt;
  }
}

function parseRetryAt(headers, now) {
  const retryAfter = headers.get('retry-after');
  if (retryAfter && /^\d{1,9}$/.test(retryAfter)) return now + Number(retryAfter) * 1000;
  const retryDate = retryAfter && Date.parse(retryAfter);
  if (Number.isFinite(retryDate) && retryDate > now) return retryDate;
  const reset = Number(headers.get('x-ratelimit-reset')) * 1000;
  return Number.isFinite(reset) && reset > now ? reset : null;
}

function httpError(status, headers, now) {
  if (status === 401 || status === 403) return new TrackingProviderError('auth', 'Reconnecte le compte de suivi.');
  if (status === 429) return new TrackingProviderError('rate-limit', 'Limite de requêtes du service de suivi atteinte.', parseRetryAt(headers, now));
  if (status >= 500) return new TrackingProviderError('transient', 'Le service de suivi est temporairement indisponible.', parseRetryAt(headers, now));
  return new TrackingProviderError('request', 'Le service de suivi a refusé la requête.');
}

async function readJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new TrackingProviderError('protocol', 'Réponse de suivi vide.');
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > RESPONSE_LIMIT) {
        await reader.cancel();
        throw new TrackingProviderError('protocol', 'Réponse de suivi trop volumineuse.');
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    if (error instanceof TrackingProviderError) throw error;
    if (error instanceof SyntaxError) throw new TrackingProviderError('protocol', 'Réponse de suivi illisible.');
    throw new TrackingProviderError('transient', 'La lecture de la réponse de suivi a été interrompue.');
  } finally {
    reader.releaseLock();
  }
}

function validatedRedirect(value) {
  const redirect = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(redirect.hostname);
  if (!(redirect.protocol === 'https:' || (redirect.protocol === 'http:' && loopback)) || redirect.username || redirect.password || redirect.hash
    || ['state', 'code', 'error'].some(field => redirect.searchParams.has(field))) {
    throw new Error('Adresse de retour OAuth invalide.');
  }
  return redirect;
}

function normalizeOAuth(providerId, config) {
  const clientId = typeof config?.clientId === 'string' ? config.clientId.trim() : '';
  const clientSecret = typeof config?.clientSecret === 'string' ? config.clientSecret.trim() : '';
  if (!clientId || !/^[\w.-]{1,200}$/.test(clientId) || clientSecret.length > 512 || (providerId === 'anilist' && !clientSecret)) {
    throw new Error('Paramètres d’application OAuth incomplets ou invalides.');
  }
  let redirect;
  try { redirect = validatedRedirect(config.redirectUri); }
  catch { throw new Error('Adresse de retour OAuth invalide.'); }
  return { clientId, clientSecret, redirectUri: redirect.href };
}

function readCode(pending, callbackUrl, now) {
  if (!pending || now >= pending.expiresAt || typeof callbackUrl !== 'string' || callbackUrl.length > 8192) {
    throw new Error('Cette autorisation a expiré ou son adresse est invalide.');
  }
  let callback;
  try { callback = new URL(callbackUrl); }
  catch { throw new Error('Adresse de retour OAuth invalide.'); }
  const states = callback.searchParams.getAll('state');
  const codes = callback.searchParams.getAll('code');
  const expected = Buffer.from(pending.state || '');
  const received = Buffer.from(states[0] || '');
  if (states.length !== 1 || expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new Error('Le retour OAuth ne correspond pas à cette autorisation.');
  }
  if (callback.searchParams.has('error') || codes.length !== 1 || !codes[0] || codes[0].length > 4096 || callback.hash) {
    throw new Error('Le service n’a pas accordé l’autorisation.');
  }
  callback.searchParams.delete('state');
  callback.searchParams.delete('code');
  const redirect = new URL(pending.config.redirectUri);
  callback.searchParams.sort();
  redirect.searchParams.sort();
  if (callback.href !== redirect.href) throw new Error('Adresse de retour OAuth inattendue.');
  return codes[0];
}

function tokenResult(payload, now, previousRefresh = null) {
  if (typeof payload?.access_token !== 'string' || !payload.access_token || payload.access_token.length > 16_384
    || !/^[\x21-\x7e]+$/.test(payload.access_token) || (payload.token_type && String(payload.token_type).toLowerCase() !== 'bearer')) {
    throw new TrackingProviderError('auth', 'Jeton OAuth de suivi invalide.');
  }
  const seconds = Number(payload.expires_in);
  return {
    accessToken: payload.access_token,
    refreshToken: typeof payload.refresh_token === 'string' && payload.refresh_token.length <= 16_384 ? payload.refresh_token : previousRefresh,
    expiresAt: Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 63_072_000 ? now + seconds * 1000 : null
  };
}

function findStatus(mapping, remoteStatus) {
  return Object.keys(mapping).find(status => mapping[status] === remoteStatus);
}

function timestamp(value) {
  const time = typeof value === 'number' ? value * 1000 : Date.parse(value);
  return Number.isFinite(time) && Math.abs(time) <= 8.64e15 ? new Date(time).toISOString() : null;
}

function mediaResult(data, title, chapters, volumes) {
  return {
    id: trackingId(data?.id),
    title: typeof title === 'string' ? title.trim().slice(0, 500) : '',
    chapters: Number.isSafeInteger(chapters) && chapters > 0 ? chapters : null,
    volumes: Number.isSafeInteger(volumes) && volumes > 0 ? volumes : null
  };
}

function aniMedia(data) {
  return mediaResult(data, data?.title?.userPreferred || data?.title?.romaji, data?.chapters, data?.volumes);
}

function malMedia(data) {
  return mediaResult(data, data?.title, data?.num_chapters, data?.num_volumes);
}

function aniEntry(data) {
  if (data === null) return null;
  return normalizeTrackingEntry('anilist', {
    status: findStatus(ANILIST_STATUS, data?.status), chapters: data?.progress ?? 0, volumes: data?.progressVolumes ?? 0,
    score: Math.round(data?.score ?? 0), updatedAt: timestamp(data?.updatedAt)
  });
}

function malEntry(data) {
  if (data == null) return null;
  return normalizeTrackingEntry('myanimelist', {
    status: data.is_rereading ? 'rereading' : findStatus(MAL_STATUS, data.status),
    chapters: data.num_chapters_read ?? 0, volumes: data.num_volumes_read ?? 0,
    score: (data.score ?? 0) * 10, updatedAt: timestamp(data.updated_at)
  });
}

function accountResult(data) {
  return { id: trackingId(data?.id), name: typeof data?.name === 'string' ? data.name.slice(0, 200) : '' };
}

function pagination(options) {
  const page = options?.page ?? 1;
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) throw new Error('Page de liste invalide.');
  return page;
}

function requireRows(rows) {
  if (!Array.isArray(rows)) throw new TrackingProviderError('protocol', 'Liste distante de suivi invalide.');
  return rows;
}

function requireToken(token) {
  if (typeof token !== 'string' || !/^[\x21-\x7e]{1,16384}$/.test(token)) {
    throw new TrackingProviderError('auth', 'Jeton OAuth de suivi invalide.');
  }
  return token;
}

function createTrackingProvider(providerId, { fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  if (!TRACKING_PROVIDERS.includes(providerId)) throw new Error('Plateforme de suivi inconnue.');
  const isAniList = providerId === 'anilist';
  let limitedUntil = 0;

  async function request(url, options = {}, token) {
    if (now() < limitedUntil) throw new TrackingProviderError('rate-limit', 'Limite de requêtes du service de suivi atteinte.', limitedUntil);
    const headers = { Accept: 'application/json', ...options.headers };
    if (token !== undefined) headers.Authorization = `Bearer ${requireToken(token)}`;
    let response;
    try { response = await fetchImpl(url, { ...options, headers, redirect: 'error', signal: AbortSignal.timeout(12_000) }); }
    catch { throw new TrackingProviderError('transient', 'Le service de suivi est inaccessible.'); }
    if (!response.ok) {
      const error = httpError(response.status, response.headers, now());
      if (error.code === 'rate-limit') limitedUntil = error.retryAt || now() + 60_000;
      await response.body?.cancel().catch(() => {});
      throw error;
    }
    if (response.headers.get('x-ratelimit-remaining') === '0') {
      limitedUntil = parseRetryAt(response.headers, now()) || now() + 60_000;
    }
    return readJson(response);
  }

  async function graphql(token, query, variables = {}) {
    const body = await request(ANILIST_API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables })
    }, requireToken(token));
    const errors = body?.errors;
    if ((Array.isArray(errors) ? errors.length : Boolean(errors)) || !body?.data) {
      const status = Array.isArray(errors) && errors.find(error => [401, 403, 429].includes(error?.status))?.status;
      if (status) {
        if (status === 429) limitedUntil = now() + 60_000;
        throw httpError(status, new Headers(), now());
      }
      throw new TrackingProviderError('request', 'AniList a refusé la requête de suivi.');
    }
    return body.data;
  }

  function mal(token, pathname, query = {}, options) {
    const url = new URL(`${MAL_API}${pathname}`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    return request(url.href, options, requireToken(token));
  }

  let aniAuth = null;
  function rememberAniAccount(token, observedId, expectedId) {
    const id = trackingId(observedId);
    aniAuth = { token, id };
    if (expectedId !== undefined && id !== trackingId(expectedId)) throw new TrackingProviderError('auth', 'Le compte AniList a changé.');
  }

  async function checkAniIdentity(token, expectedId) {
    if (aniAuth?.token === token) {
      rememberAniAccount(token, aniAuth.id, expectedId);
      return;
    }
    const data = await graphql(token, 'query { Viewer { id } }');
    rememberAniAccount(token, data.Viewer?.id, expectedId);
  }

  let malAuth = null;
  async function checkMalIdentity(token, expectedId) {
    const id = trackingId(expectedId);
    if (malAuth?.token !== token) {
      const account = accountResult(await mal(token, '/users/@me'));
      malAuth = { token, account };
    }
    if (malAuth.account.id !== id) throw new TrackingProviderError('auth', 'Le compte MyAnimeList a changé.');
  }

  async function exchange(config, fields) {
    const data = { ...fields, client_id: config.clientId, ...(config.clientSecret ? { client_secret: config.clientSecret } : {}) };
    const body = isAniList ? JSON.stringify(data) : new URLSearchParams(data).toString();
    return request(OAUTH[providerId].token, {
      method: 'POST', headers: { 'Content-Type': isAniList ? 'application/json' : 'application/x-www-form-urlencoded' }, body
    });
  }

  return {
    beginOAuth(config) {
      const normalized = normalizeOAuth(providerId, config);
      const state = randomBytes(32).toString('base64url');
      const verifier = isAniList ? null : randomBytes(48).toString('base64url');
      const url = new URL(OAUTH[providerId].authorize);
      url.search = new URLSearchParams({ response_type: 'code', client_id: normalized.clientId, redirect_uri: normalized.redirectUri, state,
        ...(verifier ? { code_challenge: verifier, code_challenge_method: 'plain' } : {}) }).toString();
      return { providerId, authorizationUrl: url.href, state, verifier, expiresAt: now() + 300_000, config: normalized };
    },
    async completeOAuth(pending, callbackUrl) {
      if (pending?.providerId !== providerId) throw new Error('Cette autorisation appartient à un autre service.');
      const code = readCode(pending, callbackUrl, now());
      const result = await exchange(pending.config, { grant_type: 'authorization_code', code, redirect_uri: pending.config.redirectUri,
        ...(pending.verifier ? { code_verifier: pending.verifier } : {}) });
      return tokenResult(result, now());
    },
    async refreshOAuth(config, tokens) {
      if (isAniList || !tokens?.refreshToken) throw new TrackingProviderError('auth', 'Reconnecte le compte de suivi.');
      const normalized = normalizeOAuth(providerId, config);
      const result = await exchange(normalized, { grant_type: 'refresh_token', refresh_token: tokens.refreshToken });
      return tokenResult(result, now(), tokens.refreshToken);
    },
    async getAccount(token) {
      if (isAniList) {
        const account = accountResult((await graphql(token, 'query { Viewer { id name } }')).Viewer);
        rememberAniAccount(token, account.id);
        return account;
      }
      const account = accountResult(await mal(token, '/users/@me'));
      malAuth = { token, account };
      return account;
    },
    async search(token, query) {
      const title = typeof query === 'string' ? query.trim().slice(0, 200) : '';
      if (title.length < 2) throw new Error('Saisis au moins deux caractères.');
      if (isAniList) {
        const data = await graphql(token, `query ($title:String) { Page(perPage:20) { media(type:MANGA,search:$title) { ${ANILIST_MEDIA} } } }`, { title });
        return requireRows(data.Page?.media).map(aniMedia);
      }
      const data = await mal(token, '/manga', { q: title, fields: 'num_chapters,num_volumes', limit: 20 });
      return requireRows(data.data).map(row => malMedia(row.node));
    },
    async list(token, accountId, options) {
      const page = pagination(options);
      if (isAniList) {
        const userId = Number(trackingId(accountId));
        const data = await graphql(token, `query ($userId:Int!,$page:Int!) { Viewer { id } Page(page:$page,perPage:${PAGE_SIZE}) {
          pageInfo { hasNextPage } mediaList(userId:$userId,type:MANGA,sort:UPDATED_TIME_DESC) { ${ANILIST_ENTRY} media { ${ANILIST_MEDIA} } }
        } }`, { userId, page });
        rememberAniAccount(token, data.Viewer?.id, userId);
        return { entries: requireRows(data.Page?.mediaList).map(row => ({ media: aniMedia(row.media), entry: aniEntry(row) })), nextPage: data.Page?.pageInfo?.hasNextPage ? page + 1 : null };
      }
      await checkMalIdentity(token, accountId);
      const data = await mal(token, '/users/@me/mangalist', { fields: 'list_status,num_chapters,num_volumes', sort: 'list_updated_at', limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
      return { entries: requireRows(data.data).map(row => ({ media: malMedia(row.node), entry: malEntry(row.list_status) })), nextPage: data.paging?.next ? page + 1 : null };
    },
    async getEntry(token, accountId, remoteId) {
      const id = trackingId(remoteId);
      if (isAniList) {
        const data = await graphql(token, `query ($id:Int!) { Viewer { id } Media(id:$id,type:MANGA) { id mediaListEntry { ${ANILIST_ENTRY} } } }`, { id: Number(id) });
        rememberAniAccount(token, data.Viewer?.id, accountId);
        if (trackingId(data.Media?.id) !== id) throw new TrackingProviderError('protocol', 'La série distante ne correspond pas à la demande.');
        return aniEntry(data.Media.mediaListEntry);
      }
      await checkMalIdentity(token, accountId);
      const data = await mal(token, `/manga/${id}`, { fields: 'my_list_status' });
      if (trackingId(data?.id) !== id) throw new TrackingProviderError('protocol', 'La série distante ne correspond pas à la demande.');
      return malEntry(data.my_list_status);
    },
    async updateEntry(token, accountId, remoteId, value) {
      trackingId(accountId);
      const id = trackingId(remoteId);
      const patch = normalizeTrackingPatch(providerId, value);
      if (isAniList) {
        await checkAniIdentity(token, accountId);
        const fields = { status: ['status', 'MediaListStatus', value => ANILIST_STATUS[value]], chapters: ['progress', 'Int'],
          volumes: ['progressVolumes', 'Int'], score: ['scoreRaw', 'Int'] };
        const variables = { mediaId: Number(id) };
        const declarations = ['$mediaId:Int!'];
        const args = ['mediaId:$mediaId'];
        for (const [key, item] of Object.entries(patch)) {
          const [name, type, convert] = fields[key];
          declarations.push(`$${name}:${type}!`);
          args.push(`${name}:$${name}`);
          variables[name] = convert ? convert(item) : item;
        }
        const data = await graphql(token, `mutation (${declarations.join(',')}) { SaveMediaListEntry(${args.join(',')}) { mediaId userId ${ANILIST_ENTRY} } }`, variables);
        const row = data.SaveMediaListEntry;
        if (trackingId(row?.userId) !== trackingId(accountId) || trackingId(row?.mediaId) !== id) {
          throw new TrackingProviderError('protocol', 'La confirmation du suivi AniList ne correspond pas à la demande.');
        }
        return aniEntry(row);
      }
      const body = new URLSearchParams();
      if (patch.status) {
        body.set('status', MAL_STATUS[patch.status]);
        body.set('is_rereading', String(patch.status === 'rereading'));
      }
      if (patch.score !== undefined) body.set('score', patch.score / 10);
      if (patch.chapters !== undefined) body.set('num_chapters_read', patch.chapters);
      if (patch.volumes !== undefined) body.set('num_volumes_read', patch.volumes);
      await checkMalIdentity(token, accountId);
      const result = await mal(token, `/manga/${id}/my_list_status`, {}, { method: 'PATCH', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!result?.status) throw new TrackingProviderError('protocol', 'La confirmation du suivi MyAnimeList est incomplète.');
      return malEntry(result);
    }
  };
}

module.exports = { TRACKING_PROVIDERS, TrackingProviderError, createTrackingProvider };
