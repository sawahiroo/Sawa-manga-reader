const MINUTE = 60_000;
const DEFAULT_PREFERENCES = Object.freeze({
  enabled: false,
  intervalMinutes: 60,
  connectorIds: [],
  languages: [],
  notifications: false
});
const HISTORY_LIMIT = 30;
const MAX_TRACKED_ENTRIES = 1_000;
const UNSPECIFIED_LANGUAGES = new Set(['all', 'multi', 'other', 'und', 'unknown']);

function strings(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(value => typeof value === 'string').map(value => value.trim())
    .filter(value => value && value.length <= 256))].slice(0, 100);
}

function normalizeLanguage(language) {
  return typeof language === 'string' ? language.trim().toLowerCase().replaceAll('_', '-') : '';
}

function normalizePreferences(input = {}) {
  const interval = Number(input.intervalMinutes);
  return {
    enabled: input.enabled === true,
    intervalMinutes: Number.isFinite(interval) ? Math.min(7 * 24 * 60, Math.max(15, Math.trunc(interval))) : DEFAULT_PREFERENCES.intervalMinutes,
    connectorIds: strings(input.connectorIds),
    languages: [...new Set(strings(input.languages).map(normalizeLanguage))],
    notifications: input.notifications === true
  };
}

function normalizeState(input = {}) {
  return {
    preferences: normalizePreferences(input.preferences),
    lastCheckAt: stringTime(input.lastCheckAt),
    entries: input.entries && typeof input.entries === 'object' && !Array.isArray(input.entries) ? input.entries : {},
    backoff: input.backoff && typeof input.backoff === 'object' && !Array.isArray(input.backoff) ? input.backoff : {},
    history: Array.isArray(input.history) ? input.history.slice(0, HISTORY_LIMIT) : []
  };
}

