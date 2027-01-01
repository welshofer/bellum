import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Keyboard, Navigation, X } from 'lucide-react';
import {
  BattleEvent,
  CameraView,
  ClassroomChapter,
  LayerVisibility,
  MilitaryUnit,
  SelectedEntity,
} from './types/ww2';
import { BATTLE_EVENTS, CAMERA_VIEWS, CLASSROOM_CHAPTERS } from './data/operations';
import { resolveChapterForDay } from './data/globalOperations';
import { MILITARY_UNITS, sampleUnitAtDay } from './data/units';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseDateToDay } from './utils/time';
import {
  buildAtlasShareUrl,
  hasAtlasParams,
  parseAtlasUrlParams,
  resolveEntityDefaultCamera,
} from './utils/urlState';
import { EuropeMap } from './components/EuropeMap';
import { ShareLinkOutcome, TopBar, executeShareDeepLink } from './components/TopBar';
import { ClassroomSidebar, SidebarTabId, resolveSidebarOobDay } from './components/ClassroomSidebar';
import { InspectorPanel, resolveInspectorDay } from './components/InspectorPanel';
import { TimelineBar } from './components/TimelineBar';
import { TelemetryBar } from './components/TelemetryBar';
import { DispatchToast } from './components/DispatchToast';
import { StoryCaptionCard } from './components/StoryCaptionCard';
import { ModalErrorBoundary, createRetryableLazy } from './components/ErrorBoundary';
import {
  BookmarkSaveOutcome,
  LessonBookmark,
  appendBookmarkWithLimit,
  createBookmarkId,
  deleteBookmarkWithReconcile,
  loadBookmarks,
  reconcileDeckReplacement,
} from './utils/bookmarks';
import { CartographicPalette } from './utils/colors';
import { MapAnnotation, loadAnnotations, sanitizeAnnotations, saveAnnotations } from './utils/annotations';
import { FACTION_SPOTLIGHTS, FactionSpotlight } from './utils/factionFilter';
import { computeBattleReplayPlan } from './utils/relations';
import { MapThemeId, isValidMapTheme } from './utils/mapThemes';
import {
  computeBottomDockOffsets,
  computeSlidePresenterInsets,
  computeStoryCardInsets,
  computeTopHudOffsets,
  ensureLayerForEntity,
  formatLiveRegionAnnouncement,
  reconcileSidebarsForWidth,
  resolvePresentationToggle,
  resolveStoryModeExitState,
  shouldAutoFollowChapter,
} from './utils/hudLayout';
import { computeStrategicDelta, formatSignedDelta } from './utils/theaterStats';
import { readStorage, subscribeStorageChanges, writeStorage } from './utils/storage';
import {
  isAudioContextRunning,
  isSoundEnabled,
  playChapterChime,
  playClick,
  setSoundEnabled as setSoundEngineEnabled,
  syncSoundFromStorage,
  unlockAudioOnGesture,
} from './utils/sound';
import { resolvePlayStartDay, useTimelinePlayback } from './hooks/useTimelinePlayback';
import { useAtlasHotkeys } from './hooks/useAtlasHotkeys';
import { useFocusTrap } from './hooks/useFocusTrap';
import type { SearchEntry } from './utils/searchIndex';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from './map/constants';

