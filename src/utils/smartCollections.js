export const DEFAULT_NEARLY_FINISHED_PERCENT = 80;
export const DEFAULT_INACTIVE_DAYS = 60;
const DAY_MS = 86_400_000;

const LEGACY_TYPES = {
  'smart-continue': 'continue',
  'smart-in-progress': 'started',
  'in-progress': 'continue'
};

const LEGACY_RULES = {
  continue: ['status', 'continue', 'recent-read'],
  unread: ['status', 'unread'],
  started: ['status', 'in-progress'],
  completed: ['status', 'completed'],
  favorites: ['favorite', true],
  'recent-added': ['recent-added', 30, 'recent-added'],
  'recent-read': ['recent-read', 14, 'recent-read'],
  'new-chapters': ['new-chapters', true],
  'no-cover': ['missing-cover', true],
  'no-metadata': ['missing-metadata', true],
  'nearly-finished': ['nearly-finished', DEFAULT_NEARLY_FINISHED_PERCENT, 'progress-desc'],
  inactive: ['inactive-days', DEFAULT_INACTIVE_DAYS, 'recent-read'],
  'to-complete': ['completeness', 'gaps']
};

export function getSmartCollectionRules(collection = {}) {
  const rules = collection.rules || {};
  if (Array.isArray(rules.conditions)) return rules;
  const type = rules.type || collection.id || '';
  const alias = Object.hasOwn(LEGACY_TYPES, type) ? LEGACY_TYPES[type] : String(type).replace(/^smart-/, '');
  const legacy = LEGACY_RULES[alias];
  if (!Array.isArray(legacy)) return { conditions: [] };
  const [key, value, sort = 'title-asc'] = legacy;
  const isRecent = key === 'recent-added' || key === 'recent-read';
  return { matchMode: 'all', sort, conditions: [{ key, value: isRecent ? rules.days ?? value : value }] };
}

function isRead(manga) {
  return manga.isRead || manga.readingState === 'read';
}

export function canResumeManga(manga) {
  return !isRead(manga) && (['to-resume', 'in-progress'].includes(manga.readingState) || Number(manga.progressPercent) > 0);
}

export function selectResumeChapter(manga) {
  const chapters = manga.chapters || [];
  const reference = manga.lastProgress?.chapterId;
  const last = reference && (chapters.find(chapter => chapter.id === reference)
    || chapters.find(chapter => chapter.locationId === reference || chapter.legacyId === reference));
  const remaining = chapter => !chapter.isRead && chapter.readingState !== 'read';
  if (last && remaining(last)) return last;
  return (last && chapters.slice(chapters.indexOf(last) + 1).find(remaining))
    || chapters.find(remaining) || last || chapters[0] || null;
}

export function localCompleteness(manga) {
  if (manga.chapterNumbering?.gaps?.length > 0) return 'gaps';
  if (!Array.isArray(manga.chapterNumbering?.gaps)) return 'unknown';
  const scopes = new Map();
  for (const chapter of manga.chapters || []) {
    const numbering = chapter.numbering;
    if (!numbering || numbering.ambiguous || numbering.kind === 'unknown') return 'unknown';
    if (numbering.kind !== 'chapter') continue;
    if (numbering.number == null) return 'unknown';
    const key = JSON.stringify([numbering.volume, numbering.language]);
    if (!scopes.has(key)) scopes.set(key, new Set());
    if (/^\d+$/.test(numbering.number)) scopes.get(key).add(numbering.number);
  }
  return scopes.size > 0 && [...scopes.values()].every(numbers => numbers.size >= 2) ? 'continuous' : 'unknown';
}

function dayAge(date, now) {
  const parsed = date ? Date.parse(date) : NaN;
  return Number.isFinite(parsed) && parsed <= now ? (now - parsed) / DAY_MS : null;
}

function matchesSmartQuery(manga, value) {
  const needle = String(value || '').trim().toLowerCase();
  if (!needle) return true;
  const fields = [manga.displayTitle, manga.name, manga.author, manga.description,
    ...(Array.isArray(manga.aliases) ? manga.aliases : []),
    ...(Array.isArray(manga.tags) ? manga.tags.map(tag => tag.name) : [])];
  return fields.filter(Boolean).join(' ').toLowerCase().includes(needle);
}

