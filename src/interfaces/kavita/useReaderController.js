import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isWebtoonAtEnd, useContinuousReading } from '../../utils/useContinuousReading.js';

import { adjacentChapters, buildReadingProgress, createReadingLayout, getReaderPages, resolveReaderMode } from '../../reader/readingEngine.js';
import { pageTop, scrollWebtoonWithCommand } from '../../reader/viewport.js';
import { useReaderPlayback } from '../../reader/useReaderPlayback.js';
import { useReaderCommands } from '../../reader/useReaderCommands.js';
import { hasReaderControlFocus } from '../../reader/useReaderFocus.js';
import { useWebtoonViewport } from '../../reader/useWebtoonViewport.js';
import { useChapterPrefetch } from '../../reader/useChapterPrefetch.js';
import { useReaderProgressReporter } from '../../reader/useReaderProgressReporter.js';
import { measureVisibleWebtoonPage } from './webtoonMeasurement.js';

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export default function useReaderController({
  manga,
  chapter,
  chapters = [],
  initialPageIndex = 0,
  initialReaderState,
  readerIntent,
  onPrefetchChapterPages,
  autoHideUI = true,
  autoNextChapter = false,
  playbackSettings,
  onPlaybackSettingsChange,
  inputBlocked,
  readerSettings = {},
  shortcuts = {},
  overlayPinned = false,
  externalPanelOpen = false,
  shellRef,
  onExit,
  onOpenChapter,
  onUpdateProgress,
  onReaderSettingsChange
}) {
  const pages = useMemo(() => getReaderPages(chapter), [chapter.pages]);
  const [pageIndex, setPageIndex] = useState(() => clamp(Number(initialPageIndex || 0), 0, Math.max(0, pages.length - 1)));
  const [mode, setMode] = useState(() => resolveReaderMode(readerSettings.mode, 'single', { kavita: true }));
  const [fitMode, setFitMode] = useState(readerSettings.fitMode || 'fit-height');
  const [zoom, setZoom] = useState(() => clamp(Number(readerSettings.zoom ?? 1), 0.5, 3));
  const [brightness, setBrightness] = useState(() => clamp(Number(readerSettings.brightness ?? 100), 20, 140));
  const [widthOverride, setWidthOverride] = useState(() => clamp(Number(readerSettings.widthOverride ?? 0), 0, 100));
  const [splitDirection, setSplitDirection] = useState(readerSettings.splitDirection || 'none');
  const [pageOffset, setPageOffset] = useState(Boolean(readerSettings.pageOffset));
  const [swipeEnabled, setSwipeEnabled] = useState(readerSettings.swipeEnabled !== false);
  const [emulateBook, setEmulateBook] = useState(Boolean(readerSettings.emulateBook));
  const [autoClose, setAutoClose] = useState(readerSettings.autoClose ?? autoHideUI);
  const [overlaysVisible, setOverlaysVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [secondaryOpen, setSecondaryOpen] = useState(false);
  const panelOpen = externalPanelOpen || settingsOpen || secondaryOpen;
  const chromePinned = overlayPinned || panelOpen;
  const hideTimerRef = useRef(null);
  const pageFrameRef = useRef(null);
  const webtoonRootRef = useRef(null);
  const settingsChangeRef = useRef(onReaderSettingsChange);
  settingsChangeRef.current = onReaderSettingsChange;

  const { previousChapter, nextChapter } = useMemo(() => adjacentChapters(chapters, chapter), [chapters, chapter.id, chapter.contentId]);
  const layout = useMemo(() => createReadingLayout(pages.length, mode, { coverAlone: pageOffset }), [pages.length, mode, pageOffset]);
  const frame = layout.frameAt(pageIndex);
  const webtoonPosition = useWebtoonViewport({ enabled: mode === 'webtoon', rootRef: webtoonRootRef,
    pageCount: pages.length, pageIndex, entryState: initialReaderState, intent: readerIntent,
    entryKey: chapter.id + ':' + (readerIntent?.token || ''), measureVisiblePage: measureVisibleWebtoonPage, onPageChange: setPageIndex });
  const playback = useReaderPlayback({
    mode, layout, pageIndex, rootRef: webtoonRootRef,
    ready: mode !== 'webtoon' || Boolean(webtoonPosition),
    blocked: inputBlocked || chromePinned,
    settings: playbackSettings, onSettingsChange: onPlaybackSettingsChange, onTurn: setPageIndex
  });
  useChapterPrefetch(nextChapter, pages.length > 0 && pageIndex >= pages.length - 4, onPrefetchChapterPages);
  const progressPercent = pages.length > 1 ? Math.round((pageIndex / (pages.length - 1)) * 100) : 0;

  const showOverlays = useCallback(() => setOverlaysVisible(true), []);

  useEffect(() => {
    if (pageFrameRef.current) window.cancelAnimationFrame(pageFrameRef.current);
    pageFrameRef.current = null;
    setPageIndex(clamp(Number(initialPageIndex || 0), 0, Math.max(0, pages.length - 1)));
    setOverlaysVisible(true);
  }, [chapter.id, readerIntent?.token, pages.length]);

  useEffect(() => {
    if (!autoClose || chromePinned || !overlaysVisible) return undefined;
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!hasReaderControlFocus(shellRef.current)) setOverlaysVisible(false);
    }, 2300);
    return () => window.clearTimeout(hideTimerRef.current);
  }, [autoClose, chromePinned, overlaysVisible, shellRef]);

  useEffect(() => {
    if (chromePinned) setOverlaysVisible(true);
  }, [chromePinned]);

  const goToPage = useCallback((nextIndex) => {
    playback.pause();
    const safeIndex = clamp(Number(nextIndex || 0), 0, Math.max(0, pages.length - 1));
    if (mode === 'webtoon') {
      const root = webtoonRootRef.current;
      const target = root?.querySelector('[data-page-index="' + safeIndex + '"]');
      if (target) root.scrollTo({ top: pageTop(root, target), behavior: 'instant' });
      return;
    }
    if (pageFrameRef.current) window.cancelAnimationFrame(pageFrameRef.current);
    pageFrameRef.current = window.requestAnimationFrame(() => {
      pageFrameRef.current = null;
      setPageIndex(safeIndex);
    });
  }, [pages.length, mode, playback.pause]);

  const lastPageIndex = layout.last;
  const atChapterEnd = mode === 'webtoon' ? webtoonPosition?.atEnd : layout.atEnd(pageIndex);
  const verifyEnd = useCallback(() => mode !== 'webtoon' || isWebtoonAtEnd(webtoonRootRef.current), [mode, webtoonPosition?.top]);
  const turn = useCallback((direction) => {
    playback.pause();
    if (!pages.length) return;
    const result = layout.step(pageIndex, direction);
    const neighbor = direction < 0 ? previousChapter : nextChapter;
    if (!result.atBoundary) goToPage(result.pageIndex);
    else if (neighbor) onOpenChapter?.(neighbor.id);
  }, [layout, pageIndex, pages.length, goToPage, previousChapter, nextChapter, onOpenChapter, playback.pause]);
  const previous = useCallback(() => turn(-1), [turn]);
  const next = useCallback(() => turn(1), [turn]);

  const scrollWebtoon = useCallback((direction, amount) => {
    playback.pause();
    const root = webtoonRootRef.current;
    if (!root?.isConnected || !webtoonPosition || scrollWebtoonWithCommand(root, direction, amount)) return;
    const neighbor = direction < 0 ? previousChapter : nextChapter;
    if (neighbor) onOpenChapter?.(neighbor.id);
  }, [nextChapter, onOpenChapter, playback.pause, previousChapter, webtoonPosition]);

  const furthestRef = useRef(Number(initialReaderState?.furthestPageIndex) || 0);
  const progress = useMemo(() => {
    if (!pages.length || (mode === 'webtoon' && !webtoonPosition)) return null;
    return buildReadingProgress({ mangaId: manga.id, chapterId: chapter.id, pageIndex, pageCount: pages.length,
      furthestPageIndex: furthestRef.current, mode, fitMode, zoom, viewport: webtoonPosition });
  }, [manga.id, chapter.id, pageIndex, pages.length, mode, fitMode, zoom, webtoonPosition]);
  const flushProgress = useReaderProgressReporter(progress, onUpdateProgress);
  useEffect(() => {
    if (progress) furthestRef.current = progress.furthestPageIndex;
  }, [progress]);

  const onLastPageReady = useContinuousReading({
    enabled: autoNextChapter,
    nextChapterId: nextChapter?.id,
    lastPage: pages[lastPageIndex],
    atEnd: atChapterEnd,
    verifyEnd,
    onAdvance: (chapterId) => {
      flushProgress({ pageIndex: lastPageIndex, furthestPageIndex: lastPageIndex, anchorPageIndex: lastPageIndex });
      onOpenChapter?.(chapterId, 'restart');
    }
  });

  useEffect(() => {
    settingsChangeRef.current?.({
      mode,
      fitMode,
      zoom,
      brightness,
      widthOverride,
      splitDirection,
      pageOffset,
      swipeEnabled,
      emulateBook,
      autoClose
    });
  }, [autoClose, brightness, emulateBook, fitMode, mode, pageOffset, splitDirection, swipeEnabled, widthOverride, zoom]);

  useEffect(() => {
    const preloadIndexes = [pageIndex - 2, pageIndex - 1, pageIndex + 1, pageIndex + 2, pageIndex + 3]
      .filter((index) => index >= 0 && index < pages.length);
    preloadIndexes.forEach((index) => {
      const src = pages[index]?.src;
      if (!src || typeof Image === 'undefined') return;
      const image = new Image();
      image.decoding = 'async';
      image.src = src;
    });
    if (pageIndex >= pages.length - 3 && nextChapter?.pages?.[0]?.src && typeof Image !== 'undefined') {
      const image = new Image();
      image.decoding = 'async';
      image.src = nextChapter.pages[0].src;
    }
  }, [nextChapter, pageIndex, pages]);

  useReaderCommands({
    mode, shortcuts, blocked: inputBlocked, panelOpen, gamepadBlocked: overlayPinned,
    actions: {
      'toggle-playback': playback.toggle,
      'previous-page': previous,
      'next-page': next,
      'previous-chapter': () => { if (previousChapter) onOpenChapter?.(previousChapter.id); },
      'next-chapter': () => { if (nextChapter) onOpenChapter?.(nextChapter.id); },
      'scroll-webtoon': ({ direction, amount }) => scrollWebtoon(direction, amount),
      'toggle-chrome': () => {
        if (overlaysVisible && !chromePinned) shellRef.current?.focus({ preventScroll: true });
        setOverlaysVisible(chromePinned || !overlaysVisible);
      },
      'toggle-fullscreen': () => {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      },
      'zoom-in': () => setZoom(value => clamp(value + 0.1, 0.5, 3)),
      'zoom-out': () => setZoom(value => clamp(value - 0.1, 0.5, 3)),
      'zoom-reset': () => setZoom(1),
      'exit-reader': () => {
        if (settingsOpen || secondaryOpen) {
          setSettingsOpen(false);
          setSecondaryOpen(false);
        } else {
          onExit?.();
        }
      }
    }
  });

  useEffect(() => () => {
    window.clearTimeout(hideTimerRef.current);
    if (pageFrameRef.current) window.cancelAnimationFrame(pageFrameRef.current);
  }, []);

  return {
    pages,
    pageIndex,
    frame,
    playback,
    atChapterEnd,
    mode,
    fitMode,
    zoom,
    brightness,
    widthOverride,
    splitDirection,
    pageOffset,
    swipeEnabled,
    emulateBook,
    autoClose,
    overlaysVisible,
    settingsOpen,
    secondaryOpen,
    progressPercent,
    previousChapter,
    nextChapter,
    webtoonRootRef,
    onLastPageReady,
    setMode,
    setFitMode,
    setZoom: (value) => setZoom(clamp(Number(value), 0.5, 3)),
    setBrightness: (value) => setBrightness(clamp(Number(value), 20, 140)),
    setWidthOverride: (value) => setWidthOverride(clamp(Number(value), 0, 100)),
    setSplitDirection,
    setPageOffset,
    setSwipeEnabled,
    setEmulateBook,
    setAutoClose,
    setSettingsOpen,
    setSecondaryOpen,
    setOverlaysVisible: (updater) => {
      if (chromePinned) {
        setOverlaysVisible(true);
        return;
      }
      setOverlaysVisible(updater);
    },
    showOverlays,
    goToPage,
    previous,
    next
  };
}