const searchModalLoader = createRetryableLazy(() =>
  import('./components/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const bookmarkModalLoader = createRetryableLazy(() =>
  import('./components/BookmarkDeckModal').then((m) => ({ default: m.BookmarkDeckModal }))
);
const quizModalLoader = createRetryableLazy(() =>
  import('./components/QuizModal').then((m) => ({ default: m.QuizModal }))
);
const tourModalLoader = createRetryableLazy(() =>
  import('./components/QuickStartTour').then((m) => ({ default: m.QuickStartTour }))
);

const DEFAULT_LAYERS: LayerVisibility = {
  political: true,
  occupationShading: true,
  frontlines: true,
  units: true,
  arrows: true,
  fortifications: true,
  airWar: true,
  navalWar: true,
  battles: true,
  ukBuildup: true,
  geography: true,
  seasons: true,
  labels: true,
};

const CHAPTER_START_DAYS = CLASSROOM_CHAPTERS.map((ch) => parseDateToDay(ch.startDate));

export interface BookmarkVisualPatch {
  layers: LayerVisibility;
  factionSpotlight: FactionSpotlight;
  mapTheme: MapThemeId | undefined;
  palette: CartographicPalette | undefined;
}

/**
 * Resolves visual layer/spotlight/theme/palette state when applying a bookmark slide.
 * Slides omitting `layers` or `factionSpotlight` (such as STARTER_LECTURE_DECK) reset
 * cleanly to defaults instead of leaking a prior filter/spotlight, while omitting
 * `mapTheme`/`palette` preserves the user's active theme/accessibility palette.
 */
export function resolveBookmarkVisualPatch(
  bm: Pick<LessonBookmark, 'layers' | 'factionSpotlight' | 'mapTheme' | 'palette'>,
  defaultLayers: LayerVisibility = DEFAULT_LAYERS
): BookmarkVisualPatch {
  return {
    layers: bm.layers ? { ...bm.layers } : { ...defaultLayers },
    factionSpotlight: bm.factionSpotlight ?? 'all',
    mapTheme: bm.mapTheme,
    palette: bm.palette,
  };
}

export interface UnitTrackTogglePlan {
  nextTrackedId: string | null;
  targetCenter: [number, number] | null;
  jumpDate: string | null;
}

/**
 * Pure transition planner for Track Camera toggling.
 * Targets the unit's live sampled coordinates at `currentDay` when active,
 * falling back to `waypoints[0]` (plus date jump) only when currently inactive.
 */
export function resolveUnitTrackToggle(
  prevTrackedId: string | null,
  unit: MilitaryUnit | null | undefined,
  currentDay: number,
  sampleFn: (u: MilitaryUnit, day: number) => { lon: number; lat: number } | null = sampleUnitAtDay
): UnitTrackTogglePlan {
  if (!unit || prevTrackedId === unit.id) {
    return { nextTrackedId: null, targetCenter: null, jumpDate: null };
  }
  const live = sampleFn(unit, currentDay);
  if (live) {
    return {
      nextTrackedId: unit.id,
      targetCenter: [live.lon, live.lat],
      jumpDate: null,
    };
  }
  if (unit.waypoints.length > 0) {
    const wp0 = unit.waypoints[0];
    return {
      nextTrackedId: unit.id,
      targetCenter: [wp0.lon, wp0.lat],
      jumpDate: wp0.date,
    };
  }
  return { nextTrackedId: unit.id, targetCenter: null, jumpDate: null };
}

export function App() {
  // Parse optional shareable URL deep-link params (?date=1944-06-06&cam=west-uk&peak=1&stats=1)
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return {
        day: MIN_DAY,
        cam: null as CameraView | null,
        viewport: null as { center: [number, number]; zoom: number } | null,
        peak: false,
        ghostBenchmark: 'peak-1942' as GhostBenchmarkId,
        stats: false,
        palette: null as CartographicPalette | null,
        theme: null as MapThemeId | null,
        spotlight: null as FactionSpotlight | null,
        entity: null as SelectedEntity,
        layers: null as LayerVisibility | null,
        trackUnitId: null as string | null,
      };
    }
    return parseAtlasUrlParams(window.location.search);
  }, []);

  const [currentDay, setCurrentDay] = useState<number>(initialParams.day);
  const dayRef = useRef<number>(initialParams.day);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedDaysPerSec, setSpeedDaysPerSec] = useState<number>(16);
  const [layers, setLayers] = useState<LayerVisibility>(() => {
    let base = initialParams.layers ?? DEFAULT_LAYERS;
    if (initialParams.entity) {
      base = ensureLayerForEntity(base, initialParams.entity);
    }
    if (initialParams.trackUnitId) {
      const tracked = MILITARY_UNITS.find((u) => u.id === initialParams.trackUnitId);
      if (tracked) {
        base = ensureLayerForEntity(base, { kind: 'unit', data: tracked });
      }
    }
    return base;
  });
  const [selected, setSelected] = useState<SelectedEntity>(initialParams.entity);
  const [leftOpen, setLeftOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024
  );
  const [rightOpen, setRightOpen] = useState<boolean>(() =>
    initialParams.entity
      ? true
      : typeof window === 'undefined'
      ? true
      : window.innerWidth >= 1200
  );
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [storyMode, setStoryMode] = useState<boolean>(false);
  const [autoFollow, setAutoFollow] = useState<boolean>(false);
  const [loopChapter, setLoopChapter] = useState<boolean>(false);
  const [showAxisPeak, setShowAxisPeak] = useState<boolean>(initialParams.peak);
  const [ghostBenchmark, setGhostBenchmark] = useState<GhostBenchmarkId>(initialParams.ghostBenchmark);
  const [showTelemetry, setShowTelemetry] = useState<boolean>(initialParams.stats);
  const [telemetryHeight, setTelemetryHeight] = useState<number>(0);
  const [timelineHeight, setTimelineHeight] = useState<number>(106);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const rightOpenRef = useRef<boolean>(rightOpen);
  rightOpenRef.current = rightOpen;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const w = window.innerWidth;
      setIsCompactViewport(w < 1024);
      setIsNarrowViewport(w < 768);
      if (w < 1024) {
        setLeftOpen((prevLeft) =>
          reconcileSidebarsForWidth(prevLeft, rightOpenRef.current, w).leftOpen
        );
      }
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const initialEntityCamera = useMemo(() => {
    if (initialParams.cam || initialParams.viewport) return null;
    if (initialParams.entity) {
      return resolveEntityDefaultCamera(initialParams.entity, initialParams.day);
    }
    if (initialParams.trackUnitId) {
      const tracked = MILITARY_UNITS.find((u) => u.id === initialParams.trackUnitId);
      if (tracked) {
        return resolveEntityDefaultCamera({ kind: 'unit', data: tracked }, initialParams.day);
      }
    }
    return null;
  }, [initialParams]);
  const [activeCameraId, setActiveCameraId] = useState<string>(
    initialParams.cam?.id || (initialParams.viewport || initialEntityCamera ? 'custom' : 'global-world')
  );
  const [targetCamera, setTargetCamera] = useState<{
    center: [number, number];
    zoom: number;
    seq: number;
  } | null>(
    initialParams.cam
      ? { center: initialParams.cam.center, zoom: initialParams.cam.zoom, seq: 1 }
      : initialParams.viewport
      ? { center: initialParams.viewport.center, zoom: initialParams.viewport.zoom, seq: 1 }
      : initialEntityCamera
      ? { center: initialEntityCamera.center, zoom: initialEntityCamera.zoom, seq: 1 }
      : null
  );
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [bookmarksOpen, setBookmarksOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [modalRetryNonce, setModalRetryNonce] = useState({
    search: 0,
    bookmarks: 0,
    quiz: 0,
    tour: 0,
  });
  const handleRetrySearchModal = useCallback(() => {
    searchModalLoader.reset();
    setModalRetryNonce((n) => ({ ...n, search: n.search + 1 }));
  }, []);
  const handleRetryBookmarkModal = useCallback(() => {
    bookmarkModalLoader.reset();
    setModalRetryNonce((n) => ({ ...n, bookmarks: n.bookmarks + 1 }));
  }, []);
  const handleRetryQuizModal = useCallback(() => {
    quizModalLoader.reset();
    setModalRetryNonce((n) => ({ ...n, quiz: n.quiz + 1 }));
  }, []);
  const handleRetryTourModal = useCallback(() => {
    tourModalLoader.reset();
    setModalRetryNonce((n) => ({ ...n, tour: n.tour + 1 }));
  }, []);
  const LazySearchModal = searchModalLoader.getComponent();
  const LazyBookmarkDeckModal = bookmarkModalLoader.getComponent();
  const LazyQuizModal = quizModalLoader.getComponent();
  const LazyQuickStartTour = tourModalLoader.getComponent();
  const [showPerfHud, setShowPerfHud] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    const hasDeepLink =
      typeof window !== 'undefined' && hasAtlasParams(window.location.search);
    if (hasDeepLink) return false;
    return !readStorage<boolean>('tour_dismissed', false, (v): v is boolean => typeof v === 'boolean');
  });
  const [bookmarks, setBookmarks] = useState<LessonBookmark[]>(() => loadBookmarks());
  const [activeSlideId, setActiveSlideId] = useState<string | null>(null);
  const [presentingDeck, setPresentingDeck] = useState<boolean>(false);
  const cameraSnapshotRef = useRef<{ center: [number, number]; zoom: number }>({
    center: [22, 22],
    zoom: 1.0,
  });
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapZoomControlRef = useRef<{ zoomBy: (factor: number) => void } | null>(null);
  const helpDialogRef = useRef<HTMLDivElement>(null);
  const [trackedUnitId, setTrackedUnitId] = useState<string | null>(initialParams.trackUnitId);
  const [rulerActive, setRulerActive] = useState<boolean>(false);
  const [annotateActive, setAnnotateActive] = useState<boolean>(false);
  const [annotations, setAnnotations] = useState<MapAnnotation[]>(() => loadAnnotations());
  const [factionSpotlight, setFactionSpotlight] = useState<FactionSpotlight>(
    initialParams.spotlight ?? 'all'
  );
  const [mapTheme, setMapTheme] = useState<MapThemeId>(() =>
    initialParams.theme ?? readStorage<MapThemeId>('map_theme', 'obsidian', isValidMapTheme)
  );
  const [palette, setPalette] = useState<CartographicPalette>(() =>
    initialParams.palette ??
    readStorage<CartographicPalette>(
      'palette',
      'classic',
      (v): v is CartographicPalette => v === 'classic' || v === 'colorblind'
    )
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    const defaultRm =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return readStorage<boolean>('reduced_motion', defaultRm, (v): v is boolean => typeof v === 'boolean');
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isSoundEnabled());
  const [sidebarTab, setSidebarTab] = useState<SidebarTabId>('chapters');
  const [focusedGlossaryTerm, setFocusedGlossaryTerm] = useState<{ term: string; seq: number } | null>(null);
  const glossaryJumpSeqRef = useRef<number>(0);
  const [activeDispatch, setActiveDispatch] = useState<BattleEvent | null>(null);
  const [dispatchPaused, setDispatchPaused] = useState<boolean>(false);
  const [shareToast, setShareToast] = useState<{
    text: string;
    tone: 'ok' | 'warn' | 'error';
  } | null>(null);
  const shareToastTimerRef = useRef<number>(0);

  const showToast = useCallback(
    (text: string, tone: 'ok' | 'warn' | 'error' = 'ok', durationMs = 2800) => {
      setShareToast({ text, tone });
      window.clearTimeout(shareToastTimerRef.current);
      shareToastTimerRef.current = window.setTimeout(() => setShareToast(null), durationMs);
    },
    []
  );

  const camSeqRef = useRef(
    initialParams.cam || initialParams.viewport || initialEntityCamera ? 1 : 0
  );
  const lastChapterIdRef = useRef<string>('');

  const handleTogglePalette = useCallback(() => {
    const next: CartographicPalette = palette === 'classic' ? 'colorblind' : 'classic';
    setPalette(next);
    writeStorage('palette', next);
  }, [palette]);

  const handleToggleReducedMotion = useCallback(() => {
    const next = !reducedMotion;
    setReducedMotion(next);
    writeStorage('reduced_motion', next);
  }, [reducedMotion]);

  const handleChangeMapTheme = useCallback((next: MapThemeId) => {
    setMapTheme(next);
    writeStorage('map_theme', next);
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundEngineEnabled(next);
    if (next) playClick();
  }, [soundEnabled]);

  // Proactively unlock persisted Web Audio context across user gestures until running
  useEffect(() => {
    if (!soundEnabled || typeof window === 'undefined' || isAudioContextRunning()) return;
    const detach = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
    };
    const onGesture = (e: Event) => {
      if (e.type === 'pointerdown') {
        if ('pointerType' in e && (e as PointerEvent).pointerType !== 'mouse') {
          return;
        }
        unlockAudioOnGesture(true);
      } else {
        unlockAudioOnGesture();
      }
      if (isAudioContextRunning()) {
        detach();
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('click', onGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onGesture, { capture: true, passive: true });
    return detach;
  }, [soundEnabled]);

  // Synchronize bookmarks, map annotations, and user preferences across browser tabs
  useEffect(() => {
    return subscribeStorageChanges((key) => {
      if (key === null || key === 'lesson_bookmarks') {
        const nextDeck = loadBookmarks();
        setBookmarks(nextDeck);
        setActiveSlideId((prev) =>
          prev !== null && nextDeck.some((b) => b.id === prev) ? prev : null
        );
        if (nextDeck.length === 0) {
          setPresentingDeck(false);
        }
      }
      if (key === null || key === 'map_annotations_v1') {
        setAnnotations(loadAnnotations());
      }
      if (key === null || key === 'palette') {
        setPalette(
          readStorage<CartographicPalette>(
            'palette',
            'classic',
            (v): v is CartographicPalette => v === 'classic' || v === 'colorblind'
          )
        );
      }
      if (key === null || key === 'map_theme') {
        setMapTheme(readStorage<MapThemeId>('map_theme', 'obsidian', isValidMapTheme));
      }
      if (key === null || key === 'reduced_motion') {
        const defaultRm =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setReducedMotion(
          readStorage<boolean>(
            'reduced_motion',
            defaultRm,
            (v): v is boolean => typeof v === 'boolean'
          )
        );
      }
      if (key === null || key === 'sound_enabled') {
        setSoundEnabled(syncSoundFromStorage());
      }
    });
  }, []);

  const handleDismissTour = useCallback(() => {
    setTourOpen(false);
    writeStorage('tour_dismissed', true);
  }, []);

  const handleCopyShareLink = useCallback(async (): Promise<ShareLinkOutcome> => {
    const captureDay = dayRef.current;
    const shareUrl = buildAtlasShareUrl(window.location.href, {
      day: captureDay,
      activeCameraId,
      viewport: cameraSnapshotRef.current,
      showAxisPeak,
      ghostBenchmark,
      showTelemetry,
      palette,
      mapTheme,
      factionSpotlight,
      selected,
      layers,
      trackedUnitId,
    });
    const outcome = await executeShareDeepLink(shareUrl, {
      replaceState: (url) => window.history.replaceState({}, '', url),
      writeClipboard: navigator.clipboard?.writeText
        ? (text) => navigator.clipboard.writeText(text)
        : undefined,
    });
    const entityNote = selected ? ` · ${selected.data.name}` : '';
    if (outcome === 'copied') {
      showToast(`Deep link copied (${formatDayISO(captureDay)}${entityNote})`, 'ok', 3200);
    } else if (outcome === 'address_bar_only') {
      showToast('Link updated in address bar — copy URL manually', 'warn', 3400);
    } else {
      showToast('Share link unavailable in this browser context', 'error', 3400);
    }
    return outcome;
  }, [activeCameraId, factionSpotlight, ghostBenchmark, layers, mapTheme, palette, selected, showAxisPeak, showTelemetry, showToast, trackedUnitId]);

  const clearActiveDispatch = useCallback(() => {
    setActiveDispatch(null);
    setDispatchPaused(false);
  }, []);

  const setDayBoth = useCallback(
    (d: number, immediate = false) => {
      const clamped = clamp(Math.floor(d), MIN_DAY, MAX_DAY);
      dayRef.current = clamped;
      clearActiveDispatch();
      if (immediate) {
        setCurrentDay(clamped);
      } else {
        React.startTransition(() => {
          setCurrentDay(clamped);
        });
      }
    },
    [clearActiveDispatch]
  );

  // Determine active classroom chapter for the current date using chapter startDate thresholds
  const activeChapter = useMemo<ClassroomChapter>(() => {
    if (CHAPTER_START_DAYS.length === CLASSROOM_CHAPTERS.length) {
      return resolveChapterForDay(currentDay, CLASSROOM_CHAPTERS);
    }
    return CLASSROOM_CHAPTERS[0];
  }, [currentDay]);

  const ghostDelta = useMemo(
    () => (showAxisPeak ? computeStrategicDelta(currentDay, ghostBenchmark) : null),
    [currentDay, ghostBenchmark, showAxisPeak]
  );

  const isTourVisible =
    tourOpen && !quizOpen && !searchOpen && !bookmarksOpen && !helpOpen && !presentationMode;
  const hasPresentationBanner = presentationMode && !storyMode && !quizOpen && !isTourVisible;
  const hasTrackedUnitBanner = Boolean(trackedUnitId) && !isTourVisible && !quizOpen;
  const hasGhostCompareBanner = showAxisPeak && !quizOpen && !isTourVisible;
  const hasGhostDeltas = Boolean(ghostDelta && Math.abs(ghostDelta.daysDelta) >= 3);
  const hasSpotlightBanner = factionSpotlight !== 'all' && !quizOpen && !isTourVisible;
  const hasSlidePresenterBar =
    presentingDeck && !storyMode && !bookmarksOpen && !quizOpen && !isTourVisible && bookmarks.length > 0;
  const topHud = useMemo(
    () =>
      computeTopHudOffsets({
        hasPresentationBanner,
        hasTrackedUnit: hasTrackedUnitBanner,
        hasGhostCompare: hasGhostCompareBanner,
        hasGhostDeltas,
        hasSpotlight: hasSpotlightBanner,
        hasSlidePresenter: hasSlidePresenterBar,
        hasDispatchToast: Boolean(activeDispatch),
        hasShareToast: Boolean(shareToast),
        isNarrowViewport,
      }),
    [
      activeDispatch,
      hasGhostCompareBanner,
      hasGhostDeltas,
      hasPresentationBanner,
      hasSlidePresenterBar,
      hasSpotlightBanner,
      hasTrackedUnitBanner,
      isNarrowViewport,
      shareToast,
    ]
  );

  const leftPanelVisible = !presentationMode && leftOpen;
  const rightPanelVisible =
    (!presentationMode && rightOpen) || (presentationMode && selected !== null);
  const bottomDock = useMemo(
    () =>
      computeBottomDockOffsets({
        timelineHeight,
        telemetryOpen: showTelemetry && !presentationMode,
        telemetryHeight,
        presentationMode,
        isCompactViewport,
      }),
    [isCompactViewport, presentationMode, showTelemetry, telemetryHeight, timelineHeight]
  );
  const storyCardInsets = useMemo(
    () =>
      computeStoryCardInsets({
        leftPanelVisible,
        rightPanelVisible,
        telemetryOpen: showTelemetry && !presentationMode,
        telemetryHeight,
        timelineHeight,
        isCompactViewport,
      }),
    [isCompactViewport, leftPanelVisible, presentationMode, rightPanelVisible, showTelemetry, telemetryHeight, timelineHeight]
  );
  const slidePresenterInsets = useMemo(
    () =>
      computeSlidePresenterInsets({
        leftPanelVisible,
        rightPanelVisible,
        isCompactViewport,
      }),
    [isCompactViewport, leftPanelVisible, rightPanelVisible]
  );

  const prevAutoFollowBeforeStoryRef = useRef<boolean>(false);
  const prevPresentationBeforeStoryRef = useRef<boolean>(false);

  const exitStoryMode = useCallback((alsoExitPresentation = true) => {
    setStoryMode(false);
    setIsPlaying(false);
    if (alsoExitPresentation) {
      const restored = resolveStoryModeExitState(
        prevAutoFollowBeforeStoryRef.current,
        prevPresentationBeforeStoryRef.current,
        false,
        true
      );
      setAutoFollow(restored.nextAutoFollow);
      setPresentationMode(restored.nextPresentationMode);
    } else {
      setAutoFollow(prevAutoFollowBeforeStoryRef.current);
    }
  }, []);

  const handleTogglePresentation = useCallback(() => {
    const next = resolvePresentationToggle(presentationMode, storyMode);
    setPresentationMode(next.nextPresentationMode);
    if (!next.nextStoryMode && storyMode) {
      exitStoryMode(false);
    }
  }, [exitStoryMode, presentationMode, storyMode]);

  const handleExportPng = useCallback(async (): Promise<boolean> => {
    const canvas = mapCanvasRef.current;
    if (!canvas) {
      showToast('PNG export unavailable — map canvas not ready', 'error', 2800);
      return false;
    }
    const activeGhost = showAxisPeak
      ? GHOST_BENCHMARKS.find((b) => b.id === ghostBenchmark)?.label || null
      : null;
    const activeSpotlightLabel =
      factionSpotlight !== 'all'
        ? FACTION_SPOTLIGHTS.find((f) => f.id === factionSpotlight)?.label || null
        : null;
    const captureDay = dayRef.current;
    const captureChapter = resolveChapterForDay(Math.floor(captureDay), CLASSROOM_CHAPTERS);
    const capturePalette = palette;
    const captureTheme = mapTheme;
    try {
      const { exportAnnotatedMapPng } = await import('./utils/exportSnapshot');
      const ok = await exportAnnotatedMapPng({
        sourceCanvas: canvas,
        day: captureDay,
        chapterTitle: captureChapter.title,
        chapterNumber: captureChapter.number,
        ghostLabel: activeGhost,
        palette: capturePalette,
        mapTheme: captureTheme,
        spotlightLabel: activeSpotlightLabel,
      });
      if (ok) {
        showToast(`Slide PNG exported (bellum-ww2-${formatDayISO(captureDay)}.png)`, 'ok', 2800);
      } else {
        showToast('PNG export failed — browser blocked canvas snapshot', 'error', 3200);
      }
      return ok;
    } catch {
      showToast('PNG export failed — browser blocked canvas snapshot', 'error', 3200);
      return false;
    }
  }, [factionSpotlight, ghostBenchmark, mapTheme, palette, showAxisPeak, showToast]);

  const flyTo = useCallback(
    (center: [number, number], zoom: number, cameraId = 'custom', preserveTracking = false) => {
      if (!preserveTracking) {
        setTrackedUnitId(null);
      }
      camSeqRef.current += 1;
      setActiveCameraId(cameraId);
      setTargetCamera({ center, zoom, seq: camSeqRef.current });
    },
    []
  );

  const handleFocusQuizQuestion = useCallback(
    (date: string, center: [number, number], zoom: number) => {
      setIsPlaying(false);
      setTrackedUnitId(null);
      setLayers((prev) =>
        prev.political && prev.occupationShading && prev.frontlines && prev.battles && prev.labels
          ? prev
          : {
              ...prev,
              political: true,
              occupationShading: true,
              frontlines: true,
              battles: true,
              labels: true,
            }
      );
      setDayBoth(parseDateToDay(date));
      flyTo(center, zoom, 'custom');
    },
    [flyTo, setDayBoth]
  );

  useEffect(() => () => {
    window.clearTimeout(shareToastTimerRef.current);
  }, []);

  // Optional Auto-Follow Camera & Story Mode dynamic chapter pacing during active playback
  useEffect(() => {
    const prevId = lastChapterIdRef.current;
    lastChapterIdRef.current = activeChapter.id;
    if (
      !shouldAutoFollowChapter({
        autoFollow,
        storyMode,
        isPlaying,
        trackedUnitId,
        prevChapterId: prevId,
        nextChapterId: activeChapter.id,
      })
    ) {
      return;
    }
    flyTo(activeChapter.camera.center, activeChapter.camera.zoom, 'auto');
    if (storyMode) {
      setSpeedDaysPerSec(activeChapter.suggestedSpeed);
      playChapterChime();
    }
  }, [activeChapter, autoFollow, flyTo, isPlaying, storyMode, trackedUnitId]);

  useTimelinePlayback({
    currentDay,
    dayRef,
    isPlaying,
    speedDaysPerSec,
    loopChapter,
    activeChapter,
    hasActiveDispatch: Boolean(activeDispatch),
    dispatchPaused,
    setCurrentDay,
    setIsPlaying,
    setActiveDispatch,
  });

  const openRightInspector = useCallback(() => {
    setRightOpen(true);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setLeftOpen(false);
    }
  }, []);

  // Open Inspector automatically whenever user clicks an entity on the map
  const handleSelectEntity = useCallback(
    (entity: SelectedEntity) => {
      setSelected(entity);
      if (entity) {
        openRightInspector();
      }
    },
    [openRightInspector]
  );

  // When navigating to related entities inside InspectorPanel, ensure their map layer is visible
  const handleSelectFromInspector = useCallback((entity: SelectedEntity) => {
    setSelected(entity);
    if (entity) {
      setLayers((prev) => ensureLayerForEntity(prev, entity));
    }
  }, []);

  const handleSelectChapter = useCallback(
    (ch: ClassroomChapter) => {
      lastChapterIdRef.current = ch.id;
      playChapterChime();
      setDayBoth(parseDateToDay(ch.jumpDate), true);
      setSpeedDaysPerSec(ch.suggestedSpeed);
      setSelected(null);
      flyTo(ch.camera.center, ch.camera.zoom, 'chapter');
    },
    [flyTo, setDayBoth]
  );

  const handleSelectCamera = useCallback(
    (cam: CameraView) => {
      flyTo(cam.center, cam.zoom, cam.id);
    },
    [flyTo]
  );

  const handleJumpToDate = useCallback(
    (dateStr: string, coords?: [number, number], zoom?: number) => {
      setIsPlaying(false);
      if (dateStr) setDayBoth(parseDateToDay(dateStr));
      if (coords) {
        flyTo(coords, zoom ?? 2.8, 'custom');
      }
    },
    [flyTo, setDayBoth]
  );

  const handleToggleTrackUnit = useCallback(
    (unitId: string) => {
      const u = MILITARY_UNITS.find((item) => item.id === unitId);
      const plan = resolveUnitTrackToggle(trackedUnitId, u, dayRef.current);
      setTrackedUnitId(plan.nextTrackedId);
      if (plan.nextTrackedId && u) {
        setLayers((prev) => ensureLayerForEntity(prev, { kind: 'unit', data: u }));
      }
      if (plan.jumpDate) {
        setDayBoth(parseDateToDay(plan.jumpDate));
      }
      if (plan.targetCenter) {
        flyTo(plan.targetCenter, 2.8, 'custom', true);
      }
    },
    [flyTo, setDayBoth, trackedUnitId]
  );

  const handlePlayUnitOdyssey = useCallback(
    (unitId: string) => {
      const u = MILITARY_UNITS.find((item) => item.id === unitId);
      if (!u || u.waypoints.length === 0) return;
      const wp0 = u.waypoints[0];
      setLoopChapter(false);
      setLayers((prev) => ensureLayerForEntity(prev, { kind: 'unit', data: u }));
      setDayBoth(parseDateToDay(wp0.date));
      flyTo([wp0.lon, wp0.lat], 2.9, 'custom', true);
      setTrackedUnitId(unitId);
      setSpeedDaysPerSec(16);
      setIsPlaying(true);
    },
    [flyTo, setDayBoth]
  );

  const trackedUnit = useMemo(
    () => (trackedUnitId ? MILITARY_UNITS.find((u) => u.id === trackedUnitId) || null : null),
    [trackedUnitId]
  );

  const handleInspectBattle = useCallback(
    (b: BattleEvent) => {
      setIsPlaying(false);
      clearActiveDispatch();
      setDayBoth(parseDateToDay(b.date));
      flyTo([b.lon, b.lat], 3.3, 'custom');
      setSelected({ kind: 'battle', data: b });
      setLayers((prev) => ensureLayerForEntity(prev, { kind: 'battle', data: b }));
      openRightInspector();
    },
    [clearActiveDispatch, flyTo, openRightInspector, setDayBoth]
  );

  const handleReplayBattle = useCallback(
    (b: BattleEvent) => {
      const plan = computeBattleReplayPlan(b);
      const clampedStartDay = clamp(Math.floor(plan.startDay), MIN_DAY, MAX_DAY);
      setLoopChapter(false);
      setLayers((prev) => ensureLayerForEntity(prev, { kind: 'battle', data: b }));
      setTrackedUnitId(null);
      clearActiveDispatch();
      lastChapterIdRef.current = resolveChapterForDay(clampedStartDay, CLASSROOM_CHAPTERS).id;
      setDayBoth(clampedStartDay, true);
      flyTo(plan.center, plan.zoom, 'custom');
      setSpeedDaysPerSec(plan.speedDaysPerSec);
      setIsPlaying(true);
      showToast(`Replaying ${b.shortName} (${plan.speedDaysPerSec} d/s)`, 'ok', 2400);
    },
    [clearActiveDispatch, flyTo, setDayBoth, showToast]
  );

  const handleInspectUnitFromOOB = useCallback(
    (u: MilitaryUnit, track = false) => {
      if (!track) {
        setIsPlaying(false);
      }
      const live = sampleUnitAtDay(u, dayRef.current);
      if (live) {
        flyTo([live.lon, live.lat], 3.1, 'custom', track);
      } else if (u.waypoints.length > 0) {
        const wp0 = u.waypoints[0];
        setDayBoth(parseDateToDay(wp0.date));
        flyTo([wp0.lon, wp0.lat], 3.1, 'custom', track);
      }
      setSelected({ kind: 'unit', data: u });
      setLayers((prev) => ensureLayerForEntity(prev, { kind: 'unit', data: u }));
      openRightInspector();
      if (track) {
        setTrackedUnitId(u.id);
      }
    },
    [flyTo, openRightInspector, setDayBoth]
  );

  const handleSelectBattleDate = useCallback(
    (battleId: string) => {
      const b = BATTLE_EVENTS.find((ev) => ev.id === battleId);
      if (b) {
        setSelected({ kind: 'battle', data: b });
        setLayers((prev) => ensureLayerForEntity(prev, { kind: 'battle', data: b }));
        openRightInspector();
      }
    },
    [openRightInspector]
  );

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleApplyLayerPreset = useCallback(
    (preset: 'all' | 'political' | 'sea_air' | 'land_tactical') => {
      if (preset === 'all') {
        setLayers(DEFAULT_LAYERS);
      } else if (preset === 'political') {
        setLayers({
          political: true,
          occupationShading: true,
          frontlines: true,
          units: false,
          arrows: false,
          fortifications: false,
          airWar: false,
          navalWar: false,
          battles: false,
          ukBuildup: false,
          geography: false,
          seasons: false,
          labels: true,
        });
      } else if (preset === 'sea_air') {
        setLayers({
          political: true,
          occupationShading: false,
          frontlines: false,
          units: true,
          arrows: false,
          fortifications: false,
          airWar: true,
          navalWar: true,
          battles: true,
          ukBuildup: true,
          geography: false,
          seasons: false,
          labels: true,
        });
      } else {
        setLayers({
          political: true,
          occupationShading: true,
          frontlines: true,
          units: true,
          arrows: true,
          fortifications: true,
          airWar: false,
          navalWar: false,
          battles: true,
          ukBuildup: false,
          geography: true,
          seasons: true,
          labels: true,
        });
      }
    },
    []
  );

  const handleSelectSearchEntry = useCallback(
    (entry: SearchEntry) => {
      setIsPlaying(false);
      setTrackedUnitId(null);
      if (entry.glossaryTerm) {
        if (entry.chapter) {
          handleSelectChapter(entry.chapter);
        }
        if (storyMode) {
          exitStoryMode(false);
        }
        if (presentationMode) {
          setPresentationMode(false);
        }
        setLeftOpen(true);
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setRightOpen(false);
        }
        setSidebarTab('legend');
        glossaryJumpSeqRef.current += 1;
        setFocusedGlossaryTerm({ term: entry.glossaryTerm, seq: glossaryJumpSeqRef.current });
        return;
      }
      if (entry.chapter) {
        handleSelectChapter(entry.chapter);
        return;
      }
      if (entry.jumpDate) {
        setDayBoth(parseDateToDay(entry.jumpDate));
      }
      if (entry.coords) {
        flyTo(entry.coords, entry.zoom ?? 3.0, 'custom');
      }
      if (entry.entity) {
        const entity = entry.entity;
        setLayers((prev) => ensureLayerForEntity(prev, entity));
        setSelected(entity);
        openRightInspector();
      }
    },
    [exitStoryMode, flyTo, handleSelectChapter, openRightInspector, presentationMode, setDayBoth, storyMode]
  );

  const handleSaveBookmark = useCallback(
    (title: string, note: string): BookmarkSaveOutcome => {
      const snap = cameraSnapshotRef.current;
      const bm: LessonBookmark = {
        id: createBookmarkId(),
        title,
        note,
        date: formatDayISO(dayRef.current),
        center: snap.center,
        zoom: snap.zoom,
        showAxisPeak,
        ghostBenchmark,
        showTelemetry,
        layers: { ...layers },
        factionSpotlight,
        mapTheme,
        palette,
        createdAt: Date.now(),
      };
      const { next, outcome } = appendBookmarkWithLimit(bookmarks, bm);
      if (outcome === 'limit_reached') {
        return 'limit_reached';
      }
      setBookmarks(next);
      setActiveSlideId(bm.id);
      return outcome;
    },
    [bookmarks, factionSpotlight, ghostBenchmark, layers, mapTheme, palette, showAxisPeak, showTelemetry]
  );

  const handleApplyBookmark = useCallback(
    (bm: LessonBookmark) => {
      setIsPlaying(false);
      setTrackedUnitId(null);
      setActiveSlideId(bm.id);
      setDayBoth(parseDateToDay(bm.date));
      flyTo(bm.center, bm.zoom, 'custom');
      setShowAxisPeak(bm.showAxisPeak);
      setGhostBenchmark(bm.ghostBenchmark);
      setShowTelemetry(bm.showTelemetry);
      const visualPatch = resolveBookmarkVisualPatch(bm, DEFAULT_LAYERS);
      setLayers(visualPatch.layers);
      setFactionSpotlight(visualPatch.factionSpotlight);
      if (visualPatch.mapTheme) {
        setMapTheme(visualPatch.mapTheme);
      }
      if (visualPatch.palette) {
        setPalette(visualPatch.palette);
      }
    },
    [flyTo, setDayBoth]
  );

  const handleDeleteBookmark = useCallback(
    (id: string): BookmarkSaveOutcome => {
      const { next, nextActiveSlideId, nextPresentingDeck, outcome } =
        deleteBookmarkWithReconcile(bookmarks, id, activeSlideId, presentingDeck, undefined, true);
      setBookmarks(next);
      setActiveSlideId(nextActiveSlideId);
      if (nextPresentingDeck !== presentingDeck) {
        setPresentingDeck(nextPresentingDeck);
      }
      if (outcome === 'storage_error') {
        showToast('Slide removed for this session only — browser storage failed', 'warn', 3400);
      }
      return outcome;
    },
    [activeSlideId, bookmarks, presentingDeck, showToast]
  );

  const handleChangeAnnotations = useCallback(
    (next: MapAnnotation[]) => {
      const capped = sanitizeAnnotations(next);
      setAnnotations(capped);
      const saved = saveAnnotations(capped);
      if (!saved) {
        showToast('Browser storage full or blocked — pins kept for this session only', 'warn', 3400);
      }
    },
    [showToast]
  );

  const handleToggleRuler = useCallback(() => {
    const next = !rulerActive;
    setRulerActive(next);
    if (next) setAnnotateActive(false);
  }, [rulerActive]);

  const handleToggleAnnotate = useCallback(() => {
    const next = !annotateActive;
    setAnnotateActive(next);
    if (next) setRulerActive(false);
  }, [annotateActive]);

  const handleReplaceBookmarks = useCallback(
    (items: LessonBookmark[]): BookmarkSaveOutcome => {
      const { next, nextActiveSlideId, nextPresentingDeck, outcome } =
        reconcileDeckReplacement(items, activeSlideId, presentingDeck);
      setBookmarks(next);
      setActiveSlideId(nextActiveSlideId);
      if (nextPresentingDeck !== presentingDeck) {
        setPresentingDeck(nextPresentingDeck);
      }
      return outcome;
    },
    [activeSlideId, presentingDeck]
  );

  const handleStartDeckPresentation = useCallback(() => {
    if (bookmarks.length === 0) return;
    const currentSlide = bookmarks.find((b) => b.id === activeSlideId) || bookmarks[0];
    if (storyMode) {
      exitStoryMode(false);
    }
    setBookmarksOpen(false);
    setPresentingDeck(true);
    handleApplyBookmark(currentSlide);
  }, [activeSlideId, bookmarks, exitStoryMode, handleApplyBookmark, storyMode]);

  const handleToggleStoryMode = useCallback(() => {
    clearActiveDispatch();
    if (storyMode) {
      exitStoryMode(true);
      return;
    }
    prevAutoFollowBeforeStoryRef.current = autoFollow;
    prevPresentationBeforeStoryRef.current = presentationMode;
    const restartDay = resolvePlayStartDay(dayRef.current, false, activeChapter);
    if (restartDay !== null) {
      setDayBoth(restartDay, true);
    }
    const targetChapter =
      restartDay !== null
        ? resolveChapterForDay(restartDay, CLASSROOM_CHAPTERS)
        : activeChapter;
    lastChapterIdRef.current = targetChapter.id;
    setLoopChapter(false);
    setStoryMode(true);
    setPresentationMode(true);
    setAutoFollow(true);
    setSelected(null);
    setTrackedUnitId(null);
    setPresentingDeck(false);
    setRulerActive(false);
    setAnnotateActive(false);
    setQuizOpen(false);
    setTourOpen(false);
    setSpeedDaysPerSec(targetChapter.suggestedSpeed);
    flyTo(targetChapter.camera.center, targetChapter.camera.zoom, 'auto');
    setIsPlaying(true);
    playChapterChime();
  }, [activeChapter, autoFollow, clearActiveDispatch, exitStoryMode, flyTo, presentationMode, setDayBoth, storyMode]);

  const handleTogglePlay = useCallback(() => {
    if (!isPlaying) {
      const restartDay = resolvePlayStartDay(dayRef.current, loopChapter, activeChapter);
      if (restartDay !== null) {
        setDayBoth(restartDay);
      }
    }
    setIsPlaying(!isPlaying);
  }, [activeChapter, isPlaying, loopChapter, setDayBoth]);

  const handleToggleLeft = useCallback(() => {
    const next = !leftOpen;
    setLeftOpen(next);
    if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setRightOpen(false);
    }
  }, [leftOpen]);

  const handleToggleRight = useCallback(() => {
    const next = !rightOpen;
    setRightOpen(next);
    if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setLeftOpen(false);
    }
  }, [rightOpen]);

  // Stable memoized callbacks so React.memo HUD components stay idle during 15Hz playback ticks
  const handleToggleAutoFollow = useCallback(() => setAutoFollow((a) => !a), []);
  const handleToggleAxisPeak = useCallback(() => setShowAxisPeak((v) => !v), []);
  const handleToggleTelemetry = useCallback(() => setShowTelemetry((v) => !v), []);
  const handleCloseTelemetry = useCallback(() => setShowTelemetry(false), []);
  const handleToggleLoopChapter = useCallback(() => setLoopChapter((v) => !v), []);
  const handleOpenSearch = useCallback(() => {
    setIsPlaying(false);
    setSearchOpen(true);
    setBookmarksOpen(false);
    setHelpOpen(false);
  }, []);
  const handleToggleSearch = useCallback(() => {
    const next = !searchOpen;
    setSearchOpen(next);
    if (next) {
      setIsPlaying(false);
      setBookmarksOpen(false);
      setHelpOpen(false);
    }
  }, [searchOpen]);
  const handleOpenBookmarks = useCallback(() => {
    setIsPlaying(false);
    setBookmarksOpen(true);
    setSearchOpen(false);
    setHelpOpen(false);
  }, []);
  const handleToggleBookmarks = useCallback(() => {
    const next = !bookmarksOpen;
    setBookmarksOpen(next);
    if (next) {
      setIsPlaying(false);
      setSearchOpen(false);
      setHelpOpen(false);
    }
  }, [bookmarksOpen]);
  const handleOpenHelp = useCallback(() => {
    setIsPlaying(false);
    setHelpOpen(true);
    setSearchOpen(false);
    setBookmarksOpen(false);
  }, []);
  const handleToggleHelp = useCallback(() => {
    const next = !helpOpen;
    setHelpOpen(next);
    if (next) {
      setIsPlaying(false);
      setSearchOpen(false);
      setBookmarksOpen(false);
    }
  }, [helpOpen]);
  const handleToggleQuiz = useCallback(() => {
    setIsPlaying(false);
    clearActiveDispatch();
    const next = !quizOpen;
    setQuizOpen(next);
    if (next) {
      if (storyMode) exitStoryMode(false);
      setSearchOpen(false);
      setBookmarksOpen(false);
      setHelpOpen(false);
    }
  }, [clearActiveDispatch, exitStoryMode, quizOpen, storyMode]);
  const handleCloseLeft = useCallback(() => setLeftOpen(false), []);
  const handleCloseRight = useCallback(() => {
    if (presentationMode) setSelected(null);
    else setRightOpen(false);
  }, [presentationMode]);
  const handleDismissDispatch = useCallback(() => {
    clearActiveDispatch();
  }, [clearActiveDispatch]);
  const handleDispatchPauseChange = useCallback((paused: boolean) => {
    setDispatchPaused(paused);
  }, []);
  const handleStopTracking = useCallback(() => setTrackedUnitId(null), []);
  const handleResetGlobalView = useCallback(() => {
    if (CAMERA_VIEWS[0]) handleSelectCamera(CAMERA_VIEWS[0]);
  }, [handleSelectCamera]);
  const handleManualViewportChange = useCallback(() => setActiveCameraId('custom'), []);
  const handleScrubDay = useCallback(
    (d: number) => {
      setIsPlaying(false);
      setDayBoth(d);
    },
    [setDayBoth]
  );
  const handleStoryPrevChapter = useCallback(() => {
    const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
    if (idx > 0) handleSelectChapter(CLASSROOM_CHAPTERS[idx - 1]);
  }, [activeChapter.id, handleSelectChapter]);
  const handleStoryNextChapter = useCallback(() => {
    const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
    if (idx < CLASSROOM_CHAPTERS.length - 1) handleSelectChapter(CLASSROOM_CHAPTERS[idx + 1]);
  }, [activeChapter.id, handleSelectChapter]);
  const handleExitStoryMode = useCallback(() => exitStoryMode(true), [exitStoryMode]);

  const hasSelection = selected !== null;

  // Classroom Keyboard Shortcuts (extracted hook)
  const hotkeyOptions = useMemo(
    () => ({
      activeChapterId: activeChapter.id,
      dayRef,
      mapZoomControlRef,
      searchOpen,
      bookmarksOpen,
      quizOpen,
      storyMode,
      presentingDeck: hasSlidePresenterBar,
      tourOpen: isTourVisible,
      helpOpen,
      annotateActive,
      rulerActive,
      trackedUnitId,
      presentationMode,
      hasSelection,
      setDayBoth,
      onToggleSearch: handleToggleSearch,
      onOpenSearch: handleOpenSearch,
      onTogglePlay: handleTogglePlay,
      onTogglePresentation: handleTogglePresentation,
      onToggleRuler: handleToggleRuler,
      onToggleAnnotate: handleToggleAnnotate,
      onToggleAxisPeak: () => setShowAxisPeak((v) => !v),
      onToggleLoopChapter: () => setLoopChapter((v) => !v),
      onToggleTelemetry: () => setShowTelemetry((v) => !v),
      onToggleBookmarks: handleToggleBookmarks,
      onToggleQuiz: handleToggleQuiz,
      onToggleStoryMode: handleToggleStoryMode,
      onResetAllLayers: () => {
        setLayers(DEFAULT_LAYERS);
        setFactionSpotlight('all');
        setRulerActive(false);
        setAnnotateActive(false);
        showToast('All map layers & filters restored', 'ok', 2200);
      },
      onTogglePerfHud: () => setShowPerfHud((v) => !v),
      onToggleHelp: handleToggleHelp,
      onSelectCamera: handleSelectCamera,
      onSelectChapter: handleSelectChapter,
      onCloseSearch: () => setSearchOpen(false),
      onCloseBookmarks: () => setBookmarksOpen(false),
      onCloseQuiz: () => setQuizOpen(false),
      onExitStoryMode: () => exitStoryMode(true),
      onExitDeckPresentation: () => setPresentingDeck(false),
      onDismissTour: handleDismissTour,
      onCloseHelp: () => setHelpOpen(false),
      onExitAnnotate: () => setAnnotateActive(false),
      onExitRuler: () => setRulerActive(false),
      onStopTracking: () => setTrackedUnitId(null),
      onClearSelection: () => setSelected(null),
      onExitPresentation: () => setPresentationMode(false),
    }),
    [
      activeChapter.id,
      annotateActive,
      bookmarksOpen,
      exitStoryMode,
      handleDismissTour,
      handleOpenSearch,
      handleSelectCamera,
      handleSelectChapter,
      handleToggleAnnotate,
      handleToggleBookmarks,
      handleToggleHelp,
      handleTogglePlay,
      handleTogglePresentation,
      handleToggleQuiz,
      handleToggleRuler,
      handleToggleSearch,
      handleToggleStoryMode,
      hasSelection,
      helpOpen,
      hasSlidePresenterBar,
      presentationMode,
      quizOpen,
      rulerActive,
      searchOpen,
      setDayBoth,
      storyMode,
      isTourVisible,
      trackedUnitId,
    ]
  );
  useAtlasHotkeys(hotkeyOptions);
  useFocusTrap(helpOpen, helpDialogRef);

  return (
    <div
      data-reduced-motion={reducedMotion ? 'true' : undefined}
      className="relative w-screen h-viewport overflow-hidden bg-[#0a1017]"
    >
      {/* Visually hidden live region for screen-reader chapter & timeline announcements */}
      <div className="sr-only" role="status" aria-live="polite">
        {formatLiveRegionAnnouncement({
          chapterNumber: activeChapter.number,
          chapterTitle: activeChapter.title,
          day: currentDay,
          isPlaying,
        })}
      </div>

      {/* Core Full-Viewport Interactive Cartographic Canvas */}
      <EuropeMap
        dayRef={dayRef}
        layers={layers}
        selected={selected}
        onSelect={handleSelectEntity}
        targetCamera={targetCamera}
        presentationMode={presentationMode}
        leftPanelVisible={!presentationMode && leftOpen}
        rightPanelVisible={(!presentationMode && rightOpen) || (presentationMode && selected !== null)}
        showAxisPeak={showAxisPeak}
        ghostBenchmark={ghostBenchmark}
        telemetryOpen={showTelemetry && !presentationMode}
        telemetryHeight={telemetryHeight}
        bottomClearancePx={bottomDock.dockClearancePx}
        trackedUnitId={trackedUnitId}
        onStopTracking={handleStopTracking}
        rulerActive={rulerActive}
        onToggleRuler={handleToggleRuler}
        annotateActive={annotateActive}
        onToggleAnnotate={handleToggleAnnotate}
        annotations={annotations}
        onChangeAnnotations={handleChangeAnnotations}
        cameraSnapshotRef={cameraSnapshotRef}
        exportCanvasRef={mapCanvasRef}
        palette={palette}
        reducedMotion={reducedMotion}
        showPerfHud={showPerfHud}
        factionSpotlight={factionSpotlight}
        mapTheme={mapTheme}
        zoomControlRef={mapZoomControlRef}
        onResetGlobalView={handleResetGlobalView}
        onManualViewportChange={handleManualViewportChange}
        winterPillTopPx={topHud.winterPillTopPx}
      />

      {/* Slim Top Command & Theater Camera Bar */}
      <TopBar
        activeCameraId={activeCameraId}
        onSelectCamera={handleSelectCamera}
        autoFollow={autoFollow}
        onToggleAutoFollow={handleToggleAutoFollow}
        showAxisPeak={showAxisPeak}
        onToggleAxisPeak={handleToggleAxisPeak}
        showTelemetry={showTelemetry}
        onToggleTelemetry={handleToggleTelemetry}
        onCopyShareLink={handleCopyShareLink}
        presentationMode={presentationMode}
        onTogglePresentation={handleTogglePresentation}
        leftOpen={leftOpen}
        onToggleLeft={handleToggleLeft}
        rightOpen={rightOpen}
        onToggleRight={handleToggleRight}
        onOpenSearch={handleOpenSearch}
        onOpenBookmarks={handleOpenBookmarks}
        bookmarkCount={bookmarks.length}
        onExportPng={handleExportPng}
        quizOpen={quizOpen}
        onToggleQuiz={handleToggleQuiz}
        storyMode={storyMode}
        onToggleStoryMode={handleToggleStoryMode}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenHelp={handleOpenHelp}
      />

      {/* Left Classroom Chapters, Events, OOB Units, Layers & Legend Sidebar */}
      <ClassroomSidebar
        currentDay={resolveSidebarOobDay(currentDay, leftPanelVisible, sidebarTab)}
        activeChapter={activeChapter}
        onSelectChapter={handleSelectChapter}
        onSelectBattle={handleInspectBattle}
        onSelectUnit={handleInspectUnitFromOOB}
        selectedUnitId={selected?.kind === 'unit' ? selected.data.id : null}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        onApplyLayerPreset={handleApplyLayerPreset}
        palette={palette}
        onTogglePalette={handleTogglePalette}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={handleToggleReducedMotion}
        factionSpotlight={factionSpotlight}
        onChangeFactionSpotlight={setFactionSpotlight}
        mapTheme={mapTheme}
        onChangeMapTheme={handleChangeMapTheme}
        isOpen={leftPanelVisible}
        onClose={handleCloseLeft}
        activeTab={sidebarTab}
        onTabChange={setSidebarTab}
        focusedGlossaryTerm={focusedGlossaryTerm}
        bottomClearancePx={bottomDock.sidebarBottomPx}
      />

      {/* Right Classroom Briefing & Entity Dossier Inspector */}
      <InspectorPanel
        currentDay={resolveInspectorDay(currentDay, rightPanelVisible)}
        selected={selected}
        onSelect={handleSelectFromInspector}
        activeChapter={activeChapter}
        onJumpToDate={handleJumpToDate}
        palette={palette}
        isOpen={(!presentationMode && rightOpen) || (presentationMode && selected !== null)}
        onClose={handleCloseRight}
        trackedUnitId={trackedUnitId}
        onToggleTrackUnit={handleToggleTrackUnit}
        onPlayUnitOdyssey={handlePlayUnitOdyssey}
        onReplayBattle={handleReplayBattle}
        bottomClearancePx={bottomDock.sidebarBottomPx}
      />

      {/* Share / Export / Action Feedback Toast */}
      {shareToast && (
        <div
          role={shareToast.tone === 'error' ? 'alert' : 'status'}
          aria-live={shareToast.tone === 'error' ? 'assertive' : 'polite'}
          style={{ top: `${topHud.shareToastTopPx}px` }}
          className={`no-print pointer-events-none absolute left-1/2 -translate-x-1/2 z-[45] max-w-[calc(100vw-24px)] truncate rounded-full border px-4 py-1.5 font-mono-tech text-[11px] shadow-2xl backdrop-blur-md transition-all ${
            shareToast.tone === 'error'
              ? 'border-[#ff7878]/65 bg-[#2a0f14]/94 text-[#ffd4d4]'
              : shareToast.tone === 'warn'
              ? 'border-[#f5cc74]/60 bg-[#241b0c]/94 text-[#ffe7ad]'
              : 'border-[#5ee8a7]/55 bg-[#0c1f19]/92 text-[#aef8d3]'
          }`}
        >
          {shareToast.tone === 'error' ? '✕' : shareToast.tone === 'warn' ? '⚠' : '✓'} {shareToast.text}
        </div>
      )}

      {/* Active Faction Spotlight Banner (so teachers never forget a filter is active) */}
      {hasSpotlightBanner && (
        <div
          style={{ top: `${topHud.spotlightTopPx}px` }}
          className="no-print absolute left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)] flex items-center gap-2 rounded-full border border-[#d4a857]/55 bg-[#0e1726]/92 px-3 py-1 backdrop-blur-md shadow-xl transition-all"
        >
          <span className="font-mono-tech text-[10px] font-semibold text-[#f8db93] uppercase truncate">
            Spotlight: {FACTION_SPOTLIGHTS.find((f) => f.id === factionSpotlight)?.label}
          </span>
          <button
            onClick={() => setFactionSpotlight('all')}
            className="shrink-0 rounded-full px-1.5 py-0.5 bg-white/10 hover:bg-white/20 font-mono-tech text-[9px] text-[#dce4ee] cursor-pointer"
          >
            Show All
          </button>
        </div>
      )}

      {/* Live Unit Camera Tracking Pill */}
      {hasTrackedUnitBanner && trackedUnit && (
        <div
          style={{ top: `${topHud.trackedUnitTopPx}px` }}
          className="no-print absolute left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)] flex items-center gap-2 rounded-full border border-[#78c4ff]/55 bg-[#0c1828]/92 px-3.5 py-1.5 backdrop-blur-md shadow-xl transition-all"
        >
          <Navigation className="w-3.5 h-3.5 text-[#78c4ff] animate-pulse shrink-0" />
          <span className="font-mono-tech text-[10.5px] font-semibold text-[#d8efff] truncate">
            TRACKING {trackedUnit.shortCode} · {trackedUnit.name}
          </span>
          <button
            onClick={() => setTrackedUnitId(null)}
            className="shrink-0 ml-1 rounded-full px-2 py-0.5 bg-white/10 hover:bg-white/20 font-mono-tech text-[9.5px] text-[#ffe082] cursor-pointer"
          >
            STOP
          </button>
        </div>
      )}

      {/* Interactive Multi-Date Ghost Frontline Comparison Bar + Live Then-vs-Now Deltas */}
      {hasGhostCompareBanner && (() => {
        const isCb = palette === 'colorblind';
        return (
          <div
            style={{ top: `${topHud.ghostCompareTopPx}px` }}
            className={`no-print absolute left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)] flex flex-col items-center gap-1 rounded-2xl px-3 py-1.5 backdrop-blur-md shadow-xl transition-all border ${
              isCb
                ? 'border-[#ff9652]/55 bg-[#1e120a]/94'
                : 'border-[#ff7a7d]/45 bg-[#1d0d12]/92'
            }`}
          >
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                className={`font-mono-tech text-[9.5px] font-bold uppercase tracking-wider px-1 ${
                  isCb ? 'text-[#ffb878]' : 'text-[#ff9ea2]'
                }`}
              >
                Ghost Outline:
              </span>
              {GHOST_BENCHMARKS.map((bm) => {
                const active = ghostBenchmark === bm.id;
                return (
                  <button
                    key={bm.id}
                    onClick={() => setGhostBenchmark(bm.id)}
                    aria-pressed={active}
                    title={bm.label}
                    className={`px-2 py-0.5 rounded-full font-mono-tech text-[10px] font-semibold transition cursor-pointer ${
                      active
                        ? isCb
                          ? 'bg-[#b84f00] text-white shadow'
                          : 'bg-[#c43b42] text-white shadow'
                        : isCb
                        ? 'text-[#f0ceb3] hover:text-white hover:bg-white/10'
                        : 'text-[#d9b8ba] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {bm.shortLabel}
                  </button>
                );
              })}
              <button
                onClick={() => setShowAxisPeak(false)}
                aria-label="Hide Ghost Comparison Overlay"
                title="Hide Ghost Comparison Overlay (Shortcut: G)"
                className={`p-0.5 ml-0.5 hover:text-white cursor-pointer ${
                  isCb ? 'text-[#e0b08a]' : 'text-[#c99]'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {ghostDelta && Math.abs(ghostDelta.daysDelta) >= 3 && (
              <div className="hidden md:flex items-center gap-2.5 text-[9.5px] font-mono-tech text-[#e6d5cc] border-t border-white/10 pt-1">
                <span className="text-[#b5a49b]">vs {ghostDelta.benchmarkShortLabel}:</span>
                <span
                  className={
                    ghostDelta.axisNationsDelta <= 0
                      ? isCb
                        ? 'text-[#56ebd8]'
                        : 'text-[#6be0a6]'
                      : isCb
                      ? 'text-[#ff9652]'
                      : 'text-[#ff8a8d]'
                  }
                >
                  Axis {formatSignedDelta(ghostDelta.axisNationsDelta)}
                </span>
                <span
                  className={
                    ghostDelta.usnCarriersDelta >= 0
                      ? isCb
                        ? 'text-[#72c2f5]'
                        : 'text-[#7ec4ff]'
                      : isCb
                      ? 'text-[#ffd24d]'
                      : 'text-[#ff9c59]'
                  }
                >
                  USN CV {formatSignedDelta(ghostDelta.usnCarriersDelta)}
                </span>
                <span className={ghostDelta.alliedAirDeltaK >= 0 ? 'text-[#f5cc74]' : 'text-[#d9c4ba]'}>
                  Air {formatSignedDelta(ghostDelta.alliedAirDeltaK, 'k/yr')}
                </span>
                {ghostDelta.pacificJapanDelta !== 0 && (
                  <span
                    className={
                      ghostDelta.pacificJapanDelta <= 0
                        ? isCb
                          ? 'text-[#56ebd8]'
                          : 'text-[#6be0a6]'
                        : isCb
                        ? 'text-[#ffd24d]'
                        : 'text-[#ff9c59]'
                    }
                  >
                    IJN Atolls {formatSignedDelta(ghostDelta.pacificJapanDelta)}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Live War Dispatch Toast during playback when major turning points ignite */}
      <DispatchToast
        battle={activeDispatch}
        onInspect={handleInspectBattle}
        onDismiss={handleDismissDispatch}
        topPx={topHud.dispatchTopPx}
        palette={palette}
        onPauseChange={handleDispatchPauseChange}
      />

      {/* Presentation Mode Floating Chapter Banner (hidden when full Story Mode lower-third is shown) */}
      {hasPresentationBanner && (
        <div
          style={{ top: `${topHud.presentationTopPx}px` }}
          className="no-print pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-24px)] truncate rounded-full border border-[#d4a857]/40 bg-[#0c131d]/85 px-4 py-1.5 backdrop-blur-md shadow-xl"
        >
          <span className="font-mono-tech text-[10px] text-[#d4a857] uppercase tracking-wider mr-2">
            Ch. {activeChapter.number}
          </span>
          <span className="font-display text-xs font-bold text-[#f7f1e3]">
            {activeChapter.title}
          </span>
        </div>
      )}

      {/* Cinematic Documentary Story Mode Lower-Third Card */}
      {storyMode && (
        <StoryCaptionCard
          chapter={activeChapter}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          leftPx={storyCardInsets.leftPx}
          rightPx={storyCardInsets.rightPx}
          bottomPx={storyCardInsets.bottomPx}
          onPrevChapter={handleStoryPrevChapter}
          onNextChapter={handleStoryNextChapter}
          onExit={handleExitStoryMode}
        />
      )}

      {/* Floating Classroom Slide Deck Presenter Mini-Bar (bounded cleanly inside open map viewport) */}
      {hasSlidePresenterBar && (() => {
        const slideIdx = Math.max(
          0,
          bookmarks.findIndex((b) => b.id === activeSlideId)
        );
        const slide = bookmarks[slideIdx] || bookmarks[0];
        const topPx = topHud.slidePresenterTopPx;
        const { leftPx, rightPx } = slidePresenterInsets;
        return (
          <div
            style={{ top: `${topPx}px`, left: `${leftPx}px`, right: `${rightPx}px` }}
            className="no-print pointer-events-none absolute z-30 flex justify-center transition-all"
          >
            <div
              role="region"
              aria-label="Classroom Slide Deck Presenter"
              className="pointer-events-auto war-panel w-full max-w-[460px] rounded-xl border border-[#d4a857]/60 px-3.5 py-2 shadow-2xl flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] text-[#f0c771] uppercase">
                  <Bookmark className="w-3 h-3 shrink-0" />
                  <span>Slide {slideIdx + 1} / {bookmarks.length}</span>
                  <span>·</span>
                  <span>{slide.date}</span>
                </div>
                <div className="text-xs font-bold text-[#f7f2e7] truncate mt-0.5">{slide.title}</div>
                {slide.note && (
                  <div className="text-[11px] text-[#b9c5d4] truncate">{slide.note}</div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  disabled={slideIdx <= 0}
                  onClick={() => handleApplyBookmark(bookmarks[slideIdx - 1])}
                  aria-label="Previous slide"
                  className="p-1.5 rounded-lg border border-white/12 text-[#dce4ee] hover:border-[#d4a857]/55 hover:text-[#ffe082] disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  disabled={slideIdx >= bookmarks.length - 1}
                  onClick={() => handleApplyBookmark(bookmarks[slideIdx + 1])}
                  aria-label="Next slide"
                  className="p-1.5 rounded-lg border border-white/12 text-[#dce4ee] hover:border-[#d4a857]/55 hover:text-[#ffe082] disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPresentingDeck(false)}
                  title="Exit Slide Presenter (Esc)"
                  aria-label="Exit Slide Presenter"
                  className="p-1.5 rounded-lg text-[#95a3b4] hover:text-white hover:bg-white/8 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Collapsible Live Strategic Telemetry Bar (Carriers, Atlantic Tonnage & War Production) */}
      <TelemetryBar
        currentDay={currentDay}
        onChangeDay={handleScrubDay}
        isOpen={showTelemetry && !presentationMode}
        onClose={handleCloseTelemetry}
        leftSidebarOpen={!presentationMode && leftOpen}
        rightSidebarOpen={(!presentationMode && rightOpen) || (presentationMode && selected !== null)}
        bottomPx={bottomDock.dockClearancePx}
        onHeightChange={setTelemetryHeight}
        palette={palette}
      />

      {/* Bottom Interactive Timeline Scrubber (1931–1946) */}
      <TimelineBar
        currentDay={currentDay}
        onChangeDay={handleScrubDay}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        speedDaysPerSec={speedDaysPerSec}
        onChangeSpeed={setSpeedDaysPerSec}
        onSelectBattleDate={handleSelectBattleDate}
        onSelectChapter={handleSelectChapter}
        presentationMode={presentationMode}
        activeChapter={activeChapter}
        loopChapter={loopChapter}
        onToggleLoopChapter={handleToggleLoopChapter}
        onHeightChange={setTimelineHeight}
      />

      {/* Global Atlas Fuzzy Search & Date Jump Command Palette (Lazy Chunk) */}
      {searchOpen && (
        <ModalErrorBoundary
          modalName="Atlas Search"
          onClose={() => setSearchOpen(false)}
          onRetry={handleRetrySearchModal}
          onErrorToast={(msg) => showToast(msg, 'error', 3600)}
        >
          <Suspense fallback={null}>
            <LazySearchModal
              key={modalRetryNonce.search}
              isOpen={searchOpen}
              onClose={() => setSearchOpen(false)}
              onSelectEntry={handleSelectSearchEntry}
              onJumpDirectDate={(isoDate) => {
                setIsPlaying(false);
                setTrackedUnitId(null);
                setDayBoth(parseDateToDay(isoDate));
              }}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {/* Interactive First-Time Quick-Start Tour (Lazy Chunk — stays mounted while tourOpen so step survives overlays) */}
      {tourOpen && (
        <ModalErrorBoundary
          modalName="Quick-Start Tour"
          onClose={handleDismissTour}
          onRetry={handleRetryTourModal}
          onErrorToast={(msg) => showToast(msg, 'error', 3600)}
        >
          <Suspense fallback={null}>
            <LazyQuickStartTour
              key={modalRetryNonce.tour}
              isOpen={isTourVisible}
              onDismiss={handleDismissTour}
              onTryDDay={() => {
                setIsPlaying(false);
                setDayBoth(parseDateToDay('1944-06-06'));
                flyTo([-0.75, 49.6], 6.4, 'custom');
              }}
              onTrySearch={() => {
                handleDismissTour();
                setIsPlaying(false);
                setSearchOpen(true);
              }}
              onTryCompareStats={() => {
                handleDismissTour();
                setIsPlaying(false);
                setDayBoth(parseDateToDay('1945-04-15'));
                setShowAxisPeak(true);
                setGhostBenchmark('peak-1942');
                setShowTelemetry(true);
              }}
              onTryQuiz={() => {
                handleDismissTour();
                setIsPlaying(false);
                setQuizOpen(true);
              }}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {/* Interactive Classroom WWII Strategy Quiz Challenge (Lazy Chunk) */}
      {quizOpen && (
        <ModalErrorBoundary
          modalName="Strategy Quiz"
          onClose={() => setQuizOpen(false)}
          onRetry={handleRetryQuizModal}
          onErrorToast={(msg) => showToast(msg, 'error', 3600)}
        >
          <Suspense fallback={null}>
            <LazyQuizModal
              key={modalRetryNonce.quiz}
              isOpen={quizOpen}
              suspended={searchOpen || bookmarksOpen || helpOpen}
              onClose={() => setQuizOpen(false)}
              onFocusQuestion={handleFocusQuizQuestion}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {/* Teacher Lesson Bookmarks & Snapshot Slide Deck Modal (Lazy Chunk) */}
      {bookmarksOpen && (
        <ModalErrorBoundary
          modalName="Lesson Slide Deck"
          onClose={() => setBookmarksOpen(false)}
          onRetry={handleRetryBookmarkModal}
          onErrorToast={(msg) => showToast(msg, 'error', 3600)}
        >
          <Suspense fallback={null}>
            <LazyBookmarkDeckModal
              key={modalRetryNonce.bookmarks}
              isOpen={bookmarksOpen}
              onClose={() => setBookmarksOpen(false)}
              bookmarks={bookmarks}
              activeSlideId={activeSlideId}
              defaultTitle={
                selected
                  ? `${selected.data.name} (${formatDayISO(currentDay)})`
                  : `${activeChapter.title} (${formatDayISO(currentDay)})`
              }
              currentDateISO={formatDayISO(currentDay)}
              onSaveCurrent={handleSaveBookmark}
              onApplyBookmark={handleApplyBookmark}
              onDeleteBookmark={handleDeleteBookmark}
              onReplaceBookmarks={handleReplaceBookmarks}
              onStartDeckPresentation={handleStartDeckPresentation}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {/* Teacher Quick Guide & Keyboard Shortcuts Modal */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Classroom Teaching Guide and Keyboard Shortcuts"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            ref={helpDialogRef}
            tabIndex={-1}
            className="war-panel war-fade-in max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-4 border-[#d4a857]/40 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-[#d4a857]" />
                <h3 className="font-display text-lg font-bold text-[#f7f2e7]">
                  Classroom Teaching Guide & Shortcuts
                </h3>
              </div>
              <button
                onClick={() => setHelpOpen(false)}
                aria-label="Close Teaching Guide"
                title="Close Teaching Guide"
                className="p-1 text-[#8f9cab] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-[#dfd9cc] leading-relaxed">
              <p>
                <strong>BELLUM</strong> visualizes the entire globe day-by-day from{' '}
                <strong>September 1, 1931 (Japan’s Manchuria incursion) to December 31, 1946</strong>—combining
                consistent sovereign colors, military occupier shading, morphing frontlines across Europe,
                North Africa, China, Burma, and the Pacific, American two-ocean supply convoys, aircraft carriers,
                island hopping, strategic bombing, and post-war occupation zones.
              </p>
              <p>
                <strong>Recommended Classroom Demo Moments:</strong> Start at{' '}
                <span className="text-[#f5cc74]">Chapter 1–2 (Manchuria 1931 & China 1937)</span>; watch{' '}
                <span className="text-[#f5cc74]">Chapter 4 (Blitzkrieg 1940)</span>; jump to{' '}
                <span className="text-[#f5cc74]">Chapter 6–7 (Pearl Harbor, Singapore, Midway & Guadalcanal)</span>;
                compare <span className="text-[#f5cc74]">Chapter 8 (El Alamein, Torch & Stalingrad)</span>; zoom into{' '}
                <span className="text-[#f5cc74]">Chapter 10–11 (D-Day, Imphal, Saipan, Leyte & Bulge)</span>; and close with{' '}
                <span className="text-[#f5cc74]">Chapter 13–14 (Hiroshima, Soviet Manchuria, V-J Day & Divided Germany/Korea)</span>!
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono-tech">
              {[
                ['⌘K / /', 'Global Search & Date Jump'],
                ['Space', 'Play / Pause Timeline'],
                ['← / →', 'Step Back / Forward 7 Days'],
                ['Shift + ← / →', 'Step Single Day'],
                ['[ / ]', 'Prev / Next Lesson Chapter'],
                ['F', 'Toggle Presentation Mode'],
                ['M', 'Distance & WWII Range Ruler'],
                ['A', 'Classroom Map Annotation Pins'],
                ['G', 'Toggle Ghost Date Compare'],
                ['L', 'Loop Active Chapter'],
                ['S / B', 'Stats HUD / Lesson Deck'],
                ['Q', 'WWII Strategy Quiz Mode'],
                ['T', 'Cinematic Documentary Story Mode'],
                ['+ / − / Home', 'Zoom In / Out / Reset Global'],
                ['R', 'Reset All Layers & Filters'],
                ['Shift + D', 'Live Canvas Perf HUD'],
                ['1–9, 0', 'Jump to Theater Camera'],
                ['?', 'Open This Shortcuts Guide'],
                ['Scroll / Drag', 'Zoom & Pan Map Freely'],
                ['Click Anything', 'Inspect Country / Unit / Battle'],
                ['Esc', 'Close Selection / Dialog'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#111926] border border-white/10 px-2.5 py-1.5"
                >
                  <span className="text-[#f5cc74] font-semibold">{key}</span>
                  <span className="text-[#b8c2cf] font-sans text-[11px]">{desc}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-[11px] text-[#8d9aa9]">
                New to BELLUM? Take the 4-step interactive walkthrough.
              </span>
              <button
                onClick={() => {
                  setHelpOpen(false);
                  if (storyMode) exitStoryMode(false);
                  setPresentationMode(false);
                  setQuizOpen(false);
                  setTourOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#d4a857]/50 bg-[#d4a857]/15 text-[#fae0a2] hover:bg-[#d4a857]/25 text-xs font-semibold transition cursor-pointer"
              >
                Replay Quick-Start Tour
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
