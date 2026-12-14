import { createRequire } from 'node:module';
import { expect, it } from 'vitest';
import { calendarMonth, previousReadingPeriod, readingPeriod } from '../src/utils/readingStatisticsView.js';

const require = createRequire(import.meta.url);
const { exportReadingStatisticsCsv } = require('../packages/domain/readingStatisticsExport.cjs');

it('uses civil dates for rolling and annual periods and for the comparison of the same length', () => {
  const instant = Date.parse('2026-12-31T23:10:00Z');
  expect(readingPeriod('year', 'Europe/Paris', instant)).toEqual({ from: '2027-01-01', to: '2027-01-01', timeZone: 'Europe/Paris' });
  const week = readingPeriod('7', 'Europe/Paris', instant);
  expect(week).toEqual({ from: '2026-12-26', to: '2027-01-01', timeZone: 'Europe/Paris' });
  expect(previousReadingPeriod(week)).toEqual({ from: '2026-12-19', to: '2026-12-25', timeZone: 'Europe/Paris' });
  expect(calendarMonth('2024-02').slice(0, 4)).toEqual([null, null, null, '2024-02-01']);
  expect(calendarMonth('2024-02').at(-1)).toBe('2024-02-29');
});

it('preserves aggregate scope, UTF-8 accents and CSV delimiters while escaping spreadsheet formulas', () => {
  const totals = { activeMs: 2000, pages: 2, chapters: 1, works: 1, sessions: 1 };
  const output = exportReadingStatisticsCsv({
    period: { from: '2026-03-29', to: '2026-03-31', timeZone: 'Europe/Paris' }, totals,
    days: [{ date: '2026-03-29', ...totals }], genres: [
      { genre: 'Évasion; "Mystère"', activeMs: 1500, works: 1 }, { genre: ' \t=1+1', activeMs: 500, works: 1 }
    ]
  });
  expect(output.startsWith('\uFEFF"type";')).toBe(true);
  expect(output).toContain('"total";"2026-03-29";"2026-03-31";"Europe/Paris";;;2000;2;1;1;1\r\n');
  expect(output).toContain('"jour";"2026-03-29";"2026-03-31";"Europe/Paris";"2026-03-29";;2000;2;1;1;1\r\n');
  expect(output).toContain('"Évasion; ""Mystère""";1500;;;1;\r\n');
  expect(output).toContain('"\' \t=1+1";500');
});
