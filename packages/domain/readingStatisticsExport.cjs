function csvCell(value) {
  if (value == null) return '';
  if (typeof value !== 'string') return String(value);
  const text = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportReadingStatisticsCsv({ period, totals, days, genres }) {
  const range = [period.from, period.to, period.timeZone];
  const counters = ({ activeMs, pages, chapters, works, sessions }) => [activeMs, pages, chapters, works, sessions];
  const rows = [
    ['type', 'debut', 'fin', 'fuseau', 'date', 'genre', 'temps_actif_ms', 'pages_observees', 'chapitres_consultes', 'oeuvres_consultees', 'sessions'],
    ['total', ...range, null, null, ...counters(totals)],
    ...days.map(day => ['jour', ...range, day.date, null, ...counters(day)]),
    ...genres.map(genre => ['genre', ...range, null, genre.genre ?? 'Sans genre', genre.activeMs, null, null, genre.works, null])
  ];
  return `\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}

module.exports = { exportReadingStatisticsCsv };
