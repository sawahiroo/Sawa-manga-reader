import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { adjacentChapters, buildReadingProgress, createReadingLayout, getReaderPages, resolveReaderMode } from '../reader/readingEngine.js';
import { measureLeadingPage, pageTop, scrollWebtoonWithCommand } from '../reader/viewport.js';
import { useReaderPlayback } from '../reader/useReaderPlayback.js';
import { useReaderCommands } from '../reader/useReaderCommands.js';
import { ReaderPlaybackButton, ReaderPlaybackSpeed } from '../reader/ReaderPlaybackControls.jsx';
import { ReaderOcrButton, ReaderOcrPanel, ReaderPosition } from '../reader/ReaderAccessibility.jsx';
import { hasReaderControlFocus, useReaderFocus } from '../reader/useReaderFocus.js';
import { useWebtoonViewport } from '../reader/useWebtoonViewport.js';
import { useChapterPrefetch } from '../reader/useChapterPrefetch.js';
import { useReaderProgressReporter } from '../reader/useReaderProgressReporter.js';
import { isWebtoonAtEnd, useContinuousReading } from '../utils/useContinuousReading.js';
import { ReaderVisionButton, ReaderVisionPanel, useVisionVariants } from '../reader/VisionReader.jsx';
import MediaAsset from './MediaAsset.jsx';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  BookIcon,
  FullscreenIcon,
  LayoutGridIcon,
  ScrollIcon,
  SettingsIcon,
  PinIcon,
  ZoomInIcon,
  ZoomOutIcon
} from './Icons.jsx';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;
const AUTO_HIDE_DELAY = 3000;
export const HORIZON_READER_TOOL_IDS = Object.freeze([
  'exit',
  'bookmark',
  'notes',
  'guided-view',
  'settings',
  'fullscreen'
]);
const DEFAULT_VISUAL_PREFS = Object.freeze({
  enabled: false,
  preset: 'custom',
  contrast: 0,
  sharpen: 0,
  denoise: 0,
  moireReduction: 0,
  autoCrop: false
});
const VISUAL_PRESETS = Object.freeze({
  'manga-scan': {
    enabled: true,
    preset: 'manga-scan',
    contrast: 12,
    sharpen: 16,
    denoise: 5,
    moireReduction: 8,
    autoCrop: false
  },
  'vintage-comics': {
    enabled: true,
    preset: 'vintage-comics',
    contrast: 18,
    sharpen: 10,
    denoise: 2,
    moireReduction: 4,
    autoCrop: true
  },
  'webtoon-clean': {
    enabled: true,
    preset: 'webtoon-clean',
    contrast: 8,
    sharpen: 8,
    denoise: 14,
    moireReduction: 3,
    autoCrop: false
  }
});
const VISUAL_PRESET_OPTIONS = [
  { key: 'manga-scan', label: 'Manga Scan' },
  { key: 'vintage-comics', label: 'Vintage Comics' },
  { key: 'webtoon-clean', label: 'Webtoon Clean' },
  { key: 'custom', label: 'Custom' }
];

function clampZoom(value) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value.toFixed(2))));
}

function clampVisualValue(value, min, max) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return min;
  return Math.min(max, Math.max(min, Math.round(numeric)));
}

function normalizeVisualPrefs(input = {}) {
  return {
    enabled: Boolean(input?.enabled),
    preset: typeof input?.preset === 'string' && input.preset.trim()
      ? input.preset.trim()
      : DEFAULT_VISUAL_PREFS.preset,
    contrast: clampVisualValue(input?.contrast ?? DEFAULT_VISUAL_PREFS.contrast, -20, 40),
    sharpen: clampVisualValue(input?.sharpen ?? DEFAULT_VISUAL_PREFS.sharpen, 0, 30),
    denoise: clampVisualValue(input?.denoise ?? DEFAULT_VISUAL_PREFS.denoise, 0, 30),
    moireReduction: clampVisualValue(input?.moireReduction ?? DEFAULT_VISUAL_PREFS.moireReduction, 0, 30),
    autoCrop: Boolean(input?.autoCrop)
  };
}

function getVisualPresetLabel(preset) {
  return VISUAL_PRESET_OPTIONS.find((option) => option.key === preset)?.label || 'Custom';
}

