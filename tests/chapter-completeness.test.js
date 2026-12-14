import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { compareChapterCatalog } = require('../packages/domain/chapterCompleteness.cjs');

function chapter(id, number, language, volume = '1') {
  return { id, name: `Tome ${volume} - Chapitre ${number}`, ...(language && { language }) };
}

function row(id, number, language, volume = '1', title = '') {
  return { id, chapter: number, language, volume, label: `T${volume} - Ch ${number}${title ? ` - ${title}` : ''}` };
}

describe('complétude d’une édition', () => {
  it('confirms distinct numbered chapters only within their catalogue language and keeps other gaps estimated', () => {
    const report = compareChapterCatalog([
      chapter('fr1', '1', 'fr'), chapter('fr4', '4', 'fr'), chapter('en1', '1', 'en')
    ], [
      row('fr1', '1', 'fr'), row('fr2', '2', 'fr'), row('fr2-variant', '2.0', 'fr'), row('fr4', '4', 'fr'),
      row('en1', '1', 'en'), row('en2', '2', 'en', '2'), row('bonus', '3', 'fr', '1', 'Bonus')
    ]);
    expect(report.editions).toEqual([
      { language: 'en', status: 'verified', present: 1, expected: 2, uncertainCount: 0,
        missing: [{ id: 'en2', number: '2', volume: '2', part: null }] },
      { language: 'fr', status: 'verified', present: 2, expected: 3, uncertainCount: 0,
        missing: [{ id: 'fr2', number: '2', volume: '1', part: null }] }
    ]);
    expect(report.gaps).toEqual([{ volume: '1', language: 'fr', from: 3, to: 3 }]);
  });

  it('blocks incompatible numbering for the affected language independently', () => {
    const report = compareChapterCatalog([
      chapter('fr1', '1', 'fr'), chapter('fr4', '4', 'fr'), chapter('en1', '1', 'en')
    ], [row('fr1', '1', 'fr'), row('fr2', '2', 'fr'), row('fr4', '4', 'fr', '2'), row('en1', '1', 'en')]);
    expect(report.editions).toMatchObject([
      { language: 'en', status: 'verified', present: 1, expected: 1, missing: [] },
      { language: 'fr', status: 'contradictory' }
    ]);
    expect(report.editions[1]).not.toHaveProperty('missing');
    expect(report.gaps).toEqual([{ volume: '1', language: 'fr', from: 2, to: 3 }]);
  });

  it('only uses provenance for a present chapter and defers a possible match with an unknown translation', () => {
    const catalog = [row('one', '1', 'fr'), row('two', '2,5', 'fr'), row('three', '3', 'fr')];
    const report = compareChapterCatalog([chapter('imported', '1'), chapter('language-unknown', '2.50')], catalog,
      new Map([['imported', catalog[0]], ['removed', catalog[2]]]));
    expect(report.editions).toMatchObject([{
      language: 'fr', status: 'partial', present: 1, expected: 3, uncertainCount: 1,
      missing: [{ id: 'three', number: '3' }]
    }]);
  });
});
