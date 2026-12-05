import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { MILITARY_UNITS, sampleUnitAtDay } from './data/units';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseDateToDay } from './utils/time';
import { buildAtlasShareUrl, parseAtlasUrlParams } from './utils/urlState';
import { EuropeMap } from './components/EuropeMap';
import { TopBar } from './components/TopBar';
import { ClassroomSidebar } from './components/ClassroomSidebar';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelineBar } from './components/TimelineBar';
import { TelemetryBar } from './components/TelemetryBar';
import { DispatchToast } from './components/DispatchToast';
import { StoryCaptionCard } from './components/StoryCaptionCard';
import { LessonBookmark, loadBookmarks, saveBookmarks } from './utils/bookmarks';
import { CartographicPalette } from './utils/colors';
import { MapAnnotation, loadAnnotations, saveAnnotations } from './utils/annotations';
import { FACTION_SPOTLIGHTS, FactionSpotlight } from './utils/factionFilter';
import { computeBattleReplayPlan } from './utils/relations';
import { MapThemeId, isValidMapTheme } from './utils/mapThemes';
import { computeStrategicDelta, formatSignedDelta } from './utils/theaterStats';
import { readStorage, writeStorage } from './utils/storage';
import {
  isSoundEnabled,
  playChapterChime,
  playClick,
  playDispatch,
  setSoundEnabled as setSoundEngineEnabled,
} from './utils/sound';
import type { SearchEntry } from './utils/searchIndex';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from './map/constants';

