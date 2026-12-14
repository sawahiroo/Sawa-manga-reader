import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { getSmartCollectionRules, localCompleteness, resolveSmartCollection, selectResumeChapter } from '../src/utils/smartCollections.js';

const require = createRequire(import.meta.url);
const { analyzeChapterSequence } = require('../packages/domain/chapterSequence.cjs');
const { DEFAULT_STATE, normalizeState } = require('../electron/services/storage.cjs');
const builtIns = DEFAULT_STATE.smartCollections;
const now = Date.parse('2026-12-12T12:00:00Z');
const daysAgo = (days) => new Date(now - days * 86_400_000).toISOString();
const match = (mangas, id) => resolveSmartCollection(mangas, id, { smartCollections: builtIns }, now).map(({ id: mangaId }) => mangaId);

describe('collections à règles', () => {
  it('resolves shipped legacy types including the manual resume state', () => {
    const mangas = [
      { id: 'ongoing', progressPercent: 40, lastReadAt: daysAgo(2) },
      { id: 'resume', readingState: 'to-resume', lastReadAt: daysAgo(1), isFavorite: true },
      { id: 'read', readingState: 'read', progressPercent: 100 },
      { id: 'new', progressPercent: 0, addedAt: daysAgo(3) }
    ];
    expect(match(mangas, 'smart-continue')).toEqual(['resume', 'ongoing']);
    expect(match(mangas, 'smart-in-progress')).toEqual(['ongoing']);
    expect(match(mangas, 'smart-completed')).toEqual(['read']);
    expect(match(mangas, 'smart-unread')).toEqual(['new', 'resume']);
    expect(match(mangas, 'smart-favorites')).toEqual(['resume']);
    expect(match(mangas, 'smart-recent-added')).toEqual(['new']);
    expect(match(mangas, 'smart-recent-read')).toEqual(['resume', 'ongoing']);
    expect(getSmartCollectionRules({ rules: { type: 'smart-recent-read', days: 5 } }).conditions)
      .toEqual([{ key: 'recent-read', value: 5 }]);
  });

  it('applies local progress thresholds and excludes completed or empty series', () => {
    const base = { chapterCount: 5, completedChapterCount: 4 };
    const mangas = [
      { ...base, id: 'below', progressPercent: 79 },
      { ...base, id: 'boundary', progressPercent: 80 },
      { ...base, id: 'almost', progressPercent: 99 },
      { ...base, id: 'read', progressPercent: 100, isRead: true },
      { ...base, id: 'all-local-read', progressPercent: 100, completedChapterCount: 5 },
      { id: 'empty', progressPercent: 99 }
    ];
    expect(match(mangas, 'smart-nearly-finished')).toEqual(['almost', 'boundary']);
  });

  it('requires an actual old reading date and excludes explicit resume, unread and finished entries from inactivity', () => {
    const base = { progressPercent: 30, lastReadAt: daysAgo(60) };
    const mangas = [
      { ...base, id: 'boundary' },
      { ...base, id: 'old', lastReadAt: daysAgo(120) },
      { ...base, id: 'recent', lastReadAt: daysAgo(59) },
      { ...base, id: 'future', lastReadAt: daysAgo(-1) },
      { ...base, id: 'no-date', lastReadAt: 'inconnu' },
      { ...base, id: 'resume', readingState: 'to-resume' },
      { ...base, id: 'read', isRead: true },
      { ...base, id: 'unread', progressPercent: 0 }
    ];
    expect(match(mangas, 'smart-inactive')).toEqual(['boundary', 'old']);
  });

  it('uses the scanned numbering intervals with independent edition, language and volume scopes', () => {
    const libraryEntry = (id, entries) => ({
      id,
      ...analyzeChapterSequence(entries.map(([name, volumeFolderNumber], index) => ({ id: `${id}-${index}`, name, volumeFolderNumber })))
    });
    const gap = libraryEntry('paper', [
      ['Chapitre 1 [VF]', '1'], ['Chapitre 3 [VF]', '1'], ['Chapitre 2 [EN]', '1'],
      ['Chapitre 2 [VF]', '2'], ['Chapitre 2 (Spécial) [VF]', '1'], ['Chapitre 1,5 [VF]', '1']
    ]);
    const continuous = libraryEntry('color', [['Chapitre 11'], ['Chapitre 12'], ['Prologue'], ['Épilogue']]);
    const single = libraryEntry('single', [['Chapitre 1'], ['Chapitre 1 copie']]);
    const ambiguous = libraryEntry('ambiguous', [['Chapitre 1'], ['Chapitre 2'], ['Chapitre 3 à 5']]);
    expect(gap.chapterNumbering.gaps).toEqual([{ volume: '1', language: 'fr', from: 2, to: 2 }]);
    expect([gap, continuous, single, ambiguous, {}].map(localCompleteness))
      .toEqual(['gaps', 'continuous', 'unknown', 'unknown', 'unknown']);
    expect(match([gap, continuous, single, ambiguous], 'smart-to-complete')).toEqual(['paper']);
  });

  it('composes custom thresholds and local completeness with all/any and preserves generated custom IDs', () => {
    const rules = {
      conditions: [{ key: 'nearly-finished', value: 90 }, { key: 'completeness', value: 'gaps' }],
      sort: 'progress-desc', matchMode: 'all'
    };
    const custom = { id: 'smart-custom-1234', name: 'Mes règles', builtIn: true, rules };
    const state = normalizeState({ smartCollections: { [custom.id]: custom } });
    expect(state.smartCollections[custom.id]).toMatchObject({ rules, builtIn: false });
    expect(state.smartCollections['smart-continue'].builtIn).toBe(true);
    const gap = { chapterNumbering: { gaps: [{ from: 2, to: 2 }] } };
    const mangas = [
      { id: 'both', ...gap, chapterCount: 5, progressPercent: 92 },
      { id: 'gap', ...gap, progressPercent: 80 },
      { id: 'progress', chapterCount: 4, progressPercent: 95 },
      { id: 'other' }
    ];
    expect(resolveSmartCollection(mangas, state.smartCollections[custom.id]).map(({ id }) => id)).toEqual(['both']);
    expect(resolveSmartCollection(mangas, { rules: { ...rules, matchMode: 'any' } }).map(({ id }) => id))
      .toEqual(['progress', 'both', 'gap']);
    expect(resolveSmartCollection(mangas, { rules: { conditions: [{ key: 'unsupported', value: true }] } })).toEqual([]);
  });

  it('resumes the last unfinished chapter or the next unread chapter after a finished one', () => {
    const chapters = [{ id: '1' }, { id: '2', legacyId: 'old-2' }, { id: '3', isRead: true }, { id: '4' }];
    expect(selectResumeChapter({ chapters, lastProgress: { chapterId: 'old-2' } })).toBe(chapters[1]);
    expect(selectResumeChapter({ chapters, lastProgress: { chapterId: '3' } })).toBe(chapters[3]);
    expect(selectResumeChapter({ chapters, lastProgress: { chapterId: 'missing' } })).toBe(chapters[0]);
    expect(selectResumeChapter({ chapters: [] })).toBeNull();
  });
});