function matchesSmartCondition(manga, { key, value }, now) {
  switch (key) {
    case 'status':
      if (value === 'continue') return canResumeManga(manga);
      if (value === 'unread') return !isRead(manga) && !Number(manga.progressPercent);
      if (value === 'in-progress') return !isRead(manga) && Number(manga.progressPercent) > 0;
      return value === 'completed' && isRead(manga);
    case 'nearly-finished': {
      const percent = Number(manga.progressPercent) || 0;
      const threshold = Math.min(99, Math.max(1, Number(value) || DEFAULT_NEARLY_FINISHED_PERCENT));
      const chapterCount = Number(manga.chapterCount || manga.chapters?.length || 0);
      const completed = manga.completedChapterCount ?? manga.chapters?.filter(chapter => chapter.isRead).length ?? 0;
      return !isRead(manga) && completed < chapterCount && percent >= threshold;
    }
    case 'inactive-days': {
      const age = dayAge(manga.lastReadAt, now);
      const days = Math.min(3650, Math.max(1, Number(value) || DEFAULT_INACTIVE_DAYS));
      return manga.readingState !== 'to-resume' && canResumeManga(manga) && age !== null && age >= days;
    }
    case 'completeness':
      return localCompleteness(manga) === value;
    case 'favorite':
      return Boolean(manga.isFavorite) === Boolean(value);
    case 'private':
      return Boolean(manga.isPrivate) === Boolean(value);
    case 'tag':
      return Array.isArray(manga.tags) && manga.tags.some(tag => tag.id === value);
    case 'collection':
      return Array.isArray(manga.collectionIds) && manga.collectionIds.includes(value);
    case 'missing-cover':
      return manga.coverType === 'default' || !manga.coverSrc;
    case 'missing-metadata':
      return !manga.author?.trim() && !manga.description?.trim();
    case 'new-chapters':
      return Boolean(manga.hasNewChapters);
    case 'recent-added':
    case 'recent-read': {
      const age = dayAge(key === 'recent-added' ? manga.addedAt : manga.lastReadAt, now);
      return age !== null && age < Number(value || (key === 'recent-added' ? 30 : 14));
    }
    case 'query':
      return matchesSmartQuery(manga, value);
    case 'min-chapters':
      return Number(manga.chapterCount || 0) >= Number(value || 0);
    case 'max-chapters':
      return Number(manga.chapterCount || 0) <= Number(value || 0);
    default:
      return false;
  }
}

const titleCollator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
function byTitle(left, right) {
  return titleCollator.compare(left.displayTitle || left.name || '', right.displayTitle || right.name || '')
    || titleCollator.compare(left.id || '', right.id || '');
}

const sorts = {
  'recent-read': (a, b) => (Date.parse(b.lastReadAt) || 0) - (Date.parse(a.lastReadAt) || 0),
  'recent-added': (a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0),
  'progress-desc': (a, b) => (b.progressPercent || 0) - (a.progressPercent || 0),
  'chapters-desc': (a, b) => (b.chapterCount || 0) - (a.chapterCount || 0),
  'title-desc': (a, b) => byTitle(b, a)
};

export function resolveSmartCollection(allMangas, collectionOrId, persisted = {}, now = Date.now()) {
  const collection = typeof collectionOrId === 'string'
    ? persisted.smartCollections?.[collectionOrId] || { id: collectionOrId }
    : collectionOrId;
  if (!collection) return [];
  const { matchMode, sort, conditions } = getSmartCollectionRules(collection);
  const rules = conditions.filter(condition => condition && typeof condition.key === 'string');
  if (!rules.length) return [];
  return allMangas.filter(manga => {
    const matches = condition => matchesSmartCondition(manga, condition, now);
    return matchMode === 'any' ? rules.some(matches) : rules.every(matches);
  }).sort((a, b) => (Object.hasOwn(sorts, sort) ? sorts[sort](a, b) : 0) || byTitle(a, b));
}