function buildVisualFilter(prefs) {
  if (!prefs?.enabled) return 'none';
  const contrast = Math.max(0.7, 1 + (Number(prefs.contrast || 0) / 100));
  const blur = Math.max(0, ((Number(prefs.denoise || 0) * 0.018) + (Number(prefs.moireReduction || 0) * 0.012)));
  const brightness = Math.max(0.92, 1 + (Number(prefs.sharpen || 0) / 250));
  const saturate = Math.max(0.9, 1 - (Number(prefs.moireReduction || 0) / 220) + (Number(prefs.sharpen || 0) / 280));
  return [
    `contrast(${contrast.toFixed(2)})`,
    `brightness(${brightness.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    blur > 0 ? `blur(${blur.toFixed(2)}px)` : null
  ].filter(Boolean).join(' ');
}

function ReaderView({
  manga,
  chapter,
  chapters = [],
  annotations = [],
  experimentalFeatures = {},
  visionAllowed = false,
  focusToken,
  initialPageIndex,
  initialReaderState,
  readerIntent,
  entryNotice,
  preferredMode,
  preferredFitMode,
  preferredZoom = 1,
  autoHideUI = false,
  autoNextChapter = false,
  playbackSettings,
  onPlaybackSettingsChange,
  shortcuts,
  inputBlocked,
  controlsHideMs = AUTO_HIDE_DELAY,
  visualVariant = 'classic',
  onExit,
  onOpenChapter,
  onPrefetchChapterPages,
  onUpdateProgress,
  onAddAnnotation,
  onDeleteAnnotation,
  onContextMenu
}) {
  const [mode, setMode] = useState(() => resolveReaderMode(initialReaderState?.mode, preferredMode));
  const [currentPageIndex, setCurrentPageIndex] = useState(initialPageIndex ?? 0);
  const [zoom, setZoom] = useState(clampZoom(initialReaderState?.zoom || preferredZoom || 1));
  const [uiHidden, setUiHidden] = useState(false);
  const [fitMode, setFitMode] = useState(initialReaderState?.fitMode || preferredFitMode || 'fit-width');
  const [notesOpen, setNotesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [visionOpen, setVisionOpen] = useState(false);
  const vision = useVisionVariants();
  const [noteDraft, setNoteDraft] = useState('');
  const [readerNotice, setReaderNotice] = useState(entryNotice || '');
  const [visualDrawerOpen, setVisualDrawerOpen] = useState(false);
  const [visualScope, setVisualScope] = useState('global');
  const [globalVisualPrefs, setGlobalVisualPrefs] = useState(DEFAULT_VISUAL_PREFS);
  const [mangaVisualPrefs, setMangaVisualPrefs] = useState(null);
  const [comparePreviewActive, setComparePreviewActive] = useState(false);
  const shellRef = useRef(null);
  const webtoonContainerRef = useRef(null);
  const furthestPageIndexRef = useRef(Math.max(
    Number(initialReaderState?.furthestPageIndex || 0),
    Number(initialPageIndex || 0)
  ));
  const autoHideTimerRef = useRef(null);
  const manualUiHiddenRef = useRef(false);
  const visualSaveTimersRef = useRef({ global: null, manga: null });
  const originalPages = getReaderPages(chapter);
  const safePages = vision.displayPages(originalPages);
  const layout = useMemo(() => createReadingLayout(safePages.length, mode, { coverAlone: true }), [safePages.length, mode]);
  const frame = layout.frameAt(currentPageIndex);
  const webtoonPosition = useWebtoonViewport({ enabled: mode === 'webtoon', rootRef: webtoonContainerRef,
    pageCount: safePages.length, pageIndex: currentPageIndex, entryState: initialReaderState,
    intent: readerIntent, entryKey: chapter.id + ':' + (readerIntent?.token || ''),
    measureVisiblePage: measureLeadingPage, onPageChange: setCurrentPageIndex });
  const panelId = visionOpen && visionAllowed ? 'reader-vision-panel' : ocrOpen ? 'reader-ocr-panel' : notesOpen ? 'reader-notes-panel'
    : settingsOpen ? 'reader-horizon-settings' : null;
  const rememberOpener = useReaderFocus(shellRef, { ready: safePages.length > 0, panelId, blocked: inputBlocked });
  const playbackControlsOpen = panelId || visualDrawerOpen;
  const playback = useReaderPlayback({
    mode, layout, pageIndex: currentPageIndex, rootRef: webtoonContainerRef,
    ready: mode !== 'webtoon' || Boolean(webtoonPosition),
    blocked: inputBlocked || playbackControlsOpen,
    settings: playbackSettings, onSettingsChange: onPlaybackSettingsChange, onTurn: setCurrentPageIndex
  });
  const visualReaderEnabled = Boolean(experimentalFeatures?.visualReader);
  const mangaVisualRef = manga?.contentId || manga?.id || null;
  const { previousChapter, nextChapter } = useMemo(() => adjacentChapters(chapters, chapter), [chapters, chapter.id, chapter.contentId]);

  const chaptersReadCount = useMemo(() => {
    return chapters.filter((ch) => ch.isRead).length;
  }, [chapters]);

  const chapterAnnotations = useMemo(
    () => annotations
      .filter((annotation) => annotation.chapterId === chapter.id)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [annotations, chapter.id]
  );
  const activeVisualPrefs = useMemo(
    () => normalizeVisualPrefs(visualScope === 'manga' ? (mangaVisualPrefs || globalVisualPrefs) : globalVisualPrefs),
    [visualScope, mangaVisualPrefs, globalVisualPrefs]
  );
  const visualFilter = useMemo(
    () => comparePreviewActive ? 'none' : buildVisualFilter(activeVisualPrefs),
    [activeVisualPrefs, comparePreviewActive]
  );
  const visualStatusLabel = activeVisualPrefs.enabled
    ? `${getVisualPresetLabel(activeVisualPrefs.preset)}${visualScope === 'manga' ? ' · ce manga' : ' · global'}`
    : 'Desactive';
  const canGoPreviousSingle = currentPageIndex > 0;
  const canGoNextSingle = currentPageIndex < safePages.length - 1;

  const openNextChapter = useCallback(() => {
    if (nextChapter) onOpenChapter?.(nextChapter.id);
  }, [nextChapter, onOpenChapter]);

  const openPreviousChapter = useCallback(() => {
    if (previousChapter) onOpenChapter?.(previousChapter.id);
  }, [previousChapter, onOpenChapter]);

  useLayoutEffect(() => {
    setMode(resolveReaderMode(initialReaderState?.mode, preferredMode));
    setCurrentPageIndex(initialPageIndex ?? 0);
    setZoom(clampZoom(initialReaderState?.zoom || preferredZoom || 1));
    setFitMode(initialReaderState?.fitMode || preferredFitMode || 'fit-width');
    setUiHidden(manualUiHiddenRef.current);
    setNoteDraft('');
    furthestPageIndexRef.current = Math.max(
      Number(initialReaderState?.furthestPageIndex || 0),
      Number(initialPageIndex || 0)
    );
    setReaderNotice(entryNotice || '');
    // Progress updates are mirrored back into initialPageIndex/initialReaderState by
    // the active tab. They must not re-arm the entry restoration while the user is
    // reading, otherwise the original page is imposed again after every save.
    // A chapter/intent change is the only real navigation boundary.
  }, [
    chapter.id,
    readerIntent?.token
  ]);

  useEffect(() => {
    furthestPageIndexRef.current = Math.max(furthestPageIndexRef.current, currentPageIndex);
  }, [currentPageIndex]);

  useEffect(() => {
    if (!readerNotice) return undefined;
    const timer = window.setTimeout(() => setReaderNotice(''), 1800);
    return () => window.clearTimeout(timer);
  }, [readerNotice]);

  const clearAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  // Auto-hide UI after 3 seconds of mouse inactivity (only when enabled)
  const resetAutoHideTimer = useCallback(() => {
    clearAutoHideTimer();
    if (manualUiHiddenRef.current) {
      return;
    }
    setUiHidden(false);
    if (autoHideUI && !playbackControlsOpen) {
      autoHideTimerRef.current = setTimeout(() => {
        if (!manualUiHiddenRef.current && !hasReaderControlFocus(shellRef.current)) {
          setUiHidden(true);
        }
      }, Math.max(1000, Math.min(10000, Number(controlsHideMs) || AUTO_HIDE_DELAY)));
    }
  }, [autoHideUI, clearAutoHideTimer, controlsHideMs, playbackControlsOpen]);

  useEffect(() => {
    if (!autoHideUI) {
      clearAutoHideTimer();
      if (!manualUiHiddenRef.current) {
        setUiHidden(false);
      }
      return;
    }

    resetAutoHideTimer();
    const handleMouseMove = () => {
      if (manualUiHiddenRef.current) return;
      resetAutoHideTimer();
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      clearAutoHideTimer();
    };
  }, [resetAutoHideTimer, clearAutoHideTimer, autoHideUI]);

  useChapterPrefetch(nextChapter, safePages.length > 0 && currentPageIndex >= safePages.length - 4, onPrefetchChapterPages);

  useEffect(() => {
    if (!visualReaderEnabled) {
      setVisualDrawerOpen(false);
      setComparePreviewActive(false);
      return undefined;
    }

    let cancelled = false;
    window.mangaAPI.getVisualPrefs(mangaVisualRef).then((stored) => {
      if (cancelled) return;
      const nextGlobal = normalizeVisualPrefs(stored?.global || DEFAULT_VISUAL_PREFS);
      const nextManga = stored?.manga ? normalizeVisualPrefs(stored.manga) : null;
      setGlobalVisualPrefs(nextGlobal);
      setMangaVisualPrefs(nextManga);
      setVisualScope(nextManga && mangaVisualRef ? 'manga' : 'global');
    }).catch(() => {
      if (cancelled) return;
      setGlobalVisualPrefs(DEFAULT_VISUAL_PREFS);
      setMangaVisualPrefs(null);
      setVisualScope('global');
    });

    return () => {
      cancelled = true;
    };
  }, [mangaVisualRef, visualReaderEnabled]);

  useEffect(() => () => {
    Object.values(visualSaveTimersRef.current).forEach((timer) => {
      if (timer) window.clearTimeout(timer);
    });
  }, []);

  const increaseZoom = () => setZoom((value) => clampZoom(value + ZOOM_STEP));
  const decreaseZoom = () => setZoom((value) => clampZoom(value - ZOOM_STEP));
  const resetZoom = () => setZoom(1);

  const queuePersistVisualPrefs = useCallback((scope, nextPrefs) => {
    const key = scope === 'manga' ? 'manga' : 'global';
    if (visualSaveTimersRef.current[key]) {
      window.clearTimeout(visualSaveTimersRef.current[key]);
    }
    visualSaveTimersRef.current[key] = window.setTimeout(() => {
      window.mangaAPI.setVisualPrefs(scope === 'manga' ? mangaVisualRef : null, nextPrefs).catch(() => {
        // Visual prefs persistence should never interrupt reading.
      });
    }, 180);
  }, [mangaVisualRef]);

  const commitVisualPrefs = useCallback((scope, nextPrefs) => {
    const normalized = normalizeVisualPrefs(nextPrefs);
    if (scope === 'manga' && mangaVisualRef) {
      setMangaVisualPrefs(normalized);
      queuePersistVisualPrefs('manga', normalized);
      return;
    }
    setGlobalVisualPrefs(normalized);
    queuePersistVisualPrefs('global', normalized);
  }, [mangaVisualRef, queuePersistVisualPrefs]);

  const applyVisualPatch = useCallback((patch, options = {}) => {
    const scope = options.scope || visualScope;
    const basePrefs = normalizeVisualPrefs(scope === 'manga' ? (mangaVisualPrefs || globalVisualPrefs) : globalVisualPrefs);
    const nextPrefs = normalizeVisualPrefs({
      ...basePrefs,
      ...patch,
      preset: options.preservePreset ? (patch?.preset ?? basePrefs.preset) : (patch?.preset ?? 'custom')
    });
    commitVisualPrefs(scope, nextPrefs);
  }, [visualScope, mangaVisualPrefs, globalVisualPrefs, commitVisualPrefs]);

  const handleSelectVisualScope = useCallback((scope) => {
    if (scope === 'manga' && mangaVisualRef) {
      if (!mangaVisualPrefs) {
        const seededPrefs = normalizeVisualPrefs(globalVisualPrefs);
        setMangaVisualPrefs(seededPrefs);
        queuePersistVisualPrefs('manga', seededPrefs);
      }
      setVisualScope('manga');
      return;
    }
    setVisualScope('global');
  }, [mangaVisualRef, mangaVisualPrefs, globalVisualPrefs, queuePersistVisualPrefs]);

  const handleApplyVisualPreset = useCallback((presetKey) => {
    if (presetKey === 'custom') {
      applyVisualPatch({ preset: 'custom' }, { preservePreset: true });
      return;
    }
    const preset = VISUAL_PRESETS[presetKey];
    if (!preset) return;
    commitVisualPrefs(visualScope, preset);
  }, [applyVisualPatch, commitVisualPrefs, visualScope]);

  const handleResetVisualPrefs = useCallback(() => {
    const fallbackPrefs = visualScope === 'manga'
      ? normalizeVisualPrefs(globalVisualPrefs)
      : DEFAULT_VISUAL_PREFS;
    commitVisualPrefs(visualScope, fallbackPrefs);
  }, [visualScope, globalVisualPrefs, commitVisualPrefs]);

  const buildVisualMediaStyle = useCallback((baseStyle = {}) => {
    const nextStyle = { ...baseStyle };
    if (!visualReaderEnabled || !activeVisualPrefs.enabled || comparePreviewActive) {
      return nextStyle;
    }

    nextStyle.filter = visualFilter;
    if (activeVisualPrefs.autoCrop) {
      nextStyle.clipPath = 'inset(1.35% 1.35%)';
      nextStyle.transform = `${baseStyle.transform ? `${baseStyle.transform} ` : ''}scale(1.035)`.trim();
      nextStyle.transformOrigin = baseStyle.transformOrigin || 'center center';
    }
    return nextStyle;
  }, [visualReaderEnabled, activeVisualPrefs, comparePreviewActive, visualFilter]);

  const scrollWebtoonByViewport = useCallback((direction, amount) => {
    playback.pause();
    const container = webtoonContainerRef.current;
    if (!container || !webtoonPosition || scrollWebtoonWithCommand(container, direction, amount)) return;
    if (direction > 0) openNextChapter();
    else openPreviousChapter();
  }, [openNextChapter, openPreviousChapter, playback.pause, webtoonPosition]);

  const navigatePageOrChapter = useCallback((direction) => {
    playback.pause();
    if (!safePages.length) return;
    const result = layout.step(currentPageIndex, direction);
    if (result.atBoundary) {
      if (direction > 0) openNextChapter();
      else openPreviousChapter();
    } else if (mode !== 'webtoon') {
      turnPage(direction);
    }
  }, [safePages.length, layout, currentPageIndex, mode, openPreviousChapter, openNextChapter, playback.pause]);
  const goToNextPageOrChapter = () => navigatePageOrChapter(1);
  const goToPreviousPageOrChapter = () => navigatePageOrChapter(-1);

  const toggleUiHidden = useCallback(() => {
    if (uiHidden) {
      manualUiHiddenRef.current = false;
      setUiHidden(false);
      resetAutoHideTimer();
      return;
    }
    manualUiHiddenRef.current = true;
    clearAutoHideTimer();
    shellRef.current?.focus({ preventScroll: true });
    setUiHidden(true);
  }, [clearAutoHideTimer, resetAutoHideTimer, uiHidden]);

  const jumpToPage = useCallback((value) => {
    playback.pause();
    const targetIndex = Math.max(0, Math.min(safePages.length - 1, Number(value) || 0));
    setCurrentPageIndex(targetIndex);
    if (mode !== 'webtoon') return;
    const container = webtoonContainerRef.current;
    const target = container?.querySelector?.(`[data-page-index="${targetIndex}"]`);
    if (!container || !target) return;
    container.scrollTo({ top: pageTop(container, target), behavior: 'instant' });
  }, [mode, safePages.length, playback.pause]);

  const handleSaveAnnotation = useCallback(async () => {
    if (!onAddAnnotation) return;
    await onAddAnnotation({
      mangaId: manga.id,
      chapterId: chapter.id,
      pageIndex: currentPageIndex,
      label: `Repere page ${currentPageIndex + 1}`,
      note: noteDraft.trim()
    });
    setNoteDraft('');
    setNotesOpen(true);
  }, [onAddAnnotation, manga.id, chapter.id, currentPageIndex, noteDraft]);

  const handleShellContextMenu = useCallback((event) => {
    onContextMenu?.(event, { type: 'reader', manga, chapter });
  }, [onContextMenu, manga, chapter]);

  function toggleReaderPanel(event, panel) {
    rememberOpener(event);
    setSettingsOpen(panel === 'settings' && !settingsOpen);
    setNotesOpen(panel === 'notes' && !notesOpen);
    setOcrOpen(panel === 'ocr' && !ocrOpen);
    setVisionOpen(panel === 'vision' && !visionOpen);
    if (panel === 'vision') setVisualDrawerOpen(false);
  }

  useReaderCommands({
    mode, shortcuts, blocked: inputBlocked, panelOpen: Boolean(panelId), gamepadBlocked: playbackControlsOpen,
    actions: {
      'toggle-playback': playback.toggle,
      'previous-page': goToPreviousPageOrChapter,
      'next-page': goToNextPageOrChapter,
      'previous-chapter': openPreviousChapter,
      'next-chapter': openNextChapter,
      'scroll-webtoon': ({ direction, amount }) => scrollWebtoonByViewport(direction, amount),
      'toggle-chrome': toggleUiHidden,
      'toggle-fullscreen': () => window.mangaAPI.toggleFullScreen(),
      'zoom-in': increaseZoom,
      'zoom-out': decreaseZoom,
      'zoom-reset': resetZoom,
      'exit-reader': () => {
        if (visionOpen) setVisionOpen(false);
        else if (ocrOpen) setOcrOpen(false);
        else if (notesOpen) setNotesOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else onExit?.();
      }
    }
  });

  const progress = useMemo(() => {
    if (!safePages.length || (mode === 'webtoon' && !webtoonPosition)) return null;
    return buildReadingProgress({ mangaId: manga.id, chapterId: chapter.id, pageIndex: currentPageIndex,
      furthestPageIndex: furthestPageIndexRef.current, pageCount: safePages.length, mode, fitMode, zoom, viewport: webtoonPosition });
  }, [manga.id, chapter.id, currentPageIndex, safePages.length, mode, fitMode, zoom, webtoonPosition]);
  const flushProgress = useReaderProgressReporter(progress, onUpdateProgress, { delay: 180, flushOnExit: true });

  function turnPage(direction) {
    playback.pause();
    setCurrentPageIndex(index => layout.step(index, direction).pageIndex);
  }
  const next = () => turnPage(1);
  const previous = () => turnPage(-1);

  function handleStageToggle(event) {
    if (event.target === event.currentTarget) {
      toggleUiHidden();
    }
  }

  function getSinglePageStyle() {
    switch (fitMode) {
      case 'fit-height':
        return visualVariant === 'horizon'
          ? { height: 'calc(100vh - 44px)', maxHeight: 'calc(100vh - 44px)', width: 'auto', maxWidth: 'calc(100% - 128px)' }
          : { height: '100%', maxHeight: 'calc(100vh - 200px)' };
      case 'original':
        return visualVariant === 'horizon'
          ? { width: 'auto', maxWidth: 'none', height: 'auto', maxHeight: 'none', zoom }
          : { transform: `scale(${zoom})`, transformOrigin: 'center top' };
      case 'fit-width':
      default:
        return visualVariant === 'horizon'
          ? { width: `min(calc(100% - 128px), ${Math.round(980 * zoom)}px)`, maxWidth: 'calc(100% - 128px)', height: 'auto', maxHeight: 'none' }
          : { width: `${Math.max(55, zoom * 100)}%`, maxWidth: `${980 * zoom}px` };
    }
  }

  function getSpreadPageStyle() {
    if (visualVariant !== 'horizon') return { maxWidth: `${480 * zoom}px` };
    if (fitMode === 'fit-height') {
      return { width: 'auto', maxWidth: 'calc(50% - 2px)', height: 'calc(100vh - 44px)', maxHeight: 'calc(100vh - 44px)' };
    }
    if (fitMode === 'original') {
      return { width: 'auto', maxWidth: 'none', height: 'auto', maxHeight: 'none', zoom };
    }
    return { width: `min(calc(50% - 2px), ${Math.round(620 * zoom)}px)`, maxWidth: 'calc(50% - 2px)', height: 'auto', maxHeight: 'calc(100vh - 40px)' };
  }

  function getWebtoonPageStyle() {
    if (visualVariant !== 'horizon') return { maxWidth: `${960 * zoom}px` };
    if (fitMode === 'fit-height') {
      return { width: 'auto', maxWidth: 'calc(100% - 144px)', height: 'calc(100vh - 44px)', maxHeight: 'calc(100vh - 44px)', objectFit: 'contain' };
    }
    if (fitMode === 'original') {
      return { width: 'auto', maxWidth: 'none', height: 'auto', maxHeight: 'none', zoom };
    }
    return { width: `min(calc(100% - 144px), ${Math.round(960 * zoom)}px)`, maxWidth: 'calc(100% - 144px)', height: 'auto', maxHeight: 'none' };
  }

  const currentSpread = frame;
  const currentMangaJPSpread = frame;
  const zoomPercent = Math.round(zoom * 100) + '%';
  const lastPageIndex = layout.last;
  const isAtEndOfChapter = mode === 'webtoon' ? webtoonPosition?.atEnd : layout.atEnd(currentPageIndex);
  const verifyEnd = useCallback(() => mode !== 'webtoon' || isWebtoonAtEnd(webtoonContainerRef.current), [mode, webtoonPosition?.top]);
  const onLastPageReady = useContinuousReading({
    enabled: autoNextChapter,
    nextChapterId: nextChapter?.id,
    lastPage: safePages[lastPageIndex],
    atEnd: isAtEndOfChapter && !visionOpen,
    verifyEnd,
    onAdvance: (chapterId) => {
      flushProgress({ pageIndex: lastPageIndex, furthestPageIndex: lastPageIndex, anchorPageIndex: lastPageIndex });
      onOpenChapter?.(chapterId, 'restart');
    }
  });
  const showEndPanel = !autoNextChapter && isAtEndOfChapter && nextChapter;

  if (!safePages.length) {
    return (
      <section className="reader-shell">
        <div className="empty-card">
          <h3>{chapter.pageError ? 'Chapitre indisponible' : 'Chargement du chapitre…'}</h3>
          <p role="status">{chapter.pageError || 'Les pages sont chargées à la demande pour garder le lecteur rapide.'}</p>
          {chapter.pageError ? <button className="ghost-button" onClick={onExit}>Retour</button> : null}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={shellRef}
      tabIndex={-1}
      aria-label={`Lecteur · ${manga.displayTitle || manga.name} · ${chapter.name}`}
      className={`reader-shell reader-${visualVariant} reader-mode-${mode} reader-fit-${fitMode} ${uiHidden ? 'reader-shell-ui-hidden' : ''}`}
      data-visual-reader={visualReaderEnabled && activeVisualPrefs.enabled && !comparePreviewActive ? 'active' : 'inactive'}
      onContextMenu={handleShellContextMenu}
    >
      <ReaderPosition pageIndex={currentPageIndex} pageCount={safePages.length} frame={frame} paged={mode !== 'webtoon'} announce={!playback.playing} />
      {readerNotice ? (
        <div className="reader-entry-notice" role="status" aria-live="polite">
          {readerNotice}
        </div>
      ) : null}
      {visualVariant === 'horizon' ? (
        <>
          <nav className="reader-horizon-chapter-capsule" aria-label="Navigation entre chapitres">
            <button
              type="button"
              onClick={openPreviousChapter}
              disabled={!previousChapter}
              title={previousChapter ? `Chapitre precedent : ${previousChapter.name}` : 'Aucun chapitre precedent'}
            >
              <ChevronLeftIcon size={16} />
            </button>
            <label>
              <span className="sr-only">Chapitre courant</span>
              <select value={chapter.id} onChange={(event) => onOpenChapter?.(event.target.value)}>
                {chapters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <ChevronDownIcon size={13} aria-hidden="true" />
            </label>
            <span className="reader-horizon-position">{currentPageIndex + 1}/{safePages.length}</span>
            <button
              type="button"
              onClick={openNextChapter}
              disabled={!nextChapter}
              title={nextChapter ? `Chapitre suivant : ${nextChapter.name}` : 'Aucun chapitre suivant'}
            >
              <ChevronRightIcon size={16} />
            </button>
          </nav>

          <label className="reader-horizon-progress" title={`Page ${currentPageIndex + 1} sur ${safePages.length}`}>
            <span>{currentPageIndex + 1}</span>
            <input
              type="range"
              min="1"
              max={Math.max(1, safePages.length)}
              value={currentPageIndex + 1}
              onChange={(event) => jumpToPage(Number(event.target.value) - 1)}
              aria-label="Aller à une page"
              aria-valuetext={`Page ${currentPageIndex + 1} sur ${safePages.length}`}
            />
            <small>{safePages.length}</small>
          </label>

          <nav className="reader-horizon-tool-rail" aria-label="Outils du lecteur">
            <button type="button" data-reader-tool="exit" onClick={onExit} title="Quitter le lecteur"><ChevronLeftIcon size={18} /></button>
            <button type="button" data-reader-tool="bookmark" onClick={handleSaveAnnotation} title="Enregistrer un repere"><PinIcon size={17} /></button>
            <button type="button" data-reader-tool="notes" className={notesOpen ? 'active' : ''} aria-expanded={notesOpen}
              onClick={(event) => toggleReaderPanel(event, 'notes')} title="Notes du chapitre">
              <BookIcon size={17} />
              {chapterAnnotations.length > 0 ? <span className="reader-tool-badge">{Math.min(99, chapterAnnotations.length)}</span> : null}
            </button>
            {visionAllowed && <ReaderVisionButton data-reader-tool="guided-view" open={visionOpen} onClick={(event) => toggleReaderPanel(event, 'vision')} />}
            <button type="button" data-reader-tool="settings" className={settingsOpen ? 'active' : ''} aria-expanded={settingsOpen}
              onClick={(event) => toggleReaderPanel(event, 'settings')} title="Reglages du lecteur"><SettingsIcon size={18} /></button>
            <ReaderPlaybackButton playback={playback} shortcut={shortcuts?.toggleAutoPlayback} />
            <ReaderOcrButton open={ocrOpen} onClick={(event) => toggleReaderPanel(event, 'ocr')} />
            <button type="button" data-reader-tool="fullscreen" onClick={() => window.mangaAPI.toggleFullScreen()} title="Plein ecran"><FullscreenIcon size={17} /></button>
          </nav>

          {settingsOpen ? (
            <aside id="reader-horizon-settings" className="reader-horizon-settings" aria-label="Réglages du lecteur">
              <header>
                <div><strong>Reglages</strong><span>{manga.displayTitle}</span></div>
                <button type="button" className="icon-pill" data-reader-panel-start onClick={() => setSettingsOpen(false)} aria-label="Fermer les reglages">×</button>
              </header>

              <section>
                <h3>Lecture</h3>
                <div className="reader-settings-grid reader-settings-grid-four">
                  <button aria-pressed={mode === 'single'} className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')}><LayoutGridIcon size={15} /> Simple</button>
                  <button aria-pressed={mode === 'double'} className={mode === 'double' ? 'active' : ''} onClick={() => setMode('double')}><LayoutGridIcon size={15} /> Double</button>
                  <button aria-pressed={mode === 'manga-jp'} className={mode === 'manga-jp' ? 'active' : ''} onClick={() => setMode('manga-jp')}><LayoutGridIcon size={15} /> Manga JP</button>
                  <button aria-pressed={mode === 'webtoon'} className={mode === 'webtoon' ? 'active' : ''} onClick={() => setMode('webtoon')}><ScrollIcon size={15} /> Webtoon</button>
                </div>
                <label className="reader-playback-setting">
                  Vitesse de lecture automatique
                  <ReaderPlaybackSpeed playback={playback} />
                </label>
              </section>

              <section>
                <h3>Ajustement</h3>
                <div className="reader-settings-grid">
                  <button aria-pressed={fitMode === 'fit-width'} className={fitMode === 'fit-width' ? 'active' : ''} onClick={() => setFitMode('fit-width')}>Largeur</button>
                  <button aria-pressed={fitMode === 'fit-height'} className={fitMode === 'fit-height' ? 'active' : ''} onClick={() => setFitMode('fit-height')}>Hauteur</button>
                  <button aria-pressed={fitMode === 'original'} className={fitMode === 'original' ? 'active' : ''} onClick={() => setFitMode('original')}>Original</button>
                </div>
                <div className="reader-settings-zoom">
                  <button type="button" aria-label="Réduire le zoom" onClick={decreaseZoom} disabled={zoom <= MIN_ZOOM}><ZoomOutIcon size={16} /></button>
                  <button type="button" aria-label={`Rétablir le zoom à 100 %, zoom actuel ${zoomPercent}`} onClick={resetZoom}>{zoomPercent}</button>
                  <button type="button" aria-label="Augmenter le zoom" onClick={increaseZoom} disabled={zoom >= MAX_ZOOM}><ZoomInIcon size={16} /></button>
                </div>
              </section>

              <section>
                <h3>Image</h3>
                {visualReaderEnabled ? (
                  <button type="button" className={`reader-settings-wide ${visualDrawerOpen ? 'active' : ''}`} onClick={() => { setVisualDrawerOpen(true); setSettingsOpen(false); }}>
                    Profils visuels et comparaison <span>{visualStatusLabel}</span>
                  </button>
                ) : visionAllowed ? <button type="button" className="reader-settings-wide" onClick={(event) => toggleReaderPanel(event, 'vision')}>
                  Vision · Guidage et restauration
                </button> : null}
              </section>

              <section>
                <h3>Aide</h3>
                <p className="reader-shortcuts-help">←/→ pages · Ctrl/Alt + ←/→ chapitres · +/− zoom · 0 reinitialiser · F plein ecran · H masquer les commandes</p>
              </section>
            </aside>
          ) : null}
        </>
      ) : (
      <div className="reader-toolbar">
        <div className="reader-toolbar-left">
          <button className="ghost-button" onClick={onExit}><ChevronLeftIcon size={16} /> Quitter</button>
          <div className="reader-title-block">
            <strong>{manga.displayTitle}</strong>
            <span>{chapter.name}</span>
          </div>
        </div>

        <div className="reader-chapter-nav" title="Navigation entre chapitres">
          <button
            className="reader-chapter-nav-button"
            onClick={openPreviousChapter}
            disabled={!previousChapter}
            title={previousChapter ? `Chapitre précédent : ${previousChapter.name}` : 'Aucun chapitre précédent'}
          >
            <ChevronLeftIcon size={18} />
          </button>

          <label className="reader-chapter-select-shell">
            <span className="reader-chapter-select-label">Chapitre</span>
            <div className="reader-chapter-select-box">
              <select
                className="reader-chapter-select"
                value={chapter.id}
                onChange={(event) => onOpenChapter?.(event.target.value)}
              >
                {chapters.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <ChevronDownIcon size={16} className="reader-chapter-select-icon" />
            </div>
          </label>

          <button
            className="reader-chapter-nav-button"
            onClick={openNextChapter}
            disabled={!nextChapter}
            title={nextChapter ? `Chapitre suivant : ${nextChapter.name}` : 'Aucun chapitre suivant'}
          >
            <ChevronRightIcon size={18} />
          </button>
        </div>

        <div className="reader-toolbar-right">
          <ReaderPlaybackButton className="icon-pill" playback={playback} shortcut={shortcuts?.toggleAutoPlayback} />
          <ReaderPlaybackSpeed playback={playback} />
          <ReaderOcrButton className="icon-pill" open={ocrOpen} onClick={(event) => toggleReaderPanel(event, 'ocr')} />
          <div className="reader-mode-switch">
            <button aria-pressed={mode === 'single'} className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')} title="1 page">
              <LayoutGridIcon size={16} /> 1 page
            </button>
            <button aria-pressed={mode === 'double'} className={mode === 'double' ? 'active' : ''} onClick={() => setMode('double')} title="2 pages (gauche → droite)">
              <LayoutGridIcon size={16} /> 2p LTR
            </button>
            <button aria-pressed={mode === 'manga-jp'} className={mode === 'manga-jp' ? 'active' : ''} onClick={() => setMode('manga-jp')} title="2 pages japonais (droite → gauche)">
              <LayoutGridIcon size={16} /> 2p JP
            </button>
            <button aria-pressed={mode === 'webtoon'} className={mode === 'webtoon' ? 'active' : ''} onClick={() => setMode('webtoon')} title="Scroll vertical">
              <ScrollIcon size={16} /> Webtoon
            </button>
          </div>
          {mode === 'single' && (
            <div className="reader-fit-switch">
              <button aria-pressed={fitMode === 'fit-width'} className={fitMode === 'fit-width' ? 'active' : ''} onClick={() => setFitMode('fit-width')} title="Ajuster à la largeur">
                Largeur
              </button>
              <button aria-pressed={fitMode === 'fit-height'} className={fitMode === 'fit-height' ? 'active' : ''} onClick={() => setFitMode('fit-height')} title="Ajuster à la hauteur">
                Hauteur
              </button>
              <button aria-pressed={fitMode === 'original'} className={fitMode === 'original' ? 'active' : ''} onClick={() => setFitMode('original')} title="Taille originale">
                Original
              </button>
            </div>
          )}
          <div className="reader-zoom-box" title="Zoom lecture">
            <button className="icon-pill" onClick={decreaseZoom} disabled={zoom <= MIN_ZOOM} title="Zoom -">
              <ZoomOutIcon size={16} />
            </button>
            <button className="reader-zoom-value" onClick={resetZoom} title="Réinitialiser le zoom à 100%">
              {zoomPercent}
            </button>
            <button className="icon-pill" onClick={increaseZoom} disabled={zoom >= MAX_ZOOM} title="Zoom +">
              <ZoomInIcon size={16} />
            </button>
          </div>
          <button className="icon-pill" onClick={() => window.mangaAPI.toggleFullScreen()} title="Plein ecran">
            <FullscreenIcon size={16} />
          </button>
          {visualReaderEnabled && (
            <button
              className={`ghost-button reader-toolbar-note-button ${visualDrawerOpen ? 'active' : ''}`}
              onClick={() => setVisualDrawerOpen((value) => !value)}
              title="Ouvrir le panneau visuel"
            >
              Visuel
            </button>
          )}
          {visionAllowed && <ReaderVisionButton className="icon-pill" open={visionOpen} onClick={(event) => toggleReaderPanel(event, 'vision')} />}
          <button className="ghost-button reader-toolbar-note-button" onClick={handleSaveAnnotation} title="Enregistrer un repere a la page actuelle">
            Repere
          </button>
          <button className={`ghost-button reader-toolbar-note-button ${notesOpen ? 'active' : ''}`} aria-expanded={notesOpen}
            onClick={(event) => toggleReaderPanel(event, 'notes')} title="Ouvrir les notes du chapitre">
            {chapterAnnotations.length > 0 ? `Notes (${chapterAnnotations.length})` : 'Notes'}
          </button>
        </div>
      </div>
      )}

      {visualReaderEnabled && visualDrawerOpen && (
        <section className="reader-visual-drawer">
          <div className="reader-visual-drawer-head">
            <div>
              <strong>Visuel</strong>
              <span>Pipeline d'affichage local, ferme par defaut pour preserver la lecture.</span>
            </div>
            <button type="button" className="ghost-button" onClick={() => setVisualDrawerOpen(false)}>
              Fermer
            </button>
          </div>

          <div className="reader-visual-actions">
            <label className="reader-visual-toggle">
              <input
                type="checkbox"
                checked={activeVisualPrefs.enabled}
                onChange={(event) => applyVisualPatch({ enabled: event.target.checked })}
              />
              <span>Activer</span>
            </label>

            {mangaVisualRef && (
              <div className="reader-visual-scope">
                <button
                  type="button"
                  className={visualScope === 'global' ? 'active' : ''}
                  onClick={() => handleSelectVisualScope('global')}
                >
                  Global
                </button>
                <button
                  type="button"
                  className={visualScope === 'manga' ? 'active' : ''}
                  onClick={() => handleSelectVisualScope('manga')}
                >
                  Ce manga
                </button>
              </div>
            )}

            <button
              type="button"
              className={`ghost-button reader-visual-compare ${comparePreviewActive ? 'active' : ''}`}
              onMouseDown={() => setComparePreviewActive(true)}
              onMouseUp={() => setComparePreviewActive(false)}
              onMouseLeave={() => setComparePreviewActive(false)}
              onTouchStart={() => setComparePreviewActive(true)}
              onTouchEnd={() => setComparePreviewActive(false)}
              onTouchCancel={() => setComparePreviewActive(false)}
            >
              Maintenir pour comparer
            </button>

            <button type="button" className="ghost-button" onClick={handleResetVisualPrefs}>
              {visualScope === 'manga' ? 'Revenir au global' : 'Reinitialiser'}
            </button>
          </div>

          <div className="reader-visual-presets">
            {VISUAL_PRESET_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={activeVisualPrefs.preset === option.key ? 'active' : ''}
                onClick={() => handleApplyVisualPreset(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="reader-visual-grid">
            <label className="reader-visual-control">
              <span>Contraste</span>
              <strong>{activeVisualPrefs.contrast}</strong>
              <input
                type="range"
                min="-20"
                max="40"
                value={activeVisualPrefs.contrast}
                onChange={(event) => applyVisualPatch({ contrast: Number(event.target.value) })}
              />
            </label>

            <label className="reader-visual-control">
              <span>Nettete</span>
              <strong>{activeVisualPrefs.sharpen}</strong>
              <input
                type="range"
                min="0"
                max="30"
                value={activeVisualPrefs.sharpen}
                onChange={(event) => applyVisualPatch({ sharpen: Number(event.target.value) })}
              />
            </label>

            <label className="reader-visual-control">
              <span>Reduction bruit</span>
              <strong>{activeVisualPrefs.denoise}</strong>
              <input
                type="range"
                min="0"
                max="30"
                value={activeVisualPrefs.denoise}
                onChange={(event) => applyVisualPatch({ denoise: Number(event.target.value) })}
              />
            </label>

            <label className="reader-visual-control">
              <span>Moiré</span>
              <strong>{activeVisualPrefs.moireReduction}</strong>
              <input
                type="range"
                min="0"
                max="30"
                value={activeVisualPrefs.moireReduction}
                onChange={(event) => applyVisualPatch({ moireReduction: Number(event.target.value) })}
              />
            </label>
          </div>

          <label className="reader-visual-toggle reader-visual-toggle-inline">
            <input
              type="checkbox"
              checked={activeVisualPrefs.autoCrop}
              onChange={(event) => applyVisualPatch({ autoCrop: event.target.checked })}
            />
            <span>Recadrage auto (apercu)</span>
          </label>

          <p className="reader-visual-caption">
            {activeVisualPrefs.enabled
              ? `Preset actif: ${getVisualPresetLabel(activeVisualPrefs.preset)}.`
              : 'Le rendu actuel reste strictement identique tant que le pipeline visuel est desactive.'}
          </p>
        </section>
      )}

      {mode === 'single' && (
        <div className="reader-stage" onClick={handleStageToggle}>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-left" onClick={(event) => { event.stopPropagation(); previous(); }} disabled={!canGoPreviousSingle}><ChevronLeftIcon size={20} /></button> : null}
          <div className="reader-page-wrap" role="region" aria-label="Page de lecture" tabIndex={0} onClick={handleStageToggle}>
              <MediaAsset
                key={`single-${chapter.id}-${safePages[currentPageIndex]?.id || currentPageIndex}-${mode}-${fitMode}`}
                className="reader-page thumb-media"
                src={safePages[currentPageIndex]?.src}
                alt={`Page ${currentPageIndex + 1}`}
                onLoad={currentPageIndex === lastPageIndex ? onLastPageReady : undefined}
                style={buildVisualMediaStyle(getSinglePageStyle())}
                mediaType={safePages[currentPageIndex]?.sourceType || 'image'}
                filePath={safePages[currentPageIndex]?.path}
                pageNumber={safePages[currentPageIndex]?.pdfPageNumber || currentPageIndex + 1}
                maxWidth={1400}
                maxHeight={1800}
                lazy={false}
              />

          </div>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-right" onClick={(event) => { event.stopPropagation(); next(); }} disabled={!canGoNextSingle}><ChevronRightIcon size={20} /></button> : null}
        </div>
      )}

      {mode === 'double' && (
        <div className="reader-stage reader-stage-double" onClick={handleStageToggle}>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-left" onClick={(event) => { event.stopPropagation(); previous(); }} disabled={frame.start === 0}><ChevronLeftIcon size={20} /></button> : null}
          <div className="reader-double-wrap" role="region" aria-label="Pages de lecture" tabIndex={0} onClick={handleStageToggle}>
            <MediaAsset
              key={`double-left-${chapter.id}-${currentSpread.start}-${mode}`}
              className="reader-page reader-page-double thumb-media"
              src={safePages[currentSpread.start]?.src}
              alt={`Page ${currentSpread.start + 1}`}
              onLoad={currentSpread.start === lastPageIndex ? onLastPageReady : undefined}
              style={buildVisualMediaStyle(getSpreadPageStyle())}
              mediaType={safePages[currentSpread.start]?.sourceType || 'image'}
              filePath={safePages[currentSpread.start]?.path}
              pageNumber={safePages[currentSpread.start]?.pdfPageNumber || currentSpread.start + 1}
              maxWidth={900}
              maxHeight={1400}
              lazy={false}
            />
            {currentSpread.end !== currentSpread.start && (
              <MediaAsset
                key={`double-right-${chapter.id}-${currentSpread.end}-${mode}`}
                className="reader-page reader-page-double thumb-media"
                src={safePages[currentSpread.end]?.src}
                alt={`Page ${currentSpread.end + 1}`}
                onLoad={currentSpread.end === lastPageIndex ? onLastPageReady : undefined}
                style={buildVisualMediaStyle(getSpreadPageStyle())}
                mediaType={safePages[currentSpread.end]?.sourceType || 'image'}
                filePath={safePages[currentSpread.end]?.path}
                pageNumber={safePages[currentSpread.end]?.pdfPageNumber || currentSpread.end + 1}
                maxWidth={900}
                maxHeight={1400}
                lazy={false}
              />
            )}
          </div>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-right" onClick={(event) => { event.stopPropagation(); next(); }} disabled={frame.end >= lastPageIndex}><ChevronRightIcon size={20} /></button> : null}
        </div>
      )}

      {mode === 'manga-jp' && (
        <div className="reader-stage reader-stage-double reader-stage-manga-jp" onClick={handleStageToggle}>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-left" onClick={(event) => { event.stopPropagation(); next(); }} disabled={frame.end >= lastPageIndex}><ChevronLeftIcon size={20} /></button> : null}
          <div className="reader-double-wrap reader-double-wrap-rtl" role="region" aria-label="Pages de lecture de droite à gauche" tabIndex={0} onClick={handleStageToggle}>
            {currentMangaJPSpread.isRTL && currentMangaJPSpread.end !== currentMangaJPSpread.start ? (
              <>
                <MediaAsset
                  key={`jp-left-${chapter.id}-${currentMangaJPSpread.start}-${mode}`}
                  className="reader-page reader-page-double thumb-media"
                  src={safePages[currentMangaJPSpread.start]?.src}
                  alt={`Page ${currentMangaJPSpread.start + 1}`}
                  onLoad={currentMangaJPSpread.start === lastPageIndex ? onLastPageReady : undefined}
                  style={buildVisualMediaStyle(getSpreadPageStyle())}
                  mediaType={safePages[currentMangaJPSpread.start]?.sourceType || 'image'}
                  filePath={safePages[currentMangaJPSpread.start]?.path}
                  pageNumber={safePages[currentMangaJPSpread.start]?.pdfPageNumber || currentMangaJPSpread.start + 1}
                  maxWidth={900}
                  maxHeight={1400}
                  lazy={false}
                />
                <MediaAsset
                  key={`jp-right-${chapter.id}-${currentMangaJPSpread.end}-${mode}`}
                  className="reader-page reader-page-double thumb-media"
                  src={safePages[currentMangaJPSpread.end]?.src}
                  alt={`Page ${currentMangaJPSpread.end + 1}`}
                  onLoad={currentMangaJPSpread.end === lastPageIndex ? onLastPageReady : undefined}
                  style={buildVisualMediaStyle(getSpreadPageStyle())}
                  mediaType={safePages[currentMangaJPSpread.end]?.sourceType || 'image'}
                  filePath={safePages[currentMangaJPSpread.end]?.path}
                  pageNumber={safePages[currentMangaJPSpread.end]?.pdfPageNumber || currentMangaJPSpread.end + 1}
                  maxWidth={900}
                  maxHeight={1400}
                  lazy={false}
                />
              </>
            ) : (
              <MediaAsset
                key={`jp-single-${chapter.id}-${currentMangaJPSpread.start}-${mode}`}
                className="reader-page reader-page-double thumb-media"
                src={safePages[currentMangaJPSpread.start]?.src}
                alt={`Page ${currentMangaJPSpread.start + 1}`}
                onLoad={currentMangaJPSpread.start === lastPageIndex ? onLastPageReady : undefined}
                style={buildVisualMediaStyle(getSpreadPageStyle())}
                mediaType={safePages[currentMangaJPSpread.start]?.sourceType || 'image'}
                filePath={safePages[currentMangaJPSpread.start]?.path}
                pageNumber={safePages[currentMangaJPSpread.start]?.pdfPageNumber || currentMangaJPSpread.start + 1}
                maxWidth={900}
                maxHeight={1400}
                lazy={false}
              />
            )}
          </div>
          {visualVariant !== 'horizon' ? <button className="reader-nav reader-nav-right" onClick={(event) => { event.stopPropagation(); previous(); }} disabled={frame.start === 0}><ChevronRightIcon size={20} /></button> : null}
        </div>
      )}

      {mode === 'webtoon' && (
        <div className="webtoon-stage" ref={webtoonContainerRef} role="region" aria-label="Pages Webtoon" tabIndex={0} onClick={handleStageToggle}>
          {safePages.map((page) => (
            <MediaAsset
              key={page.id}
              data-page-index={page.index}
              className="webtoon-page thumb-media"
              src={page.src}
              alt={`Page ${page.index + 1}`}
              onLoad={page.index === lastPageIndex ? onLastPageReady : undefined}
              loading="lazy"
              style={buildVisualMediaStyle(getWebtoonPageStyle())}
              mediaType={page.sourceType || 'image'}
              filePath={page.path}
              pageNumber={page.pdfPageNumber || page.index + 1}
              maxWidth={1400}
              maxHeight={2000}
              lazy
            />
          ))}
        </div>
      )}

      {visualVariant === 'horizon' && mode !== 'webtoon' ? (
        <>
          <button
            type="button"
            className="reader-nav reader-nav-left"
            aria-label="Page precedente"
            onPointerDown={(event) => { event.stopPropagation(); (mode === 'manga-jp' ? next : previous)(); }}
            onClick={(event) => { event.stopPropagation(); if (event.detail === 0) (mode === 'manga-jp' ? next : previous)(); }}
            disabled={mode === 'single'
              ? !canGoPreviousSingle
              : mode === 'double'
                ? frame.start === 0
                : frame.end >= lastPageIndex}
          >
            <ChevronLeftIcon size={20} />
          </button>
          <button
            type="button"
            className="reader-nav reader-nav-right"
            aria-label="Page suivante"
            onPointerDown={(event) => { event.stopPropagation(); (mode === 'manga-jp' ? previous : next)(); }}
            onClick={(event) => { event.stopPropagation(); if (event.detail === 0) (mode === 'manga-jp' ? previous : next)(); }}
            disabled={mode === 'single'
              ? !canGoNextSingle
              : mode === 'double'
                ? frame.end >= lastPageIndex
                : frame.start === 0}
          >
            <ChevronRightIcon size={20} />
          </button>
        </>
      ) : null}

      {showEndPanel && (
        <div className="reader-end-panel">
          <h2>Chapitre termine !</h2>
          <p>{chaptersReadCount}/{chapters.length} chapitres lus</p>
          <div className="reader-end-panel-actions">
            <button className="primary-button" onClick={() => onOpenChapter?.(nextChapter.id)}>
              Chapitre suivant
            </button>
            <button className="ghost-button" onClick={onExit}>
              Retour a la fiche manga
            </button>
          </div>
        </div>
      )}

      {ocrOpen && <ReaderOcrPanel key={`${chapter.id}:${currentPageIndex}`} chapterId={chapter.id} pageIndex={currentPageIndex} onClose={() => setOcrOpen(false)} />}
      {visionOpen && visionAllowed && <ReaderVisionPanel chapterId={chapter.id} pages={originalPages} pageIndex={currentPageIndex}
        onGoToPage={jumpToPage} onApply={vision.apply} applied={vision.variants.has(currentPageIndex)}
        defaultDirection={mode === 'manga-jp' ? 'rtl' : 'ltr'} onClose={() => setVisionOpen(false)} />}
      {notesOpen && (
        <aside id="reader-notes-panel" className="reader-notes-panel" aria-label="Repères et notes">
          <div className="reader-notes-head">
            <div>
              <strong>Repere et notes</strong>
              <span>Page actuelle: {currentPageIndex + 1}</span>
            </div>
            <button type="button" className="ghost-button" data-reader-panel-start onClick={() => setNotesOpen(false)}>Fermer les notes</button>
          </div>

          <label className="reader-notes-editor">
            <span>Note rapide</span>
            <textarea
              rows="3"
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              placeholder="Ajoute un contexte, une scene a relire ou un commentaire court..."
            />
          </label>

          <div className="reader-notes-actions">
            <button type="button" className="primary-button" onClick={handleSaveAnnotation}>
              Sauver la page actuelle
            </button>
          </div>

          <div className="reader-notes-list">
            {chapterAnnotations.length === 0 ? (
              <p className="muted-text">Aucun repere sur ce chapitre pour le moment.</p>
            ) : (
              chapterAnnotations.map((annotation) => (
                <article key={annotation.id} className="reader-note-card">
                  <div className="reader-note-card-head">
                    <strong>{annotation.label || `Page ${Number(annotation.pageIndex || 0) + 1}`}</strong>
                    <span>Page {Number(annotation.pageIndex || 0) + 1}</span>
                  </div>
                  {annotation.note ? <p>{annotation.note}</p> : null}
                  <div className="reader-note-card-actions">
                    <button type="button" className="ghost-button" onClick={() => setCurrentPageIndex(Number(annotation.pageIndex || 0))}>
                      Aller ici
                    </button>
                    {onDeleteAnnotation ? (
                      <button type="button" className="ghost-button danger" onClick={() => onDeleteAnnotation(manga.id, annotation.id)}>
                        Supprimer
                      </button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </div>
        </aside>
      )}

      <div className="reader-statusbar">
        <span>Page {currentPageIndex + 1} / {chapter.pageCount}</span>
        <span>Mode: {mode === 'single' ? 'page simple' : mode === 'double' ? 'double page' : mode === 'manga-jp' ? 'manga JP' : 'scroll webtoon'}</span>
        <span>{zoomPercent} · + / - / 0 pour le zoom · F pour plein écran · H pour masquer l'UI · ← / → aux bords ou Ctrl/Alt + ← / → pour changer de chapitre</span>
      </div>
    </section>
  );
}

export default memo(ReaderView);