function stringTime(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function isLanguageSelected(language, preferred) {
  return preferred.length === 0 || preferred.some(value => value === language || language.startsWith(`${value}-`));
}

function selectCandidates(candidates, preferences) {
  const result = new Map();
  const series = new Set();
  for (const candidate of candidates) {
    if (!candidate || ![candidate.connectorId, candidate.seriesId, candidate.mangaId]
      .every(id => typeof id === 'string' && id.trim() && id.length <= 256)) continue;
    const language = normalizeLanguage(candidate.language);
    if (preferences.connectorIds.length && !preferences.connectorIds.includes(candidate.connectorId)) continue;
    if (language && !UNSPECIFIED_LANGUAGES.has(language) && !isLanguageSelected(language, preferences.languages)) continue;
    const seriesKey = JSON.stringify([candidate.connectorId, candidate.seriesId]);
    if (series.has(seriesKey)) continue;
    series.add(seriesKey);
    const key = JSON.stringify([candidate.connectorId, candidate.seriesId, candidate.mangaId]);
    result.set(key, { ...candidate, language, key });
  }
  return result;
}

function chapterObservation(result, candidate, languages) {
  if (Array.isArray(result?.chapters)) {
    const unimported = new Set();
    for (const chapter of result.chapters) {
      if (!chapter || chapter.imported || chapter.isImported) continue;
      const id = typeof chapter.id === 'number' ? String(chapter.id) : chapter.id;
      if (typeof id !== 'string' || !id || id.length > 256) continue;
      const chapterLanguage = normalizeLanguage(chapter.language);
      const sourceLanguage = UNSPECIFIED_LANGUAGES.has(candidate.language) ? '' : candidate.language;
      if (!isLanguageSelected(chapterLanguage || sourceLanguage, languages)) continue;
      unimported.add(id);
    }
    return { newCount: unimported.size, chapterIds: unimported.size <= 1000 ? [...unimported] : null };
  }
  if (!Number.isSafeInteger(result?.newCount) || result.newCount < 0) throw new Error('Résultat de source invalide.');
  return { newCount: result.newCount, chapterIds: null };
}

function newlyAvailable(entry, previous) {
  if (!entry.chapterIds || !previous?.chapterIds) return Math.max(0, entry.newCount - (previous?.newCount || 0));
  const known = new Set(previous.chapterIds);
  return entry.chapterIds.filter(id => !known.has(id)).length;
}

function classifyFailure(error, previousFailures, time) {
  const status = Number(error?.status ?? error?.statusCode ?? error?.response?.status);
  const retryAfter = error?.retryAfter ?? error?.response?.headers?.get?.('retry-after');
  const retryAsNumber = Number(retryAfter);
  const retryDelay = retryAfter && Number.isFinite(retryAsNumber) ? retryAsNumber * 1000 : Date.parse(retryAfter) - time;
  const failures = Math.min(8, previousFailures + 1);
  const retry = Math.min(7 * 24 * 60 * MINUTE, Math.max(0, Number.isFinite(retryDelay) ? retryDelay : 0));
  const exponential = Math.min(6 * 60, 5 * 2 ** (failures - 1)) * MINUTE;
  if (status === 429) return { failures, errorCode: 'rate-limit', error: 'Limite de la source atteinte.', until: time + Math.max(MINUTE, retry, exponential) };
  if (status === 401 || status === 403) return { failures, errorCode: 'auth', error: 'Accès à la source indisponible.', until: time + Math.max(60 * MINUTE, retry, exponential) };
  const errorCode = status >= 400 && status < 500 ? 'source' : 'network';
  return { failures, errorCode, error: 'La vérification de la source a échoué.', until: time + Math.max(retry, exponential) };
}

function asIso(time) {
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function languageKey(preferences) {
  return [...preferences.languages].sort().join(',');
}

function createSourceUpdates({
  readState, writeState, getCandidates, check, notify = () => {}, now = Date.now,
  timers = { setTimeout, clearTimeout }, batchSize = 12, requestGapMs = 800, manualCooldownMs = MINUTE
}) {
  let running = null;
  let controller = null;
  let timer = null;
  let runningClock = false;
  let nextCheckAt = null;
  let lastRequestAt = -Infinity;
  const read = () => normalizeState(readState() || {});
  const save = update => writeState(update(read()));
  const candidates = preferences => selectCandidates(getCandidates() || [], preferences);
  const sourceKey = connectorId => JSON.stringify(connectorId);

  function getState() {
    const state = read();
    const visible = candidates(state.preferences);
    const scope = languageKey(state.preferences);
    const entries = [...visible].flatMap(([key, candidate]) => {
      const entry = state.entries[key];
      if (!entry || entry.languageKey !== scope) return [];
      const nextAllowed = state.backoff[sourceKey(candidate.connectorId)]?.until;
      return [{
        mangaId: candidate.mangaId,
        connectorId: candidate.connectorId,
        seriesId: candidate.seriesId,
        lastCheckedAt: entry.lastCheckedAt,
        lastAttemptAt: entry.lastAttemptAt,
        newCount: entry.newCount,
        status: entry.status,
        error: entry.error || '',
        errorCode: entry.errorCode || '',
        nextEligibleAt: asIso(nextAllowed)
      }];
    }).sort((a, b) => b.newCount - a.newCount || (b.lastAttemptAt || '').localeCompare(a.lastAttemptAt || ''));
    const history = state.history.flatMap(record => {
      const items = (record?.items || []).filter(item => visible.has(item.key) && item.languageKey === scope);
      if (!items.length) return [];
      const failed = items.filter(item => item.status === 'error').length;
      return [{
        checkedAt: record.checkedAt,
        manual: record.manual,
        checked: items.length,
        succeeded: items.length - failed,
        failed,
        newCount: items.reduce((sum, item) => sum + item.newCount, 0)
      }];
    });
    return {
      preferences: state.preferences, running: Boolean(running), lastCheckAt: history[0]?.checkedAt || null,
      nextCheckAt: asIso(nextCheckAt), entries, history
    };
  }

  function clearSchedule() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    nextCheckAt = null;
  }

  function schedule() {
    clearSchedule();
    if (!runningClock || running) return;
    const state = read();
    if (!state.preferences.enabled) return;
    const interval = state.preferences.intervalMinutes * MINUTE;
    const elapsed = state.lastCheckAt ? now() - Date.parse(state.lastCheckAt) : 0;
    const delay = Math.min(interval, Math.max(0, interval - elapsed));
    nextCheckAt = now() + delay;
    timer = timers.setTimeout(() => {
      timer = null;
      nextCheckAt = null;
      void run().catch(() => {
        if (!runningClock) return;
        // A failed state store should not cause an immediate retry loop.
        clearSchedule();
        nextCheckAt = now() + interval;
        timer = timers.setTimeout(() => { clearSchedule(); schedule(); }, interval);
        timer?.unref?.();
      });
    }, delay);
    timer?.unref?.();
  }

  function sleep(delay, signal) {
    if (delay <= 0 || signal.aborted) return Promise.resolve();
    return new Promise(resolve => {
      const onAbort = () => { timers.clearTimeout(handle); finish(); };
      const finish = () => { signal.removeEventListener('abort', onAbort); resolve(); };
      const handle = timers.setTimeout(finish, delay);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function perform(manual, signal) {
    const initial = read();
    if (!manual && !initial.preferences.enabled) return;
    const queue = [...candidates(initial.preferences).values()].sort((a, b) => (
      (initial.entries[a.key]?.lastAttemptAt || '').localeCompare(initial.entries[b.key]?.lastAttemptAt || '') || a.key.localeCompare(b.key)
    ));
    const items = [];
    for (const queued of queue) {
      if (signal.aborted || items.length >= batchSize) break;
      const current = read();
      const candidate = candidates(current.preferences).get(queued.key);
      if (!candidate || (!manual && !current.preferences.enabled)) continue;
      const source = sourceKey(candidate.connectorId);
      if ((current.backoff[source]?.until || 0) > now()) continue;
      const language = languageKey(current.preferences);
      const existing = current.entries[candidate.key];
      const previous = existing?.languageKey === language ? existing : null;
      if (previous?.lastAttemptAt && now() - Date.parse(previous.lastAttemptAt) < manualCooldownMs) continue;

      await sleep(lastRequestAt + requestGapMs - now(), signal);
      const beforeRequest = read().preferences;
      if (signal.aborted || !candidates(beforeRequest).has(candidate.key) || (!manual && !beforeRequest.enabled)
        || languageKey(beforeRequest) !== language) continue;
      lastRequestAt = now();
      let entry;
      let backoff;
      try {
        const result = await check(candidate, { signal, languages: current.preferences.languages });
        const observation = chapterObservation(result, candidate, current.preferences.languages);
        entry = {
          lastCheckedAt: asIso(now()), lastAttemptAt: asIso(now()),
          ...observation, status: 'ok', languageKey: language
        };
      } catch (error) {
        backoff = classifyFailure(error, Number(current.backoff[source]?.failures) || 0, now());
        entry = {
          lastCheckedAt: previous?.lastCheckedAt || null, lastAttemptAt: asIso(now()),
          newCount: previous?.newCount || 0, chapterIds: previous?.chapterIds || null, status: 'error',
          error: backoff.error, errorCode: backoff.errorCode, languageKey: language
        };
      }

      const latest = read().preferences;
      if (signal.aborted || !candidates(latest).has(candidate.key) || (!manual && !latest.enabled)
        || languageKey(latest) !== language) continue;
      save(state => {
        const nextBackoff = { ...state.backoff };
        if (backoff) nextBackoff[source] = backoff;
        else delete nextBackoff[source];
        const entries = Object.entries({ ...state.entries, [candidate.key]: entry });
        if (entries.length > MAX_TRACKED_ENTRIES) entries.sort((a, b) => (b[1].lastAttemptAt || '').localeCompare(a[1].lastAttemptAt || ''));
        return { ...state, entries: Object.fromEntries(entries.slice(0, MAX_TRACKED_ENTRIES)), backoff: nextBackoff };
      });
      items.push({
        key: candidate.key, status: entry.status, languageKey: language,
        newCount: backoff ? 0 : newlyAvailable(entry, previous)
      });
    }
    if (signal.aborted) return;
    const checkedAt = asIso(now());
    save(state => ({
      ...state, lastCheckAt: items.length || !manual ? checkedAt : state.lastCheckAt,
      history: items.length ? [{ checkedAt, manual, items }, ...state.history].slice(0, HISTORY_LIMIT) : state.history
    }));
    const state = read();
    if (!state.preferences.notifications) return;
    const visible = candidates(state.preferences);
    const currentUpdates = items.filter(item => item.newCount > 0 && visible.has(item.key)
      && item.languageKey === languageKey(state.preferences));
    if (currentUpdates.length) {
      try { await notify({ newCount: currentUpdates.reduce((sum, item) => sum + item.newCount, 0), seriesCount: currentUpdates.length }); }
      catch (_error) { /* Notification availability does not affect a recorded check. */ }
    }
  }

  function run({ manual = false } = {}) {
    if (running) return running;
    clearSchedule();
    controller = new AbortController();
    const signal = controller.signal;
    running = Promise.resolve().then(() => perform(manual, signal)).finally(() => {
      running = null;
      controller = null;
      schedule();
    }).then(getState);
    return running;
  }

  return {
    getState, run,
    configure(patch) {
      save(state => ({ ...state, preferences: normalizePreferences({ ...state.preferences, ...patch }) }));
      schedule();
      return getState();
    },
    start() { runningClock = true; schedule(); },
    stop() { runningClock = false; clearSchedule(); controller?.abort(); }
  };
}

module.exports = { createSourceUpdates, normalizePreferences };
