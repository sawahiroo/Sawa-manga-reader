import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { makeStatisticsPeriod, aggregateReadingStatistics } = require('../packages/domain/readingStatistics.cjs');
const { createReadingEventTracker } = require('../electron/services/readingEvents.cjs');

const now = Date.parse('2026-12-12T12:00:00Z');
const date = (from, to, timeZone = 'Europe/Paris') => makeStatisticsPeriod({ from, to, timeZone }, now);
const catalogue = new Map([
  ['paper', { work: 'star', genreEntries: [['aventure', 'Aventure'], ['fantaisie', 'Fantaisie']] }],
  ['color', { work: 'star', genreEntries: [['aventure', 'Aventure']] }],
  ['other', { work: 'other', genreEntries: [['', null]] }]
]);
const event = (occurredAt, activeMs, pageIndex = 0, mangaId = 'paper', chapterId = 'first') => ({
  occurredAt, activeMs, pageIndex, mangaId, chapterId
});

describe('agrégations de lecture', () => {
  it('counts unique observed pages, chapters and grouped works within the period, and allocates time without double counting genres', () => {
    const events = [
      event('2026-12-11T09:00:00.000Z', 0), event('2026-12-11T09:00:01.001Z', 1001, 1),
      event('2026-12-11T09:00:02.001Z', 1000), event('2026-12-11T09:00:50.000Z', 0),
      event('2026-12-11T09:01:00.000Z', 0, 0, 'color', 'color-chapter'),
      event('2026-12-12T09:01:00.000Z', 0, 0, 'paper', 'first'),
      event('2026-12-12T09:02:00.000Z', 0, 0, 'other', 'other-chapter'),
      event('2026-12-12T09:02:01.000Z', 1000, 1, 'other', 'other-chapter'),
      event('2026-12-12T09:03:00.000Z', 8000, 0, 'vault', 'private-chapter')
    ];
    const result = aggregateReadingStatistics(events, catalogue, date('2026-12-11', '2026-12-12'));
    expect(result.totals).toEqual({ activeMs: 3001, pages: 5, chapters: 3, works: 2, sessions: 5 });
    expect(result.days.map(({ date, pages }) => [date, pages])).toEqual([['2026-12-11', 3], ['2026-12-12', 3]]);
    expect(result.genres).toEqual([
      { genre: 'Aventure', activeMs: 1001, works: 1 }, { genre: 'Fantaisie', activeMs: 1000, works: 1 },
      { genre: null, activeMs: 1000, works: 1 }
    ]);
  });

  it('splits the active interval at local midnight and deduplicates the continuing session across dates', () => {
    const events = [event('2026-12-11T22:59:55.000Z', 0), event('2026-12-11T23:00:05.000Z', 10_000, 1)];
    const paris = aggregateReadingStatistics(events, catalogue, date('2026-12-11', '2026-12-12'));
    expect(paris.days.map(({ date, activeMs, sessions }) => [date, activeMs, sessions]))
      .toEqual([['2026-12-11', 5000, 1], ['2026-12-12', 5000, 1]]);
    expect(paris.totals.sessions).toBe(1);
    expect(aggregateReadingStatistics(events, catalogue, date('2026-12-12', '2026-12-12')).totals)
      .toEqual({ activeMs: 5000, pages: 1, chapters: 1, works: 1, sessions: 1 });
    expect(aggregateReadingStatistics(events, catalogue, date('2026-12-11', '2026-12-11', 'UTC')).totals.activeMs).toBe(10_000);
  });

  it('respects the 23-hour spring day and 25-hour autumn day at both midnight boundaries', () => {
    const spring = ['2026-03-28T22:59:59.999Z', '2026-03-28T23:00:00.000Z', '2026-03-29T21:59:59.999Z', '2026-03-29T22:00:00.000Z'];
    const autumn = ['2026-10-24T21:59:59.999Z', '2026-10-24T22:00:00.000Z', '2026-10-25T22:59:59.999Z', '2026-10-25T23:00:00.000Z'];
    for (const [day, timestamps] of [['2026-03-29', spring], ['2026-10-25', autumn]]) {
      const readings = timestamps.map((stamp, index) => event(stamp, 0, index));
      expect(aggregateReadingStatistics(readings, catalogue, date(day, day)).totals.pages).toBe(2);
    }
  });

  it('validates civil periods and returns zero when no observations exist', () => {
    expect(() => date('2026-02-29', '2026-03-01')).toThrow('Date civile invalide');
    expect(() => date('2026-12-12', '2026-12-01')).toThrow('366');
    expect(() => date('2024-01-01', '2026-12-12')).toThrow('366');
    expect(() => date('2026-12-11', '2026-12-12', 'Not/A_Timezone')).toThrow();
    expect(aggregateReadingStatistics([], catalogue, date('2026-12-12', '2026-12-12')).totals)
      .toEqual({ activeMs: 0, pages: 0, chapters: 0, works: 0, sessions: 0 });
  });
});

it('continues reading within a tab, restarts after pauses and ignores deferred writes from another tab', () => {
  let t = 0;
  let index = 0;
  const tracker = createReadingEventTracker({ now: () => t, utcNow: () => new Date(now + t).toISOString() });
  const first = { mangaId: 'series', chapterId: 'first', tabId: 'one', workspaceId: 'space' };
  const second = { ...first, chapterId: 'second' };
  const write = (context, pageIndex, elapsed) => {
    t += elapsed;
    const eventId = `00000000-0000-4000-8000-${String(++index).padStart(12, '0')}`;
    const observation = tracker.observe({ ...context, pageIndex, eventId });
    tracker.committed(observation);
    return observation?.activeMs;
  };
  tracker.setContext(first);
  expect(write(first, 0, 0)).toBe(0);
  expect(write(first, 0, 5000)).toBeUndefined();
  expect(write(first, 1, 1000)).toBe(6000);
  tracker.setContext(second);
  expect(write(first, 2, 1000)).toBeUndefined();
  expect(write(second, 0, 1000)).toBe(2000);
  const otherTab = { ...second, tabId: 'two' };
  tracker.setContext(otherTab);
  expect(write(second, 1, 1000)).toBeUndefined();
  expect(write(otherTab, 1, 1000)).toBe(0);
  tracker.pause();
  expect(write(otherTab, 2, 1000)).toBe(0);
  expect(write(otherTab, 3, 30_001)).toBeUndefined();
  tracker.activity();
  expect(write(otherTab, 3, 0)).toBe(0);
  tracker.setContext({ ...otherTab, incognito: true });
  expect(write(otherTab, 4, 1000)).toBeUndefined();
});
