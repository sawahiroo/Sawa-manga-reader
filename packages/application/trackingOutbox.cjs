const { randomUUID } = require('node:crypto');
const { trackingId, normalizeTrackingEntry, normalizeTrackingPatch } = require('../providers/trackingModels.cjs');

const MAX_ATTEMPTS = 8;
const RETRY_DELAY_MS = 15_000;
const HOUR_MS = 3_600_000;

function localId(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error('Référence locale de suivi invalide.');
  }
  return value;
}

function createTrackingJob({ profileId, providerId, accountId, mangaId, remoteId, baseline, desired }, now = Date.now()) {
  const patch = normalizeTrackingPatch(providerId, desired);
  const snapshot = normalizeTrackingEntry(providerId, baseline);
  if (!snapshot && !patch.status) throw new Error('Choisis un statut pour ajouter cette œuvre à la liste distante.');
  return {
    id: randomUUID(), profileId: localId(profileId), providerId, accountId: trackingId(accountId), mangaId: localId(mangaId), remoteId: trackingId(remoteId),
    baseline: snapshot, desired: patch, status: 'queued', attempts: 0, nextAttemptAt: null, createdAt: now, updatedAt: now,
    error: null, conflict: null, result: null
  };
}

function matches(entry, patch) {
  return Boolean(entry) && Object.entries(patch).every(([field, value]) => entry[field] === value);
}

function planAttempt(job, remote) {
  if (matches(remote, job.desired)) return { done: true };
  const fields = Object.keys(job.desired);
  if (Boolean(remote) !== Boolean(job.baseline)) return { conflicts: fields };
  if (!remote) return { patch: job.desired };
  const conflicts = fields.filter(field => remote[field] !== job.desired[field] && remote[field] !== job.baseline[field]);
  if (conflicts.length) return { conflicts };
  return { patch: Object.fromEntries(fields.filter(field => remote[field] !== job.desired[field]).map(field => [field, job.desired[field]])) };
}

function complete(job, result, now) {
  return { ...job, status: 'done', result, updatedAt: now, nextAttemptAt: null, error: null, conflict: null };
}

function conflict(job, remote, fields, now) {
  return {
    ...job, status: 'conflict', conflict: { remote, fields }, result: null, nextAttemptAt: null, updatedAt: now,
    error: 'Le suivi distant a changé. Choisis l’état à conserver.'
  };
}

function reschedule(job, error, now) {
  // Store bounded messages chosen by the application, never an upstream body, URL or bearer token.
  const retryable = ['rate-limit', 'transient'].includes(error?.code);
  const auth = error?.code === 'auth';
  if (!retryable || job.attempts >= MAX_ATTEMPTS) {
    return { ...job, status: 'blocked', nextAttemptAt: null, updatedAt: now,
      error: auth ? 'Reconnecte le compte de suivi.' : 'La synchronisation du suivi est bloquée.' };
  }
  const delay = Math.min(HOUR_MS, RETRY_DELAY_MS * (2 ** (job.attempts - 1)));
  const providerDue = Number.isFinite(error.retryAt) ? error.retryAt : 0;
  return {
    ...job, status: 'retry', updatedAt: now, nextAttemptAt: Math.max(now + delay, providerDue),
    error: error.code === 'rate-limit' ? 'Limite de requêtes du service atteinte.' : 'Le service de suivi est temporairement inaccessible.'
  };
}

async function runTrackingJob(job, { profileId, accountId, readEntry, updateEntry, now = Date.now } = {}) {
  const currentTime = typeof now === 'function' ? now : () => now;
  const started = currentTime();
  if (!['queued', 'retry'].includes(job.status) || (job.nextAttemptAt !== null && job.nextAttemptAt > started)) return job;
  if (job.profileId !== profileId || job.accountId !== String(accountId)) {
    return { ...job, status: 'blocked', nextAttemptAt: null, updatedAt: started, error: 'Le compte d’origine est requis pour reprendre ce suivi.' };
  }
  const current = { ...job, attempts: job.attempts + 1 };
  try {
    const remote = normalizeTrackingEntry(job.providerId, await readEntry(job.remoteId));
    const plan = planAttempt(job, remote);
    if (plan.done) return complete(current, remote, currentTime());
    if (plan.conflicts) return conflict(current, remote, plan.conflicts, currentTime());
    const confirmed = normalizeTrackingEntry(job.providerId, await updateEntry(job.remoteId, plan.patch));
    if (matches(confirmed, job.desired)) return complete(current, confirmed, currentTime());
    const differences = Object.keys(job.desired).filter(field => confirmed?.[field] !== job.desired[field]);
    return conflict(current, confirmed, differences, currentTime());
  } catch (error) {
    return reschedule(current, error, currentTime());
  }
}

function resolveTrackingConflict(job, choice, now = Date.now()) {
  if (job.status !== 'conflict' || !job.conflict) throw new Error('Conflit de suivi introuvable.');
  const remote = job.conflict.remote;
  if (choice === 'keep-remote') return complete(job, remote, now);
  if (choice !== 'keep-local') throw new Error('Choix de résolution invalide.');
  const desired = remote || job.desired.status ? job.desired : { ...job.desired, status: job.baseline?.status || 'planned' };
  return { ...job, status: 'queued', attempts: 0, baseline: remote, desired, conflict: null, error: null, nextAttemptAt: null, updatedAt: now };
}

module.exports = { createTrackingJob, runTrackingJob, resolveTrackingConflict };
