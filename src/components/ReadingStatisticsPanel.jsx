import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { calendarMonth, previousReadingPeriod, readingPeriod, shiftCivilDay } from '../utils/readingStatisticsView.js';
import './ReadingStatisticsPanel.css';

const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const timeZones = [...new Set([defaultZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])];
const dateLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', dateStyle: 'long' });
const monthLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const integer = new Intl.NumberFormat('fr-FR');
const weekdayNames = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const calendarSteps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function showDate(date) {
  return dateLabel.format(new Date(`${date}T00:00:00Z`));
}

function duration(milliseconds) {
  if (milliseconds > 0 && milliseconds < 1000) return '< 1 s';
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  if (hours) return `${integer.format(hours)} h ${minutes} min`;
  return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

function ReadingTotals({ totals }) {
  return (
    <dl className="reading-statistics-totals">
      <div><dt>Temps actif</dt><dd>{duration(totals.activeMs)}</dd></div>
      <div><dt>Sessions</dt><dd>{integer.format(totals.sessions)}</dd></div>
      <div><dt>Pages observées</dt><dd>{integer.format(totals.pages)}</dd></div>
      <div><dt>Chapitres consultés</dt><dd>{integer.format(totals.chapters)}</dd></div>
      <div><dt>Œuvres consultées</dt><dd>{integer.format(totals.works)}</dd></div>
    </dl>
  );
}

function ReadingCalendar({ period, days }) {
  const [picked, setPicked] = useState(period.to);
  const activeDay = useRef(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (restoreFocus.current) activeDay.current?.focus();
    restoreFocus.current = false;
  }, [picked]);
  const month = picked.slice(0, 7);
  const dayMap = useMemo(() => new Map(days.map(day => [day.date, day])), [days]);
  const peak = Math.max(1, ...days.map(day => day.activeMs));
  const first = `${month}-01`;
  const previous = shiftCivilDay(first, -1);
  const next = `${shiftCivilDay(`${month}-28`, 4).slice(0, 7)}-01`;
  function moveSelection(event) {
    if (!Object.hasOwn(calendarSteps, event.key)) return;
    event.preventDefault();
    const target = shiftCivilDay(picked, calendarSteps[event.key]);
    if (target < period.from || target > period.to) return;
    restoreFocus.current = true;
    setPicked(target);
  }
  return (
    <section className="reading-statistics-calendar" aria-label="Calendrier d’activité">
      <h4>Calendrier d’activité</h4>
      <div className="reading-statistics-month">
        <button type="button" className="ghost-button" aria-label="Mois précédent" disabled={previous < period.from} onClick={() => setPicked(previous)}>‹</button>
        <strong aria-live="polite">{monthLabel.format(new Date(`${first}T00:00:00Z`))}</strong>
        <button type="button" className="ghost-button" aria-label="Mois suivant" disabled={next > period.to} onClick={() => setPicked(next)}>›</button>
      </div>
      <div className="reading-statistics-days">
        {weekdayNames.map(day => <span key={day} aria-hidden="true">{day}</span>)}
        {calendarMonth(month).map((date, index) => {
          if (!date) return <span key={`blank-${index}`} aria-hidden="true" />;
          const activity = dayMap.get(date);
          const outside = date < period.from || date > period.to;
          const strength = activity ? 15 + Math.round(32 * activity.activeMs / peak) : 0;
          return (
            <button type="button" key={date} disabled={outside} aria-pressed={picked === date}
              tabIndex={picked === date ? 0 : -1} ref={picked === date ? activeDay : null} onKeyDown={moveSelection}
              aria-label={outside ? showDate(date) : `${showDate(date)} · ${activity ? duration(activity.activeMs) : 'Aucune activité'}`}
              className="reading-statistics-day" style={{ '--reading-day-strength': `${strength}%` }}
              onClick={() => setPicked(date)}>{Number(date.slice(-2))}</button>
          );
        })}
      </div>
      <div className="reading-statistics-day-detail" aria-live="polite" aria-label="Activité du jour sélectionné">
        <h5>{showDate(picked)}</h5>
        {dayMap.has(picked) ? <ReadingTotals totals={dayMap.get(picked)} /> : <p>Aucune activité observée ce jour.</p>}
      </div>
    </section>
  );
}

