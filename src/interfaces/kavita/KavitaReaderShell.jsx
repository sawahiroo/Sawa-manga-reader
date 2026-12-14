import { memo, useCallback, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Maximize2,
  MessageSquareText,
  Minus,
  Plus,
  Settings2,
  Square,
  X
} from 'lucide-react';
import useReaderController from './useReaderController.js';
import { ReaderPlaybackButton, ReaderPlaybackSpeed } from '../../reader/ReaderPlaybackControls.jsx';
import { ReaderOcrButton, ReaderOcrPanel, ReaderPosition } from '../../reader/ReaderAccessibility.jsx';
import { ReaderVisionButton, ReaderVisionPanel, useVisionVariants } from '../../reader/VisionReader.jsx';
import { useReaderFocus } from '../../reader/useReaderFocus.js';
import { ReaderRenderer } from './readerRenderers.jsx';
import KavitaTabsBar from './KavitaTabsBar.jsx';

function RangeField({ label, value, min, max, step = 1, suffix = '', onChange }) {
  return (
    <label className="kv-reader-range">
      <span>{label}<strong>{value}{suffix}</strong></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function ToggleField({ label, checked, onChange }) {
  return (
    <label className="kv-reader-toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function shortcutLabel(value, fallback) {
  return (Array.isArray(value) ? value.join('+') : value || fallback)
    .replaceAll('ArrowLeft', '←').replaceAll('ArrowRight', '→').replace('Escape', 'Échap');
}

function KavitaReaderShell({
  manga,
  chapter,
  chapters = [],
  annotations = [],
  initialPageIndex = 0,
  initialReaderState,
  readerIntent,
  autoHideUI,
  autoNextChapter,
  playbackSettings,
  onPlaybackSettingsChange,
  inputBlocked,
  visionAllowed,
  readerSettings,
  shortcuts,
  tabs = [],
  activeTabId,
  overlayPinned = false,
  onExit,
  onOpenChapter,
  onPrefetchChapterPages,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onReorderTabs,
  onTabContextMenu,
  onUpdateProgress,
  onReaderSettingsChange,
  onAddAnnotation,
  onDeleteAnnotation
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [visionOpen, setVisionOpen] = useState(false);
  const vision = useVisionVariants();
  const shellRef = useRef(null);
  const controller = useReaderController({
    manga,
    chapter,
    chapters,
    initialPageIndex,
    initialReaderState,
    readerIntent,
    autoHideUI,
    autoNextChapter,
    playbackSettings,
    onPlaybackSettingsChange,
    inputBlocked,
    readerSettings,
    shortcuts,
    overlayPinned,
    externalPanelOpen: helpOpen || ocrOpen || (visionOpen && visionAllowed),
    shellRef,
    onExit: visionOpen ? () => setVisionOpen(false) : ocrOpen ? () => setOcrOpen(false) : helpOpen ? () => setHelpOpen(false) : onExit,
    onOpenChapter,
    onPrefetchChapterPages,
    onUpdateProgress,
    onReaderSettingsChange
  });
  const panelId = visionOpen && visionAllowed ? 'reader-vision-panel' : ocrOpen ? 'reader-ocr-panel' : helpOpen ? 'kv-reader-help' : controller.settingsOpen
    ? 'kv-reader-settings' : controller.secondaryOpen ? 'kv-reader-notes' : null;
  const rememberOpener = useReaderFocus(shellRef, { ready: controller.pages.length > 0, panelId, blocked: inputBlocked });
  const pointerStartRef = useRef(null);
  const suppressStageClickRef = useRef(false);
  const [noteDraft, setNoteDraft] = useState('');
  const chapterAnnotations = annotations.filter((entry) => entry.chapterId === chapter.id);

  function toggleReaderPanel(event, panel) {
    rememberOpener(event);
    setHelpOpen(panel === 'help' && !helpOpen);
    setOcrOpen(panel === 'ocr' && !ocrOpen);
    setVisionOpen(panel === 'vision' && !visionOpen);
    controller.setSettingsOpen(panel === 'settings' && !controller.settingsOpen);
    controller.setSecondaryOpen(panel === 'notes' && !controller.secondaryOpen);
  }

  const handleStageClick = useCallback((event) => {
    if (suppressStageClickRef.current) {
      suppressStageClickRef.current = false;
      return;
    }
    if (event.target.closest('button, input, select, textarea, label, .kv-reader-settings, .kv-reader-secondary')) return;
    controller.setOverlaysVisible((value) => !value);
  }, [controller]);

  function handlePointerDown(event) {
    pointerStartRef.current = null;
    if (panelId || !controller.swipeEnabled) return;
    if (event.target.closest('button, input, select, textarea, label, .kv-tabsbar, .kv-reader-settings, .kv-reader-secondary')) return;
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerUp(event) {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || !controller.swipeEnabled) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 70 || Math.abs(deltaX) < Math.abs(deltaY)) return;
    suppressStageClickRef.current = true;
    if (deltaX < 0) controller.next();
    else controller.previous();
  }

  async function addBookmark() {
    await onAddAnnotation?.({
      mangaId: manga.id,
      chapterId: chapter.id,
      pageIndex: controller.pageIndex,
      label: `Page ${controller.pageIndex + 1}`,
      note: noteDraft.trim()
    });
    setNoteDraft('');
  }

  return (
    <section
      ref={shellRef}
      tabIndex={-1}
      aria-label={`Lecteur · ${manga.displayTitle || manga.name} · ${chapter.displayTitle || chapter.name}`}
      className={`kv-reader-shell ${controller.overlaysVisible ? 'has-overlays' : ''}`}
      data-reader-interface="kavita"
      onClick={handleStageClick}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <ReaderPosition pageIndex={controller.pageIndex} pageCount={controller.pages.length} frame={controller.frame}
        paged={controller.mode !== 'webtoon'} announce={!controller.playback.playing} />
      <div className="kv-reader-canvas">
        <ReaderRenderer
          pages={vision.displayPages(controller.pages)}
          pageIndex={controller.pageIndex}
          mode={controller.mode}
          fitMode={controller.fitMode}
          zoom={controller.zoom}
          brightness={controller.brightness}
          widthOverride={controller.widthOverride}
          splitDirection={controller.splitDirection}
          frame={controller.frame}
          emulateBook={controller.emulateBook}
          onLastPageReady={controller.onLastPageReady}
          webtoonRootRef={controller.webtoonRootRef}
        />
      </div>

      <div className="kv-reader-top-chrome">
        <KavitaTabsBar
          tabs={tabs}
          activeTabId={activeTabId}
          onSelectTab={onSelectTab}
          onCloseTab={onCloseTab}
          onNewTab={onNewTab}
          onReorderTabs={onReorderTabs}
          onContextMenu={onTabContextMenu}
          compact
        />
        <header className="kv-reader-top-overlay">
        <button type="button" className="kv-reader-overlay-button" onClick={onExit} title="Quitter"><ArrowLeft size={19} /></button>
        <div className="kv-reader-title">
          <strong>{manga.displayTitle || manga.name}</strong>
          <span>{chapter.displayTitle || chapter.name} · progression serie {manga.progressPercent || 0}%</span>
        </div>
        <div className="kv-reader-overlay-actions">
          <button
            type="button"
            className="kv-reader-overlay-button"
            title="Aide"
            aria-label="Aide"
            aria-expanded={helpOpen}
            aria-controls="kv-reader-help"
            onClick={(event) => toggleReaderPanel(event, 'help')}
          ><HelpCircle size={18} /></button>
          <button type="button" className="kv-reader-overlay-button" onClick={addBookmark} title="Ajouter un repere"><Bookmark size={18} /></button>
          <button type="button" className="kv-reader-overlay-button" onClick={() => window.mangaAPI.minimizeWindow()} title="Minimiser"><Minus size={18} /></button>
          <button type="button" className="kv-reader-overlay-button" onClick={() => window.mangaAPI.toggleMaximizeWindow()} title="Agrandir"><Square size={15} /></button>
          <button type="button" className="kv-reader-overlay-button" onClick={() => window.mangaAPI.closeWindow()} title="Fermer"><X size={18} /></button>
        </div>
        </header>
      </div>

      <footer className="kv-reader-bottom-overlay">
        <div className="kv-reader-navigation">
          <button type="button" className="kv-reader-overlay-button" aria-label="Page précédente" onClick={controller.previous} disabled={!controller.previousChapter && controller.pageIndex <= 0}><ChevronLeft size={20} /></button>
          <span>{controller.pageIndex + 1}</span>
          <input
            aria-label="Aller à une page"
            aria-valuetext={`Page ${controller.pageIndex + 1} sur ${controller.pages.length}`}
            type="range"
            min="0"
            max={Math.max(0, controller.pages.length - 1)}
            value={controller.pageIndex}
            onChange={(event) => controller.goToPage(Number(event.target.value))}
          />
          <span>{controller.pages.length}</span>
          <button type="button" className="kv-reader-overlay-button" aria-label="Page suivante" onClick={controller.next} disabled={!controller.nextChapter && controller.atChapterEnd}><ChevronRight size={20} /></button>
        </div>
        <div className="kv-reader-bottom-actions">
          <ReaderPlaybackButton className="kv-reader-overlay-button" playback={controller.playback} shortcut={shortcuts?.toggleAutoPlayback} />
          <ReaderOcrButton className="kv-reader-overlay-button" open={ocrOpen} onClick={(event) => toggleReaderPanel(event, 'ocr')} />
          {visionAllowed && <ReaderVisionButton className="kv-reader-overlay-button" open={visionOpen}
            onClick={(event) => toggleReaderPanel(event, 'vision')} />}
          <button type="button" className="kv-reader-overlay-button" onClick={() => controller.setZoom(controller.zoom - 0.1)} title="Dezoomer"><Minus size={18} /></button>
          <span className="kv-reader-zoom-label">{Math.round(controller.zoom * 100)}%</span>
          <button type="button" className="kv-reader-overlay-button" onClick={() => controller.setZoom(controller.zoom + 0.1)} title="Zoomer"><Plus size={18} /></button>
          <button type="button" className="kv-reader-overlay-button" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} title="Plein ecran"><Maximize2 size={18} /></button>
          <button type="button" className="kv-reader-overlay-button" aria-expanded={controller.secondaryOpen}
            onClick={(event) => toggleReaderPanel(event, 'notes')} title="Notes et reperes"><MessageSquareText size={18} /></button>
          <button type="button" className={`kv-reader-overlay-button ${controller.settingsOpen ? 'is-active' : ''}`} aria-expanded={controller.settingsOpen}
            onClick={(event) => toggleReaderPanel(event, 'settings')} title="Reglages"><Settings2 size={18} /></button>
        </div>
      </footer>

      {helpOpen ? (
        <aside id="kv-reader-help" className="kv-reader-secondary" aria-labelledby="kv-reader-help-title" onClick={(event) => event.stopPropagation()}>
          <div className="kv-reader-settings-header">
            <strong id="kv-reader-help-title">Raccourcis de lecture</strong>
            <button type="button" className="kv-reader-overlay-button" data-reader-panel-start aria-label="Fermer l’aide" onClick={() => setHelpOpen(false)}><X size={16} /></button>
          </div>
          <dl className="kv-reader-help-list">
            <dt>Page précédente / suivante</dt><dd><kbd>{shortcutLabel(shortcuts?.prevPage, 'ArrowLeft')}</kbd> <kbd>{shortcutLabel(shortcuts?.nextPage, 'ArrowRight')}</kbd></dd>
            <dt>Chapitre précédent / suivant</dt><dd><kbd>{shortcutLabel(shortcuts?.prevChapter, 'Ctrl+ArrowLeft')}</kbd> <kbd>{shortcutLabel(shortcuts?.nextChapter, 'Ctrl+ArrowRight')}</kbd></dd>
            <dt>Masquer ou afficher les commandes</dt><dd><kbd>{shortcutLabel(shortcuts?.toggleUI, 'H')}</kbd></dd>
            <dt>Lecture automatique</dt><dd><kbd>{shortcutLabel(shortcuts?.toggleAutoPlayback, 'P')}</kbd> ou Menu sur la manette</dd>
            <dt>Pages à la manette</dt><dd>Croix directionnelle, LB / RB</dd>
            <dt>Plein écran</dt><dd><kbd>{shortcutLabel(shortcuts?.toggleFullscreen, 'F')}</kbd></dd>
            <dt>Quitter la lecture</dt><dd><kbd>{shortcutLabel(shortcuts?.exitReader, 'Escape')}</kbd></dd>
          </dl>
        </aside>
      ) : null}

      {controller.settingsOpen ? (
        <aside id="kv-reader-settings" className="kv-reader-settings" aria-label="Réglages de lecture" onClick={(event) => event.stopPropagation()}>
          <div className="kv-reader-settings-header">
            <strong>Réglages de lecture</strong>
            <button type="button" className="kv-reader-overlay-button" data-reader-panel-start onClick={() => controller.setSettingsOpen(false)}
              aria-label="Fermer les réglages"><X size={16} /></button>
          </div>
          <div className="kv-reader-settings-grid">
            <label>
              <span>Decoupage</span>
              <select value={controller.splitDirection} onChange={(event) => controller.setSplitDirection(event.target.value)}>
                <option value="none">Desactive</option>
                <option value="left">Gauche puis droite</option>
                <option value="right">Droite puis gauche</option>
              </select>
            </label>
            <label>
              <span>Mise a l echelle</span>
              <select value={controller.fitMode} onChange={(event) => controller.setFitMode(event.target.value)}>
                <option value="fit-height">Hauteur</option>
                <option value="fit-width">Largeur</option>
                <option value="original">Taille originale</option>
              </select>
            </label>
            <label>
              <span>Disposition</span>
              <select value={controller.mode} onChange={(event) => controller.setMode(event.target.value)}>
                <option value="single">Page simple</option>
                <option value="double-ltr">Double LTR</option>
                <option value="double-rtl">Double manga RTL</option>
                <option value="split">Image decoupee</option>
                <option value="webtoon">Webtoon</option>
              </select>
            </label>
            <label className="reader-playback-setting">
              Vitesse de lecture automatique
              <ReaderPlaybackSpeed playback={controller.playback} />
            </label>
            <RangeField label="Luminosite" value={controller.brightness} min={20} max={140} suffix="%" onChange={controller.setBrightness} />
            <RangeField label="Largeur forcee" value={controller.widthOverride} min={0} max={100} suffix="%" onChange={controller.setWidthOverride} />
            <ToggleField label="Fermer automatiquement" checked={controller.autoClose} onChange={controller.setAutoClose} />
            <ToggleField label="Gestes de swipe" checked={controller.swipeEnabled} onChange={controller.setSwipeEnabled} />
            <ToggleField label="Emuler un livre" checked={controller.emulateBook} onChange={controller.setEmulateBook} />
            <ToggleField label="Decalage de page" checked={controller.pageOffset} onChange={controller.setPageOffset} />
          </div>
        </aside>
      ) : null}

      {ocrOpen && <ReaderOcrPanel key={`${chapter.id}:${controller.pageIndex}`} chapterId={chapter.id} pageIndex={controller.pageIndex} onClose={() => setOcrOpen(false)} />}
      {visionOpen && visionAllowed && <ReaderVisionPanel chapterId={chapter.id} pages={controller.pages} pageIndex={controller.pageIndex}
        onGoToPage={controller.goToPage} onApply={vision.apply} applied={vision.variants.has(controller.pageIndex)}
        defaultDirection={controller.mode === 'double-rtl' || controller.splitDirection === 'right' ? 'rtl' : 'ltr'}
        onClose={() => setVisionOpen(false)} />}
      {controller.secondaryOpen ? (
        <aside id="kv-reader-notes" className="kv-reader-secondary" aria-label="Repères et notes" onClick={(event) => event.stopPropagation()}>
          <div className="kv-reader-settings-header">
            <strong>Notes et repères</strong>
            <button type="button" className="kv-reader-overlay-button" data-reader-panel-start onClick={() => controller.setSecondaryOpen(false)}
              aria-label="Fermer les notes"><X size={16} /></button>
          </div>
          <textarea aria-label="Note pour cette page" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="Note pour cette page..." rows="3" />
          <button type="button" className="kv-reader-save-note" onClick={addBookmark}>Ajouter le repere</button>
          <div className="kv-reader-note-list">
            {chapterAnnotations.map((annotation) => (
              <article key={annotation.id}>
                <button type="button" onClick={() => controller.goToPage(Number(annotation.pageIndex || 0))}>
                  <strong>{annotation.label || `Page ${Number(annotation.pageIndex || 0) + 1}`}</strong>
                  <span>{annotation.note || 'Sans note'}</span>
                </button>
                <button type="button" onClick={() => onDeleteAnnotation?.(manga.id, annotation.id)}>Supprimer</button>
              </article>
            ))}
          </div>
        </aside>
      ) : null}
    </section>
  );
}

export default memo(KavitaReaderShell);
