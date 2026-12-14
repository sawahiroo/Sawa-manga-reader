const DAY_MS = 86_400_000;
const RECENT_READING_DAYS = 90;
const titleOrder = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

function compareMangas(a, b) {
  return titleOrder.compare(a.title, b.title) || (a.id < b.id ? -1 : Number(a.id > b.id));
}

function genreKey(label) {
  return label.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function indexActivity(activity, mangas, now) {
  const byManga = new Map();
  for (const { mangaId, chapterId, occurredAt, activeMs } of activity) {
    const time = Date.parse(occurredAt);
    if (!mangas.has(mangaId) || !chapterId || !Number.isFinite(time)
      || time > now || time < now - RECENT_READING_DAYS * DAY_MS || !Number.isFinite(activeMs) || activeMs <= 0) continue;
    if (!byManga.has(mangaId)) byManga.set(mangaId, { chapters: new Set(), days: new Set(), latest: time });
    const reading = byManga.get(mangaId);
    reading.chapters.add(chapterId);
    reading.days.add(Math.floor(time / DAY_MS));
    reading.latest = Math.max(reading.latest, time);
  }
  return byManga;
}

function rankRecommendations(catalogue, { groups = {}, activity = [], now = Date.now(), limit = 8 } = {}) {
  const mangas = new Map(catalogue.map((manga) => [manga.id, {
    ...manga,
    genres: new Map(manga.genres.map((label) => [genreKey(label), label]).filter(([key]) => key))
  }]));
  const readingByManga = indexActivity(activity, mangas, now);
  const groupByManga = new Map();
  const groupsById = Object.values(groups);
  for (const group of groupsById) {
    for (const id of group.editionIds || []) groupByManga.set(id, group);
  }

  const works = new Map();
  for (const manga of mangas.values()) {
    const group = groupByManga.get(manga.id);
    const key = group ? `group:${group.id}` : `manga:${manga.id}`;
    if (!works.has(key)) works.set(key, { editions: [], preferred: group?.preferredEditionId });
    works.get(key).editions.push(manga);
  }

  const genreFrequency = new Map();
  const preferences = new Map();
  for (const { editions } of works.values()) {
    const genresInWork = new Set(editions.flatMap((manga) => [...manga.genres.keys()]));
    for (const key of genresInWork) genreFrequency.set(key, (genreFrequency.get(key) || 0) + 1);

    const workPreferences = new Map();
    for (const manga of editions) {
      const observed = readingByManga.get(manga.id);
      const repeated = observed ? Math.max(observed.chapters.size, observed.days.size) : 0;
      const habit = repeated >= 2 ? Math.min(repeated, 3) * (now - observed.latest <= 30 * DAY_MS ? 1 : 0.5) : 0;
      const genreWeight = 1 / Math.sqrt(manga.genres.size || 1);
      for (const key of manga.genres.keys()) {
        if (!workPreferences.has(key)) workPreferences.set(key, { favorite: null, reading: 0 });
        const signal = workPreferences.get(key);
        const favorite = 4 * genreWeight;
        if (manga.favorite && (!signal.favorite || favorite > signal.favorite.weight
          || (favorite === signal.favorite.weight && compareMangas(manga, signal.favorite.manga) < 0))) {
          signal.favorite = { weight: favorite, manga };
        }
        signal.reading = Math.max(signal.reading, habit * genreWeight);
      }
    }
    for (const [key, signal] of workPreferences) {
      if (!signal.favorite && !signal.reading) continue;
      if (!preferences.has(key)) preferences.set(key, { favorite: null, weight: 0, reading: 0 });
      const preference = preferences.get(key);
      const favorite = signal.favorite;
      if (favorite && (!preference.favorite || favorite.weight > preference.favorite.weight
        || (favorite.weight === preference.favorite.weight && compareMangas(favorite.manga, preference.favorite.manga) < 0))) {
        preference.favorite = favorite;
      }
      preference.weight += favorite?.weight || 0;
      preference.reading += signal.reading;
    }
  }

  function scoreEdition(manga) {
    const matches = [...manga.genres].flatMap(([key, genre]) => {
      const signal = preferences.get(key);
      if (!signal) return [];
      const rarity = 1 / Math.sqrt(genreFrequency.get(key));
      return [{ genre, favorite: signal.favorite?.manga, favoriteWeight: signal.weight * rarity, readingWeight: signal.reading * rarity }];
    }).sort((a, b) => titleOrder.compare(a.genre, b.genre));
    const bestFavorite = [...matches].sort((a, b) => b.favoriteWeight - a.favoriteWeight)[0];
    const bestReading = [...matches].sort((a, b) => b.readingWeight - a.readingWeight)[0];
    const reasons = [];
    if (bestFavorite?.favorite) reasons.push({ kind: 'favorite', genre: bestFavorite.genre, title: bestFavorite.favorite.title });
    if (bestReading?.readingWeight) reasons.push({ kind: 'reading', genre: bestReading.genre });
    const score = matches.reduce((total, match) => total + match.favoriteWeight + match.readingWeight, 0) / Math.sqrt(manga.genres.size || 1);
    return { manga, score, reasons };
  }

  const candidates = [];
  for (const { editions, preferred } of works.values()) {
    if (editions.some((manga) => manga.favorite || manga.started || readingByManga.has(manga.id))) continue;
    const rankedEditions = editions.filter((manga) => manga.readable).map(scoreEdition)
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || Number(b.manga.id === preferred) - Number(a.manga.id === preferred) || compareMangas(a.manga, b.manga));
    if (rankedEditions[0]) candidates.push(rankedEditions[0]);
  }
  return candidates.sort((a, b) => b.score - a.score || compareMangas(a.manga, b.manga))
    .slice(0, limit).map(({ manga, reasons }) => ({ mangaId: manga.id, reasons }));
}

module.exports = { rankRecommendations, genreKey, RECENT_READING_DAYS };