export default function ReadingStatisticsPanel() {
  const title = useId();
  const [preset, setPreset] = useState('30');
  const [period, setPeriod] = useState(() => readingPeriod('30', defaultZone));
  const [draft, setDraft] = useState(period);
  const [request, setRequest] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const result = request?.period === period ? request.result : null;
  const previous = request?.period === period ? request.previous : null;

  useLayoutEffect(() => {
    window.mangaAPI.setReadingStatisticsView(true);
    return () => window.mangaAPI.setReadingStatisticsView(false);
  }, []);

  useEffect(() => {
    let active = true;
    window.mangaAPI.getReadingStatistics(period).then(async (data) => {
      if (!active) return;
      setRequest({ period, result: data });
      if (!data.available || !data.days.length) return;
      const earlier = await window.mangaAPI.getReadingStatistics(previousReadingPeriod(data.period));
      if (active && earlier.available) setRequest({ period, result: data, previous: earlier });
    }).catch(() => {
      if (!active) return;
      setRequest(current => current?.period === period ? current : { period, result: { ok: false } });
    });
    return () => { active = false; };
  }, [period]);

  function applyPeriod(event) {
    event.preventDefault();
    setExportStatus('');
    setPeriod(preset === 'custom' ? { ...draft } : readingPeriod(preset, draft.timeZone));
  }

  async function exportPeriod() {
    setExporting(true);
    setExportStatus('');
    try {
      const output = await window.mangaAPI.exportReadingStatistics(result.period);
      setExportStatus(output.ok ? (output.canceled ? 'Export annulé.' : `Export enregistré · ${output.filename}`) : output.error);
    } catch (_error) {
      setExportStatus('Impossible d’exporter les statistiques.');
    } finally {
      setExporting(false);
    }
  }

  const hasActivity = Boolean(result?.available && result.days.length);
  const delta = previous ? result.totals.activeMs - previous.totals.activeMs : null;
  return (
    <section className="reading-statistics" aria-labelledby={title}>
      <h3 id={title}>Statistiques de lecture</h3>
      <form className="reading-statistics-filters" onSubmit={applyPeriod}>
        <label><span id={`${title}-period`}>Période</span><select aria-labelledby={`${title}-period`} value={preset} onChange={event => {
          setPreset(event.target.value);
          if (event.target.value === 'custom') setDraft(current => ({ ...period, timeZone: current.timeZone }));
        }}>
          <option value="7">7 derniers jours</option><option value="30">30 derniers jours</option>
          <option value="90">90 derniers jours</option><option value="year">Cette année</option>
          <option value="custom">Personnalisée</option>
        </select></label>
        {preset === 'custom' ? <>
          <label>Du<input type="date" required value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
          <label>Au<input type="date" required value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
        </> : null}
        <label><span id={`${title}-zone`}>Fuseau horaire</span><select aria-labelledby={`${title}-zone`} value={draft.timeZone} onChange={event => setDraft({ ...draft, timeZone: event.target.value })}>
          {timeZones.map(zone => <option key={zone}>{zone}</option>)}
        </select></label>
        <button type="submit" className="ghost-button" disabled={exporting}>Appliquer</button>
        <button type="button" className="ghost-button" onClick={exportPeriod} disabled={!hasActivity || exporting}>Exporter en CSV</button>
      </form>
      {exportStatus ? <p role="status">{exportStatus}</p> : null}
      {!result ? <p role="status">Chargement des statistiques…</p> : !result.ok ? (
        <p role="alert">{result.error || 'Impossible de charger les statistiques.'}</p>
      ) : !result.available ? <p role="status">Statistiques indisponibles pour ce profil.</p> : <>
        <p className="reading-statistics-range">Du {showDate(result.period.from)} au {showDate(result.period.to)} · {result.period.timeZone}</p>
        <ReadingTotals totals={result.totals} />
        {!hasActivity ? <p>Aucune activité observée pour cette période.</p> : null}
        {delta !== null ? <p className="reading-statistics-trend">{delta === 0 ? 'Même temps actif' : `${duration(Math.abs(delta))} de lecture en ${delta > 0 ? 'plus' : 'moins'}`} sur la période sélectionnée par rapport à la période précédente de même durée.</p> : null}
        <div className="reading-statistics-breakdown">
          <ReadingCalendar key={`${result.period.from}/${result.period.to}/${result.period.timeZone}`} period={result.period} days={result.days} />
          {result.genres.length ? <section className="reading-statistics-genres" aria-label="Temps par genre">
            <h4>Temps par genre</h4>
            <ul>{result.genres.map(row => <li key={row.genre ?? ''}><span>{row.genre ?? 'Sans genre'}</span><strong>{duration(row.activeMs)}</strong></li>)}</ul>
          </section> : null}
        </div>
      </>}
    </section>
  );
}
