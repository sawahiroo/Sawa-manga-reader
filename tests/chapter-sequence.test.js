import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { analyzeChapterSequence, getVolumeFolderNumber } = require('../packages/domain/chapterSequence.cjs');
const { scanLibrary, areScanIndexesEquivalent } = require('../electron/services/libraryScanner.cjs');
const { applyPersistedOverlayToLibrary } = require('../electron/services/libraryOverlay.cjs');

function sequence(titles) {
  return analyzeChapterSequence(titles.map((title, index) =>
    typeof title === 'string' ? { name: title, id: `chapter-${index}` } : title
  ));
}

describe('numérotation de chapitres', () => {
  it('orders decimals exactly and marks both spellings of a shared number', () => {
    const { chapters } = sequence(['Chapitre 1.5', 'Chapitre 01,10', 'Chapitre 1.09', 'Chapitre 1.050', 'Chapitre 1-2', 'Chapitre 1,50 - copie']);
    expect(chapters.map(({ name, numbering }) => [name, numbering.number, numbering.duplicateCount])).toEqual([
      ['Chapitre 1.050', '1.05', 0],
      ['Chapitre 1.09', '1.09', 0],
      ['Chapitre 01,10', '1.1', 0],
      ['Chapitre 1,50 - copie', '1.5', 2],
      ['Chapitre 1.5', '1.5', 2],
      ['Chapitre 1-2', null, 0]
    ]);
  });

  it('keeps prologues and specials readable without using them to fill local gaps', () => {
    const { chapters, chapterNumbering } = sequence([
      'Chapitre 4', 'Hors‑série', 'Épilogue', 'Chapitre 0 - Prologue', 'Chapitre 1', 'Chapitre 2 (Spécial)', 'Chapitre 1.5', 'Interlude'
    ]);
    expect(chapters.map(({ name, numbering }) => [name, numbering.kind])).toEqual([
      ['Chapitre 0 - Prologue', 'prologue'],
      ['Chapitre 1', 'chapter'],
      ['Chapitre 1.5', 'chapter'],
      ['Chapitre 2 (Spécial)', 'special'],
      ['Chapitre 4', 'chapter'],
      ['Épilogue', 'special'],
      ['Hors‑série', 'special'],
      ['Interlude', 'special']
    ]);
    expect(chapterNumbering.gaps).toEqual([{ volume: null, language: null, from: 2, to: 3 }]);
  });

  it('separates volumes, languages and chapter parts and reports conflicting evidence', () => {
    const { chapters, chapterNumbering } = sequence([
      { id: 'fr', name: 'Chapitre 1 [VF]', volumeFolderNumber: '1' },
      { id: 'en', name: 'Chapitre 1 [EN]', volumeFolderNumber: '1' },
      { id: 'v2', name: 'Chapitre 1 [VF]', volumeFolderNumber: '2' },
      { id: 'a', name: 'Chapitre 1a [VF]', volumeFolderNumber: '1' },
      { id: 'b', name: 'Chapitre 1b [VF]', volumeFolderNumber: '1' },
      { id: 'conflict', name: 'Chapitre 1 [VF]', comicInfo: { number: '2', volume: '2' }, volumeFolderNumber: '1' },
      { id: 'range', name: 'Chapitre 2 à 3', volumeFolderNumber: '1' }
    ]);
    expect(chapters.every(chapter => chapter.numbering.duplicateCount === 0)).toBe(true);
    expect(chapters.find(chapter => chapter.id === 'conflict').numbering).toMatchObject({
      ambiguous: true, number: '2', volume: '2'
    });
    expect(chapters.find(chapter => chapter.id === 'range').numbering.ambiguous).toBe(true);
    expect(chapterNumbering.gaps).toEqual([]);
    expect(getVolumeFolderNumber('Tome 02 – Sous les étoiles')).toBe('2');
    expect(getVolumeFolderNumber('Vol. 02 Chapitre 01')).toBeNull();
    expect(getVolumeFolderNumber('Mon été 2026')).toBeNull();
  });
});

it('scans labelled volume directories, preserves actual sources and republishes edited ComicInfo', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sawa-chapter-sequence-'));
  try {
    const manga = path.join(root, 'Série');
    const chapter = path.join(manga, 'Tome 01', 'Autre titre');
    const other = path.join(manga, 'Vol. 02', 'Chapitre 3');
    const completeVolume = path.join(manga, 'Tome 03');
    for (const dir of [chapter, other, completeVolume]) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '001.png'), 'synthetic image');
    }
    const meta = path.join(chapter, 'ComicInfo.xml');
    fs.writeFileSync(meta, '<ComicInfo><Number>1,5</Number></ComicInfo>');
    fs.writeFileSync(path.join(path.dirname(other), 'ComicInfo.xml'), '<ComicInfo><Series>Série importée</Series><Number>9</Number><LanguageISO>fr</LanguageISO></ComicInfo>');
    const categories = [{ id: 'fixtures', name: 'Fixtures', path: root }];
    const old = scanLibrary({ categories });
    expect(old.allMangas[0].displayTitle).toBe('Série importée');
    expect(old.allMangas[0].chapters.map(({ path, numbering }) => [path, numbering.volume, numbering.number])).toEqual([
      [chapter, '1', '1.5'], [other, '2', '3'], [completeVolume, '3', null]
    ]);
    expect(old.allMangas[0].chapters[1].numbering).toMatchObject({ language: 'fr', ambiguous: false });
    fs.writeFileSync(meta, '<ComicInfo><Number>1,7</Number></ComicInfo>');
    const updated = scanLibrary({ categories, scanIndex: old.scanIndex });
    expect(areScanIndexesEquivalent(old.scanIndex, updated.scanIndex)).toBe(false);
    const before = old.allMangas[0].chapters[0];
    const after = updated.allMangas[0].chapters[0];
    expect(after).toMatchObject({ id: before.id, contentId: before.contentId, path: before.path, name: before.name,
      numbering: { number: '1.7' } });

    const legacy = structuredClone(updated);
    for (const series of legacy.categories[0].mangas) {
      delete series.chapterNumbering;
      for (const item of series.chapters) delete item.numbering;
      series.chapters.reverse();
    }
    const projected = applyPersistedOverlayToLibrary(legacy, {});
    expect(projected.allMangas[0].chapters.map(item => item.numbering.volume)).toEqual(['1', '2', '3']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
