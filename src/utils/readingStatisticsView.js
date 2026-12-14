const DAY_MS = 86_400_000;
const asUtc = (date) => Date.parse(`${date}T00:00:00.000Z`);

export function shiftCivilDay(date, days) {
  return new Date(asUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function readingPeriod(preset, timeZone, now = Date.now()) {
  const to = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const from = preset === 'year' ? `${to.slice(0, 4)}-01-01` : shiftCivilDay(to, 1 - Number(preset));
  return { from, to, timeZone };
}

export function previousReadingPeriod({ from, to, timeZone }) {
  const days = (asUtc(to) - asUtc(from)) / DAY_MS + 1;
  return { from: shiftCivilDay(from, -days), to: shiftCivilDay(from, -1), timeZone };
}

export function calendarMonth(month) {
  const first = `${month}-01`;
  const following = shiftCivilDay(`${month}-28`, 4).slice(0, 7);
  const count = (asUtc(`${following}-01`) - asUtc(first)) / DAY_MS;
  const offset = (new Date(asUtc(first)).getUTCDay() + 6) % 7;
  return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, day) => shiftCivilDay(first, day))];
}
