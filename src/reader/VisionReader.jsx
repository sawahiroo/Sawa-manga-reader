import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { createPanelFromDrag, normalizePanel, orderVisionPanels } from '../utils/guidedView.js';
import { renderPdfPageToCanvas } from '../utils/pdf.js';
import './visionReader.css';

const INITIAL_OPTIONS = { preset: 'manga-scan' };
const PRESETS = { 'manga-scan': 'Scan manga', 'vintage-comics': 'Comics ancien', 'webtoon-clean': 'Webtoon',
  'line-art': 'Traits encrés', custom: 'Personnalisé' };
const BLOB_BUDGET = 40 * 1024 * 1024;
const MAX_CASES = 64;

async function rasterize(page, signal) {
  if (page?.sourceType !== 'pdf') return undefined;
  const canvas = document.createElement('canvas');
  await renderPdfPageToCanvas({ canvas, filePath: page.path, pageNumber: page.pdfPageNumber,
    maxWidth: 1400, maxHeight: 2400, pixelRatio: 1, signal });
  signal.throwIfAborted();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Aperçu PDF indisponible.');
  return new Uint8Array(await blob.arrayBuffer());
}

export function ReaderVisionButton({ className = '', open, onClick, ...attributes }) {
  return <button type="button" className={className} title="Vision" aria-label="Vision"
    aria-expanded={open} aria-controls={open ? 'reader-vision-panel' : undefined} onClick={onClick} {...attributes}>
    <ScanLine size={17} aria-hidden="true" />
  </button>;
}

export function useVisionVariants() {
  const [variants, setVariants] = useState(new Map());
  const urls = useRef(new Map());
  useEffect(() => () => {
    for (const { url } of urls.current.values()) URL.revokeObjectURL(url);
    urls.current.clear();
  }, []);

  function apply(pageIndex, blob) {
    const stored = urls.current;
    const previous = stored.get(pageIndex);
    if (previous) URL.revokeObjectURL(previous.url);
    stored.delete(pageIndex);
    if (blob?.size && blob.size <= BLOB_BUDGET) stored.set(pageIndex, { url: URL.createObjectURL(blob), size: blob.size });
    let size = [...stored.values()].reduce((total, item) => total + item.size, 0);
    while (size > BLOB_BUDGET) {
      const oldest = stored.keys().next().value;
      const value = stored.get(oldest);
      size -= value.size;
      URL.revokeObjectURL(value.url);
      stored.delete(oldest);
    }
    setVariants(new Map(stored));
  }

  function displayPages(pages) {
    if (variants.size === 0) return pages;
    return pages.map((page, index) => variants.has(index)
      ? { ...page, src: variants.get(index).url, sourceType: 'image', path: null } : page);
  }

  return { displayPages, apply, variants };
}

