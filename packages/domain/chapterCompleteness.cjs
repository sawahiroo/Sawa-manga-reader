const { analyzeChapterSequence } = require('./chapterSequence.cjs');

const isCatalogLanguage = (value) => value !== 'vo' && /^[a-z]{2,3}(?:-[a-z]{2,8})?$/.test(value || '');
const chapterKey = ({ volume, number, part }) => JSON.stringify([volume, number, part]);

function couldMatch(left, right) {
  return left.number === right.number && left.part === right.part
    && (left.volume === right.volume || left.volume === null || right.volume === null);
}

function matchNumberedChapters(local, expected, catalogPositions) {
  const locationsByPosition = new Map();
  for (const chapter of local) {
    const localKey = chapterKey(chapter);
    const candidate = catalogPositions.get(localKey);
    const alternatives = candidate ? [candidate] : expected.filter((entry) => couldMatch(entry, chapter));
    if (alternatives.length !== 1) return null;
    const catalogKey = chapterKey(alternatives[0]);
    if (locationsByPosition.has(catalogKey) && locationsByPosition.get(catalogKey) !== localKey) return null;
    locationsByPosition.set(catalogKey, localKey);
  }
  return locationsByPosition;
}

function removeConfirmedFromGaps(gaps, editions) {
  const confirmed = new Map();
  for (const edition of editions) {
    for (const { volume, number, part } of edition.missing || []) {
      if (part || number.includes('.')) continue;
      const key = JSON.stringify([volume, edition.language]);
      if (!confirmed.has(key)) confirmed.set(key, []);
      confirmed.get(key).push(Number(number));
    }
  }
  return gaps.flatMap((gap) => {
    const within = (confirmed.get(JSON.stringify([gap.volume, gap.language])) || [])
      .filter((number) => number >= gap.from && number <= gap.to).sort((a, b) => a - b);
    const ranges = [];
    let from = gap.from;
    for (const number of within) {
      if (number < from) continue;
      if (number > from) ranges.push({ ...gap, from, to: number - 1 });
      from = number + 1;
    }
    if (from <= gap.to) ranges.push({ ...gap, from });
    return ranges;
  });
}

function compareChapterCatalog(input, catalog, provenance = new Map()) {
  const local = analyzeChapterSequence(input.map((chapter) => {
    const original = provenance.get(chapter.id);
    if (!original) return chapter;
    return { ...chapter, language: chapter.language || chapter.comicInfo?.language || chapter.numbering?.language || original.language };
  }));
  const catalogChapters = analyzeChapterSequence(catalog.filter((entry) => String(entry.chapter ?? '').trim())
    .map((entry) => ({ id: entry.id, name: entry.label, number: entry.chapter, volume: entry.volume, language: entry.language }))).chapters;
  const localChapters = local.chapters.map(({ id, numbering }) => ({ id, ...numbering }));
  const hasUnscopedRows = catalogChapters.some(({ numbering }) => !isCatalogLanguage(numbering.language));
  const languages = new Set([...catalogChapters.map(({ numbering }) => numbering.language),
    ...localChapters.map(({ language }) => language)].filter(isCatalogLanguage));
  const editions = [...languages].sort().map((language) => {
    const relevant = catalogChapters.filter(({ numbering }) => numbering.language === language);
    const catalogPositions = new Map();
    for (const { id, numbering } of relevant) {
      if (numbering.kind !== 'chapter' || numbering.ambiguous) continue;
      const key = chapterKey(numbering);
      if (!catalogPositions.has(key)) catalogPositions.set(key, { ...numbering, id });
    }
    const expected = [...catalogPositions.values()];
    const matching = localChapters.filter((entry) => entry.language === language && entry.kind === 'chapter');
    const usable = matching.filter((entry) => !entry.ambiguous);
    const localPositions = matchNumberedChapters(usable, expected, catalogPositions);
    if (hasUnscopedRows || !expected.length || !usable.length) return { language, status: 'unverified' };
    if (!localPositions || relevant.some(({ numbering }) => numbering.ambiguous || numbering.kind === 'unknown')) {
      return { language, status: 'contradictory' };
    }
    const unresolved = localChapters.filter((entry) => entry.kind === 'unknown'
      || (entry.kind === 'chapter' && (entry.ambiguous || !isCatalogLanguage(entry.language))))
      .filter((entry) => !isCatalogLanguage(entry.language) || entry.language === language);
    const unmatched = expected.filter((entry) => !localPositions.has(chapterKey(entry)));
    const uncertain = unmatched.filter((entry) => unresolved.some((candidate) => candidate.number === null || couldMatch(candidate, entry)));
    const uncertainKeys = new Set(uncertain.map(chapterKey));
    const missing = unmatched.filter((entry) => !uncertainKeys.has(chapterKey(entry)))
      .map(({ id, number, volume, part }) => ({ id, number, volume, part }));
    return {
      language,
      status: uncertain.length ? 'partial' : 'verified',
      present: expected.length - unmatched.length,
      expected: expected.length,
      uncertainCount: uncertain.length,
      missing
    };
  });
  return { editions, gaps: removeConfirmedFromGaps(local.chapterNumbering.gaps, editions) };
}

module.exports = { compareChapterCatalog };