const LazySearchModal = lazy(() =>
  import('./components/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const LazyBookmarkDeckModal = lazy(() =>
  import('./components/BookmarkDeckModal').then((m) => ({ default: m.BookmarkDeckModal }))
);
const LazyQuizModal = lazy(() =>
  import('./components/QuizModal').then((m) => ({ default: m.QuizModal }))
);
const LazyQuickStartTour = lazy(() =>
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

const CHAPTER_JUMP_DAYS = CLASSROOM_CHAPTERS.map((ch) => parseDateToDay(ch.jumpDate));
const MAJOR_DISPATCH_EVENTS = BATTLE_EVENTS.filter((b) => b.importance === 3)
  .map((b) => ({ b, day: parseDateToDay(b.date) }))
  .sort((a, b) => a.day - b.day);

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
        entity: null as SelectedEntity,
      };
    }
    return parseAtlasUrlParams(window.location.search);
  }, []);

  const [currentDay, setCurrentDay] = useState<number>(initialParams.day);
  const dayRef = useRef<number>(initialParams.day);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedDaysPerSec, setSpeedDaysPerSec] = useState<number>(12);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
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
  const [activeCameraId, setActiveCameraId] = useState<string>(
    initialParams.cam?.id || (initialParams.viewport ? 'custom' : 'global-world')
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
      : null
  );
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [bookmarksOpen, setBookmarksOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [showPerfHud, setShowPerfHud] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    const hasDeepLink =
      typeof window !== 'undefined' && window.location.search.length > 1;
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
  const [trackedUnitId, setTrackedUnitId] = useState<string | null>(null);
  const [rulerActive, setRulerActive] = useState<boolean>(false);
  const [annotateActive, setAnnotateActive] = useState<boolean>(false);
  const [annotations, setAnnotations] = useState<MapAnnotation[]>(() => loadAnnotations());
  const [factionSpotlight, setFactionSpotlight] = useState<FactionSpotlight>('all');
  const [mapTheme, setMapTheme] = useState<MapThemeId>(() =>
    readStorage<MapThemeId>('map_theme', 'obsidian', isValidMapTheme)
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
  const [activeDispatch, setActiveDispatch] = useState<BattleEvent | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const lastDispatchCheckDayRef = useRef<number>(initialParams.day);
  const dispatchTimerRef = useRef<number>(0);
  const shareToastTimerRef = useRef<number>(0);

  const camSeqRef = useRef(initialParams.cam || initialParams.viewport ? 1 : 0);
  const lastChapterIdRef = useRef<string>('');

  const handleTogglePalette = useCallback(() => {
    setPalette((prev) => {
      const next: CartographicPalette = prev === 'classic' ? 'colorblind' : 'classic';
      writeStorage('palette', next);
      return next;
    });
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      writeStorage('reduced_motion', next);
      return next;
    });
  }, []);

  const handleChangeMapTheme = useCallback((next: MapThemeId) => {
    setMapTheme(next);
    writeStorage('map_theme', next);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setSoundEngineEnabled(next);
      if (next) playClick();
      return next;
    });
  }, []);

  const handleDismissTour = useCallback(() => {
    setTourOpen(false);
    writeStorage('tour_dismissed', true);
  }, []);

  const handleCopyShareLink = useCallback(() => {
    const shareUrl = buildAtlasShareUrl(window.location.href, {
      day: dayRef.current,
      activeCameraId,
      viewport: cameraSnapshotRef.current,
      showAxisPeak,
      ghostBenchmark,
      showTelemetry,
      palette,
      selected,
    });
    window.history.replaceState({}, '', shareUrl);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    const entityNote = selected ? ` · ${selected.data.name}` : '';
    setShareToast(`Deep link copied (${formatDayISO(dayRef.current)}${entityNote})`);
    window.clearTimeout(shareToastTimerRef.current);
    shareToastTimerRef.current = window.setTimeout(() => setShareToast(null), 2600);
  }, [activeCameraId, ghostBenchmark, palette, selected, showAxisPeak, showTelemetry]);

  const setDayBoth = useCallback((d: number) => {
    const clamped = clamp(d, MIN_DAY, MAX_DAY);
    dayRef.current = clamped;
    React.startTransition(() => {
      setCurrentDay(clamped);
    });
  }, []);

  // Determine active classroom chapter for the current date (precomputed numeric thresholds)
  const activeChapter = useMemo<ClassroomChapter>(() => {
    for (let i = CLASSROOM_CHAPTERS.length - 1; i >= 0; i--) {
      if (currentDay >= CHAPTER_JUMP_DAYS[i]) {
        return CLASSROOM_CHAPTERS[i];
      }
    }
    return CLASSROOM_CHAPTERS[0];
  }, [currentDay]);

  const ghostDelta = useMemo(
    () => (showAxisPeak ? computeStrategicDelta(currentDay, ghostBenchmark) : null),
    [currentDay, ghostBenchmark, showAxisPeak]
  );

  const handleExportPng = useCallback(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const activeGhost = showAxisPeak
      ? GHOST_BENCHMARKS.find((b) => b.id === ghostBenchmark)?.label || null
      : null;
    const captureDay = dayRef.current;
    const chapterTitle = activeChapter.title;
    const chapterNumber = activeChapter.number;
    import('./utils/exportSnapshot')
      .then(({ exportAnnotatedMapPng }) => {
        exportAnnotatedMapPng({
          sourceCanvas: canvas,
          day: captureDay,
          chapterTitle,
          chapterNumber,
          ghostLabel: activeGhost,
        });
      })
      .catch(() => {});
  }, [activeChapter.number, activeChapter.title, ghostBenchmark, showAxisPeak]);

  const flyTo = useCallback((center: [number, number], zoom: number, cameraId = 'custom') => {
    camSeqRef.current += 1;
    setActiveCameraId(cameraId);
    setTargetCamera({ center, zoom, seq: camSeqRef.current });
  }, []);

  const handleFocusQuizQuestion = useCallback(
    (date: string, center: [number, number], zoom: number) => {
      setIsPlaying(false);
      setDayBoth(parseDateToDay(date));
      flyTo(center, zoom, 'custom');
    },
    [flyTo, setDayBoth]
  );

  // Trigger Live War Dispatch Toast when crossing Tier-3 turning points during playback
  useEffect(() => {
    const prevDay = lastDispatchCheckDayRef.current;
    lastDispatchCheckDayRef.current = currentDay;
    if (!isPlaying || currentDay <= prevDay || currentDay - prevDay > 45) return;

    const crossed = MAJOR_DISPATCH_EVENTS.find(
      (ev) => ev.day > prevDay && ev.day <= currentDay
    );
    if (crossed) {
      playDispatch();
      setActiveDispatch(crossed.b);
      window.clearTimeout(dispatchTimerRef.current);
      dispatchTimerRef.current = window.setTimeout(() => {
        setActiveDispatch(null);
      }, 4800);
    }
  }, [currentDay, isPlaying]);

  useEffect(() => () => {
    window.clearTimeout(dispatchTimerRef.current);
    window.clearTimeout(shareToastTimerRef.current);
  }, []);

  // Optional Auto-Follow Camera & Story Mode dynamic chapter pacing during playback
  useEffect(() => {
    if (!autoFollow && !storyMode) {
      lastChapterIdRef.current = activeChapter.id;
      return;
    }
    if (activeChapter.id !== lastChapterIdRef.current) {
      lastChapterIdRef.current = activeChapter.id;
      flyTo(activeChapter.camera.center, activeChapter.camera.zoom, 'auto');
      if (storyMode) {
        setSpeedDaysPerSec(activeChapter.suggestedSpeed);
        playChapterChime();
      }
    }
  }, [activeChapter, autoFollow, flyTo, storyMode]);

  // Smooth 60fps Playback Loop: updates dayRef every frame (zero lag on Canvas!)
  // Supports optional Loop-Active-Chapter mode & throttles React UI state sync to ~15Hz!
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    const chStart = parseDateToDay(activeChapter.jumpDate);
    const chEnd = parseDateToDay(activeChapter.endDate);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;
      let next = dayRef.current + dt * speedDaysPerSec;
      if (loopChapter && next >= chEnd) {
        next = chStart;
        dayRef.current = next;
        setCurrentDay(Math.floor(next));
      } else if (next >= MAX_DAY) {
        dayRef.current = MAX_DAY;
        setCurrentDay(MAX_DAY);
        setIsPlaying(false);
        return;
      } else {
        dayRef.current = next;
      }
      if (now - lastUiSync >= 66) {
        lastUiSync = now;
        setCurrentDay(Math.floor(next));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeChapter.endDate, activeChapter.jumpDate, isPlaying, loopChapter, speedDaysPerSec]);

  // Open Inspector automatically whenever user clicks an entity on the map
  const handleSelectEntity = useCallback((entity: SelectedEntity) => {
    setSelected(entity);
    if (entity) {
      setRightOpen(true);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setLeftOpen(false);
      }
    }
  }, []);

  const handleSelectChapter = useCallback(
    (ch: ClassroomChapter) => {
      playChapterChime();
      setDayBoth(parseDateToDay(ch.jumpDate));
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
      if (dateStr) setDayBoth(parseDateToDay(dateStr));
      if (coords) {
        flyTo(coords, zoom ?? 2.8, 'custom');
      }
    },
    [flyTo, setDayBoth]
  );

  const handleToggleTrackUnit = useCallback(
    (unitId: string) => {
      setTrackedUnitId((prev) => {
        if (prev === unitId) return null;
        const u = MILITARY_UNITS.find((item) => item.id === unitId);
        if (u && u.waypoints.length > 0) {
          const wp = u.waypoints[0];
          flyTo([wp.lon, wp.lat], 2.8, 'custom');
        }
        return unitId;
      });
    },
    [flyTo]
  );

  const handlePlayUnitOdyssey = useCallback(
    (unitId: string) => {
      const u = MILITARY_UNITS.find((item) => item.id === unitId);
      if (!u || u.waypoints.length === 0) return;
      const wp0 = u.waypoints[0];
      setDayBoth(parseDateToDay(wp0.date));
      flyTo([wp0.lon, wp0.lat], 2.9, 'custom');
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
      setActiveDispatch(null);
      setDayBoth(parseDateToDay(b.date));
      flyTo([b.lon, b.lat], 3.3, 'custom');
      setSelected({ kind: 'battle', data: b });
      setRightOpen(true);
    },
    [flyTo, setDayBoth]
  );

  const handleReplayBattle = useCallback(
    (b: BattleEvent) => {
      const plan = computeBattleReplayPlan(b);
      setTrackedUnitId(null);
      setActiveDispatch(null);
      setDayBoth(plan.startDay);
      flyTo(plan.center, plan.zoom, 'custom');
      setSpeedDaysPerSec(plan.speedDaysPerSec);
      setIsPlaying(true);
      setShareToast(`Replaying ${b.shortName} (${plan.speedDaysPerSec} d/s)`);
      window.clearTimeout(shareToastTimerRef.current);
      shareToastTimerRef.current = window.setTimeout(() => setShareToast(null), 2400);
    },
    [flyTo, setDayBoth]
  );

  const handleInspectUnitFromOOB = useCallback(
    (u: MilitaryUnit, track = false) => {
      const live = sampleUnitAtDay(u, dayRef.current);
      if (live) {
        flyTo([live.lon, live.lat], 3.1, 'custom');
      } else if (u.waypoints.length > 0) {
        const wp0 = u.waypoints[0];
        setDayBoth(parseDateToDay(wp0.date));
        flyTo([wp0.lon, wp0.lat], 3.1, 'custom');
      }
      setSelected({ kind: 'unit', data: u });
      setRightOpen(true);
      if (track) {
        setTrackedUnitId(u.id);
      }
    },
    [flyTo, setDayBoth]
  );

  const handleSelectBattleDate = useCallback(
    (battleId: string) => {
      const b = BATTLE_EVENTS.find((ev) => ev.id === battleId);
      if (b) {
        setSelected({ kind: 'battle', data: b });
        setRightOpen(true);
      }
    },
    []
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
        setSelected(entry.entity);
        setRightOpen(true);
      }
    },
    [flyTo, handleSelectChapter, setDayBoth]
  );

  const handleSaveBookmark = useCallback(
    (title: string, note: string) => {
      const snap = cameraSnapshotRef.current;
      const bm: LessonBookmark = {
        id: `bm-${Date.now()}`,
        title,
        note,
        date: formatDayISO(dayRef.current),
        center: snap.center,
        zoom: snap.zoom,
        showAxisPeak,
        ghostBenchmark,
        showTelemetry,
        createdAt: Date.now(),
      };
      setBookmarks((prev) => {
        const next = [...prev, bm];
        saveBookmarks(next);
        return next;
      });
      setActiveSlideId(bm.id);
    },
    [ghostBenchmark, showAxisPeak, showTelemetry]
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
    },
    [flyTo, setDayBoth]
  );

  const handleDeleteBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      saveBookmarks(next);
      return next;
    });
    setActiveSlideId((prev) => (prev === id ? null : prev));
  }, []);

  const handleChangeAnnotations = useCallback((next: MapAnnotation[]) => {
    setAnnotations(next);
    saveAnnotations(next);
  }, []);

  const handleToggleRuler = useCallback(() => {
    setRulerActive((v) => {
      const next = !v;
      if (next) setAnnotateActive(false);
      return next;
    });
  }, []);

  const handleToggleAnnotate = useCallback(() => {
    setAnnotateActive((v) => {
      const next = !v;
      if (next) setRulerActive(false);
      return next;
    });
  }, []);

  const handleReplaceBookmarks = useCallback((items: LessonBookmark[]) => {
    setBookmarks(items);
    saveBookmarks(items);
  }, []);

  const handleStartDeckPresentation = useCallback(() => {
    if (bookmarks.length === 0) return;
    const currentSlide = bookmarks.find((b) => b.id === activeSlideId) || bookmarks[0];
    setStoryMode(false);
    setBookmarksOpen(false);
    setPresentingDeck(true);
    handleApplyBookmark(currentSlide);
  }, [activeSlideId, bookmarks, handleApplyBookmark]);

  const handleToggleStoryMode = useCallback(() => {
    setStoryMode((prev) => {
      const next = !prev;
      if (next) {
        setPresentationMode(true);
        setAutoFollow(true);
        setSelected(null);
        setQuizOpen(false);
        setTourOpen(false);
        setSpeedDaysPerSec(activeChapter.suggestedSpeed);
        flyTo(activeChapter.camera.center, activeChapter.camera.zoom, 'auto');
        setIsPlaying(true);
        playChapterChime();
      } else {
        setIsPlaying(false);
        setPresentationMode(false);
      }
      return next;
    });
  }, [activeChapter.camera.center, activeChapter.camera.zoom, activeChapter.suggestedSpeed, flyTo]);

  // Classroom Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setDayBoth(dayRef.current + (e.shiftKey ? 1 : 7));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setDayBoth(dayRef.current - (e.shiftKey ? 1 : 7));
      } else if (e.key === 'f' || e.key === 'F') {
        setPresentationMode((p) => !p);
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleRuler();
      } else if (e.key === 'a' || e.key === 'A') {
        handleToggleAnnotate();
      } else if (e.key === 'g' || e.key === 'G') {
        setShowAxisPeak((v) => !v);
      } else if (e.key === 'l' || e.key === 'L') {
        setLoopChapter((v) => !v);
      } else if (e.key === 's' || e.key === 'S') {
        setShowTelemetry((v) => !v);
      } else if (e.key === 'b' || e.key === 'B') {
        setBookmarksOpen((v) => !v);
      } else if (e.key === 'q' || e.key === 'Q') {
        setQuizOpen((v) => !v);
      } else if (e.key === 't' || e.key === 'T') {
        handleToggleStoryMode();
      } else if ((e.key === '+' || e.key === '=') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        mapZoomControlRef.current?.zoomBy(1.4);
      } else if ((e.key === '-' || e.key === '_') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        mapZoomControlRef.current?.zoomBy(0.7);
      } else if (e.key === 'Home') {
        e.preventDefault();
        if (CAMERA_VIEWS[0]) handleSelectCamera(CAMERA_VIEWS[0]);
      } else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) {
        setLayers(DEFAULT_LAYERS);
        setFactionSpotlight('all');
        setRulerActive(false);
        setAnnotateActive(false);
        setShareToast('All map layers & filters restored');
        window.clearTimeout(shareToastTimerRef.current);
        shareToastTimerRef.current = window.setTimeout(() => setShareToast(null), 2200);
      } else if (e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        setShowPerfHud((v) => !v);
      } else if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
      } else if (/^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const cam = CAMERA_VIEWS[idx];
        if (cam) handleSelectCamera(cam);
      } else if (e.key === ']') {
        const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
        if (idx < CLASSROOM_CHAPTERS.length - 1) handleSelectChapter(CLASSROOM_CHAPTERS[idx + 1]);
      } else if (e.key === '[') {
        const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
        if (idx > 0) handleSelectChapter(CLASSROOM_CHAPTERS[idx - 1]);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (bookmarksOpen) setBookmarksOpen(false);
        else if (quizOpen) setQuizOpen(false);
        else if (storyMode) {
          setStoryMode(false);
          setIsPlaying(false);
          setPresentationMode(false);
        }
        else if (presentingDeck) setPresentingDeck(false);
        else if (tourOpen) handleDismissTour();
        else if (helpOpen) setHelpOpen(false);
        else if (annotateActive) setAnnotateActive(false);
        else if (rulerActive) setRulerActive(false);
        else if (trackedUnitId) setTrackedUnitId(null);
        else setSelected(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapter.id, annotateActive, bookmarksOpen, handleDismissTour, handleSelectCamera, handleSelectChapter, handleToggleAnnotate, handleToggleRuler, handleToggleStoryMode, helpOpen, presentingDeck, quizOpen, rulerActive, searchOpen, setDayBoth, storyMode, tourOpen, trackedUnitId]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a1017]">
      {/* Visually hidden live region for screen-reader chapter & timeline announcements */}
      <div className="sr-only" role="status" aria-live="polite">
        Chapter {activeChapter.number}: {activeChapter.title}. Current date: {formatDayISO(currentDay)}.
      </div>

      {/* Core Full-Viewport Interactive Cartographic Canvas */}
      <EuropeMap
        currentDay={currentDay}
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
        trackedUnitId={trackedUnitId}
        onStopTracking={() => setTrackedUnitId(null)}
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
        onResetGlobalView={() => CAMERA_VIEWS[0] && handleSelectCamera(CAMERA_VIEWS[0])}
      />

      {/* Slim Top Command & Theater Camera Bar */}
      <TopBar
        activeCameraId={activeCameraId}
        onSelectCamera={handleSelectCamera}
        autoFollow={autoFollow}
        onToggleAutoFollow={() => setAutoFollow((a) => !a)}
        showAxisPeak={showAxisPeak}
        onToggleAxisPeak={() => setShowAxisPeak((v) => !v)}
        showTelemetry={showTelemetry}
        onToggleTelemetry={() => setShowTelemetry((v) => !v)}
        onCopyShareLink={handleCopyShareLink}
        presentationMode={presentationMode}
        onTogglePresentation={() => setPresentationMode((p) => !p)}
        leftOpen={leftOpen}
        onToggleLeft={() => {
          setLeftOpen((v) => {
            const next = !v;
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setRightOpen(false);
            }
            return next;
          });
        }}
        rightOpen={rightOpen}
        onToggleRight={() => {
          setRightOpen((v) => {
            const next = !v;
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setLeftOpen(false);
            }
            return next;
          });
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenBookmarks={() => setBookmarksOpen(true)}
        bookmarkCount={bookmarks.length}
        onExportPng={handleExportPng}
        quizOpen={quizOpen}
        onToggleQuiz={() => {
          setIsPlaying(false);
          setQuizOpen((v) => !v);
        }}
        storyMode={storyMode}
        onToggleStoryMode={handleToggleStoryMode}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenHelp={() => setHelpOpen(true)}
      />

      {/* Left Classroom Chapters, Events, OOB Units, Layers & Legend Sidebar */}
      <ClassroomSidebar
        currentDay={currentDay}
        activeChapter={activeChapter}
        onSelectChapter={handleSelectChapter}
        onSelectBattle={handleInspectBattle}
        onSelectUnit={handleInspectUnitFromOOB}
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
        isOpen={!presentationMode && leftOpen}
        onClose={() => setLeftOpen(false)}
      />

      {/* Right Classroom Briefing & Entity Dossier Inspector */}
      <InspectorPanel
        currentDay={currentDay}
        selected={selected}
        onSelect={setSelected}
        activeChapter={activeChapter}
        onJumpToDate={handleJumpToDate}
        isOpen={(!presentationMode && rightOpen) || (presentationMode && selected !== null)}
        onClose={() => {
          if (presentationMode) setSelected(null);
          else setRightOpen(false);
        }}
        trackedUnitId={trackedUnitId}
        onToggleTrackUnit={handleToggleTrackUnit}
        onPlayUnitOdyssey={handlePlayUnitOdyssey}
        onReplayBattle={handleReplayBattle}
      />

      {/* Share Deep-Link Confirmation Toast */}
      {shareToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-40 rounded-full border border-[#5ee8a7]/55 bg-[#0c1f19]/92 px-4 py-1.5 font-mono-tech text-[11px] text-[#aef8d3] shadow-2xl backdrop-blur-md"
        >
          ✓ {shareToast}
        </div>
      )}

      {/* Active Faction Spotlight Banner (so teachers never forget a filter is active) */}
      {factionSpotlight !== 'all' && !trackedUnit && !quizOpen && !tourOpen && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border border-[#d4a857]/55 bg-[#0e1726]/92 px-3 py-1 backdrop-blur-md shadow-xl ${
            showAxisPeak ? 'top-[126px]' : 'top-16'
          }`}
        >
          <span className="font-mono-tech text-[10px] font-semibold text-[#f8db93] uppercase">
            Spotlight: {FACTION_SPOTLIGHTS.find((f) => f.id === factionSpotlight)?.label}
          </span>
          <button
            onClick={() => setFactionSpotlight('all')}
            className="rounded-full px-1.5 py-0.5 bg-white/10 hover:bg-white/20 font-mono-tech text-[9px] text-[#dce4ee] cursor-pointer"
          >
            Show All
          </button>
        </div>
      )}

      {/* Live Unit Camera Tracking Pill */}
      {trackedUnit && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border border-[#78c4ff]/55 bg-[#0c1828]/92 px-3.5 py-1.5 backdrop-blur-md shadow-xl">
          <Navigation className="w-3.5 h-3.5 text-[#78c4ff] animate-pulse" />
          <span className="font-mono-tech text-[10.5px] font-semibold text-[#d8efff]">
            TRACKING {trackedUnit.shortCode} · {trackedUnit.name}
          </span>
          <button
            onClick={() => setTrackedUnitId(null)}
            className="ml-1 rounded-full px-2 py-0.5 bg-white/10 hover:bg-white/20 font-mono-tech text-[9.5px] text-[#ffe082] cursor-pointer"
          >
            STOP
          </button>
        </div>
      )}

      {/* Interactive Multi-Date Ghost Frontline Comparison Bar + Live Then-vs-Now Deltas */}
      {showAxisPeak && !trackedUnit && !quizOpen && !tourOpen && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 rounded-2xl border border-[#ff7a7d]/45 bg-[#1d0d12]/92 px-3 py-1.5 backdrop-blur-md shadow-xl ${
            presentationMode ? 'top-26' : 'top-16'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[#ff9ea2] px-1">
              Ghost Outline:
            </span>
            {GHOST_BENCHMARKS.map((bm) => {
              const active = ghostBenchmark === bm.id;
              return (
                <button
                  key={bm.id}
                  onClick={() => setGhostBenchmark(bm.id)}
                  title={bm.label}
                  className={`px-2 py-0.5 rounded-full font-mono-tech text-[10px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#c43b42] text-white shadow'
                      : 'text-[#d9b8ba] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {bm.shortLabel}
                </button>
              );
            })}
            <button
              onClick={() => setShowAxisPeak(false)}
              title="Hide Ghost Comparison Overlay (Shortcut: G)"
              className="p-0.5 ml-0.5 text-[#c99] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {ghostDelta && Math.abs(ghostDelta.daysDelta) >= 3 && (
            <div className="hidden md:flex items-center gap-2.5 text-[9.5px] font-mono-tech text-[#e6c9ca] border-t border-white/10 pt-1">
              <span className="text-[#a88c8e]">vs {ghostDelta.benchmarkShortLabel}:</span>
              <span className={ghostDelta.axisNationsDelta <= 0 ? 'text-[#6be0a6]' : 'text-[#ff8a8d]'}>
                Axis {formatSignedDelta(ghostDelta.axisNationsDelta)}
              </span>
              <span className={ghostDelta.usnCarriersDelta >= 0 ? 'text-[#7ec4ff]' : 'text-[#ff9c59]'}>
                USN CV {formatSignedDelta(ghostDelta.usnCarriersDelta)}
              </span>
              <span className={ghostDelta.alliedAirDeltaK >= 0 ? 'text-[#f5cc74]' : 'text-[#d9b8ba]'}>
                Air {formatSignedDelta(ghostDelta.alliedAirDeltaK, 'k/yr')}
              </span>
              {ghostDelta.pacificJapanDelta !== 0 && (
                <span className={ghostDelta.pacificJapanDelta <= 0 ? 'text-[#6be0a6]' : 'text-[#ff9c59]'}>
                  IJN Atolls {formatSignedDelta(ghostDelta.pacificJapanDelta)}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live War Dispatch Toast during playback when major turning points ignite */}
      <DispatchToast
        battle={activeDispatch}
        onInspect={handleInspectBattle}
        onDismiss={() => setActiveDispatch(null)}
        offsetTopClass={
          trackedUnit || showAxisPeak || presentationMode ? 'top-[108px]' : 'top-16'
        }
      />

      {/* Presentation Mode Floating Chapter Banner (hidden when full Story Mode lower-third is shown) */}
      {presentationMode && !storyMode && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 rounded-full border border-[#d4a857]/40 bg-[#0c131d]/85 px-4 py-1.5 backdrop-blur-md shadow-xl">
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
          onTogglePlay={() => {
            if (dayRef.current >= MAX_DAY - 1) setDayBoth(MIN_DAY);
            setIsPlaying((p) => !p);
          }}
          onPrevChapter={() => {
            const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
            if (idx > 0) handleSelectChapter(CLASSROOM_CHAPTERS[idx - 1]);
          }}
          onNextChapter={() => {
            const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === activeChapter.id);
            if (idx < CLASSROOM_CHAPTERS.length - 1) handleSelectChapter(CLASSROOM_CHAPTERS[idx + 1]);
          }}
          onExit={() => {
            setStoryMode(false);
            setIsPlaying(false);
            setPresentationMode(false);
          }}
        />
      )}

      {/* Floating Classroom Slide Deck Presenter Mini-Bar */}
      {presentingDeck && !storyMode && !bookmarksOpen && bookmarks.length > 0 && (() => {
        const slideIdx = Math.max(
          0,
          bookmarks.findIndex((b) => b.id === activeSlideId)
        );
        const slide = bookmarks[slideIdx] || bookmarks[0];
        const bottomPx =
          presentationMode
            ? 100
            : showTelemetry
            ? 126 + Math.max(122, telemetryHeight) + 12
            : 132;
        return (
          <div
            role="region"
            aria-label="Classroom Slide Deck Presenter"
            style={{ bottom: `${bottomPx}px` }}
            className="war-panel absolute left-1/2 -translate-x-1/2 z-30 w-[520px] max-w-[calc(100vw-24px)] rounded-xl border border-[#d4a857]/60 px-3.5 py-2 shadow-2xl flex items-center justify-between gap-3 transition-all"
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
        );
      })()}

      {/* Collapsible Live Strategic Telemetry Bar (Carriers, Atlantic Tonnage & War Production) */}
      <TelemetryBar
        currentDay={currentDay}
        onChangeDay={(d) => {
          setIsPlaying(false);
          setDayBoth(d);
        }}
        isOpen={showTelemetry && !presentationMode}
        onClose={() => setShowTelemetry(false)}
        leftSidebarOpen={!presentationMode && leftOpen}
        rightSidebarOpen={(!presentationMode && rightOpen) || (presentationMode && selected !== null)}
        onHeightChange={setTelemetryHeight}
      />

      {/* Bottom Interactive Timeline Scrubber (1931–1946) */}
      <TimelineBar
        currentDay={currentDay}
        onChangeDay={(d) => {
          setIsPlaying(false);
          setDayBoth(d);
        }}
        isPlaying={isPlaying}
        onTogglePlay={() => {
          if (dayRef.current >= MAX_DAY - 1) setDayBoth(MIN_DAY);
          setIsPlaying((p) => !p);
        }}
        speedDaysPerSec={speedDaysPerSec}
        onChangeSpeed={setSpeedDaysPerSec}
        onSelectBattleDate={handleSelectBattleDate}
        presentationMode={presentationMode}
        activeChapter={activeChapter}
        loopChapter={loopChapter}
        onToggleLoopChapter={() => setLoopChapter((v) => !v)}
      />

      {/* Global Atlas Fuzzy Search & Date Jump Command Palette (Lazy Chunk) */}
      {searchOpen && (
        <Suspense fallback={null}>
          <LazySearchModal
            isOpen={searchOpen}
            onClose={() => setSearchOpen(false)}
            onSelectEntry={handleSelectSearchEntry}
            onJumpDirectDate={(isoDate) => {
              setIsPlaying(false);
              setDayBoth(parseDateToDay(isoDate));
            }}
          />
        </Suspense>
      )}

      {/* Interactive First-Time Quick-Start Tour (Lazy Chunk) */}
      {tourOpen && !quizOpen && !searchOpen && !bookmarksOpen && !helpOpen && !presentationMode && (
        <Suspense fallback={null}>
          <LazyQuickStartTour
            isOpen={true}
            onDismiss={handleDismissTour}
            onTryDDay={() => {
              setIsPlaying(false);
              setDayBoth(parseDateToDay('1944-06-06'));
              flyTo([-0.75, 49.6], 6.4, 'west-uk');
            }}
            onTrySearch={() => {
              handleDismissTour();
              setSearchOpen(true);
            }}
            onTryCompareStats={() => {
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
      )}

      {/* Interactive Classroom WWII Strategy Quiz Challenge (Lazy Chunk) */}
      {quizOpen && (
        <Suspense fallback={null}>
          <LazyQuizModal
            isOpen={quizOpen}
            onClose={() => setQuizOpen(false)}
            onFocusQuestion={handleFocusQuizQuestion}
          />
        </Suspense>
      )}

      {/* Teacher Lesson Bookmarks & Snapshot Slide Deck Modal (Lazy Chunk) */}
      {bookmarksOpen && (
        <Suspense fallback={null}>
          <LazyBookmarkDeckModal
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
            className="war-panel war-fade-in max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-4 border-[#d4a857]/40"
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