function usePageImage(page) {
  const [pdf, setPdf] = useState(null);
  useEffect(() => {
    if (page?.sourceType !== 'pdf') return undefined;
    const controller = new AbortController();
    let url = '';
    rasterize(page, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(new Blob([result], { type: 'image/png' }));
      setPdf({ page, url });
    }).catch(() => { if (!controller.signal.aborted) setPdf({ page, error: 'Aperçu PDF indisponible.' }); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [page]);
  return page?.sourceType === 'pdf'
    ? (pdf?.page === page ? pdf : {})
    : { url: page?.src };
}

function CaseImage({ src, panel, focused, panels, draft, selected, editing, onDraw, onSelect }) {
  const [dimensions, setDimensions] = useState(null);
  const drawing = useRef(null);
  if (!src) return null;
  const size = dimensions?.src === src ? dimensions : null;
  const crop = panel && focused && !editing && size;
  const ratio = crop ? size.width * panel.width / (size.height * panel.height) : 1;
  return <div className="vision-image-stage">
    <div className={`vision-case-image ${crop ? 'is-zoomed' : ''} ${editing ? 'is-editing' : ''}`}
      style={crop ? { aspectRatio: ratio, width: `min(100%, ${58 * ratio}vh)` } : undefined}
      onPointerDown={(event) => {
        if (!editing || event.button !== 0 || !size) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        event.currentTarget.setPointerCapture(event.pointerId);
        drawing.current = { x: event.clientX, y: event.clientY, bounds };
      }}
      onPointerMove={(event) => {
        const start = drawing.current;
        if (start) onDraw(createPanelFromDrag(start, { x: event.clientX, y: event.clientY }, start.bounds, panels.length), false);
      }}
      onPointerUp={(event) => {
        const start = drawing.current;
        drawing.current = null;
        if (start) onDraw(createPanelFromDrag(start, { x: event.clientX, y: event.clientY }, start.bounds, panels.length), true);
      }}
      onPointerCancel={() => { drawing.current = null; onDraw(null, false); }}>
      <img src={src} alt={crop ? 'Case agrandie' : 'Page avec repères de cases'} draggable={false}
        onLoad={(event) => setDimensions({ src, width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        style={crop ? { width: `${10000 / panel.width}%`, left: `${-100 * panel.x / panel.width}%`,
          top: `${-100 * panel.y / panel.height}%` } : undefined} />
      {!crop && panels.map((caseBox, index) => <button key={caseBox.id} type="button"
        className="vision-case-marker" aria-label={`Case ${index + 1}`} aria-pressed={selected === caseBox.id}
        style={caseStyle(caseBox)}
        onPointerDown={event => event.stopPropagation()} onClick={() => onSelect(caseBox.id)}>
        {index + 1}
      </button>)}
      {draft && <span className="vision-case-marker vision-case-draft" style={caseStyle(draft)} />}
    </div>
  </div>;
}

function caseStyle(panel) {
  return { left: `${panel.x}%`, top: `${panel.y}%`, width: `${panel.width}%`, height: `${panel.height}%` };
}

function RestoreOptions({ options, setOptions, busy }) {
  function change(key, value) { setOptions(previous => ({ ...previous, [key]: value })); }
  return <>
    <label>Préréglage <select value={options.preset} disabled={busy}
      onChange={event => setOptions({ preset: event.target.value })}>
      {Object.entries(PRESETS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label>
    <details className="vision-options">
      <summary>Ajustements de restauration</summary>
      <div className="vision-controls">
        {Object.entries({ exposure: 'Luminosité', contrast: 'Contraste', denoise: 'Réduction du bruit', deblock: 'Artefacts JPEG' })
          .map(([key, label]) => <label key={key}>{label} <input type="number" disabled={busy} value={options[key] ?? ''}
            placeholder="Préréglage" min={key === 'exposure' || key === 'contrast' ? -50 : 0}
            max={key === 'exposure' || key === 'contrast' ? 50 : 100} onChange={(event) => change(key,
              event.target.value === '' ? undefined : Number(event.target.value))} /></label>)}
        <label>Agrandissement <select disabled={busy} value={options.upscale ?? 1}
          onChange={event => change('upscale', Number(event.target.value))}>
          <option value={1}>1×</option><option value={1.5}>1,5×</option><option value={2}>2×</option>
        </select></label>
        {Object.entries({ cropMargins: 'Rogner les marges', deskew: 'Redresser', preserveLines: 'Préserver les traits',
          splitDoublePage: 'Séparer les doubles pages' }).map(([key, label]) => <label key={key}>
          <select disabled={busy} aria-label={label} value={options[key] === undefined ? '' : String(options[key])}
            onChange={event => change(key, event.target.value === '' ? undefined : event.target.value === 'true')}>
            <option value="">Préréglage</option><option value="true">Oui</option><option value="false">Non</option>
          </select> {label}</label>)}
        {options.preset === 'line-art' && <label><input type="checkbox" disabled={busy} checked={Boolean(options.useModel)}
          onChange={event => change('useModel', event.target.checked)} /> Modèle local</label>}
      </div>
    </details>
  </>;
}

export function ReaderVisionPanel({ chapterId, pages, pageIndex, onGoToPage, onApply, applied, onClose, defaultDirection = 'ltr' }) {
  const [tab, setTab] = useState('panels');
  const [direction, setDirection] = useState(defaultDirection);
  const [options, setOptions] = useState(INITIAL_OPTIONS);
  const [rawPanels, setRawPanels] = useState({});
  const [correction, setCorrection] = useState(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [focused, setFocused] = useState(true);
  const [draft, setDraft] = useState(null);
  const [restored, setRestored] = useState(null);
  const [part, setPart] = useState(0);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const operationRef = useRef(null);
  const dialogRef = useRef(null);
  const previewRef = useRef([]);
  const page = pages[pageIndex];
  const source = usePageImage(page);
  const pageCorrection = correction?.pageIndex === pageIndex ? correction : null;
  const detected = rawPanels[pageIndex];
  const unordered = pageCorrection?.value?.panels ?? detected?.panels ?? [];
  const panels = pageCorrection?.value?.manualOrder ? unordered : orderVisionPanels(unordered, direction);
  const activePanel = panels.find(item => item.id === selected) || panels[0];
  const panelIndex = activePanel ? panels.findIndex(item => item.id === activePanel.id) : -1;
  const preview = restored?.pageIndex === pageIndex ? restored : null;

  function releasePreview() {
    previewRef.current.forEach(url => URL.revokeObjectURL(url));
    previewRef.current = [];
  }

  function cancel() {
    const active = operationRef.current;
    active?.controller.abort();
    if (active?.requestId) window.mangaAPI.cancelVisionPage(active.requestId);
  }

  useEffect(() => () => { cancel(); releasePreview(); }, []);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    setSelected(null);
    setEditing(false);
    setDraft(null);
    setPart(0);
    window.mangaAPI.getVisionCorrection({ chapterId, pageIndex }).then(response => {
      if (!active) return;
      if (!response.ok) setError(response.error);
      else setCorrection({ pageIndex, value: response.correction });
    }).catch(() => { if (active) setError('Correction manuelle indisponible.'); });
    return () => { active = false; };
  }, [chapterId, pageIndex]);

  async function process(indices, operation) {
    if (operationRef.current || !indices.length) return;
    const active = { controller: new AbortController(), requestId: null };
    operationRef.current = active;
    const { signal } = active.controller;
    setBusy({ done: 0, total: indices.length });
    setError('');
    setMessage('');
    let successes = 0;
    let failures = 0;
    let failure = '';
    try {
      for (const index of indices) {
        if (signal.aborted) break;
        try {
          const raster = pages[index]?.sourceType === 'pdf' ? await rasterize(pages[index], signal) : undefined;
          if (signal.aborted) break;
          active.requestId = crypto.randomUUID();
          const response = await window.mangaAPI.runVisionPage({ requestId: active.requestId, chapterId, pageIndex: index,
            operation, background: indices.length > 1, options: { ...options, direction }, raster });
          if (signal.aborted) break;
          if (!response.ok) throw new Error(response.error || 'Traitement Vision indisponible.');
          const { result } = response;
          if (operation === 'panels') {
            setRawPanels(previous => ({ ...previous, [index]: {
              panels: result.panels.map((panel, order) => normalizePanel(panel, order)), cached: result.cached
            } }));
          } else if (index === pageIndex) {
            releasePreview();
            const images = result.images.map(image => {
              const blob = new Blob([image.bytes], { type: 'image/png' });
              const url = URL.createObjectURL(blob);
              previewRef.current.push(url);
              return { blob, url, part: image.part };
            });
            setRestored({ pageIndex: index, images, inference: result.inference, cached: result.cached });
            setPart(0);
          }
          successes += 1;
        } catch (issue) {
          if (signal.aborted) break;
          failures += 1;
          failure = issue.message;
        }
        setBusy({ done: successes + failures, total: indices.length });
      }
      if (signal.aborted) setMessage(`Traitement annulé · ${successes} page(s) traitée(s).`);
      else if (failures) setError(`${successes} page(s) traitée(s), ${failures} échec(s). ${failure}`);
      else setMessage(`${successes} page(s) traitée(s).`);
    } finally { operationRef.current = null; setBusy(null); }
  }

  async function save(nextPanels, manualOrder, nextSelection = null) {
    if (busy || !pageCorrection) return;
    setBusy({ saving: true });
    setError('');
    try {
      const response = await window.mangaAPI.saveVisionCorrection({ chapterId, pageIndex, panels: nextPanels,
        revision: pageCorrection.value?.revision || 0, manualOrder });
      if (!response.ok) throw new Error(response.error || 'Enregistrement indisponible.');
      setCorrection({ pageIndex, value: response.correction });
      setSelected(nextSelection);
      setMessage('Correction enregistrée.');
    } catch (issue) { setError(issue.message); }
    finally { setBusy(null); }
  }

  function moveCase(delta) {
    if (panelIndex < 0 || !panels[panelIndex + delta]) return;
    const updated = [...panels];
    const [item] = updated.splice(panelIndex, 1);
    updated.splice(panelIndex + delta, 0, item);
    void save(updated, true, item.id);
  }

  function selectCase(delta) {
    const next = panels[panelIndex + delta];
    if (next) setSelected(next.id);
  }

  function handleDraw(panel, commit) {
    setDraft(commit ? null : panel);
    if (commit && panel && panels.length < MAX_CASES) {
      void save([...panels, panel], pageCorrection?.value?.manualOrder === true, panel.id);
    }
  }

  const locked = Boolean(busy);
  const onChapter = () => process(pages.map((_, index) => index), tab === 'panels' ? 'panels' : 'restore');
  return <dialog ref={dialogRef} id="reader-vision-panel" className="reader-vision-panel" aria-labelledby="reader-vision-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}
    onKeyDown={(event) => {
      if (tab !== 'panels' || locked || event.target.matches('input, select, textarea')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        selectCase((event.key === 'ArrowRight' ? 1 : -1) * (direction === 'rtl' ? -1 : 1));
      }
    }}>
    <header className="vision-controls vision-head">
      <h2 id="reader-vision-title">Vision</h2>
      <button type="button" className="ghost-button" data-reader-panel-start onClick={onClose}>Fermer Vision</button>
    </header>
    <div className="vision-controls">
      <button type="button" className="ghost-button" aria-pressed={tab === 'panels'} disabled={locked} onClick={() => setTab('panels')}>Cases</button>
      <button type="button" className="ghost-button" aria-pressed={tab === 'restore'} disabled={locked} onClick={() => setTab('restore')}>Restauration</button>
      <label>Sens <select disabled={locked} value={direction} onChange={event => { setDirection(event.target.value); setSelected(null); }}>
        <option value="ltr">Gauche → droite</option><option value="rtl">Droite → gauche</option>
      </select></label>
      <button type="button" className="ghost-button" aria-label="Page précédente dans Vision" disabled={locked || pageIndex === 0}
        onClick={() => onGoToPage(pageIndex - 1)}>Page précédente</button>
      <span>Page {pageIndex + 1} / {pages.length}</span>
      <button type="button" className="ghost-button" aria-label="Page suivante dans Vision" disabled={locked || pageIndex >= pages.length - 1}
        onClick={() => onGoToPage(pageIndex + 1)}>Page suivante</button>
    </div>
    {tab === 'restore' && <RestoreOptions options={options} setOptions={setOptions} busy={locked} />}
    <div className="vision-controls">
      <button type="button" className="ghost-button" disabled={locked || !page}
        onClick={() => process([pageIndex], tab === 'panels' ? 'panels' : 'restore')}>
        {tab === 'panels' ? 'Détecter les cases de la page' : 'Restaurer la page'}
      </button>
      <button type="button" className="ghost-button" disabled={locked || pages.length === 0} onClick={onChapter}>
        {tab === 'panels' ? 'Analyser le chapitre' : 'Restaurer le chapitre'}
      </button>
      {busy && !busy.saving && <button type="button" className="ghost-button" onClick={cancel}>Annuler le traitement</button>}
      <span role="status">{busy?.saving ? 'Enregistrement…' : busy ? `${busy.done} / ${busy.total} pages traitées` : message}</span>
    </div>
    {error && <p role="alert">{error}</p>}
    {source.error && <p role="alert">{source.error}</p>}
    {tab === 'panels' ? <>
      <div className="vision-controls">
        <button type="button" className="ghost-button" disabled={locked || panelIndex <= 0} onClick={() => selectCase(-1)}>Case précédente</button>
        <span aria-live="polite">{panelIndex >= 0 ? `Case ${panelIndex + 1} / ${panels.length}` : 'Aucune case repérée'}</span>
        <button type="button" className="ghost-button" disabled={locked || panelIndex < 0 || panelIndex >= panels.length - 1}
          onClick={() => selectCase(1)}>Case suivante</button>
        <button type="button" className="ghost-button" disabled={!activePanel || editing}
          aria-pressed={focused && !editing} onClick={() => setFocused(!focused)}>Agrandir la case</button>
        <button type="button" className="ghost-button" disabled={locked || !pageCorrection} aria-pressed={editing}
          onClick={() => { setEditing(!editing); setFocused(true); }}>
          {editing ? 'Terminer la correction' : 'Corriger les cases'}
        </button>
        {pageCorrection?.value && <span>Correction manuelle</span>}
        {!pageCorrection?.value && detected?.cached && <span>Détection en cache</span>}
      </div>
      {editing && <div className="vision-controls">
        <span>Trace un rectangle sur la page pour ajouter une case.</span>
        <button type="button" className="ghost-button" disabled={locked || panelIndex <= 0} onClick={() => moveCase(-1)}>Avancer dans l’ordre</button>
        <button type="button" className="ghost-button" disabled={locked || panelIndex < 0 || !panels[panelIndex + 1]}
          onClick={() => moveCase(1)}>Reculer dans l’ordre</button>
        <button type="button" className="ghost-button" disabled={locked || !activePanel}
          onClick={() => save(panels.filter(item => item.id !== activePanel.id), pageCorrection.value?.manualOrder === true)}>
          Supprimer la case
        </button>
        <button type="button" className="ghost-button" disabled={locked || !panels.length} onClick={() => save([], false)}>Vider la page</button>
        {detected?.panels.length > 0 && pageCorrection.value && <button type="button" className="ghost-button"
          disabled={locked} onClick={() => save(orderVisionPanels(detected.panels, direction), false)}>Enregistrer la détection</button>}
      </div>}
      <CaseImage key={pageIndex} src={source.url} panel={activePanel} focused={focused} panels={panels} draft={draft}
        selected={activePanel?.id} editing={editing && !locked} onDraw={handleDraw} onSelect={setSelected} />
    </> : <>
      {preview?.images.length > 1 && <div className="vision-controls" role="group" aria-label="Moitiés de la double page">
        {preview.images.map((image, index) => <button key={image.part} type="button" className="ghost-button"
          aria-pressed={part === index} onClick={() => setPart(index)}>{image.part === 'left' ? 'Moitié gauche' : 'Moitié droite'}</button>)}
      </div>}
      <div className="vision-comparison">
        {source.url && <figure><figcaption>Original</figcaption><img src={source.url} alt="Page originale" /></figure>}
        {preview?.images[part] && <figure><figcaption>Variante</figcaption><img src={preview.images[part].url} alt="Page restaurée" /></figure>}
      </div>
      {preview?.inference && <p data-vision-inference={preview.inference.provider || preview.inference.reason}>{preview.inference.status === 'ok'
        ? `Modèle local · ${preview.inference.provider.toUpperCase()}` : 'Traitement classique appliqué. Modèle local indisponible pour cette page.'}</p>}
      {preview?.cached && <p>Variante en cache</p>}
      <div className="vision-controls">
        {preview?.images[part] && <button type="button" className="ghost-button" disabled={locked}
          onClick={() => { onApply(pageIndex, preview.images[part].blob); setMessage('Variante appliquée dans le lecteur.'); }}>Appliquer dans le lecteur</button>}
        {applied && <button type="button" className="ghost-button" disabled={locked}
          onClick={() => { onApply(pageIndex, null); setMessage('Page originale rétablie dans le lecteur.'); }}>Revenir à l’original</button>}
      </div>
    </>}
  </dialog>;
}
