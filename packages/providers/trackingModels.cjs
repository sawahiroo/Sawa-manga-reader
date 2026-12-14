const TRACKING_PROVIDERS = Object.freeze(['anilist', 'myanimelist']);
const TRACKING_STATUSES = Object.freeze(['planned', 'reading', 'completed', 'paused', 'dropped', 'rereading']);
const TRACKING_FIELDS = Object.freeze(['status', 'chapters', 'volumes', 'score']);

function trackingId(value) {
  if (!['string', 'number'].includes(typeof value) || !/^[1-9]\d{0,9}$/.test(String(value)) || Number(value) > 2_147_483_647) {
    throw new Error('Identifiant de suivi invalide.');
  }
  return String(value);
}

function normalizeTrackingPatch(providerId, value) {
  if (!TRACKING_PROVIDERS.includes(providerId) || !value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Mise à jour de suivi invalide.');
  }
  const patch = {};
  for (const field of TRACKING_FIELDS) {
    if (!Object.hasOwn(value, field)) continue;
    const item = value[field];
    if (field === 'status') {
      if (!TRACKING_STATUSES.includes(item)) throw new Error('Statut de lecture invalide.');
    } else if (!Number.isSafeInteger(item) || item < 0 || item > (field === 'score' ? 100 : 2_147_483_647)) {
      throw new Error('Valeur de suivi invalide.');
    }
    if (field === 'score' && providerId === 'myanimelist' && item % 10 !== 0) {
      throw new Error('MyAnimeList accepte une note entière sur 10.');
    }
    patch[field] = item;
  }
  if (!Object.keys(patch).length) throw new Error('Aucun champ de suivi à enregistrer.');
  return patch;
}

function normalizeTrackingEntry(providerId, value) {
  if (value === null) return null;
  const fields = normalizeTrackingPatch(providerId, value);
  if (Object.keys(fields).length !== TRACKING_FIELDS.length) throw new Error('État distant incomplet.');
  return { ...fields, updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null };
}

module.exports = { TRACKING_PROVIDERS, TRACKING_STATUSES, TRACKING_FIELDS, trackingId, normalizeTrackingPatch, normalizeTrackingEntry };
