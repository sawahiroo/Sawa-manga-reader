const DAY_MS = 86_400_000;
const MAX_INTERVAL_MS = 30_000;

function parseDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) throw new Error('Date attendue au format AAAA-MM-JJ.');
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) throw new Error('Date civile invalide.');
  return timestamp;
}

function makeStatisticsPeriod(input, now = Date.now()) {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) throw new Error('Période de lecture invalide.');
  if (input.timeZone !== undefined && (typeof input.timeZone !== 'string' || !input.timeZone || input.timeZone.length > 100)) {
    throw new Error('Fuseau horaire invalide.');
  }
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: input.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const dayAt = (time) => formatter.format(time);
  const to = input.to ?? dayAt(now);
  const end = parseDate(to);
  const from = input.from ?? new Date(end - 29 * DAY_MS).toISOString().slice(0, 10);
  const start = parseDate(from);
  if (end < start || end - start >= 366 * DAY_MS) throw new Error('Choisis une période de 1 à 366 jours.');
  return {
    from, to, timeZone: formatter.resolvedOptions().timeZone, dayAt, now,
    // Include both offsets from UTC and observations whose measured interval crosses a date boundary.
    queryFrom: new Date(start - 2 * DAY_MS).toISOString(),
    queryTo: new Date(end + 3 * DAY_MS).toISOString()
  };
}

function newBucket() {
  return { activeMs: 0, pages: new Set(), chapters: new Set(), works: new Set(), sessions: new Set() };
}

function summarize(bucket) {
  return { activeMs: bucket.activeMs, pages: bucket.pages.size, chapters: bucket.chapters.size,
    works: bucket.works.size, sessions: bucket.sessions.size };
}

function distributeActiveTime(start, end, dayAt, record) {
  const day = dayAt(start);
  if (day === dayAt(end - 1)) {
    record(day, end - start);
    return;
  }
  let low = start + 1;
  let high = end - 1;
  while (low < high) {
    const midpoint = Math.floor((low + high) / 2);
    if (dayAt(midpoint) === day) low = midpoint + 1;
    else high = midpoint;
  }
  record(day, low - start);
  record(dayAt(low), end - low);
}

function aggregateReadingStatistics(events, catalogue, period) {
  const { from, to, timeZone, dayAt, now } = period;
  const total = newBucket();
  const days = new Map();
  const genres = new Map();
  const dayInPeriod = (day) => day >= from && day <= to;
  const dayBucket = (day) => {
    if (!days.has(day)) days.set(day, newBucket());
    return days.get(day);
  };
  const genreBucket = ([key, genre]) => {
    if (!genres.has(key)) genres.set(key, { genre, activeMs: 0, works: new Set() });
    return genres.get(key);
  };
  let session = 0;
  let previousTime = null;

  for (const event of events) {
    const manga = catalogue.get(event.mangaId);
    const time = Date.parse(event.occurredAt);
    if (!manga || !Number.isFinite(time) || time > now) {
      previousTime = null;
      continue;
    }
    const { work, genreEntries } = manga;
    const activeMs = event.activeMs;
    if (previousTime === null || activeMs === 0 || time - previousTime > MAX_INTERVAL_MS) session += 1;
    const intervalStart = Math.max(time - activeMs, previousTime ?? -Infinity);
    previousTime = time;
    const day = dayAt(time);

    if (dayInPeriod(day)) {
      const page = JSON.stringify([event.chapterId, event.pageIndex]);
      for (const bucket of [total, dayBucket(day)]) {
        bucket.pages.add(page);
        bucket.chapters.add(event.chapterId);
        bucket.works.add(work);
        bucket.sessions.add(session);
      }
      for (const genre of genreEntries) genreBucket(genre).works.add(work);
    }
    if (intervalStart < time) {
      distributeActiveTime(intervalStart, time, dayAt, (date, milliseconds) => {
        if (!dayInPeriod(date)) return;
        const bucket = dayBucket(date);
        bucket.activeMs += milliseconds;
        bucket.sessions.add(session);
        total.activeMs += milliseconds;
        total.sessions.add(session);
        const share = Math.floor(milliseconds / genreEntries.length);
        const rest = milliseconds % genreEntries.length;
        genreEntries.forEach((genre, index) => {
          genreBucket(genre).activeMs += share + Number(index < rest);
        });
      });
    }
  }

  return {
    period: { from, to, timeZone }, totals: summarize(total),
    days: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, bucket]) => ({ date, ...summarize(bucket) })),
    genres: [...genres.values()].map(({ genre, activeMs, works }) => ({ genre, activeMs, works: works.size }))
      .sort((a, b) => b.activeMs - a.activeMs || b.works - a.works
        || Number(a.genre === null) - Number(b.genre === null) || (a.genre || '').localeCompare(b.genre || '', 'fr'))
  };
}

module.exports = { makeStatisticsPeriod, aggregateReadingStatistics };
