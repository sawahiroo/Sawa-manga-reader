const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { describeProvider } = require('../../packages/contracts/connectedLibrary.cjs');
const { createConnectorSecrets } = require('./connectorSecrets.cjs');

const REMOTE_KINDS = ['opds', 'kavita', 'komga', 'webdav'];
const TRACKERS = ['anilist', 'myanimelist'];
const FORMATS = new Set(['.cbz', '.zip', '.cb7', '.7z', '.cbr', '.rar', '.pdf', '.epub']);
const AUTH_ORIGINS = { anilist: 'https://anilist.co', myanimelist: 'https://myanimelist.net' };

function safeText(value, limit = 512, trim = true) {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f\u007f]/u.test(value)) throw new Error('Valeur de connexion invalide.');
  return trim ? value.trim() : value;
}

function knownKind(value, allowed) {
  if (!allowed.includes(value)) throw new Error('Fournisseur inconnu.');
  return value;
}

function safeBook(record) {
  const extension = path.extname(record.filename || '').toLowerCase();
  if (!FORMATS.has(extension) || !Buffer.isBuffer(record.bytes) || record.bytes.length === 0) {
    throw new Error('Cette publication ne propose aucun format de lecture pris en charge.');
  }
  const title = path.basename(String(record.filename).replaceAll('\\', '/'), extension)
    .replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').slice(0, 100).trim().replace(/[. ]+$/, '');
  return { extension, filename: `${title || 'publication'}${extension}`, bytes: record.bytes };
}

