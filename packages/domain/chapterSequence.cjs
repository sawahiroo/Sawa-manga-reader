const DECIMAL = /^([0-9]{1,9})(?:[.,]([0-9]{1,9}))?$/;
const VOLUME = /^(?:tome|vol(?:ume)?|t)\.?\s*([0-9]{1,9}(?:[.,][0-9]{1,9})?)(?=$|\s|[-–—:_])/;
const CHAPTER = /^(?:(?:chapitre|chapter|ch|ep(?:isode)?|#)\.?\s*#?\s*)?([0-9]{1,9}(?:[.,][0-9]{1,9})?)(.*)$/;
const EXTRAS = /^(prologue|prelude|序章|序幕|bonus|extras?|special(?:e|es|s)?|hors[-\s‐–—]+serie|omake|interlude|epilogue|one[-\s‐–—]+shot)(?=$|[\s\d.):_‐–—-])/;
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const kindOrder = { prologue: 0, chapter: 1, special: 2, volume: 3, unknown: 4 };

function normalizedTitle(title) {
  return String(title ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function decimal(value) {
  const parsed = DECIMAL.exec(String(value ?? '').trim());
  if (!parsed) return null;
  const whole = String(Number(parsed[1]));
  const fraction = (parsed[2] || '').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

function compareNumbers(a, b) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  const [wholeA, fractionA = ''] = a.split('.');
  const [wholeB, fractionB = ''] = b.split('.');
  return Number(wholeA) - Number(wholeB) || (fractionA < fractionB ? -1 : 1);
}

function afterPrefix(text) {
  return text.replace(/^[\s.:_–—-]+/, '');
}

function getVolumeFolderNumber(title) {
  const label = normalizedTitle(title);
  const match = VOLUME.exec(label);
  if (!match) return null;
  const tail = afterPrefix(label.slice(match[0].length));
  // A directory labelled with both volume and chapter is already a chapter.
  if (/^(?:chapitre|chapter|ch\b|ch(?=\d)|ep(?:isode)?\b|ep(?=\d)|#|\d)/.test(tail) || EXTRAS.test(tail)) return null;
  return decimal(match[1]);
}

function extraKind(match) {
  if (!match) return null;
  return ['prologue', 'prelude', '序章', '序幕'].includes(match[1]) ? 'prologue' : 'special';
}

function parseTitle(name) {
  let title = normalizedTitle(name).replace(/^\[(?:v[fo]|vostfr|en|fr|ja)\]\s*/, '');
  const volumeToken = VOLUME.exec(title);
  const volume = volumeToken ? decimal(volumeToken[1]) : null;
  if (volumeToken) title = afterPrefix(title.slice(volumeToken[0].length));
  const extra = EXTRAS.exec(title);
  const prefixKind = extraKind(extra);
  const chapterText = extra ? afterPrefix(title.slice(extra[0].length)) : title;
  const match = CHAPTER.exec(chapterText);
  if (!match) {
    return { kind: prefixKind || (volumeToken ? 'volume' : 'unknown'), volume, number: null, part: null, ambiguous: false };
  }
  const suffix = match[2];
  const ambiguous = /^(?:[.,]\d|[a-z]{2}|\s*(?:[-–—/+]|et\b|a\b)\s*\d)/.test(suffix);
  const suffixKind = extraKind(EXTRAS.exec(afterPrefix(suffix).replace(/^[\[(]\s*/, '')));
  const part = /^(?:([a-z])(?=$|[\s._:–—-])|[\s._:–—-]+(?:partie|part|pt)\.?\s*([0-9]{1,9})(?=$|\D))/.exec(suffix);
  return {
    kind: prefixKind || suffixKind || (ambiguous ? 'unknown' : 'chapter'),
    volume,
    number: ambiguous ? null : decimal(match[1]),
    part: part ? (part[1] || decimal(part[2])) : null,
    ambiguous
  };
}

function getLanguage(chapter) {
  const explicit = String(chapter.language || chapter.comicInfo?.language || chapter.comicInfo?.raw?.LanguageISO || '').toLowerCase().trim();
  if (/^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(explicit)) return explicit;
  const tag = /\[(vf|vo|vostfr|fr|en|ja)\]/i.exec(String(chapter.name || ''))?.[1]?.toLowerCase();
  return tag === 'vf' ? 'fr' : tag || null;
}

function chapterDescriptor(chapter) {
  const parsed = parseTitle(chapter.name);
  const comicInfoNumber = chapter.comicInfo?.sharedSidecar ? null : decimal(chapter.comicInfo?.number);
  const metadataNumber = decimal(chapter.number) ?? decimal(chapter.chapterNumber) ?? comicInfoNumber;
  const metadataVolume = decimal(chapter.volume) ?? decimal(chapter.comicInfo?.volume);
  const folderVolume = decimal(chapter.volumeFolderNumber);
  const number = metadataNumber ?? parsed.number;
  const volume = metadataVolume ?? parsed.volume ?? folderVolume;
  const kind = parsed.kind === 'unknown' && number !== null && !parsed.ambiguous ? 'chapter' : parsed.kind;
  const ambiguous = parsed.ambiguous || (metadataNumber !== null && parsed.number !== null && metadataNumber !== parsed.number)
    || new Set([metadataVolume, parsed.volume, folderVolume].filter(value => value !== null)).size > 1;
  return { kind, number, volume, part: parsed.part, language: getLanguage(chapter), ambiguous, duplicateCount: 0 };
}

function compareChapters(a, b) {
  const left = a.numbering;
  const right = b.numbering;
  const leftTier = left.kind === 'prologue' ? 0 : left.number !== null ? 1 : kindOrder[left.kind] + 1;
  const rightTier = right.kind === 'prologue' ? 0 : right.number !== null ? 1 : kindOrder[right.kind] + 1;
  return compareNumbers(left.volume, right.volume) || leftTier - rightTier
    || compareNumbers(left.number, right.number) || kindOrder[left.kind] - kindOrder[right.kind]
    || collator.compare(left.part || '', right.part || '')
    || collator.compare(a.name, b.name);
}

function analyzeChapterSequence(input = []) {
  const chapters = input.map(chapter => ({ ...chapter, numbering: chapterDescriptor(chapter) })).sort(compareChapters);
  const scopes = new Map();
  for (const chapter of chapters) {
    const { kind, number, volume, part, language, ambiguous } = chapter.numbering;
    if (kind !== 'chapter' || number === null || ambiguous) continue;
    const group = JSON.stringify([volume, language]);
    if (!scopes.has(group)) scopes.set(group, { volume, language, integers: new Set(), positions: new Map() });
    const scope = scopes.get(group);
    if (!number.includes('.')) scope.integers.add(Number(number));
    const position = JSON.stringify([number, part]);
    if (!scope.positions.has(position)) scope.positions.set(position, []);
    scope.positions.get(position).push(chapter);
  }
  const gaps = [];
  for (const { volume, language, integers, positions } of scopes.values()) {
    for (const members of positions.values()) {
      const count = new Set(members.map(chapter => chapter.locationId || chapter.id || chapter.path || chapter)).size;
      if (count > 1) {
        for (const chapter of members) chapter.numbering.duplicateCount = count;
      }
    }
    const numbers = [...integers].sort((a, b) => a - b);
    for (let i = 1; i < numbers.length; i++) {
      const from = numbers[i - 1] + 1;
      const to = numbers[i] - 1;
      if (from <= to) gaps.push({ volume, language, from, to });
    }
  }
  return { chapters, chapterNumbering: { gaps } };
}

module.exports = { analyzeChapterSequence, getVolumeFolderNumber };