function createConnectedLibrary({ profileId, repository, safeStorage, platform, getCacheDir, listWorks, openExternal,
  showSaveDialog, readPages, createRemoteLibrary, createTrackingProvider, trackingOutbox, mayOperate, mayReadRemote, resolveWorkId = id => id }) {
  const remotes = new Map();
  const trackers = new Map();
  const pendingOAuth = new Map();
  let readingFile = null;
  let working = false;
  let timer = null;
  let disposed = false;
  let readingGeneration = 0;
  const readState = () => ({ accounts: {}, remotes: {}, links: {}, jobs: [], secrets: {}, ...repository.readConnected() });
  function updateState(mutate) {
    const state = readState();
    mutate(state);
    repository.writeConnected(state);
    return state;
  }
  const secrets = createConnectorSecrets({ safeStorage, platform, readState, updateState });
  const scopeIsCurrent = () => !disposed && mayOperate();
  const mayRead = () => scopeIsCurrent() && mayReadRemote();
  const linkForJob = (state, job) => state.links[`${job.mangaId}:${job.providerId}:${job.accountId}`];
  function tracker(id) {
    if (!trackers.has(id)) trackers.set(id, createTrackingProvider(id));
    return trackers.get(id);
  }
  const allowedWork = id => listWorks().find(manga => manga.id === resolveWorkId(id));
  const requireWork = id => {
    const manga = allowedWork(id);
    if (!manga) throw new Error('Œuvre publique introuvable.');
    return manga;
  };

  async function remote(id) {
    const descriptor = readState().remotes[id];
    if (!descriptor) throw new Error('Bibliothèque distante introuvable.');
    if (!remotes.has(id)) {
      const options = await secrets.get(`remote:${id}`);
      if (!options) throw new Error('Reconnecte cette bibliothèque distante.');
      if (!readState().remotes[id]) throw new Error('Cette connexion a été retirée.');
      remotes.set(id, createRemoteLibrary(options, { allowInsecureLocal: options.allowInsecureLocal }));
    }
    return remotes.get(id);
  }

  async function closeReading() {
    readingGeneration += 1;
    const file = readingFile;
    readingFile = null;
    if (file) await fs.unlink(file.path).catch(() => {});
  }

  async function trackingSession(providerId) {
    knownKind(providerId, TRACKERS);
    const account = readState().accounts[providerId];
    const key = `account:${providerId}`;
    const saved = account && await secrets.get(key);
    if (!saved) throw Object.assign(new Error('Reconnecte ce compte de suivi.'), { code: 'auth', status: 401 });
    const provider = tracker(providerId);
    let tokens = saved.tokens;
    if (tokens.expiresAt && Number(new Date(tokens.expiresAt)) <= Date.now() + 5000 && tokens.refreshToken) {
      tokens = await provider.refreshOAuth(saved.config, tokens);
      const prepared = await secrets.protect({ ...saved, tokens });
      if (readState().accounts[providerId]?.authorization !== account.authorization || !scopeIsCurrent()) throw new Error('Compte de suivi retiré.');
      secrets.store(key, prepared);
    }
    if (readState().accounts[providerId]?.authorization !== account.authorization || !scopeIsCurrent()) throw new Error('Compte de suivi retiré.');
    const isCurrent = () => scopeIsCurrent() && readState().accounts[providerId]?.authorization === account.authorization;
    return { account, provider, accessToken: tokens.accessToken, isCurrent };
  }

  function publicState() {
    const state = readState();
    const works = listWorks();
    const ids = new Set(works.map(work => work.id));
    const project = entries => entries.flatMap(entry => {
      const mangaId = resolveWorkId(entry.mangaId);
      return ids.has(mangaId) && state.accounts[entry.providerId]?.id === entry.accountId ? [{ ...entry, mangaId }] : [];
    });
    return {
      remotes: Object.values(state.remotes),
      accounts: Object.values(state.accounts).map(({ id, name, providerId }) => ({ id, name, providerId })),
      links: project(Object.values(state.links)),
      jobs: project(state.jobs),
      works: works.map(({ id, displayTitle, progressPercent, completedChapterCount, readingState }) => (
        { id, title: displayTitle, progressPercent, completedChapterCount, readingState }
      ))
    };
  }

  function recordJob(next) {
    updateState(state => {
      if (!state.jobs.some(job => job.id === next.id)) return;
      state.jobs = state.jobs.map(current => current.id === next.id ? next : current);
      const link = linkForJob(state, next);
      if (next.status === 'done' && link?.remoteId === next.remoteId) link.baseline = next.result;
    });
  }

  async function processJobs() {
    if (working || !scopeIsCurrent()) return publicState();
    working = true;
    try {
      const state = readState();
      const visible = new Set(listWorks().map(work => work.id));
      const targets = state.jobs.filter(job => ['queued', 'retry'].includes(job.status) && (!job.nextAttemptAt || job.nextAttemptAt <= Date.now())
        && visible.has(resolveWorkId(job.mangaId)) && state.accounts[job.providerId]?.id === job.accountId);
      for (const job of targets.slice(0, 8)) {
        const currentState = readState();
        const account = currentState.accounts[job.providerId];
        if (!scopeIsCurrent() || !allowedWork(job.mangaId) || !account || account.id !== job.accountId) continue;
        if (linkForJob(currentState, job)?.remoteId !== job.remoteId) {
          recordJob({ ...job, status: 'blocked', nextAttemptAt: null, updatedAt: Date.now(), error: 'L’association de suivi a changé.' });
          continue;
        }
        const readEntry = async () => {
          const current = await trackingSession(job.providerId);
          return current.provider.getEntry(current.accessToken, account.id, job.remoteId);
        };
        const updateEntry = async (_remoteId, patch) => {
          const current = await trackingSession(job.providerId);
          const latest = readState();
          if (!allowedWork(job.mangaId) || !current.isCurrent() || latest.accounts[job.providerId]?.authorization !== account.authorization
            || linkForJob(latest, job)?.remoteId !== job.remoteId) {
            throw Object.assign(new Error('La portée de cette mise à jour a changé.'), { status: 403 });
          }
          return current.provider.updateEntry(current.accessToken, account.id, job.remoteId, patch);
        };
        const next = await trackingOutbox.runTrackingJob(job, { profileId, accountId: account.id, readEntry, updateEntry, now: Date.now });
        if (!scopeIsCurrent()) break;
        recordJob(next);
      }
    } finally { working = false; }
    return publicState();
  }

  return {
    status: async () => ({ ...publicState(), protectedStorage: await secrets.available(),
      providers: [describeProvider('suwayomi', ['catalogue', 'search', 'read', 'download', 'checkUpdates'], 'local'),
        ...REMOTE_KINDS.map(kind => describeProvider(kind, ['catalogue', 'search', 'read', 'download'], 'configured')),
        ...TRACKERS.map(kind => describeProvider(kind, ['search', 'tracking'], 'oauth'))] }),
    start() { if (!timer) { timer = setInterval(() => { void processJobs().catch(() => {}); }, 60_000); timer.unref?.(); } },
    async stop() { disposed = true; clearInterval(timer); timer = null; pendingOAuth.clear(); remotes.clear(); secrets.clearMemory(); await closeReading(); },
    closeReading,
    canReadFile: file => mayRead() && readingFile?.path === file,
    async saveRemote(input) {
      const kind = knownKind(input.kind, REMOTE_KINDS);
      const url = safeText(input.url, 3000);
      const label = safeText(input.label, 100) || kind;
      const user = safeText(input.username ?? '');
      const password = safeText(input.password ?? '', 2048, false);
      const bearer = safeText(input.bearer ?? '', 2048);
      const apiKey = safeText(input.apiKey ?? '', 2048);
      const options = { kind, url, credentials: { username: user, password, bearer, apiKey },
        allowInsecureLocal: input.allowInsecureLocal === true };
      const adapter = createRemoteLibrary(options, { allowInsecureLocal: options.allowInsecureLocal });
      const prepared = await secrets.protect(options);
      if (!scopeIsCurrent()) throw new Error('Le profil a changé.');
      const id = randomUUID();
      secrets.store(`remote:${id}`, prepared, state => { state.remotes[id] = { id, label, kind, capabilities: adapter.capabilities }; });
      remotes.set(id, adapter);
      return publicState();
    },
    async removeRemote(id) {
      if (!readState().remotes[id]) return publicState();
      secrets.forget(`remote:${id}`, state => { delete state.remotes[id]; });
      remotes.delete(id);
      await closeReading();
      return publicState();
    },
    async browseRemote({ id, collectionId, cursor, query }) {
      const adapter = await remote(id);
      return query ? adapter.search(safeText(query, 200)) : adapter.list({ collectionId, cursor });
    },
    async readRemote({ id, itemId }) {
      await closeReading();
      const generation = readingGeneration;
      const adapter = await remote(id);
      const acquired = await adapter.read(itemId);
      const book = safeBook(acquired);
      if (!mayRead() || readingGeneration !== generation || !readState().remotes[id]) throw new Error('La consultation a été interrompue.');
      const root = path.join(await fs.realpath(getCacheDir()), 'connected');
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      if (await fs.realpath(root) !== root) throw new Error('Dossier de lecture indisponible.');
      const file = path.join(root, `${randomUUID()}${book.extension}`);
      let success = false;
      const handle = await fs.open(file, 'wx', 0o600);
      try {
        try { await handle.writeFile(book.bytes); }
        finally { await handle.close(); }
        const pages = await readPages(file);
        if (!pages.length || !mayRead() || readingGeneration !== generation || !readState().remotes[id]) {
          throw new Error('Publication vide ou consultation interrompue.');
        }
        readingFile = { path: file };
        success = true;
        return { pages, title: book.filename, offline: acquired.stale === true };
      } finally { if (!success) await fs.unlink(file).catch(() => {}); }
    },
    async readStreamPage({ id, itemId, index }) {
      const generation = readingGeneration;
      const adapter = await remote(id);
      const page = await adapter.readPage(itemId, index);
      const mime = String(page.contentType).split(';')[0].toLowerCase();
      if (!mayRead() || readingGeneration !== generation || !readState().remotes[id] || !/^image\/(?:jpeg|png|gif|webp|avif|bmp)$/.test(mime)) {
        throw new Error('Page distante indisponible.');
      }
      return { src: `data:${mime};base64,${page.bytes.toString('base64')}`, offline: page.stale === true };
    },
    async downloadRemote({ id, itemId }) {
      const generation = readingGeneration;
      const canSave = () => mayRead() && generation === readingGeneration && readState().remotes[id];
      const adapter = await remote(id);
      const book = safeBook(await adapter.acquire(itemId));
      if (!canSave()) throw new Error('La connexion a changé.');
      const choice = await showSaveDialog(book.filename);
      if (choice.canceled || !choice.filePath) return { canceled: true };
      if (!canSave()) throw new Error('La connexion a changé.');
      const temporary = path.join(path.dirname(choice.filePath), `.sawa-download-${randomUUID()}`);
      const handle = await fs.open(temporary, 'wx', 0o600);
      try {
        try { await handle.writeFile(book.bytes); }
        finally { await handle.close(); }
        if (!canSave()) throw new Error('La connexion a changé.');
        await fs.copyFile(temporary, choice.filePath, constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code === 'EEXIST') throw new Error('Ce fichier existe déjà. Choisis un nouveau nom.');
        throw error;
      } finally { await fs.unlink(temporary).catch(() => {}); }
      return { filename: path.basename(choice.filePath) };
    },
    async beginTracking(input) {
      const providerId = knownKind(input.providerId, TRACKERS);
      const provider = tracker(providerId);
      const pending = provider.beginOAuth({ clientId: safeText(input.clientId), clientSecret: safeText(input.clientSecret ?? ''), redirectUri: safeText(input.redirectUri, 2048) });
      if (new URL(pending.authorizationUrl).origin !== AUTH_ORIGINS[providerId]) throw new Error('Serveur OAuth inattendu.');
      const attempt = { pending, completing: false };
      pendingOAuth.set(providerId, attempt);
      try {
        await openExternal(pending.authorizationUrl);
      } catch (error) {
        if (pendingOAuth.get(providerId) === attempt) pendingOAuth.delete(providerId);
        throw error;
      }
      return { pending: true };
    },
    async finishTracking({ providerId, callbackUrl }) {
      const attempt = pendingOAuth.get(knownKind(providerId, TRACKERS));
      if (!attempt) throw new Error('Démarre la connexion depuis Sawa.');
      if (attempt.completing) throw new Error('La connexion est déjà en cours de validation.');
      attempt.completing = true;
      const { pending } = attempt;
      const ensureCurrent = () => {
        if (pendingOAuth.get(providerId) !== attempt || !mayRead()) throw new Error('La connexion de suivi a changé.');
      };
      try {
        ensureCurrent();
        const provider = tracker(providerId);
        const tokens = await provider.completeOAuth(pending, safeText(callbackUrl, 12000));
        ensureCurrent();
        const account = await provider.getAccount(tokens.accessToken);
        ensureCurrent();
        const prepared = await secrets.protect({ config: pending.config, tokens });
        ensureCurrent();
        secrets.store(`account:${providerId}`, prepared, state => {
          state.accounts[providerId] = { id: account.id, name: account.name, providerId, authorization: randomUUID() };
        });
        return publicState();
      } finally {
        if (pendingOAuth.get(providerId) === attempt) pendingOAuth.delete(providerId);
      }
    },
    disconnectTracking(providerId) {
      knownKind(providerId, TRACKERS);
      pendingOAuth.delete(providerId);
      secrets.forget(`account:${providerId}`, state => { delete state.accounts[providerId]; });
      return publicState();
    },
    async searchTracking({ providerId, query }) {
      const { provider, accessToken } = await trackingSession(providerId);
      return provider.search(accessToken, safeText(query, 200));
    },
    async listTracking({ providerId, page }) {
      const { provider, accessToken, account } = await trackingSession(providerId);
      return provider.list(accessToken, account.id, { page });
    },
    async linkTracking({ providerId, mangaId, remoteId }) {
      requireWork(mangaId);
      const { provider, accessToken, account, isCurrent } = await trackingSession(providerId);
      const ref = safeText(remoteId, 100);
      const baseline = await provider.getEntry(accessToken, account.id, ref);
      if (!isCurrent()) throw new Error('Le compte a changé.');
      requireWork(mangaId);
      updateState(state => {
        const existing = Object.values(state.links).find(link => link.providerId === providerId
          && link.accountId === account.id && resolveWorkId(link.mangaId) === resolveWorkId(mangaId));
        const storedId = existing?.mangaId || mangaId;
        const key = existing?.id || `${storedId}:${providerId}:${account.id}`;
        state.links[key] = { id: key, mangaId: storedId, providerId, remoteId: ref, accountId: account.id, baseline };
      });
      return publicState();
    },
    async queueTracking({ linkId, desired }) {
      const link = readState().links[linkId];
      if (!link || readState().accounts[link.providerId]?.id !== link.accountId) throw new Error('Association de suivi introuvable.');
      requireWork(link.mangaId);
      const job = trackingOutbox.createTrackingJob({ ...link, profileId, desired });
      updateState(state => {
        if (state.jobs.length >= 500) {
          const completed = state.jobs.findIndex(entry => entry.status === 'done');
          if (completed < 0) throw new Error('La file de suivi est pleine.');
          state.jobs.splice(completed, 1);
        }
        state.jobs.push(job);
      });
      return processJobs();
    },
    async resolveTracking({ jobId, choice }) {
      const state = readState();
      const job = state.jobs.find(entry => entry.id === jobId);
      if (!job || !allowedWork(job.mangaId) || state.accounts[job.providerId]?.id !== job.accountId
        || linkForJob(state, job)?.remoteId !== job.remoteId) throw new Error('Conflit de suivi introuvable.');
      const next = trackingOutbox.resolveTrackingConflict(job, choice);
      recordJob(next);
      return processJobs();
    },
    processJobs
  };
}

module.exports = { createConnectedLibrary };
