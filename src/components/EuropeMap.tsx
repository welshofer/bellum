import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3Selection from 'd3-selection';
import * as d3Zoom from 'd3-zoom';
import 'd3-transition';
import { Check, Home, MapPin, Pencil, Ruler, Trash2, Undo2, X } from 'lucide-react';

import {
  CountryProfile,
  LayerVisibility,
  SelectedEntity,
} from '../types/ww2';
import { getCountryPhaseAtDay } from '../data/countries';
import { getNorthernWinterIntensity, shouldRenderTacticalLandmark } from '../data/terrainAndTactical';
import { MILITARY_UNITS, SampledUnitState, getUnitParsedWaypoints, sampleUnitAtDay } from '../data/units';
import {
  CartographicPalette,
  getFactionColors,
  getOverlayAccentColors,
  getPostWarZoneColors,
  getPowerShading,
} from '../utils/colors';
import { clamp, formatDayISO, lerp } from '../utils/time';
import {
  D3_TRANSITION_END_EVENTS,
  WORLD_CACHE_SCALE,
  WORLD_H,
  WORLD_W,
  adjustTransformOnResize,
  chooseScaleBar,
  clampCameraSnapshotLat,
  computeOceanBufferSize,
  computeShortestWrapWorldX,
  computeTileShifts,
  constrainVerticalPanY,
  invertGlobal,
  isWorldWrapSeam,
  kmPerWorldPxAtLat,
  normalizeLon,
  pickClosestVisibleShift,
  projectGlobal,
  resolveZoomTransitionDuration,
  shouldApplyTargetCamera,
  shouldSnapTargetCamera,
} from '../map/projection';
import { renderOceanCanvas, renderWorldBaseCanvas } from '../map/drawWorldBase';
import { drawMilitaryUnitBadge } from '../map/drawUnitBadge';
import { buildRulerPointsKey, drawRulerOverlay } from '../map/drawRuler';
import { computePinCullMargin, drawMapAnnotations, getCachedAnnotationWorldPts } from '../map/drawAnnotations';
import {
  AnnotationColor,
  MAX_ANNOTATIONS,
  MapAnnotation,
  createAnnotation,
  getAnnotationColors,
  updateAnnotationDetails,
} from '../utils/annotations';
import {
  HitTarget,
  PriorityBattlePillSpec,
  PriorityPinLabelSpec,
  buildPriorityReservedLabelBoxes,
  drawFortificationLabels,
  drawWorldMilitaryOverlays,
  placeTerrainZoneLabelBox,
} from '../map/drawOverlays';
export { buildPriorityReservedLabelBoxes, placeTerrainZoneLabelBox };
import { computeMapChromeLayout } from '../utils/hudLayout';
import {
  clampTooltipPosition,
  consumePointerClick,
  createPointerTapState,
  findClippedPostWarZone,
  pickBestHitTarget,
  recordPointerDown,
  recordPointerUp,
  resetPointerTapState,
  resolveHistoricalPickPriority,
  shouldRefreshHoveredTooltip,
} from '../map/hitTest';
import {
  drawBattleMarkers,
  drawPacificIslandNodes,
  drawSelectedUnitOdyssey,
} from '../map/drawEntities';
import {
  MAX_RULER_POINTS,
  WW2_RANGE_BENCHMARKS,
  computeRouteMetrics,
  normalizeRulerPoint,
} from '../utils/ruler';
import {
  buildAnnotationsSignature,
  buildPatternZoomKey,
  buildStaticFrameSignature,
  buildUnitSampleCacheKey,
  computeSpringAlpha,
  pruneSpringOffsets,
  resetCanvasCacheKeys,
  resetPerfCounters,
  shouldSkipStaticCanvasFrame,
} from '../utils/perfUtils';
import { FactionSpotlight, getBattleSpotlightAlpha, getSpotlightAlpha } from '../utils/factionFilter';
import {
  GRATICULE_LAT_TICKS,
  GRATICULE_LON_TICKS,
  MapThemeId,
  formatGraticuleDegree,
  getMapTheme,
} from '../utils/mapThemes';
import { MinimapMarkerSnapshot, TacticalMinimap } from './TacticalMinimap';
import {
  BLACK_PIT_END,
  BLACK_PIT_START,
  DDAY_END,
  DDAY_START,
  GLOBAL_HUBS,
  GhostBenchmarkId,
  HUNGARY_GERMAN_END,
  HUNGARY_RED_ARMY_START,
  IRON_CURTAIN_DAY,
  ITALY_ARM_DAY,
  ITALY_END_DAY,
  KOREA_SPLIT_DAY,
  MANCHURIA_START,
  MUNICH_DAY,
  PACIFIC_NODES_START,
  PRAGUE_DAY,
  VE_DAY,
  VICHY_END,
  VICHY_NAFRICA_END,
  VICHY_START,
  YUGO_PARTISAN_START,
  isDayInInclusiveRange,
  resolveBorderEra,
  resolveFrontlineClipKey,
  resolveWorldEraFlags,
  shouldSkipCountryBaseOccupation,
} from '../map/constants';
import {
  ScreenLabelBox,
  WorldBBox,
  applyPatternZoomScale,
  bboxesIntersect,
  computeBeachCalloutPositions,
  computePointsBBox,
  createHatchPattern,
  isPointInBBox,
  isVerticalBandVisible,
  sampleProjectedKeyframes,
  solveUnitCollisions,
  traceSmoothClosedSpline,
  tryPlaceScreenLabelBox,
} from '../map/geometry';
import { type BakedGlobalAtlas, getBakedAtlas } from '../map/bakedAtlas';

interface EuropeMapProps {
  currentDay?: number;
  dayRef: React.MutableRefObject<number>;
  layers: LayerVisibility;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  targetCamera: { center: [number, number]; zoom: number; seq: number } | null;
  presentationMode: boolean;
  leftPanelVisible?: boolean;
  rightPanelVisible: boolean;
  showAxisPeak?: boolean;
  ghostBenchmark?: GhostBenchmarkId;
  telemetryOpen?: boolean;
  telemetryHeight?: number;
  bottomClearancePx?: number;
  trackedUnitId?: string | null;
  onStopTracking?: () => void;
  rulerActive?: boolean;
  onToggleRuler?: () => void;
  annotateActive?: boolean;
  onToggleAnnotate?: () => void;
  annotations?: MapAnnotation[];
  onChangeAnnotations?: (next: MapAnnotation[]) => void;
  cameraSnapshotRef?: React.MutableRefObject<{ center: [number, number]; zoom: number }>;
  exportCanvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
  palette?: CartographicPalette;
  reducedMotion?: boolean;
  showPerfHud?: boolean;
  factionSpotlight?: FactionSpotlight;
  mapTheme?: MapThemeId;
  zoomControlRef?: React.MutableRefObject<{ zoomBy: (factor: number) => void } | null>;
  onResetGlobalView?: () => void;
  onManualViewportChange?: () => void;
  winterPillTopPx?: number;
}

export interface WinterPillStyle {
  bg: string;
  border: string;
  text: string;
  fontPx: number;
  pillH: number;
  strokeWidth: number;
}

/**
 * Resolves theme-synchronized colors, stroke width, and labelFontScale-scaled typography
 * for the Northern Winter atmospheric indicator pill across Obsidian, Parchment, and Projector.
 */
export function resolveWinterPillStyle(mapTheme: MapThemeId = 'obsidian'): WinterPillStyle {
  const theme = getMapTheme(mapTheme);
  const fontPx = Number((10 * theme.labelFontScale).toFixed(1));
  const pillH = Math.round(20 * theme.labelFontScale);
  if (theme.id === 'parchment') {
    return {
      bg: theme.pillBg,
      border: theme.pillBorder,
      text: theme.pillText,
      fontPx,
      pillH,
      strokeWidth: 1 * theme.strokeBoost,
    };
  }
  if (theme.id === 'projector') {
    return {
      bg: theme.pillBg,
      border: 'rgba(182, 226, 255, 0.82)',
      text: '#ffffff',
      fontPx,
      pillH,
      strokeWidth: 1 * theme.strokeBoost,
    };
  }
  return {
    bg: 'rgba(14, 28, 46, 0.86)',
    border: 'rgba(162, 214, 255, 0.48)',
    text: '#ccebff',
    fontPx,
    pillH,
    strokeWidth: 1 * theme.strokeBoost,
  };
}

const UNIT_BY_ID = new Map(MILITARY_UNITS.map((u) => [u.id, u]));

export const EuropeMap: React.FC<EuropeMapProps> = React.memo(({
  currentDay,
  dayRef,
  layers,
  selected,
  onSelect,
  targetCamera,
  presentationMode,
  leftPanelVisible = true,
  rightPanelVisible,
  showAxisPeak = false,
  ghostBenchmark = 'peak-1942',
  telemetryOpen = false,
  telemetryHeight = 0,
  bottomClearancePx = 128,
  trackedUnitId = null,
  onStopTracking,
  rulerActive = false,
  onToggleRuler,
  annotateActive = false,
  onToggleAnnotate,
  annotations = [],
  onChangeAnnotations,
  cameraSnapshotRef,
  exportCanvasRef,
  palette = 'classic',
  reducedMotion = false,
  showPerfHud = false,
  factionSpotlight = 'all',
  mapTheme = 'obsidian',
  zoomControlRef,
  onResetGlobalView,
  onManualViewportChange,
  winterPillTopPx = 64,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const oceanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitCtxRef = useRef<CanvasRenderingContext2D | null>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [rulerPoints, setRulerPoints] = useState<[number, number][]>([]);
  const [activeRangeRingId, setActiveRangeRingId] = useState<string | null>(null);
  const [pinDraftLabel, setPinDraftLabel] = useState('');
  const [pinDraftColor, setPinDraftColor] = useState<AnnotationColor>('gold');
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editingPinLabel, setEditingPinLabel] = useState('');
  const [editingPinColor, setEditingPinColor] = useState<AnnotationColor>('gold');
  const editPinInputRef = useRef<HTMLInputElement | null>(null);
  const editPinBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const closePinEditor = useCallback((pinId?: string) => {
    setEditingPinId(null);
    if (pinId && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        editPinBtnRefs.current[pinId]?.focus();
      });
    }
  }, []);
  useEffect(() => {
    if (!editingPinId || typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      editPinInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [editingPinId]);
  const [confirmClearPins, setConfirmClearPins] = useState(false);
  const [lastClearedPins, setLastClearedPins] = useState<MapAnnotation[] | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipBadgeRef = useRef<HTMLDivElement>(null);
  const tooltipTitleRef = useRef<HTMLDivElement>(null);
  const tooltipSubRef = useRef<HTMLDivElement>(null);
  const tooltipHintRef = useRef<HTMLDivElement>(null);
  const scaleBarLineRef = useRef<HTMLDivElement>(null);
  const scaleBarTextRef = useRef<HTMLSpanElement>(null);
  const coordReadoutRef = useRef<HTMLSpanElement>(null);
  const perfHudRef = useRef<HTMLDivElement>(null);
  const perfStatsRef = useRef({
    frames: 0,
    totalRenderMs: 0,
    frontHits: 0,
    frontTotal: 0,
    lastFlushMs: 0,
  });
  const viewportBoxRef = useRef<{ wx: number; wy: number; ww: number; wh: number }>({
    wx: 0,
    wy: 0,
    ww: WORLD_W,
    wh: WORLD_H,
  });
  const minimapNotifyRef = useRef<(() => void) | null>(null);
  const minimapMarkersRef = useRef<MinimapMarkerSnapshot>({
    sig: '',
    battles: [],
    annotations: [],
    selectedPt: null,
  });
  const lastScaleKeyRef = useRef<string>('');
  const pointerInsideRef = useRef<boolean>(false);
  const lastHoverPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastTooltipDayRef = useRef<number>(-1);
  const evaluateHoverAtRef = useRef<((x: number, y: number) => void) | null>(null);
  const lastCenterCoordKeyRef = useRef<string>('');

  const transformRef = useRef<d3Zoom.ZoomTransform>(d3Zoom.zoomIdentity);
  const initializedViewRef = useRef<boolean>(false);
  const isFlyingRef = useRef<boolean>(false);
  const lastSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const lastAppliedSeqRef = useRef<number>(0);
  const zoomBehaviorRef = useRef<d3Zoom.ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const hoverCountryIdRef = useRef<string | null>(null);
  const oceanCacheKeyRef = useRef<string>('');
  const worldBaseCacheKeyRef = useRef<string>('');
  const frontCacheKeyRef = useRef<string>('');
  const frontHasContentRef = useRef<boolean>(false);
  const sampledFrontsCacheRef = useRef<{
    dayKey: string;
    land: { item: BakedGlobalAtlas['frontlineTracks'][number]; pts: [number, number][]; bbox: WorldBBox }[];
    ocean: { item: BakedGlobalAtlas['frontlineTracks'][number]; pts: [number, number][]; bbox: WorldBBox }[];
  }>({ dayKey: '', land: [], ocean: [] });
  const countryOccCacheRef = useRef<{
    key: string;
    entries: {
      path2D: Path2D;
      styleKey: 'germany' | 'japan' | 'ussr' | 'western_allies' | 'italy' | 'vichy' | 'axis_ally';
      patternKey: string | null;
    }[];
  }>({ key: '', entries: [] });
  const textWidthCacheRef = useRef<Map<string, number>>(new Map());
  const selectedUnitProjRef = useRef<{ id: string; pts: { day: number; worldPt: [number, number] }[] } | null>(null);
  const pointerTapRef = useRef(createPointerTapState());
  const hoverRafRef = useRef<number>(0);
  const springOffsetsRef = useRef<Map<string, { dx: number; dy: number }>>(new Map());
  const activeUnitIdsRef = useRef<Set<string>>(new Set());
  const patternZoomKeyRef = useRef<string>('');
  const initialDay = currentDay ?? dayRef.current;
  const lastSpringDayRef = useRef<number>(initialDay);
  const unitSampleCacheRef = useRef<{
    key: string;
    units: {
      su: SampledUnitState;
      worldPt: [number, number];
      worldTrail: [number, number][];
      worldDropOrigin: [number, number] | null;
    }[];
  }>({ key: '', units: [] });
  const lastStaticSigRef = useRef<string>('');
  const lastFrameHasAnimationsRef = useRef<boolean>(true);
  const springsSettledRef = useRef<boolean>(false);

  const activeRangeBenchmark = useMemo(
    () =>
      activeRangeRingId
        ? WW2_RANGE_BENCHMARKS.find((b) => b.id === activeRangeRingId) || null
        : null,
    [activeRangeRingId]
  );
  const annotationsSignature = useMemo(() => buildAnnotationsSignature(annotations), [annotations]);
  const rulerSignature = useMemo(
    () =>
      rulerActive
        ? `${buildRulerPointsKey(rulerPoints)}|${activeRangeBenchmark?.id || ''}`
        : '',
    [activeRangeBenchmark?.id, rulerActive, rulerPoints]
  );

  const chromeLayout = useMemo(
    () =>
      computeMapChromeLayout({
        viewportWidth: size.width,
        leftPanelVisible,
        rightPanelVisible,
        presentationMode,
        telemetryOpen,
        telemetryHeight,
        bottomClearancePx,
        winterPillTopPx,
      }),
    [
      size.width,
      leftPanelVisible,
      rightPanelVisible,
      presentationMode,
      telemetryOpen,
      telemetryHeight,
      bottomClearancePx,
      winterPillTopPx,
    ]
  );

  const stateRef = useRef({
    currentDay: initialDay,
    layers,
    selected,
    size,
    presentationMode,
    leftPanelVisible,
    rightPanelVisible,
    telemetryOpen,
    telemetryHeight,
    bottomClearancePx,
    controlsBottomPx: chromeLayout.controlsBottomPx,
    showAxisPeak,
    ghostBenchmark,
    trackedUnitId,
    onStopTracking,
    rulerActive,
    rulerPoints,
    activeRangeBenchmark,
    rulerSignature,
    annotateActive,
    annotations,
    annotationsSignature,
    pinDraftLabel,
    pinDraftColor,
    onChangeAnnotations,
    palette,
    reducedMotion,
    showPerfHud,
    factionSpotlight,
    mapTheme,
    onManualViewportChange,
    winterPillTopPx,
  });
  stateRef.current = {
    currentDay: initialDay,
    layers,
    selected,
    size,
    presentationMode,
    leftPanelVisible,
    rightPanelVisible,
    telemetryOpen,
    telemetryHeight,
    bottomClearancePx,
    controlsBottomPx: chromeLayout.controlsBottomPx,
    showAxisPeak,
    ghostBenchmark,
    trackedUnitId,
    onStopTracking,
    rulerActive,
    rulerPoints,
    activeRangeBenchmark,
    rulerSignature,
    annotateActive,
    annotations,
    annotationsSignature,
    pinDraftLabel,
    pinDraftColor,
    onChangeAnnotations,
    palette,
    reducedMotion,
    showPerfHud,
    factionSpotlight,
    mapTheme,
    onManualViewportChange,
    winterPillTopPx,
  };

  const rulerMetrics = useMemo(() => computeRouteMetrics(rulerPoints), [rulerPoints]);

  useEffect(() => {
    if (!rulerActive) {
      setRulerPoints([]);
      setActiveRangeRingId(null);
    }
  }, [rulerActive]);

  useEffect(() => {
    if (rulerPoints.length === 0 && activeRangeRingId !== null) {
      setActiveRangeRingId(null);
    }
  }, [activeRangeRingId, rulerPoints.length]);

  useEffect(() => {
    if (!annotateActive) {
      setEditingPinId(null);
      setConfirmClearPins(false);
    }
  }, [annotateActive]);

  useEffect(() => {
    if (annotations.length > 0 && lastClearedPins !== null) {
      setLastClearedPins(null);
    }
    if (annotations.length === 0) {
      setConfirmClearPins(false);
    }
  }, [annotations.length, lastClearedPins]);

  // Immediately clear stale hover highlights and tooltips when Ruler or Annotate mode activates
  useEffect(() => {
    if (rulerActive || annotateActive) {
      if (hoverRafRef.current) {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = 0;
      }
      lastHoverPosRef.current = null;
      hoverCountryIdRef.current = null;
      if (tooltipRef.current) tooltipRef.current.style.display = 'none';
      if (canvasRef.current) canvasRef.current.style.cursor = 'crosshair';
    }
  }, [rulerActive, annotateActive]);

  // Flush cached glyph widths and static-frame signature when async webfonts finish loading
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return;
    let alive = true;
    const flushFontCaches = () => {
      if (!alive) return;
      textWidthCacheRef.current.clear();
      lastStaticSigRef.current = '';
    };
    document.fonts.ready.then(flushFontCaches).catch(() => {});
    document.fonts.addEventListener?.('loadingdone', flushFontCaches);
    return () => {
      alive = false;
      document.fonts.removeEventListener?.('loadingdone', flushFontCaches);
    };
  }, []);

  const baked = useMemo(() => getBakedAtlas(), []);

  // Measure responsive container synchronously on mount and via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const applyRect = (width: number, height: number) => {
      const w = Math.floor(width);
      const h = Math.floor(height);
      if (w > 100 && h > 100) {
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };
    const rect = el.getBoundingClientRect();
    applyRect(rect.width, rect.height);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        applyRect(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Configure D3 Zoom + Pan (unlimited horizontal pan for seamless globe navigation!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sel = d3Selection.select(canvas);
    const zb = d3Zoom
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.45, 16])
      .constrain((transform, extent) => {
        const viewH = Math.max(0, extent[1][1] - extent[0][1]) || stateRef.current.size.height;
        const clampedY = constrainVerticalPanY(transform.y, transform.k, viewH);
        if (clampedY === transform.y) return transform;
        return new d3Zoom.ZoomTransform(transform.k, transform.x, clampedY);
      })
      .on('zoom', (event) => {
        transformRef.current = event.transform;
        const srcType = event.sourceEvent?.type;
        if (srcType) {
          isFlyingRef.current = false;
          stateRef.current.onManualViewportChange?.();
          if (hoverRafRef.current) {
            cancelAnimationFrame(hoverRafRef.current);
            hoverRafRef.current = 0;
          }
          lastHoverPosRef.current = null;
          hoverCountryIdRef.current = null;
          if (tooltipRef.current) tooltipRef.current.style.display = 'none';
        }
        if (
          stateRef.current.trackedUnitId &&
          (srcType === 'mousemove' || srcType === 'touchmove')
        ) {
          stateRef.current.onStopTracking?.();
        }
      });
    zoomBehaviorRef.current = zb;
    sel.call(zb).on('dblclick.zoom', null);

    return () => {
      sel.on('.zoom', null);
    };
  }, []);

  // Set clean initial Global View once measured, and preserve current world center across resizes
  useEffect(() => {
    if (!canvasRef.current || !zoomBehaviorRef.current || size.width < 200 || size.height < 100) return;
    if (!initializedViewRef.current) {
      // If a deep-linked targetCamera is already queued on initial mount, defer initialization
      // without setting initializedViewRef so the targetCamera effect snaps immediately on frame 1
      if (targetCamera && shouldApplyTargetCamera(targetCamera.seq, lastAppliedSeqRef.current)) {
        return;
      }
      initializedViewRef.current = true;
      lastSizeRef.current = size;
      const initCenter = projectGlobal(22, 22);
      const k = clamp((size.width / WORLD_W) * 0.84, 0.48, 1.15);
      const tx = size.width / 2 - initCenter[0] * k;
      const ty = size.height / 2 - initCenter[1] * k;
      const initT = d3Zoom.zoomIdentity.translate(tx, ty).scale(k);
      transformRef.current = initT;
      d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, initT);
      return;
    }

    const prev = lastSizeRef.current;
    lastSizeRef.current = size;
    if (prev.width >= 100 && prev.height >= 100 && (prev.width !== size.width || prev.height !== size.height)) {
      const cur = transformRef.current;
      const adj = adjustTransformOnResize(cur, prev, size);
      const nextT = d3Zoom.zoomIdentity.translate(adj.x, adj.y).scale(adj.k);
      transformRef.current = nextT;
      d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, nextT);
    }
  }, [size, targetCamera]);

  // Smooth animated camera transitions (deduplicated by seq so window resizes never replay stale presets)
  useEffect(() => {
    if (
      !targetCamera ||
      !canvasRef.current ||
      !zoomBehaviorRef.current ||
      size.width < 200 ||
      size.height < 100 ||
      !shouldApplyTargetCamera(targetCamera.seq, lastAppliedSeqRef.current)
    ) {
      return;
    }
    const isInitialTarget = shouldSnapTargetCamera(
      lastAppliedSeqRef.current,
      initializedViewRef.current,
      false
    );
    lastAppliedSeqRef.current = targetCamera.seq;
    initializedViewRef.current = true;
    lastSizeRef.current = size;
    const pt = projectGlobal(targetCamera.center[0], targetCamera.center[1]);
    // Scale relative to viewport width so zoom presets look consistent on any monitor!
    const baseFit = size.width / WORLD_W;
    const k = clamp(targetCamera.zoom * baseFit * 1.45, 0.45, 14);
    const curT = transformRef.current;
    const curCenterWx = curT.k > 0 ? (size.width / 2 - curT.x) / curT.k : pt[0];
    const wrappedWx = isInitialTarget ? pt[0] : computeShortestWrapWorldX(pt[0], curCenterWx);
    const tx = size.width / 2 - wrappedWx * k;
    const ty = constrainVerticalPanY(size.height / 2 - pt[1] * k, k, size.height);
    const newTransform = d3Zoom.zoomIdentity.translate(tx, ty).scale(k);
    if (isInitialTarget || stateRef.current.reducedMotion) {
      isFlyingRef.current = false;
      transformRef.current = newTransform;
      d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, newTransform);
    } else {
      isFlyingRef.current = true;
      d3Selection
        .select(canvasRef.current)
        .transition()
        .duration(780)
        .on('start', () => {
          isFlyingRef.current = true;
        })
        .on(D3_TRANSITION_END_EVENTS, () => {
          isFlyingRef.current = false;
        })
        .call(zoomBehaviorRef.current.transform, newTransform);
    }
  }, [targetCamera, size]);

  const ensureHitCtx = useCallback((): CanvasRenderingContext2D | null => {
    if (!hitCtxRef.current && typeof document !== 'undefined') {
      const hc = document.createElement('canvas');
      hc.width = 2;
      hc.height = 2;
      hitCtxRef.current = hc.getContext('2d');
    }
    return hitCtxRef.current;
  }, []);

  // Cached consistent occupier hatch patterns (rebuilt cleanly whenever palette switches or GPU context restores!)
  const patternsRef = useRef<Record<string, CanvasPattern | null>>({});
  const patternsPaletteRef = useRef<CartographicPalette | null>(null);
  const rebuildPatterns = useCallback(
    (activePal: CartographicPalette) => {
      const ps = getPowerShading(activePal);
      const pz = getPostWarZoneColors(activePal);
      const oa = getOverlayAccentColors(activePal);
      patternsRef.current = {
        germany: createHatchPattern(ps.germany.hatch, 7, 1.5, -45),
        japan: createHatchPattern(ps.japan.hatch, 7, 1.5, 45),
        ussr: createHatchPattern(ps.ussr.hatch, 8, 1.4, -45),
        western_allies: createHatchPattern(ps.western_allies.hatch, 8, 1.4, -45),
        italy: createHatchPattern(ps.italy.hatch, 8, 1.5, -45),
        vichy: createHatchPattern(ps.vichy.hatch, 9, 1.2, 45),
        axis_minor: createHatchPattern(ps.axis_ally.hatch, 9, 1.3, -45),
        allied_zones: createHatchPattern('rgba(160, 185, 230, 0.35)', 9, 1.3, -45),
        usa_zone: createHatchPattern(pz.usa.hatch, 8, 1.4, -45),
        uk_zone: createHatchPattern(pz.uk.hatch, 8, 1.4, -45),
        france_zone: createHatchPattern(pz.france.hatch, 8, 1.4, -45),
        ussr_zone: createHatchPattern(pz.ussr.hatch, 8, 1.4, -45),
        blackPit: createHatchPattern(oa.blackPitHatch, 10, 1.2, 45),
      };
      patternsPaletteRef.current = activePal;
      worldBaseCacheKeyRef.current = '';
      frontCacheKeyRef.current = '';
      patternZoomKeyRef.current = '';
      lastStaticSigRef.current = '';
      ensureHitCtx();
    },
    [ensureHitCtx]
  );

  useEffect(() => {
    rebuildPatterns(palette);
  }, [palette, rebuildPatterns]);

  // =========================================================================
  // MAIN LOCKED-60-FPS SEAMLESS GLOBAL RENDER LOOP (Auto-pauses when tab hidden)
  // =========================================================================
  useEffect(() => {
    let rafId = 0;
    let isDisposed = false;

    const measureCached = (c: CanvasRenderingContext2D, text: string): number => {
      const key = `${c.font}|${text}`;
      const cache = textWidthCacheRef.current;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const w = c.measureText(text).width;
      if (cache.size > 1500) cache.clear();
      cache.set(key, w);
      return w;
    };

    let lastRenderMs = 0;
    let consecutiveNullCtx = 0;
    const render = (nowMs: number) => {
      if (isDisposed || document.hidden) {
        rafId = 0;
        lastRenderMs = 0;
        return;
      }
      const frameDtMs = lastRenderMs > 0 ? nowMs - lastRenderMs : 1000 / 60;
      lastRenderMs = nowMs;
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const frameStartMs = performance.now();

      const day = dayRef ? dayRef.current : stateRef.current.currentDay;
      const { layers: ly, selected: sel, size: sz } = stateRef.current;
      if (sz.width < 100 || sz.height < 100) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const bk = baked;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(sz.width * dpr);
      const targetH = Math.floor(sz.height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        oceanCacheKeyRef.current = '';
      }

      const oceanBuf = computeOceanBufferSize(sz.width, sz.height);
      if (!oceanCanvasRef.current) oceanCanvasRef.current = document.createElement('canvas');
      if (
        oceanCanvasRef.current.width !== oceanBuf.width ||
        oceanCanvasRef.current.height !== oceanBuf.height
      ) {
        oceanCanvasRef.current.width = oceanBuf.width;
        oceanCanvasRef.current.height = oceanBuf.height;
        oceanCacheKeyRef.current = '';
      }

      if (!worldBaseCanvasRef.current) {
        worldBaseCanvasRef.current = document.createElement('canvas');
        worldBaseCanvasRef.current.width = WORLD_W * WORLD_CACHE_SCALE;
        worldBaseCanvasRef.current.height = WORLD_H * WORLD_CACHE_SCALE;
        worldBaseCacheKeyRef.current = '';
      }

      if (ly.frontlines) {
        if (!frontCanvasRef.current) frontCanvasRef.current = document.createElement('canvas');
        if (frontCanvasRef.current.width !== targetW || frontCanvasRef.current.height !== targetH) {
          frontCanvasRef.current.width = targetW;
          frontCanvasRef.current.height = targetH;
          frontCacheKeyRef.current = '';
        }
      } else if (frontCanvasRef.current) {
        frontCanvasRef.current.width = 0;
        frontCanvasRef.current.height = 0;
        frontCanvasRef.current = null;
        frontCacheKeyRef.current = '';
        frontHasContentRef.current = false;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        consecutiveNullCtx += 1;
        if (consecutiveNullCtx < 5) {
          rafId = requestAnimationFrame(render);
        } else {
          rafId = 0;
        }
        return;
      }
      consecutiveNullCtx = 0;

      const isReducedMotion = stateRef.current.reducedMotion;
      // Live Unit Camera Tracking: yield to active flyTo transitions and use dt-normalized spring!
      const trackedId = stateRef.current.trackedUnitId;
      let trackingMoved = false;
      if (trackedId && !isFlyingRef.current) {
        const uObj = UNIT_BY_ID.get(trackedId);
        if (uObj) {
          const sampledTrack = sampleUnitAtDay(uObj, day);
          if (sampledTrack) {
            const curT = transformRef.current;
            const curK = curT.k;
            const [ux, uy] = projectGlobal(sampledTrack.lon, sampledTrack.lat);
            // Pick wrapped horizontal copy closest to current viewport center so Pacific wraps smoothly
            const curCenterWx = (sz.width / 2 - curT.x) / curK;
            const wrappedUx = computeShortestWrapWorldX(ux, curCenterWx);
            const desiredTx = sz.width / 2 - wrappedUx * curK;
            const desiredTy = constrainVerticalPanY(sz.height / 2 - uy * curK, curK, sz.height);
            const trackAlpha = computeSpringAlpha(frameDtMs, 0.14, isReducedMotion);
            const nx = curT.x + (desiredTx - curT.x) * trackAlpha;
            const ny = curT.y + (desiredTy - curT.y) * trackAlpha;
            if (Math.hypot(nx - curT.x, ny - curT.y) > 0.15) {
              trackingMoved = true;
              const nextT = d3Zoom.zoomIdentity.translate(nx, ny).scale(curK);
              transformRef.current = nextT;
              if (zoomBehaviorRef.current) {
                d3Selection.select(canvas).property('__zoom', nextT);
              }
            }
          }
        }
      }

      const t = transformRef.current;
      const k = t.k;
      const activePalette = stateRef.current.palette;
      if (patternsPaletteRef.current !== activePalette) {
        rebuildPatterns(activePalette);
      }
      const activeTheme = stateRef.current.mapTheme;
      const themeSpec = getMapTheme(activeTheme);
      const powerShading = getPowerShading(activePalette);
      const animSec = isReducedMotion ? 0.35 : nowMs * 0.001;

      // Adaptive zero-work idle skip in both reduced-motion and calm static normal-motion frames
      if (!isFlyingRef.current && !trackingMoved) {
        const staticSig = buildStaticFrameSignature({
          day,
          tx: t.x,
          ty: t.y,
          k,
          width: sz.width,
          height: sz.height,
          dpr,
          palette: activePalette,
          layers: ly,
          selected: sel,
          hoverCountryId: hoverCountryIdRef.current,
          showAxisPeak: stateRef.current.showAxisPeak,
          ghostBenchmark: stateRef.current.ghostBenchmark,
          presentationMode: stateRef.current.presentationMode,
          rulerActive: stateRef.current.rulerActive,
          rulerPointCount: stateRef.current.rulerPoints.length,
          rulerSignature: stateRef.current.rulerSignature,
          factionSpotlight: stateRef.current.factionSpotlight,
          mapTheme: activeTheme,
          annotationCount: stateRef.current.annotations.length,
          annotationsSignature: stateRef.current.annotationsSignature,
          winterPillTopPx: stateRef.current.winterPillTopPx,
          leftPanelVisible: stateRef.current.leftPanelVisible,
          rightPanelVisible: stateRef.current.rightPanelVisible,
          bottomClearancePx: stateRef.current.bottomClearancePx,
          telemetryOpen: stateRef.current.telemetryOpen,
          telemetryHeight: stateRef.current.telemetryHeight,
        });
        if (
          shouldSkipStaticCanvasFrame({
            reducedMotion: isReducedMotion,
            hasActiveAnimations: lastFrameHasAnimationsRef.current,
            isFlying: isFlyingRef.current,
            trackingMoved,
            springsSettled: springsSettledRef.current,
            staticSig,
            lastStaticSig: lastStaticSigRef.current,
          })
        ) {
          if (stateRef.current.showPerfHud && perfHudRef.current) {
            const idleLabel = isReducedMotion ? 'IDLE (REDUCED MOTION)' : 'IDLE (STATIC)';
            perfHudRef.current.textContent =
              `PERF  ${idleLabel}  ·  HITS ${hitTargetsRef.current.length}  ·  ZOOM ${k.toFixed(2)}×`;
          }
          rafId = requestAnimationFrame(render);
          return;
        }
        lastStaticSigRef.current = staticSig;
      } else {
        lastStaticSigRef.current = '';
      }

      let frameHasAnimations = false;

      // Sync live viewport bounds & tactical minimap beacons (zero React re-renders!)
      const vpWx = -t.x / k;
      const vpWy = -t.y / k;
      const vpWw = sz.width / k;
      const vpWh = sz.height / k;
      const vpChanged =
        viewportBoxRef.current.wx !== vpWx ||
        viewportBoxRef.current.wy !== vpWy ||
        viewportBoxRef.current.ww !== vpWw ||
        viewportBoxRef.current.wh !== vpWh;
      if (vpChanged) {
        viewportBoxRef.current.wx = vpWx;
        viewportBoxRef.current.wy = vpWy;
        viewportBoxRef.current.ww = vpWw;
        viewportBoxRef.current.wh = vpWh;
      }

      // Compute lightweight minimap marker snapshot (active battles, annotations, selected entity crosshair)
      let selectedMiniPt: [number, number] | null = null;
      let selMiniKey = '';
      if (sel) {
        if (sel.kind === 'battle') {
          selectedMiniPt = projectGlobal(sel.data.lon, sel.data.lat);
          selMiniKey = `b:${sel.data.id}`;
        } else if (sel.kind === 'country') {
          selectedMiniPt = projectGlobal(sel.data.labelCoords[0], sel.data.labelCoords[1]);
          selMiniKey = `c:${sel.data.id}`;
        } else if (sel.kind === 'unit') {
          const su = sampleUnitAtDay(sel.data, day);
          if (su) {
            selectedMiniPt = projectGlobal(su.lon, su.lat);
            selMiniKey = `u:${sel.data.id}:${Math.round(selectedMiniPt[0])},${Math.round(selectedMiniPt[1])}`;
          }
        } else if (sel.kind === 'island') {
          selectedMiniPt = projectGlobal(sel.data.lon, sel.data.lat);
          selMiniKey = `i:${sel.data.id}`;
        } else if (sel.kind === 'landmark') {
          selectedMiniPt = projectGlobal(sel.data.lon, sel.data.lat);
          selMiniKey = `l:${sel.data.id}`;
        } else if (sel.kind === 'fortification') {
          const mid = sel.data.coordinates[Math.floor(sel.data.coordinates.length / 2)];
          if (mid) {
            selectedMiniPt = projectGlobal(mid[0], mid[1]);
            selMiniKey = `f:${sel.data.id}`;
          }
        } else if (sel.kind === 'postwar_zone') {
          selectedMiniPt = projectGlobal(sel.data.labelCoords[0], sel.data.labelCoords[1]);
          selMiniKey = `z:${sel.data.id}`;
        } else if (sel.kind === 'air') {
          const tgt = sel.data.targets[0]?.coords || sel.data.origin;
          selectedMiniPt = projectGlobal(tgt[0], tgt[1]);
          selMiniKey = `a:${sel.data.id}`;
        } else if (sel.kind === 'naval') {
          const mid = sel.data.coordinates[Math.floor(sel.data.coordinates.length / 2)];
          if (mid) {
            selectedMiniPt = projectGlobal(mid[0], mid[1]);
            selMiniKey = `n:${sel.data.id}`;
          }
        }
      }
      const nextMarkerSig = `${Math.floor(day)}|${ly.battles ? 1 : 0}|${selMiniKey}|${stateRef.current.annotationsSignature}`;
      const markersChanged = minimapMarkersRef.current.sig !== nextMarkerSig;
      if (markersChanged) {
        const battles: MinimapMarkerSnapshot['battles'] = [];
        if (ly.battles) {
          for (let bi = 0; bi < bk.battles.length; bi++) {
            const item = bk.battles[bi];
            if (day >= item.startDay - 4 && day <= item.endDay + 12) {
              const ev = item.battle;
              const tone: 'axis' | 'ussr' | 'allies' | 'gold' =
                ev.type === 'atomic' || ev.type === 'political' || ev.victor === 'contested'
                  ? 'gold'
                  : ev.victor === 'axis'
                  ? 'axis'
                  : ev.victor === 'ussr'
                  ? 'ussr'
                  : 'allies';
              battles.push({ wx: item.pt[0], wy: item.pt[1], tone });
            }
          }
        }
        const annList = stateRef.current.annotations;
        const annPts = getCachedAnnotationWorldPts(annList);
        const miniAnns: MinimapMarkerSnapshot['annotations'] = new Array(annList.length);
        for (let ai = 0; ai < annList.length; ai++) {
          miniAnns[ai] = { wx: annPts[ai][0], wy: annPts[ai][1], color: annList[ai].color };
        }
        minimapMarkersRef.current = {
          sig: nextMarkerSig,
          battles,
          annotations: miniAnns,
          selectedPt: selectedMiniPt,
        };
      }
      if (vpChanged || markersChanged) {
        minimapNotifyRef.current?.();
      }

      const centerLonLat = invertGlobal(vpWx + vpWw / 2, vpWy + vpWh / 2);
      const centerLat = centerLonLat[1];
      if (!pointerInsideRef.current && coordReadoutRef.current) {
        const cLon = normalizeLon(centerLonLat[0]);
        const cKey = `${centerLat.toFixed(2)}|${cLon.toFixed(2)}`;
        if (lastCenterCoordKeyRef.current !== cKey) {
          lastCenterCoordKeyRef.current = cKey;
          coordReadoutRef.current.textContent = `${Math.abs(centerLat).toFixed(2)}°${centerLat >= 0 ? 'N' : 'S'}  ${Math.abs(cLon).toFixed(2)}°${cLon >= 0 ? 'E' : 'W'}`;
        }
      }
      if (cameraSnapshotRef) {
        const baseFit = sz.width / WORLD_W;
        const snapshotLat = clampCameraSnapshotLat(centerLat);
        cameraSnapshotRef.current = {
          center: [Number(normalizeLon(centerLonLat[0]).toFixed(2)), Number(snapshotLat.toFixed(2))],
          zoom: Number(clamp(k / Math.max(0.1, baseFit * 1.45), 0.5, 12).toFixed(2)),
        };
      }
      const scaleKey = `${k.toFixed(3)}|${Math.round(centerLat)}`;
      if (lastScaleKeyRef.current !== scaleKey) {
        lastScaleKeyRef.current = scaleKey;
        const kmPerScreenPx = kmPerWorldPxAtLat(centerLat) / k;
        const sb = chooseScaleBar(kmPerScreenPx, 108);
        if (scaleBarLineRef.current) {
          scaleBarLineRef.current.style.width = `${Math.round(sb.widthPx)}px`;
        }
        if (scaleBarTextRef.current) {
          scaleBarTextRef.current.textContent = `${sb.km.toLocaleString()} km · ${sb.miles.toLocaleString()} mi`;
        }
      }
      const {
        intDay,
        isPostWarEurope,
        prePolPartition,
        preBessarabia,
        preWinterWarEnd,
        hasKarafutoJapan,
        hasViennaTransylvania,
      } = resolveWorldEraFlags(day);

      // Compute horizontal world tiles & symmetric antimeridian overlay shifts (±1 tile)
      const { tileShifts, overlayTileShifts } = computeTileShifts(t.x, k, sz.width);

      // ------------------------------------------------------------------
      // LAYER A1: HALF-RES VIEWPORT OCEAN GRADIENT (Saves ~31 MB VRAM on 4K DPR=2!)
      // ------------------------------------------------------------------
      const oceanKey = `${activeTheme}|${oceanBuf.width}|${oceanBuf.height}`;
      if (oceanCacheKeyRef.current !== oceanKey) {
        oceanCacheKeyRef.current = oceanKey;
        renderOceanCanvas(oceanCanvasRef.current, sz.width, sz.height, oceanBuf.scale, activeTheme);
      }

      // ------------------------------------------------------------------
      // LAYER A2: WORLD-SPACE POLITICAL BASE ATLAS (4096×2520 — ZERO pan/zoom re-rasterization!)
      // Redraws ONLY ~4 times across the entire 1931-1946 era!
      // ------------------------------------------------------------------
      const worldEraKey = `${activeTheme}|${activePalette}|${ly.political ? 1 : 0}|${ly.geography ? 1 : 0}|${isPostWarEurope ? 1 : 0}|${prePolPartition ? 1 : 0}|${preBessarabia ? 1 : 0}|${preWinterWarEnd ? 1 : 0}|${hasKarafutoJapan ? 1 : 0}|${hasViennaTransylvania ? 1 : 0}`;
      if (worldBaseCacheKeyRef.current !== worldEraKey) {
        worldBaseCacheKeyRef.current = worldEraKey;
        renderWorldBaseCanvas(worldBaseCanvasRef.current, {
          baked: bk,
          palette: activePalette,
          mapTheme: activeTheme,
          showPolitical: ly.political,
          showGeography: ly.geography,
          isPostWarEurope,
          prePolPartition,
          preBessarabia,
          preWinterWarEnd,
          hasKarafutoJapan,
          hasViennaTransylvania,
        });
      }

      // Blit cached ocean + world-space political base atlas in ~0.2ms (locked 60–120 FPS pan/zoom!)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(oceanCanvasRef.current, 0, 0, targetW, targetH);

      // Resolve active country occupation draw list ONCE per integer day (outside tileShifts!)
      if (ly.political && ly.occupationShading) {
        const occDay = intDay;
        const occKey = `${occDay}|${ly.frontlines ? 1 : 0}|${isPostWarEurope ? 1 : 0}`;
        if (countryOccCacheRef.current.key !== occKey) {
          const entries: typeof countryOccCacheRef.current.entries = [];
          for (const c of bk.profiledCountries) {
            if (shouldSkipCountryBaseOccupation(c.profile.id, occDay, ly.frontlines, isPostWarEurope)) {
              continue;
            }

            const phase = getCountryPhaseAtDay(c.profile, occDay);
            if (
              (c.profile.id === '012' || c.profile.id === '504' || c.profile.id === '788') &&
              occDay >= VICHY_START &&
              occDay <= VICHY_NAFRICA_END
            ) {
              entries.push({ path2D: c.path2D, styleKey: 'vichy', patternKey: 'vichy' });
              continue;
            }

            if (phase.occupier && phase.occupier !== 'allied_zones') {
              const pKey = phase.occupier === 'axis_minor' ? 'axis_minor' : phase.occupier;
              const styleKey: 'germany' | 'japan' | 'ussr' | 'western_allies' | 'italy' | 'vichy' | 'axis_ally' =
                phase.occupier === 'germany'
                  ? 'germany'
                  : phase.occupier === 'japan'
                  ? 'japan'
                  : phase.occupier === 'ussr'
                  ? 'ussr'
                  : phase.occupier === 'western_allies'
                  ? 'western_allies'
                  : phase.occupier === 'italy'
                  ? 'italy'
                  : phase.occupier === 'vichy'
                  ? 'vichy'
                  : 'axis_ally';
              entries.push({ path2D: c.path2D, styleKey, patternKey: pKey });
            } else if (phase.alignment === 'axis_cobelligerent') {
              entries.push({ path2D: c.path2D, styleKey: 'axis_ally', patternKey: null });
            }
          }
          countryOccCacheRef.current = { key: occKey, entries };
        }
      }

      // Keep world-space occupation hatch density crisp and zoom-invariant (only update when palette/k changes!)
      const nextPatternZoomKey = buildPatternZoomKey(activePalette, k);
      if (patternZoomKeyRef.current !== nextPatternZoomKey) {
        patternZoomKeyRef.current = nextPatternZoomKey;
        applyPatternZoomScale(patternsRef.current, k);
      }

      for (const shift of tileShifts) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.x + shift * k, t.y);
        ctx.scale(k, k);

        // Graticule hierarchy: standard 20° mesh + accented Equator & Prime Meridian + dashed 180° Date Line
        ctx.strokeStyle = themeSpec.graticule;
        ctx.lineWidth = (0.7 * themeSpec.strokeBoost) / k;
        ctx.stroke(bk.graticulePath);

        ctx.strokeStyle = themeSpec.graticuleMajor;
        ctx.lineWidth = (1.05 * themeSpec.strokeBoost) / k;
        ctx.stroke(bk.equatorPath);
        ctx.stroke(bk.primeMeridianPath);

        ctx.save();
        ctx.strokeStyle = themeSpec.graticuleDateLine;
        ctx.lineWidth = (1.15 * themeSpec.strokeBoost) / k;
        ctx.setLineDash([5 / k, 4 / k]);
        ctx.stroke(bk.dateLinePath);
        ctx.restore();

        // GPU-accelerated world-space political base blit
        ctx.drawImage(worldBaseCanvasRef.current, 0, 0, WORLD_W, WORLD_H);

        // 1. Live Crisp Country-Level Occupation & Coalition Shading (pre-resolved per day!)
        if (ly.political && ly.occupationShading) {
          if (intDay >= MUNICH_DAY && intDay < PRAGUE_DAY) {
            ctx.fillStyle = powerShading.germany.fill;
            ctx.fill(bk.sudetenPath);
            if (patternsRef.current.germany) {
              ctx.fillStyle = patternsRef.current.germany;
              ctx.fill(bk.sudetenPath);
            }
          }

          const occEntries = countryOccCacheRef.current.entries;
          for (let oi = 0; oi < occEntries.length; oi++) {
            const entry = occEntries[oi];
            ctx.fillStyle = powerShading[entry.styleKey].fill;
            ctx.fill(entry.path2D);
            if (entry.patternKey) {
              const pat = patternsRef.current[entry.patternKey];
              if (pat) {
                ctx.fillStyle = pat;
                ctx.fill(entry.path2D);
              }
            }
          }
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // LAYER B: CONTINUOUS SUB-DAY CATMULL-ROM SPLINE FRONTLINES (Day-cached splines + bbox culling!)
      // ------------------------------------------------------------------
      let frontCacheHit = false;
      if (ly.frontlines) {
        const dayKey = day.toFixed(2);
        if (sampledFrontsCacheRef.current.dayKey !== dayKey) {
          const land: typeof sampledFrontsCacheRef.current.land = [];
          const ocean: typeof sampledFrontsCacheRef.current.ocean = [];
          for (const item of bk.frontlineTracks) {
            if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
            const pts = sampleProjectedKeyframes(
              item.keyframes,
              Math.min(day, item.endDay),
              item.track.oceanPerimeter ? 0.4 : 0.38
            );
            if (pts.length < 3) continue;
            const entry = { item, pts, bbox: computePointsBBox(pts, 18) };
            if (item.track.oceanPerimeter) ocean.push(entry);
            else land.push(entry);
          }
          sampledFrontsCacheRef.current = { dayKey, land, ocean };
        }
        const sampledLandFronts = sampledFrontsCacheRef.current.land;
        const sampledOceanFronts = sampledFrontsCacheRef.current.ocean;

        const frontKey = `${activePalette}|${dayKey}|${t.x.toFixed(1)}|${t.y.toFixed(1)}|${k.toFixed(4)}|${targetW}|${targetH}|${ly.occupationShading ? 1 : 0}|${ly.political ? 1 : 0}`;
        if (frontCacheKeyRef.current === frontKey) {
          frontCacheHit = true;
        } else {
          frontCacheKeyRef.current = frontKey;
          frontHasContentRef.current = false;
          const fctx = frontCanvasRef.current?.getContext('2d') ?? null;
          if (fctx) {
            let clearedFront = false;
            let drewLandFront = false;
            const paintItalyBaseOnFront =
              ly.political && ly.occupationShading && Boolean(bk.italyPath) && intDay >= ITALY_ARM_DAY && intDay < ITALY_END_DAY;
            const paintHungaryBaseOnFront =
              ly.political &&
              ly.occupationShading &&
              Boolean(bk.hungaryPath) &&
              intDay >= HUNGARY_RED_ARMY_START &&
              intDay <= HUNGARY_GERMAN_END;
            const paintNorthKoreaBaseOnFront =
              ly.political &&
              ly.occupationShading &&
              Boolean(bk.northKoreaPath) &&
              intDay >= MANCHURIA_START &&
              intDay < KOREA_SPLIT_DAY;
            const paintYugoBaseOnFront =
              ly.political && ly.occupationShading && Boolean(bk.yugoslaviaClipPath) && intDay >= YUGO_PARTISAN_START && intDay <= VE_DAY;
            const padWorld = 24 / Math.max(0.45, k) + 16;
            const viewMinY = -t.y / k - padWorld;
            const viewMaxY = (sz.height - t.y) / k + padWorld;

            for (const shift of tileShifts) {
              const tileViewBox: WorldBBox = [
                -t.x / k - shift - padWorld,
                viewMinY,
                (sz.width - t.x) / k - shift + padWorld,
                viewMaxY,
              ];

              const tileHasItaly =
                paintItalyBaseOnFront && (!bk.italyBBox || bboxesIntersect(bk.italyBBox, tileViewBox));
              const tileHasHungary =
                paintHungaryBaseOnFront && (!bk.hungaryBBox || bboxesIntersect(bk.hungaryBBox, tileViewBox));
              const tileHasNorthKorea =
                paintNorthKoreaBaseOnFront &&
                (!bk.northKoreaBBox || bboxesIntersect(bk.northKoreaBBox, tileViewBox));
              const tileHasYugo =
                paintYugoBaseOnFront &&
                (!bk.yugoslaviaBBox || bboxesIntersect(bk.yugoslaviaBBox, tileViewBox));
              let tileHasTrack = false;
              if (!tileHasItaly && !tileHasHungary && !tileHasNorthKorea && !tileHasYugo) {
                for (let fi = 0; fi < sampledLandFronts.length; fi++) {
                  if (bboxesIntersect(sampledLandFronts[fi].bbox, tileViewBox)) {
                    tileHasTrack = true;
                    break;
                  }
                }
              }
              if (!tileHasItaly && !tileHasHungary && !tileHasNorthKorea && !tileHasYugo && !tileHasTrack) continue;

              if (!clearedFront) {
                fctx.setTransform(1, 0, 0, 1, 0, 0);
                fctx.clearRect(0, 0, targetW, targetH);
                clearedFront = true;
              }

              fctx.save();
              fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              fctx.translate(t.x + shift * k, t.y);
              fctx.scale(k, k);
              // Hardware clip per tile directly to 50m world landPath (only for non-empty tiles!)
              fctx.clip(bk.landPath);

              // Base opposing occupation drawn on frontCanvas BEFORE clearsOpposing tracks
              if (tileHasItaly && bk.italyPath) {
                drewLandFront = true;
                fctx.fillStyle = powerShading.germany.fill;
                fctx.fill(bk.italyPath);
                if (patternsRef.current.germany) {
                  fctx.fillStyle = patternsRef.current.germany;
                  fctx.fill(bk.italyPath);
                }
              }
              if (tileHasHungary && bk.hungaryPath) {
                drewLandFront = true;
                fctx.fillStyle = powerShading.germany.fill;
                fctx.fill(bk.hungaryPath);
                if (patternsRef.current.germany) {
                  fctx.fillStyle = patternsRef.current.germany;
                  fctx.fill(bk.hungaryPath);
                }
              }
              if (tileHasNorthKorea && bk.northKoreaPath) {
                drewLandFront = true;
                fctx.fillStyle = powerShading.japan.fill;
                fctx.fill(bk.northKoreaPath);
                if (patternsRef.current.japan) {
                  fctx.fillStyle = patternsRef.current.japan;
                  fctx.fill(bk.northKoreaPath);
                }
              }
              if (tileHasYugo && bk.yugoslaviaClipPath) {
                drewLandFront = true;
                fctx.fillStyle = powerShading.germany.fill;
                fctx.fill(bk.yugoslaviaClipPath);
                if (patternsRef.current.germany) {
                  fctx.fillStyle = patternsRef.current.germany;
                  fctx.fill(bk.yugoslaviaClipPath);
                }
              }

              for (let fi = 0; fi < sampledLandFronts.length; fi++) {
                const { item, pts, bbox } = sampledLandFronts[fi];
                if (!bboxesIntersect(bbox, tileViewBox)) continue;
                drewLandFront = true;

                const clipKey = resolveFrontlineClipKey(item.track.id);
                const trackClip =
                  clipKey === 'china'
                    ? bk.chinaPath
                    : clipKey === 'manchuriaSoviet'
                    ? bk.manchuriaSovietClipPath
                    : clipKey === 'seAsia'
                    ? bk.seAsiaClipPath
                    : clipKey === 'northAfrica'
                    ? bk.northAfricaClipPath
                    : clipKey === 'eastAfrica'
                    ? bk.eastAfricaClipPath
                    : clipKey === 'yugoslavia'
                    ? bk.yugoslaviaClipPath
                    : clipKey === 'norway'
                    ? bk.norwayClipPath
                    : null;

                fctx.save();
                if (trackClip) fctx.clip(trackClip);

                const splineTension = item.track.controller === 'vichy' ? 0.2 : 0.42;
                traceSmoothClosedSpline(fctx, pts, splineTension);

                if (item.track.clearsOpposing) {
                  fctx.save();
                  fctx.globalCompositeOperation = 'destination-out';
                  fctx.fillStyle = '#000';
                  fctx.fill();
                  fctx.restore();
                }

                const ctrl = item.track.controller;
                const style =
                  ctrl === 'germany'
                    ? powerShading.germany
                    : ctrl === 'japan'
                    ? powerShading.japan
                    : ctrl === 'western_allies'
                    ? powerShading.western_allies
                    : ctrl === 'ussr'
                    ? powerShading.ussr
                    : ctrl === 'italy'
                    ? powerShading.italy
                    : powerShading.vichy;

                fctx.fillStyle = style.fill;
                fctx.fill();

                if (ly.occupationShading && ctrl !== 'vichy') {
                  const pat = patternsRef.current[ctrl];
                  if (pat) {
                    fctx.fillStyle = pat;
                    fctx.fill();
                  }
                }

                fctx.save();
                fctx.lineJoin = 'round';
                if (ctrl !== 'vichy') {
                  fctx.strokeStyle = 'rgba(8, 12, 18, 0.72)';
                  fctx.lineWidth = 3.2 / k;
                  fctx.stroke();
                }
                fctx.strokeStyle = style.stroke;
                fctx.lineWidth = (ctrl === 'vichy' ? 1.5 : 2.0) / k;
                if (ctrl === 'vichy') fctx.setLineDash([4 / k, 3 / k]);
                fctx.stroke();
                fctx.restore();
                fctx.restore();
              }

              // Always keep neutral Switzerland clean inside the tile
              if (drewLandFront && bk.switzerlandPath) {
                fctx.save();
                fctx.globalCompositeOperation = 'destination-out';
                fctx.fillStyle = '#000';
                fctx.fill(bk.switzerlandPath);
                fctx.restore();
              }

              fctx.restore();
            }

            if (drewLandFront) {
              frontHasContentRef.current = true;
            }
          }
        }

        if (frontHasContentRef.current && frontCanvasRef.current) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(frontCanvasRef.current, 0, 0);
          ctx.restore();
        }

        // 3. Pacific Ocean Defensive Perimeter (Day-cached smooth organic spline + bbox culling!)
        if (sampledOceanFronts.length > 0) {
          const oceanPad = 24 / Math.max(0.45, k) + 16;
          const oceanMinY = -t.y / k - oceanPad;
          const oceanMaxY = (sz.height - t.y) / k + oceanPad;
          for (const shift of overlayTileShifts) {
            const tileViewBox: WorldBBox = [
              -t.x / k - shift - oceanPad,
              oceanMinY,
              (sz.width - t.x) / k - shift + oceanPad,
              oceanMaxY,
            ];
            for (let oi = 0; oi < sampledOceanFronts.length; oi++) {
              const { pts, bbox } = sampledOceanFronts[oi];
              if (!bboxesIntersect(bbox, tileViewBox)) continue;
              ctx.save();
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.translate(t.x + shift * k, t.y);
              ctx.scale(k, k);
              traceSmoothClosedSpline(ctx, pts, 0.46);
              ctx.fillStyle =
                activePalette === 'colorblind'
                  ? 'rgba(230, 159, 0, 0.15)'
                  : 'rgba(225, 92, 42, 0.14)';
              ctx.fill();
              ctx.strokeStyle = powerShading.japan.stroke;
              ctx.lineWidth = 2.2 / k;
              ctx.setLineDash([7 / k, 4 / k]);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // ------------------------------------------------------------------
      // LAYER C: CRISP VECTOR POST-WAR ZONES, BORDERS, RIVERS, IRON CURTAIN & 38TH PARALLEL
      // (Always razor-sharp vector strokes at ANY zoom level!)
      // ------------------------------------------------------------------
      const [viewCenterLon, viewCenterLat] = invertGlobal(
        (sz.width / 2 - t.x) / k,
        (sz.height / 2 - t.y) / k
      );
      const winterSeason = ly.seasons
        ? getNorthernWinterIntensity(day, viewCenterLon, viewCenterLat)
        : null;
      const winterSnowBand =
        winterSeason && winterSeason.intensity > 0.03
          ? (() => {
              const snowSouthLat = lerp(65, 45.5, winterSeason.intensity);
              const snowTopY = projectGlobal(0, 77)[1];
              const snowMidY = projectGlobal(0, snowSouthLat + 8)[1];
              const snowBotY = projectGlobal(0, snowSouthLat)[1];
              return {
                snowTopY,
                snowBotY,
                midStop: clamp((snowMidY - snowTopY) / Math.max(1, snowBotY - snowTopY), 0.1, 0.9),
                topAlpha: (winterSeason.intensity * 0.34).toFixed(3),
                midAlpha: (winterSeason.intensity * 0.18).toFixed(3),
              };
            })()
          : null;

      const layerCPad = 24 / Math.max(0.45, k) + 16;
      const layerCMinY = -t.y / k - layerCPad;
      const layerCMaxY = (sz.height - t.y) / k + layerCPad;
      const snowBandVisible =
        winterSnowBand !== null &&
        isVerticalBandVisible(winterSnowBand.snowTopY, winterSnowBand.snowBotY, layerCMinY, layerCMaxY);

      for (const shift of tileShifts) {
        const tileViewBox: WorldBBox = [
          -t.x / k - shift - layerCPad,
          layerCMinY,
          (sz.width - t.x) / k - shift + layerCPad,
          layerCMaxY,
        ];
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.x + shift * k, t.y);
        ctx.scale(k, k);

        if (isPostWarEurope && ly.political) {
          const zoneColors = getPostWarZoneColors(activePalette);
          const drawClippedZoneGroup = (
            clipPath: Path2D | null,
            groupBBox: WorldBBox | null,
            zones: typeof bk.postwarZones
          ) => {
            if (!clipPath || zones.length === 0) return;
            if (groupBBox && !bboxesIntersect(groupBBox, tileViewBox)) return;
            ctx.save();
            ctx.clip(clipPath);
            for (let zi = 0; zi < zones.length; zi++) {
              const pz = zones[zi];
              const isZoneSel = sel?.kind === 'postwar_zone' && sel.data.id === pz.zone.id;
              const style = zoneColors[pz.zone.power];
              const patKey = `${pz.zone.power}_zone`;
              ctx.fillStyle = style.fill;
              ctx.fill(pz.path2D);
              if (ly.occupationShading && patternsRef.current[patKey]) {
                ctx.fillStyle = patternsRef.current[patKey]!;
                ctx.fill(pz.path2D);
              }
              ctx.strokeStyle = isZoneSel ? '#ffe082' : style.stroke;
              ctx.lineWidth = (isZoneSel ? 2.8 : 1.4) / k;
              ctx.stroke(pz.path2D);
            }
            ctx.restore();
          };
          drawClippedZoneGroup(bk.germanyPath, bk.germanyBBox, bk.postwarGermanyZones);
          drawClippedZoneGroup(bk.austriaPath, bk.austriaBBox, bk.postwarAustriaZones);
        }

        if (ly.political) {
          const borderEra = resolveBorderEra(day);
          const activeBordersPath = bk.getBorderMesh(borderEra);
          ctx.strokeStyle = themeSpec.borderStroke;
          ctx.lineWidth = themeSpec.borderLineWidth / k;
          ctx.stroke(activeBordersPath);
        }

        const activeOverlayAccents = getOverlayAccentColors(activePalette);
        if (intDay >= IRON_CURTAIN_DAY && ly.frontlines && bboxesIntersect(bk.ironCurtainBBox, tileViewBox)) {
          ctx.save();
          ctx.strokeStyle = activeOverlayAccents.ironCurtainStroke;
          ctx.lineWidth = 2.8 / k;
          ctx.setLineDash([8 / k, 4 / k]);
          ctx.stroke(bk.ironCurtainPath);
          ctx.restore();
        }

        if (intDay >= KOREA_SPLIT_DAY && ly.frontlines && bboxesIntersect(bk.korea38BBox, tileViewBox)) {
          ctx.save();
          ctx.strokeStyle = activeOverlayAccents.korea38Stroke;
          ctx.lineWidth = 2.4 / k;
          ctx.setLineDash([5 / k, 3 / k]);
          ctx.stroke(bk.korea38Path);
          ctx.restore();
        }

        if (ly.geography) {
          ctx.strokeStyle = themeSpec.riverStroke;
          ctx.lineWidth = themeSpec.riverLineWidth / k;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let ri = 0; ri < bk.rivers.length; ri++) {
            const river = bk.rivers[ri];
            if (!bboxesIntersect(river.bbox, tileViewBox)) continue;
            ctx.stroke(river.path2D);
          }
        }

        // Dynamic Seasonal Northern Winter Snow & Frost Veil (only clipped when northern band intersects viewport!)
        if (winterSnowBand && snowBandVisible) {
          ctx.save();
          ctx.clip(bk.landPath);
          const frostGrad = ctx.createLinearGradient(
            0,
            winterSnowBand.snowTopY,
            0,
            winterSnowBand.snowBotY
          );
          frostGrad.addColorStop(0, `rgba(228, 242, 255, ${winterSnowBand.topAlpha})`);
          frostGrad.addColorStop(
            winterSnowBand.midStop,
            `rgba(216, 236, 255, ${winterSnowBand.midAlpha})`
          );
          frostGrad.addColorStop(1, 'rgba(216, 236, 255, 0)');
          ctx.fillStyle = frostGrad;
          ctx.fillRect(
            0,
            winterSnowBand.snowTopY,
            WORLD_W,
            winterSnowBand.snowBotY - winterSnowBand.snowTopY
          );
          ctx.restore();
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // LAYER E+: ANIMATED MILITARY OVERLAYS (Rendered across visible wrapped tiles!)
      // ------------------------------------------------------------------
      const hits: HitTarget[] = [];
      const toScreenShift = (pt: [number, number], shift: number): [number, number] => [
        (pt[0] + shift) * k + t.x,
        pt[1] * k + t.y,
      ];
      const onScreen = (sx: number, sy: number, pad = 60) =>
        sx >= -pad && sx <= sz.width + pad && sy >= -pad && sy <= sz.height + pad;

      // World-Space Vector Animations per visible tile shift (includes minTile-1 for >180° unwrapped Pacific!)
      if (
        drawWorldMilitaryOverlays({
          ctx,
          baked: bk,
          layers: ly,
          selected: sel,
          hoverCountryId: hoverCountryIdRef.current,
          day,
          animSec,
          dpr,
          tx: t.x,
          ty: t.y,
          k,
          viewportWidth: sz.width,
          viewportHeight: sz.height,
          overlayTileShifts,
          isPostWarEurope,
          showAxisPeak: stateRef.current.showAxisPeak,
          ghostBenchmark: stateRef.current.ghostBenchmark,
          palette: activePalette,
          mapTheme: activeTheme,
          factionSpotlight: stateRef.current.factionSpotlight,
          blackPitPattern: patternsRef.current.blackPit || null,
          toScreenShift,
          onScreen,
          hits,
        })
      ) {
        frameHasAnimations = true;
      }

      // ------------------------------------------------------------------
      // SCREEN-SPACE LABELS, GLOBAL UNITS & BATTLE EMBLEMS (Priority Zero-Overlap Solver!)
      // ------------------------------------------------------------------
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Priority 1: Precompute visible active Battle anchors & reserved battle/pin pill boxes
      // so lower-priority City/Zone/Fort labels never suppress turning-point battle callouts or classroom pins!
      const activeBattleAnchors: { x: number; y: number; r: number; id: string }[] = [];
      const priorityBattleSpecs: PriorityBattlePillSpec[] = [];
      if (ly.battles) {
        const battlePillPx = Number((9.5 * themeSpec.labelFontScale).toFixed(1));
        ctx.font = `700 ${battlePillPx}px "Inter", sans-serif`;
        const activeSpotlight = stateRef.current.factionSpotlight;
        for (const item of bk.battles) {
          const active = day >= item.startDay - 4 && day <= item.endDay + 12;
          if (!active) continue;
          const isBattleSel = sel?.kind === 'battle' && sel.data.id === item.battle.id;
          const spotAlpha = getBattleSpotlightAlpha(item.battle, activeSpotlight, isBattleSel, day);
          const shouldReservePill = isBattleSel || (ly.labels && item.battle.importance >= 2 && spotAlpha >= 0.5);
          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 30)) continue;
            if (isBattleSel || spotAlpha >= 0.5) {
              activeBattleAnchors.push({ x: sp[0], y: sp[1], r: item.battle.importance === 3 ? 34 : 28, id: item.battle.id });
            }
            if (shouldReservePill) {
              priorityBattleSpecs.push({
                x: sp[0],
                y: sp[1],
                importance: item.battle.importance,
                textWidth: measureCached(ctx, item.battle.shortName),
                selected: isBattleSel,
              });
            }
          }
        }
      }

      const priorityPinSpecs: PriorityPinLabelSpec[] = [];
      if (stateRef.current.annotations.length > 0) {
        const pinPx = Number((10.5 * themeSpec.labelFontScale).toFixed(1));
        ctx.font = `600 ${pinPx}px "IBM Plex Mono", monospace`;
        const pinWorldPts = getCachedAnnotationWorldPts(stateRef.current.annotations);
        for (let pi = 0; pi < stateRef.current.annotations.length; pi++) {
          const pin = stateRef.current.annotations[pi];
          const wpt = pinWorldPts[pi];
          const tw = measureCached(ctx, pin.label);
          const cullMargin = computePinCullMargin(tw);
          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(wpt, shift);
            if (!onScreen(sp[0], sp[1], cullMargin)) continue;
            priorityPinSpecs.push({ x: sp[0], y: sp[1], textWidth: tw });
          }
        }
      }

      // Unified Frame-Level Screen-Space Label Deconfliction Registry
      // Shared across cities, zones, regional labels, Black Pit, UK sites, landmarks, battles, ruler & annotations
      const placedLabels: ScreenLabelBox[] = [];
      const reservedPriority = buildPriorityReservedLabelBoxes(
        priorityBattleSpecs,
        priorityPinSpecs,
        themeSpec.labelFontScale
      );
      if (reservedPriority.boxes.length > 0) {
        placedLabels.push(...reservedPriority.boxes);
      }

      if (ly.labels) {
        // Oceans (iterate overlayTileShifts so unwrapped Pacific labels such as South Pacific >180° always appear)
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const shift of overlayTileShifts) {
          for (const item of bk.oceans) {
            if (item.ocean.minZoom && k < item.ocean.minZoom) continue;
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 80)) continue;
            ctx.font = `600 ${Math.round(item.ocean.size)}px "Cinzel", Georgia, serif`;
            ctx.fillStyle = themeSpec.oceanLabel;
            ctx.fillText(item.ocean.name, sp[0], sp[1]);
          }
        }

        // Cities & Four-Power Pies (Tier-1 -> Tier-2) registered into shared frame-level placedLabels
        const zonePieColors = getPostWarZoneColors(activePalette);
        const pieQuadrants = [
          zonePieColors.usa.stroke,
          zonePieColors.uk.stroke,
          zonePieColors.france.stroke,
          zonePieColors.ussr.stroke,
        ];
        for (const tierPass of [1, 2] as const) {
          if (tierPass === 2 && k < 1.9) continue;
          for (const shift of tileShifts) {
            for (const item of bk.cities) {
              if (item.city.tier !== tierPass) continue;
              if (k < 0.92 && !GLOBAL_HUBS.has(item.city.name)) continue;
              const sp = toScreenShift(item.pt, shift);
              if (!onScreen(sp[0], sp[1], 20)) continue;

              const isFourPowerPie =
                isPostWarEurope && (item.city.name === 'Berlin' || item.city.name === 'Vienna');
              if (isFourPowerPie) {
                ctx.beginPath();
                ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
                ctx.fillStyle = '#0c1118';
                ctx.fill();
                pieQuadrants.forEach((qc, qi) => {
                  ctx.beginPath();
                  ctx.moveTo(sp[0], sp[1]);
                  ctx.arc(sp[0], sp[1], 5, (qi * Math.PI) / 2, ((qi + 1) * Math.PI) / 2);
                  ctx.closePath();
                  ctx.fillStyle = qc;
                  ctx.fill();
                });
                ctx.strokeStyle = '#f5d285';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(sp[0], sp[1], 5.5, 0, Math.PI * 2);
                ctx.stroke();
              } else {
                ctx.beginPath();
                ctx.arc(sp[0], sp[1], item.city.tier === 1 ? 2.6 : 2.0, 0, Math.PI * 2);
                ctx.fillStyle = '#f5ecd9';
                ctx.fill();
                ctx.strokeStyle = '#0a1017';
                ctx.lineWidth = 1;
                ctx.stroke();
              }

              // Flip city text cleanly below dot when a battle starburst sits right on top of it
              let nearBattle = false;
              for (const ba of activeBattleAnchors) {
                if (Math.abs(sp[0] - ba.x) < 34 && Math.abs(sp[1] - ba.y) < 26) {
                  nearBattle = true;
                  break;
                }
              }

              const cityTier1Px = Number((10 * themeSpec.labelFontScale).toFixed(1));
              const cityTier2Px = Number((9 * themeSpec.labelFontScale).toFixed(1));
              ctx.font =
                item.city.tier === 1
                  ? `600 ${cityTier1Px}px "Inter", sans-serif`
                  : `500 ${cityTier2Px}px "Inter", sans-serif`;
              const tw = measureCached(ctx, item.city.name);
              const lh = Math.round((item.city.tier === 1 ? 11 : 10) * themeSpec.labelFontScale);
              const lx = nearBattle ? sp[0] : sp[0] + (isFourPowerPie ? 9 : 5);
              const lyPos = nearBattle ? sp[1] + (isFourPowerPie ? 15 : 13) : sp[1];
              const labelBox: ScreenLabelBox = {
                x: nearBattle ? lx - tw * 0.5 : lx,
                y: lyPos - lh * 0.5,
                w: tw,
                h: lh,
              };
              const placed = tryPlaceScreenLabelBox(labelBox, placedLabels, 2);
              if (!placed && !isFourPowerPie) {
                continue;
              }
              if (!placed && isFourPowerPie) {
                placedLabels.push(labelBox);
              }
              ctx.textAlign = nearBattle ? 'center' : 'left';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = themeSpec.cityHalo;
              ctx.fillText(item.city.name, lx + 1, lyPos + 1);
              ctx.fillStyle = item.city.tier === 1 ? themeSpec.cityPrimary : themeSpec.citySecondary;
              ctx.fillText(item.city.name, lx, lyPos);
            }
          }
        }

        // Terrain (placed after Cities & priority Battle/Pin reservations via placeTerrainZoneLabelBox
        // so ARDENNES shifts cleanly clear of Bastogne while keeping crisp dark theme halos over hatching)
        if (ly.geography && k >= 1.5) {
          const terrainPx = Number((9.5 * themeSpec.labelFontScale).toFixed(1));
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `italic 600 ${terrainPx}px "Inter", sans-serif`;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = themeSpec.cityHalo;
          ctx.lineWidth = Number((3.2 * themeSpec.labelFontScale).toFixed(2));
          ctx.fillStyle =
            activeTheme === 'projector'
              ? 'rgba(245, 250, 255, 0.88)'
              : activeTheme === 'parchment'
              ? 'rgba(250, 238, 206, 0.84)'
              : 'rgba(232, 220, 192, 0.72)';
          for (const shift of tileShifts) {
            for (const item of bk.terrains) {
              if (item.tz.name === 'ARDENNES' && k < 3.0) continue;
              const sp = toScreenShift(item.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              const tw = measureCached(ctx, item.tz.name);
              const placedPt = placeTerrainZoneLabelBox(sp[0], sp[1], tw, terrainPx, placedLabels, 3);
              if (!placedPt) continue;
              ctx.strokeText(item.tz.name, placedPt.x, placedPt.y);
              ctx.fillText(item.tz.name, placedPt.x, placedPt.y);
            }
          }
          ctx.restore();
        }

        for (const shift of tileShifts) {
          // Post-War Zone Labels (Germany at k >= 2.2, Austria at k >= 3.2; gated on ly.political & deconflicted)
          if (isPostWarEurope && ly.political && k >= 2.2) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const shortNames: Record<string, string> = {
              'zone-british-germany': 'BRITISH ZONE',
              'zone-us-germany': 'U.S. ZONE',
              'zone-french-germany': 'FRENCH',
              'zone-soviet-germany': 'SOVIET ZONE',
              'zone-soviet-austria': 'SOVIET (AT)',
              'zone-us-austria': 'U.S. (AT)',
              'zone-british-austria': 'BRITISH (AT)',
              'zone-french-austria': 'FRENCH (AT)',
            };
            for (const pz of bk.postwarZones) {
              if (pz.isAustria && k < 3.2) continue;
              const txt = shortNames[pz.zone.id];
              if (!txt) continue;
              const sp = toScreenShift(pz.labelPt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              const zonePx = Number(((pz.isAustria ? 8 : 9.5) * themeSpec.labelFontScale).toFixed(1));
              ctx.font = `700 ${zonePx}px "IBM Plex Mono", monospace`;
              const tw = measureCached(ctx, txt);
              const lh = Math.round((pz.isAustria ? 9 : 11) * themeSpec.labelFontScale);
              const zoneBox: ScreenLabelBox = { x: sp[0] - tw * 0.5, y: sp[1] - lh * 0.5, w: tw, h: lh };
              if (!tryPlaceScreenLabelBox(zoneBox, placedLabels, 2)) continue;
              ctx.fillStyle = themeSpec.cityHalo;
              ctx.fillText(txt, sp[0] + 1, sp[1] + 1);
              ctx.fillStyle = themeSpec.cityPrimary;
              ctx.fillText(txt, sp[0], sp[1]);
            }
          }

          // Korea 38th Parallel Label (Aug 1945+, gated on ly.frontlines & deconflicted)
          const labelOverlayAccents = getOverlayAccentColors(activePalette);
          if (intDay >= KOREA_SPLIT_DAY && ly.frontlines && k >= 1.5) {
            const kp = toScreenShift(bk.korea38LabelPt, shift);
            if (onScreen(kp[0], kp[1])) {
              const k38Px = Number((8.5 * themeSpec.labelFontScale).toFixed(1));
              ctx.font = `700 ${k38Px}px "IBM Plex Mono", monospace`;
              const tw = measureCached(ctx, '38TH PARALLEL');
              const k38H = Math.round(10 * themeSpec.labelFontScale);
              if (tryPlaceScreenLabelBox({ x: kp[0] + 4, y: kp[1] - k38H * 0.5, w: tw, h: k38H }, placedLabels, 2)) {
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = themeSpec.cityHalo;
                ctx.fillText('38TH PARALLEL', kp[0] + 5, kp[1] + 1);
                ctx.fillStyle = labelOverlayAccents.korea38Label;
                ctx.fillText('38TH PARALLEL', kp[0] + 4, kp[1]);
              }
            }
          }

          // Vichy France Label (gated on ly.political & deconflicted)
          if (ly.political && isDayInInclusiveRange(day, VICHY_START, VICHY_END) && k >= 1.8) {
            const vp = toScreenShift(bk.vichyLabelPt, shift);
            if (onScreen(vp[0], vp[1])) {
              const vichyPx = Number((9.5 * themeSpec.labelFontScale).toFixed(1));
              ctx.font = `700 ${vichyPx}px "Cinzel", serif`;
              const tw = measureCached(ctx, 'VICHY FRANCE');
              const vichyH = Math.round(11 * themeSpec.labelFontScale);
              if (tryPlaceScreenLabelBox({ x: vp[0] - tw * 0.5, y: vp[1] - vichyH * 0.5, w: tw, h: vichyH }, placedLabels, 2)) {
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = themeSpec.cityHalo;
                ctx.fillText('VICHY FRANCE', vp[0] + 1, vp[1] + 1);
                ctx.fillStyle = '#edd2f0';
                ctx.fillText('VICHY FRANCE', vp[0], vp[1]);
              }
            }
          }

          // Mid-Atlantic Black Pit Label (deconflicted via shared placedLabels)
          if (ly.navalWar && isDayInInclusiveRange(day, BLACK_PIT_START, BLACK_PIT_END)) {
            const bp = toScreenShift(bk.blackPitLabelPt, shift);
            if (onScreen(bp[0], bp[1])) {
              const titleTxt = 'MID-ATLANTIC "BLACK PIT"';
              const subTxt = 'U-Boat Air Gap (Closed May 1943)';
              const bpTitlePx = Number((9.5 * themeSpec.labelFontScale).toFixed(1));
              const bpSubPx = Number((8 * themeSpec.labelFontScale).toFixed(1));
              ctx.font = `700 ${bpTitlePx}px "IBM Plex Mono", monospace`;
              const titleW = measureCached(ctx, titleTxt);
              ctx.font = `500 ${bpSubPx}px "Inter", sans-serif`;
              const subW = measureCached(ctx, subTxt);
              const bw = Math.max(titleW, subW);
              const bpBox: ScreenLabelBox = {
                x: bp[0] - bw * 0.5,
                y: bp[1] - 10,
                w: bw,
                h: Math.round(22 * themeSpec.labelFontScale),
              };
              if (tryPlaceScreenLabelBox(bpBox, placedLabels, 2)) {
                ctx.textAlign = 'center';
                ctx.font = `700 ${bpTitlePx}px "IBM Plex Mono", monospace`;
                ctx.fillStyle = labelOverlayAccents.blackPitLabel;
                ctx.fillText(titleTxt, bp[0], bp[1] - 4);
                ctx.font = `500 ${bpSubPx}px "Inter", sans-serif`;
                ctx.fillStyle = labelOverlayAccents.blackPitSubLabel;
                ctx.fillText(subTxt, bp[0], bp[1] + 7);
              }
            }
          }

          // D-Day 5 Beaches Labels (fanned across 2 rows with angled leader ticks so all 5 stay legible)
          if (isDayInInclusiveRange(day, DDAY_START, DDAY_END) && k >= 4.2) {
            const beachPx = Number((8.5 * themeSpec.labelFontScale).toFixed(1));
            const beachPillH = Math.round(12 * themeSpec.labelFontScale);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `700 ${beachPx}px "IBM Plex Mono", monospace`;
            const visibleBeaches: { name: string; x: number; y: number; width: number }[] = [];
            for (let bIdx = 0; bIdx < bk.beaches.length; bIdx++) {
              const b = bk.beaches[bIdx];
              const sp = toScreenShift(b.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              const pillW = Math.max(38, measureCached(ctx, b.beach.name) + 10);
              visibleBeaches.push({ name: b.beach.name, x: sp[0], y: sp[1], width: pillW });
            }
            if (visibleBeaches.length > 0) {
              const callouts = computeBeachCalloutPositions(visibleBeaches, 4, placedLabels, beachPillH);
              for (let i = 0; i < visibleBeaches.length; i++) {
                const b = visibleBeaches[i];
                const c = callouts[i];
                const isAbove = c.labelY < b.y;
                ctx.strokeStyle = 'rgba(110, 200, 255, 0.72)';
                ctx.lineWidth = 1 * themeSpec.strokeBoost;
                ctx.beginPath();
                ctx.moveTo(b.x, isAbove ? b.y - 3.5 : b.y + 3.5);
                ctx.lineTo(c.labelX, isAbove ? c.labelY + beachPillH * 0.5 : c.labelY - beachPillH * 0.5);
                ctx.stroke();

                ctx.fillStyle = '#6ec8ff';
                ctx.beginPath();
                ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = themeSpec.pillBg;
                ctx.beginPath();
                ctx.roundRect(c.labelX - c.width / 2, c.labelY - beachPillH * 0.5, c.width, beachPillH, 3);
                ctx.fill();
                ctx.strokeStyle = 'rgba(110, 200, 255, 0.55)';
                ctx.lineWidth = 0.75 * themeSpec.strokeBoost;
                ctx.stroke();
                ctx.fillStyle = '#9be0ff';
                ctx.fillText(b.name, c.labelX, c.labelY);
                placedLabels.push({
                  x: c.labelX - c.width / 2,
                  y: c.labelY - beachPillH * 0.5,
                  w: c.width,
                  h: beachPillH,
                });
              }
            }
          }

          // UK Build-Up Staging Pill Badges (deconflicted via shared placedLabels)
          if (ly.ukBuildup && k >= 3.8) {
            const ukPx = Number((8 * themeSpec.labelFontScale).toFixed(1));
            const ukPillH = Math.round(12 * themeSpec.labelFontScale);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `600 ${ukPx}px "IBM Plex Mono", monospace`;
            for (const item of bk.ukSites) {
              if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
              const sp = toScreenShift(item.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              const yOff = item.site.id === 'uk-solent-mulberry' ? -20 : 20;
              const tw = measureCached(ctx, item.site.label) + 8;
              const ukBox: ScreenLabelBox = { x: sp[0] - tw / 2, y: sp[1] + yOff - ukPillH * 0.5, w: tw, h: ukPillH };
              if (!tryPlaceScreenLabelBox(ukBox, placedLabels, 2)) continue;
              ctx.fillStyle = themeSpec.pillBg;
              ctx.beginPath();
              ctx.roundRect(sp[0] - tw / 2, sp[1] + yOff - ukPillH * 0.5, tw, ukPillH, 3);
              ctx.fill();
              ctx.strokeStyle = item.site.kind === 'deception' ? themeSpec.pillBorder : 'rgba(130, 208, 255, 0.50)';
              ctx.lineWidth = 0.8 * themeSpec.strokeBoost;
              ctx.stroke();
              ctx.fillStyle = item.site.kind === 'deception' ? themeSpec.pillText : '#b2e2ff';
              ctx.fillText(item.site.label, sp[0], sp[1] + yOff);
            }
          }
        }
        // Multi-Scale Tactical Zoom-In Battleground Landmarks (shared placedLabels across wrapped tiles!)
        const lmPx = Number((8.5 * themeSpec.labelFontScale).toFixed(1));
        const lmPillH = Math.round(13 * themeSpec.labelFontScale);
        for (const shift of overlayTileShifts) {
          for (const item of bk.tacticalLandmarks) {
            if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
            const isLmSelected = sel?.kind === 'landmark' && sel.data.id === item.lm.id;
            if (!shouldRenderTacticalLandmark(k, item.lm.minZoom, isLmSelected)) continue;
            const alpha = isLmSelected ? 1 : clamp((k - item.lm.minZoom) / 0.8 + 0.35, 0.35, 1);
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 30)) continue;

            ctx.font = `700 ${lmPx}px "IBM Plex Mono", monospace`;
            const tw = measureCached(ctx, item.lm.name) + 8;
            const pillBox: ScreenLabelBox = { x: sp[0] + 7, y: sp[1] - lmPillH * 0.5, w: tw, h: lmPillH };
            const placed = tryPlaceScreenLabelBox(pillBox, placedLabels, 2);
            const showPill = isLmSelected || placed;
            if (isLmSelected && !placed) {
              placedLabels.push(pillBox);
            }

            ctx.save();
            ctx.globalAlpha = isLmSelected ? 1 : alpha;
            ctx.translate(sp[0], sp[1]);
            if (isLmSelected) {
              ctx.beginPath();
              ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
              ctx.strokeStyle = '#ffe082';
              ctx.lineWidth = 1.8 * themeSpec.strokeBoost;
              ctx.stroke();
            }
            // Crisp tactical gold-cyan diamond
            ctx.fillStyle = isLmSelected ? '#ffffff' : item.lm.kind === 'bridge' || item.lm.kind === 'crossing' ? '#7ee4ff' : '#ffd875';
            ctx.strokeStyle = '#09101a';
            ctx.lineWidth = 1.2 * themeSpec.strokeBoost;
            ctx.beginPath();
            ctx.moveTo(0, -4.5);
            ctx.lineTo(4.5, 0);
            ctx.lineTo(0, 4.5);
            ctx.lineTo(-4.5, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            if (showPill) {
              ctx.fillStyle = themeSpec.pillBg;
              ctx.beginPath();
              ctx.roundRect(7, -lmPillH * 0.5, tw, lmPillH, 3);
              ctx.fill();
              ctx.strokeStyle = isLmSelected ? '#ffe082' : themeSpec.pillBorder;
              ctx.lineWidth = (isLmSelected ? 1.2 : 0.75) * themeSpec.strokeBoost;
              ctx.stroke();
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = themeSpec.pillText;
              ctx.fillText(item.lm.name, 11, -0.2);
            }
            ctx.restore();

            hits.push({
              kind: 'landmark',
              x: sp[0],
              y: sp[1],
              r: 13,
              label: item.lm.name,
              sub: item.lm.subtitle,
              entity: { kind: 'landmark', data: item.lm },
            });
          }
        }
      }

      // Interactive Complete Multi-Year Unit Journey Trail ("Follow This Unit"!)
      if (sel?.kind === 'unit') {
        if (!selectedUnitProjRef.current || selectedUnitProjRef.current.id !== sel.data.id) {
          const wps = getUnitParsedWaypoints(sel.data.id);
          selectedUnitProjRef.current = {
            id: sel.data.id,
            pts: wps.map((w) => ({ day: w.day, worldPt: projectGlobal(w.lon, w.lat) })),
          };
        }
        drawSelectedUnitOdyssey({
          ctx,
          unit: sel.data,
          cachedWps: selectedUnitProjRef.current.pts,
          day,
          palette: activePalette,
          mapTheme: activeTheme,
          placedLabels,
          overlayTileShifts,
          toScreenShift,
          onScreen,
          measureCached,
        });
      }

      // Ghost Comparison pill is rendered interactively in React UI (App.tsx) so users can switch dates!

      // Dynamic Northern Winter Season Atmospheric Indicator Pill (top center below TopBar!)
      if (winterSeason?.label) {
        const winter = winterSeason;
        const wStyle = resolveWinterPillStyle(activeTheme);
        ctx.save();
        ctx.font = `600 ${wStyle.fontPx}px "IBM Plex Mono", monospace`;
        const pillTxt = `❄ ${winter.label}`;
        const tw = measureCached(ctx, pillTxt) + Math.round(18 * themeSpec.labelFontScale);
        const px = sz.width / 2 - tw / 2;
        const py = stateRef.current.winterPillTopPx;
        ctx.fillStyle = wStyle.bg;
        ctx.beginPath();
        ctx.roundRect(px, py, tw, wStyle.pillH, wStyle.pillH / 2);
        ctx.fill();
        ctx.strokeStyle = wStyle.border;
        ctx.lineWidth = wStyle.strokeWidth;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = wStyle.text;
        ctx.fillText(pillTxt, sz.width / 2, py + wStyle.pillH / 2);
        ctx.restore();
      }
      // ------------------------------------------------------------------
      if (ly.frontlines && intDay >= PACIFIC_NODES_START) {
        if (
          drawPacificIslandNodes({
            ctx,
            baked: bk,
            selected: sel,
            day,
            animSec,
            k,
            palette: activePalette,
            mapTheme: activeTheme,
            factionSpotlight: stateRef.current.factionSpotlight,
            labelsEnabled: ly.labels,
            overlayTileShifts,
            toScreenShift,
            onScreen,
            measureCached,
            hits,
            placedLabels,
          })
        ) {
          frameHasAnimations = true;
        }
      }

      if (ly.fortifications && ly.labels) {
        drawFortificationLabels({
          ctx,
          baked: bk,
          selected: sel,
          day,
          k,
          mapTheme: activeTheme,
          overlayTileShifts,
          toScreenShift,
          onScreen,
          measureCached,
          placedLabels,
        });
      }

      // ------------------------------------------------------------------
      // GLOBAL MILITARY UNITS (GROUND, PANZER, AIRBORNE, CARRIERS, FLEETS, CONVOYS, SUBS)
      // ------------------------------------------------------------------
      let allSpringsSettled = true;
      if (ly.units) {
        const uCacheKey = buildUnitSampleCacheKey(day, ly);
        let activeUnits: {
          su: SampledUnitState;
          worldPt: [number, number];
          worldTrail: [number, number][];
          worldDropOrigin: [number, number] | null;
        }[];
        if (unitSampleCacheRef.current.key === uCacheKey) {
          activeUnits = unitSampleCacheRef.current.units;
        } else {
          activeUnits = [];
          for (const u of MILITARY_UNITS) {
            if (
              (u.branch === 'uboat' || u.branch === 'submarine' || u.branch === 'naval_fleet' || u.branch === 'carrier' || u.branch === 'battleship' || u.branch === 'convoy' || u.branch === 'troopship') &&
              !ly.navalWar
            ) {
              continue;
            }
            if ((u.branch === 'bomber' || u.branch === 'fighter') && !ly.airWar && !ly.ukBuildup) {
              continue;
            }
            const sampled = sampleUnitAtDay(u, day);
            if (sampled) {
              const worldPt = projectGlobal(sampled.lon, sampled.lat);
              const worldTrail =
                sampled.isMoving && sampled.trail.length >= 2
                  ? sampled.trail.map(([lo, la]) => projectGlobal(lo, la))
                  : [];
              const worldDropOrigin = sampled.dropOrigin
                ? projectGlobal(sampled.dropOrigin[0], sampled.dropOrigin[1])
                : null;
              activeUnits.push({ su: sampled, worldPt, worldTrail, worldDropOrigin });
            }
          }
          unitSampleCacheRef.current = { key: uCacheKey, units: activeUnits };
        }

        // Map each unit to its visible wrapped screen coordinate closest to viewport center
        const positioned: {
          su: SampledUnitState;
          worldTrail: [number, number][];
          worldDropOrigin: [number, number] | null;
          x: number;
          y: number;
          ox: number;
          oy: number;
          shift: number;
        }[] = [];
        for (let ui = 0; ui < activeUnits.length; ui++) {
          const { su, worldPt, worldTrail, worldDropOrigin } = activeUnits[ui];
          const sy = worldPt[1] * k + t.y;
          if (sy < -45 || sy > sz.height + 45) continue;
          const best = pickClosestVisibleShift(worldPt[0], overlayTileShifts, t.x, k, sz.width, 45);
          if (best) {
            positioned.push({
              su,
              worldTrail,
              worldDropOrigin,
              x: best.sx,
              y: sy,
              ox: best.sx,
              oy: sy,
              shift: best.shift,
            });
          }
        }

        // Unified Priority Collision Solver: pairwise separation first, Priority-1 battle clearance second!
        const minDist = k < 1.2 ? 32 : k < 2.5 ? 38 : 44;
        solveUnitCollisions(positioned, activeBattleAnchors, minDist, 6);

        // Exponential spring damping so displaced counters glide smoothly with zero jitter!
        const springs = springOffsetsRef.current;
        const activeUnitIds = activeUnitIdsRef.current;
        activeUnitIds.clear();
        for (let pi = 0; pi < positioned.length; pi++) {
          activeUnitIds.add(positioned[pi].su.unit.id);
        }
        pruneSpringOffsets(springs, activeUnitIds, day - lastSpringDayRef.current);
        lastSpringDayRef.current = day;

        const unitSpringAlpha = computeSpringAlpha(frameDtMs, 0.24, isReducedMotion);
        for (const item of positioned) {
          const targetDx = item.x - item.ox;
          const targetDy = item.y - item.oy;
          const prev = springs.get(item.su.unit.id);
          if (prev) {
            const ddx = targetDx - prev.dx;
            const ddy = targetDy - prev.dy;
            if (!isReducedMotion && (Math.abs(ddx) > 0.25 || Math.abs(ddy) > 0.25)) allSpringsSettled = false;
            const dx = prev.dx + ddx * unitSpringAlpha;
            const dy = prev.dy + ddy * unitSpringAlpha;
            prev.dx = dx;
            prev.dy = dy;
            item.x = item.ox + dx;
            item.y = item.oy + dy;
          } else {
            springs.set(item.su.unit.id, { dx: targetDx, dy: targetDy });
          }
        }

        const activeSpotlight = stateRef.current.factionSpotlight;
        const activeFactionColors = getFactionColors(activePalette);
        // Subtle tapered tactical motion wakes behind moving units + leader lines for displaced counters
        for (const item of positioned) {
          const { su, shift } = item;
          const spotAlpha = getSpotlightAlpha(su.unit.faction, activeSpotlight, {
            theater: su.unit.theater,
            lon: su.lon,
            day,
          });
          if (su.isMoving && item.worldTrail.length >= 2) {
            const worldTrail = item.worldTrail;
            const fCol = activeFactionColors[su.unit.faction] || activeFactionColors.allies;
            ctx.save();
            ctx.lineCap = 'round';
            let prevWorld = worldTrail[0];
            let p0 = toScreenShift(prevWorld, shift);
            for (let ti = 0; ti < worldTrail.length - 1; ti++) {
              const nextWorld = worldTrail[ti + 1];
              const p1 = toScreenShift(nextWorld, shift);
              if (!isWorldWrapSeam(prevWorld[0], nextWorld[0])) {
                const frac = (ti + 1) / (worldTrail.length - 1);
                ctx.beginPath();
                ctx.moveTo(p0[0], p0[1]);
                ctx.lineTo(p1[0], p1[1]);
                ctx.strokeStyle = fCol.border;
                ctx.globalAlpha = frac * 0.42 * su.opacity * spotAlpha;
                ctx.lineWidth = 1.0 + frac * 1.8;
                ctx.stroke();
              }
              prevWorld = nextWorld;
              p0 = p1;
            }
            ctx.restore();
          }

          if (Math.hypot(item.x - item.ox, item.y - item.oy) > 14) {
            ctx.save();
            ctx.globalAlpha = su.opacity * spotAlpha;
            ctx.beginPath();
            ctx.moveTo(item.ox, item.oy);
            ctx.lineTo(item.x, item.y);
            ctx.strokeStyle = 'rgba(235, 224, 195, 0.45)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(item.ox, item.oy, 2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(245, 218, 145, 0.75)';
            ctx.fill();
            ctx.restore();
          }
        }

        // Bring currently selected military unit badge to the end of draw order so it sits on top
        const selectedUnitId = sel?.kind === 'unit' ? sel.data.id : null;
        if (selectedUnitId) {
          const selIdx = positioned.findIndex((p) => p.su.unit.id === selectedUnitId);
          if (selIdx >= 0 && selIdx < positioned.length - 1) {
            const [selItem] = positioned.splice(selIdx, 1);
            positioned.push(selItem);
          }
        }

        for (const item of positioned) {
          const { su, x, y, shift } = item;
          const isSelected = selectedUnitId === su.unit.id;
          const isDeception = su.status === 'deception';
          const spotAlpha = isSelected
            ? 1
            : getSpotlightAlpha(su.unit.faction, activeSpotlight, {
                theater: su.unit.theater,
                lon: su.lon,
                day,
              });

          ctx.save();
          ctx.globalAlpha = su.opacity * spotAlpha;

          if (su.status === 'airborne_drop' && item.worldDropOrigin) {
            frameHasAnimations = true;
            const orig = toScreenShift(item.worldDropOrigin, shift);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(orig[0], orig[1]);
            ctx.quadraticCurveTo((orig[0] + x) / 2, Math.min(orig[1], y) - 36, x, y);
            ctx.strokeStyle = '#ffe58f';
            ctx.lineWidth = 1.8;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -animSec * 30;
            ctx.stroke();
            ctx.restore();

            const chuteBob = Math.sin(animSec * 4.5) * 3.5;
            const cy = y - 29 + chuteBob;
            ctx.beginPath();
            ctx.arc(x, cy, 8, Math.PI, 0);
            ctx.closePath();
            ctx.fillStyle = '#fff9e6';
            ctx.fill();
            ctx.strokeStyle = '#d4a857';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - 7, cy); ctx.lineTo(x, cy + 11);
            ctx.moveTo(x, cy); ctx.lineTo(x, cy + 11);
            ctx.moveTo(x + 7, cy); ctx.lineTo(x, cy + 11);
            ctx.strokeStyle = 'rgba(255, 245, 210, 0.85)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }

          if (su.status === 'attacking' || su.status === 'encircled') {
            frameHasAnimations = true;
            const pPhase = (animSec * (su.status === 'encircled' ? 2.4 : 1.5)) % 1;
            const unitPulseRgb = getOverlayAccentColors(activePalette).unitAttackPulseRgb;
            ctx.beginPath();
            ctx.arc(x, y, 12 + pPhase * 11, 0, Math.PI * 2);
            ctx.strokeStyle =
              su.status === 'encircled'
                ? `rgba(255, 195, 55, ${(1 - pPhase) * 0.95})`
                : `rgba(${unitPulseRgb}, ${(1 - pPhase) * 0.78})`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }

          drawMilitaryUnitBadge({
            ctx,
            su,
            x,
            y,
            isSelected,
            isDeception,
            palette: activePalette,
            mapTheme: activeTheme,
            measureCached,
          });
          ctx.restore(); // Restore unit opacity group

          hits.push({
            kind: 'unit',
            x,
            y,
            r: 18,
            label: su.unit.name,
            sub: su.note || `${su.status.replace('_', ' ').toUpperCase()} — ${su.unit.commander}`,
            entity: { kind: 'unit', data: su.unit },
          });
        }
      } else if (springOffsetsRef.current.size > 0) {
        springOffsetsRef.current.clear();
      }
      springsSettledRef.current = allSpringsSettled;

      // ------------------------------------------------------------------
      // GLOBAL BATTLE & TURNING-POINT MARKERS
      // ------------------------------------------------------------------
      // Release temporary battle pill placeholders now that lower-priority city/zone/fort labels
      // have yielded, so active turning-point battle pills claim their reserved space cleanly.
      if (reservedPriority.battleCount > 0) {
        placedLabels.splice(reservedPriority.pinCount, reservedPriority.battleCount);
      }
      if (ly.battles) {
        if (
          drawBattleMarkers({
            ctx,
            baked: bk,
            selected: sel,
            day,
            animSec,
            palette: activePalette,
            mapTheme: activeTheme,
            factionSpotlight: stateRef.current.factionSpotlight,
            labelsEnabled: ly.labels,
            overlayTileShifts,
            toScreenShift,
            onScreen,
            measureCached,
            hits,
            placedLabels,
          })
        ) {
          frameHasAnimations = true;
        }
      }

      // Subtle viewport-edge geographic degree ticks along open margins
      if (!stateRef.current.presentationMode && sz.width >= 640) {
        const tickLeftX =
          sz.width >= 1024 && stateRef.current.leftPanelVisible ? 326 : 8;
        const tickRightEdge =
          sz.width >= 1024 && stateRef.current.rightPanelVisible ? sz.width - 364 : sz.width - 12;
        const tickTopY = 58;
        const tickBottomEdge = sz.height - Math.max(126, stateRef.current.controlsBottomPx) - 10;

        ctx.save();
        ctx.font = '500 8.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = themeSpec.graticuleTickText;
        ctx.strokeStyle = themeSpec.graticuleTickText;
        ctx.lineWidth = 0.75;

        // Latitude ticks on left open margin
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let li = 0; li < GRATICULE_LAT_TICKS.length; li++) {
          const latDeg = GRATICULE_LAT_TICKS[li];
          const [, wy] = projectGlobal(0, latDeg);
          const sy = wy * k + t.y;
          if (sy < tickTopY + 18 || sy > tickBottomEdge - 14) continue;
          ctx.beginPath();
          ctx.moveTo(tickLeftX, sy);
          ctx.lineTo(tickLeftX + 4, sy);
          ctx.stroke();
          ctx.fillText(formatGraticuleDegree(latDeg, 'lat'), tickLeftX + 6, sy);
        }

        // Longitude ticks along top open margin (deduplicated across horizontal world tiles)
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const drawnLonXs: number[] = [];
        for (let ti = 0; ti < tileShifts.length; ti++) {
          const shift = tileShifts[ti];
          for (let lo = 0; lo < GRATICULE_LON_TICKS.length; lo++) {
            const lonDeg = GRATICULE_LON_TICKS[lo];
            const [wx] = projectGlobal(lonDeg, 0);
            const sx = (wx + shift) * k + t.x;
            if (sx < tickLeftX + 34 || sx > tickRightEdge - 28) continue;
            let tooClose = false;
            for (let di = 0; di < drawnLonXs.length; di++) {
              if (Math.abs(drawnLonXs[di] - sx) < 42) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;
            drawnLonXs.push(sx);
            ctx.beginPath();
            ctx.moveTo(sx, tickTopY);
            ctx.lineTo(sx, tickTopY + 4);
            ctx.stroke();
            ctx.fillText(formatGraticuleDegree(lonDeg, 'lon'), sx, tickTopY + 5);
          }
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // INTERACTIVE GREAT-CIRCLE DISTANCE & WWII RANGE RULER OVERLAY
      // ------------------------------------------------------------------
      if (stateRef.current.rulerActive && stateRef.current.rulerPoints.length > 0) {
        drawRulerOverlay({
          ctx,
          points: stateRef.current.rulerPoints,
          activeRangeBenchmark: stateRef.current.activeRangeBenchmark,
          mapTheme: activeTheme,
          overlayTileShifts,
          toScreenShift,
          onScreen,
          measureCached,
          placedLabels,
        });
      }

      // ------------------------------------------------------------------
      // TEACHER CUSTOM CLASSROOM MAP PINS & ANNOTATIONS
      // ------------------------------------------------------------------
      if (reservedPriority.pinCount > 0) {
        placedLabels.splice(0, reservedPriority.pinCount);
      }
      if (stateRef.current.annotations.length > 0) {
        drawMapAnnotations({
          ctx,
          annotations: stateRef.current.annotations,
          palette: activePalette,
          mapTheme: activeTheme,
          overlayTileShifts,
          toScreenShift,
          onScreen,
          measureCached,
          hits,
          placedLabels,
        });
      }

      ctx.restore();
      hitTargetsRef.current = hits;
      lastFrameHasAnimationsRef.current = frameHasAnimations;

      if (
        shouldRefreshHoveredTooltip({
          pointerInside: pointerInsideRef.current,
          hasHoverPos: lastHoverPosRef.current !== null,
          isToolMode: stateRef.current.rulerActive || stateRef.current.annotateActive,
          isFlying: isFlyingRef.current,
          lastTooltipDay: lastTooltipDayRef.current,
          currentIntDay: intDay,
        }) &&
        lastHoverPosRef.current
      ) {
        evaluateHoverAtRef.current?.(lastHoverPosRef.current.x, lastHoverPosRef.current.y);
      }

      // Zero-React-re-render Performance Telemetry HUD (toggled via Shift+D)
      if (stateRef.current.showPerfHud && perfHudRef.current) {
        const frameMs = performance.now() - frameStartMs;
        const ps = perfStatsRef.current;
        ps.frames += 1;
        ps.totalRenderMs += frameMs;
        if (ly.frontlines) {
          ps.frontTotal += 1;
          if (frontCacheHit) ps.frontHits += 1;
        }
        if (ps.lastFlushMs === 0) ps.lastFlushMs = nowMs;
        const elapsed = nowMs - ps.lastFlushMs;
        if (elapsed >= 300) {
          const fps = Math.round((ps.frames * 1000) / Math.max(1, elapsed));
          const avgMs = (ps.totalRenderMs / Math.max(1, ps.frames)).toFixed(2);
          const hitPct =
            ps.frontTotal > 0 ? Math.round((ps.frontHits / ps.frontTotal) * 100) : 100;
          perfHudRef.current.textContent =
            `PERF  ${fps} FPS  ·  ${avgMs} ms/frame  ·  CACHE ${hitPct}%  ·  HITS ${hits.length}  ·  ZOOM ${k.toFixed(2)}×`;
          ps.frames = 0;
          ps.totalRenderMs = 0;
          ps.frontHits = 0;
          ps.frontTotal = 0;
          ps.lastFlushMs = nowMs;
        }
      }

      rafId = requestAnimationFrame(render);
    };

    const boundCanvas = canvasRef.current;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      resetCanvasCacheKeys({
        ocean: oceanCacheKeyRef,
        worldBase: worldBaseCacheKeyRef,
        front: frontCacheKeyRef,
        frontHasContent: frontHasContentRef,
        lastStaticSig: lastStaticSigRef,
      });
      patternZoomKeyRef.current = '';
      hitCtxRef.current = null;
      consecutiveNullCtx = 0;
      lastRenderMs = 0;
      resetPerfCounters(perfStatsRef.current);
      rebuildPatterns(stateRef.current.palette);
      if (!document.hidden && !isDisposed && rafId === 0) {
        rafId = requestAnimationFrame(render);
      }
    };
    boundCanvas?.addEventListener('contextlost', handleContextLost);
    boundCanvas?.addEventListener('contextrestored', handleContextRestored);

    const handleVisibility = () => {
      resetPerfCounters(perfStatsRef.current);
      lastRenderMs = 0;
      if (!document.hidden && !isDisposed && rafId === 0) {
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(render);
    return () => {
      isDisposed = true;
      boundCanvas?.removeEventListener('contextlost', handleContextLost);
      boundCanvas?.removeEventListener('contextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', handleVisibility);
      cancelAnimationFrame(rafId);
      const releaseCanvas = (ref: React.MutableRefObject<HTMLCanvasElement | null>) => {
        if (ref.current) {
          ref.current.width = 0;
          ref.current.height = 0;
          ref.current = null;
        }
      };
      releaseCanvas(oceanCanvasRef);
      releaseCanvas(worldBaseCanvasRef);
      releaseCanvas(frontCanvasRef);
      resetCanvasCacheKeys({
        ocean: oceanCacheKeyRef,
        worldBase: worldBaseCacheKeyRef,
        front: frontCacheKeyRef,
        frontHasContent: frontHasContentRef,
        lastStaticSig: lastStaticSigRef,
      });
      patternZoomKeyRef.current = '';
      hitCtxRef.current = null;
      textWidthCacheRef.current.clear();
    };
  }, [baked, dayRef, rebuildPatterns]);

  // Cleanup any pending hover RAF on unmount
  useEffect(() => () => {
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
  }, []);

  // ULTRA-FAST WRAPPED Global Country Hit-Testing (< 0.05ms!), honoring pre-V-E 1938 Germany/Poland borders
  const findCountryAtScreen = (sx: number, sy: number): CountryProfile | null => {
    if (!stateRef.current.layers.political) return null;
    const hctx = ensureHitCtx();
    if (!hctx) return null;
    const t = transformRef.current;
    const rawWx = (sx - t.x) / t.k;
    const wx = ((rawWx % WORLD_W) + WORLD_W) % WORLD_W;
    const wy = (sy - t.y) / t.k;

    const activeDay = dayRef ? dayRef.current : stateRef.current.currentDay;
    const {
      isPostWarEurope,
      prePolPartition,
      preBessarabia,
      preWinterWarEnd,
      hasKarafutoJapan,
      hasViennaTransylvania,
    } = resolveWorldEraFlags(activeDay);

    let onLandCache: boolean | null = null;
    const isOnLand = (): boolean => {
      if (onLandCache === null) {
        onLandCache = hctx.isPointInPath(baked.landPath, wx, wy);
      }
      return onLandCache;
    };

    const inTransylvania = Boolean(
      !isPostWarEurope &&
        hasViennaTransylvania &&
        baked.transylvaniaPath &&
        (!baked.transylvaniaBBox || isPointInBBox([wx, wy], baked.transylvaniaBBox)) &&
        hctx.isPointInPath(baked.transylvaniaPath, wx, wy) &&
        isOnLand()
    );
    const inFin1938 = Boolean(
      !isPostWarEurope &&
        preWinterWarEnd &&
        baked.fin1938Path &&
        (!baked.fin1938BBox || isPointInBBox([wx, wy], baked.fin1938BBox)) &&
        hctx.isPointInPath(baked.fin1938Path, wx, wy) &&
        isOnLand()
    );
    const inRom1938 = Boolean(
      !isPostWarEurope &&
        preBessarabia &&
        baked.rom1938Path &&
        (!baked.rom1938BBox || isPointInBBox([wx, wy], baked.rom1938BBox)) &&
        hctx.isPointInPath(baked.rom1938Path, wx, wy) &&
        isOnLand()
    );
    const inAustria = Boolean(
      !isPostWarEurope &&
        baked.austriaPath &&
        (!baked.austriaBBox || isPointInBBox([wx, wy], baked.austriaBBox)) &&
        hctx.isPointInPath(baked.austriaPath, wx, wy)
    );
    const inGer1938 = Boolean(
      !isPostWarEurope &&
        !inAustria &&
        baked.ger1938Path &&
        (!baked.ger1938BBox || isPointInBBox([wx, wy], baked.ger1938BBox)) &&
        hctx.isPointInPath(baked.ger1938Path, wx, wy)
    );
    const inPol1938 = Boolean(
      !isPostWarEurope &&
        !inAustria &&
        prePolPartition &&
        baked.pol1938Path &&
        (!baked.pol1938BBox || isPointInBBox([wx, wy], baked.pol1938BBox)) &&
        hctx.isPointInPath(baked.pol1938Path, wx, wy)
    );
    const inKarafuto = Boolean(
      hasKarafutoJapan &&
        baked.karafutoPath &&
        (!baked.karafutoBBox || isPointInBBox([wx, wy], baked.karafutoBBox)) &&
        hctx.isPointInPath(baked.karafutoPath, wx, wy) &&
        isOnLand()
    );
    const historicalId = resolveHistoricalPickPriority(
      isPostWarEurope,
      prePolPartition,
      inGer1938,
      inPol1938,
      inAustria,
      {
        preBessarabia,
        preWinterWarEnd,
        hasViennaTransylvania,
        hasKarafutoJapan,
        inRom1938,
        inFin1938,
        inTransylvania,
        inKarafuto,
      }
    );
    if (historicalId) {
      const histProfile = baked.countriesByProfileId.get(historicalId)?.[0]?.profile;
      if (histProfile) return histProfile;
    }

    for (const c of baked.countries) {
      if (!c.profile) continue;
      const [minX, minY, maxX, maxY] = c.bbox;
      if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
      if (hctx.isPointInPath(c.path2D, wx, wy)) {
        return c.profile;
      }
    }
    return null;
  };

  // Clipped Post-War Occupation Zone hit-testing (restricted to Germany & Austria paths when political layer is ON)
  const findPostWarZoneAtScreen = (sx: number, sy: number) => {
    const hctx = ensureHitCtx();
    if (!hctx) return null;
    const activeDay = dayRef ? dayRef.current : stateRef.current.currentDay;
    const activeIntDay = Math.floor(activeDay);
    if (!stateRef.current.layers.political || activeIntDay <= VE_DAY) return null;
    const t = transformRef.current;
    const rawWx = (sx - t.x) / t.k;
    const wx = ((rawWx % WORLD_W) + WORLD_W) % WORLD_W;
    const wy = (sy - t.y) / t.k;
    const inGermany = Boolean(baked.germanyPath && hctx.isPointInPath(baked.germanyPath, wx, wy));
    const inAustria = Boolean(baked.austriaPath && hctx.isPointInPath(baked.austriaPath, wx, wy));
    if (!inGermany && !inAustria) return null;
    return findClippedPostWarZone(invertGlobal(wx, wy), {
      day: activeIntDay,
      veDay: VE_DAY,
      politicalEnabled: stateRef.current.layers.political,
      inGermany,
      inAustria,
    });
  };

  // Zero-React-re-render imperative tooltip updater (coalesced cleanly to 1x per frame!)
  const updateTooltipDOM = (
    info: { x: number; y: number; title: string; subtitle: string; badge?: string; clickable?: boolean } | null
  ) => {
    const el = tooltipRef.current;
    if (!el) return;
    if (!info) {
      el.style.display = 'none';
      if (canvasRef.current) {
        canvasRef.current.style.cursor =
          stateRef.current.rulerActive || stateRef.current.annotateActive ? 'crosshair' : 'grab';
      }
      return;
    }
    const st = stateRef.current;
    const sz = st.size;
    if (tooltipBadgeRef.current) {
      tooltipBadgeRef.current.textContent = info.badge || '';
      tooltipBadgeRef.current.style.display = info.badge ? 'block' : 'none';
    }
    if (tooltipTitleRef.current) tooltipTitleRef.current.textContent = info.title;
    if (tooltipSubRef.current) tooltipSubRef.current.textContent = info.subtitle;
    if (tooltipHintRef.current) {
      tooltipHintRef.current.textContent =
        info.clickable === false ? 'Operational overlay' : 'Click to inspect details';
    }
    el.style.display = 'block';
    const liveW = el.offsetWidth > 0 ? el.offsetWidth : 276;
    const liveH = el.offsetHeight > 0 ? el.offsetHeight : 104;
    const tooltipChrome = computeMapChromeLayout({
      viewportWidth: sz.width,
      leftPanelVisible: st.leftPanelVisible,
      rightPanelVisible: st.rightPanelVisible,
      presentationMode: st.presentationMode,
      telemetryOpen: st.telemetryOpen,
      telemetryHeight: st.telemetryHeight,
      bottomClearancePx: st.bottomClearancePx,
      winterPillTopPx: st.winterPillTopPx,
    });
    const insets = {
      top: 60,
      left: tooltipChrome.isDesktopHud && st.leftPanelVisible && !st.presentationMode ? 324 : 12,
      right: tooltipChrome.isDesktopHud && st.rightPanelVisible ? 364 : 12,
      bottom: tooltipChrome.tooltipBottomPx,
    };
    const { tx, ty } = clampTooltipPosition(info.x, info.y, sz.width, sz.height, liveW, liveH, insets);
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    if (canvasRef.current) {
      canvasRef.current.style.cursor =
        stateRef.current.rulerActive || stateRef.current.annotateActive
          ? 'crosshair'
          : info.clickable === false
          ? 'grab'
          : 'pointer';
    }
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    pointerInsideRef.current = true;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Live zero-re-render Lat/Lon cursor coordinate telemetry
    if (coordReadoutRef.current) {
      const t = transformRef.current;
      const [rawLon, lat] = invertGlobal((x - t.x) / t.k, (y - t.y) / t.k);
      const lon = normalizeLon(rawLon);
      coordReadoutRef.current.textContent = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
    }

    if (e.buttons !== 0) {
      if (hoverRafRef.current) {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = 0;
      }
      lastHoverPosRef.current = null;
      hoverCountryIdRef.current = null;
      updateTooltipDOM(null);
      return;
    }

    if (stateRef.current.rulerActive || stateRef.current.annotateActive) {
      lastHoverPosRef.current = null;
      hoverCountryIdRef.current = null;
      updateTooltipDOM(null);
      return;
    }

    lastHoverPosRef.current = { x, y };
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = 0;
      evaluateHoverAt(x, y);
    });
  };

  const evaluateHoverAt = (x: number, y: number) => {
    const activeDay = dayRef ? dayRef.current : stateRef.current.currentDay;
    lastTooltipDayRef.current = Math.floor(activeDay);
    const bestHit = pickBestHitTarget(hitTargetsRef.current, x, y);
    if (bestHit) {
      hoverCountryIdRef.current = null;
      updateTooltipDOM({
        x,
        y,
        title: bestHit.label,
        subtitle: bestHit.sub,
        badge:
          bestHit.kind === 'annotation'
            ? 'CLASSROOM PIN'
            : bestHit.kind === 'uk_site'
            ? 'STAGING SITE'
            : bestHit.kind === 'pocket'
            ? 'ENCIRCLEMENT'
            : bestHit.kind === 'arrow'
            ? 'OFFENSIVE'
            : bestHit.kind.replace('_', ' ').toUpperCase(),
        clickable: bestHit.entity !== null,
      });
      return;
    }

    const postWarZone = findPostWarZoneAtScreen(x, y);
    if (postWarZone) {
      hoverCountryIdRef.current = null;
      updateTooltipDOM({
        x,
        y,
        title: postWarZone.name,
        subtitle: postWarZone.description,
        badge: 'POST-WAR ZONE',
      });
      return;
    }

    const country = findCountryAtScreen(x, y);
    if (country) {
      hoverCountryIdRef.current = country.id;
      const phase = getCountryPhaseAtDay(country, activeDay);
      updateTooltipDOM({
        x,
        y,
        title: country.name,
        subtitle: `${phase.statusLabel} • ${phase.leader}`,
        badge: phase.officialName,
      });
    } else {
      hoverCountryIdRef.current = null;
      updateTooltipDOM(null);
    }
  };
  evaluateHoverAtRef.current = evaluateHoverAt;

  // Release leaked pointerIds when users drag off <canvas> onto sidebars/outside the window or switch tabs
  useEffect(() => {
    const onWindowPointerEnd = (e: PointerEvent) => {
      recordPointerUp(pointerTapRef.current, e.pointerId);
    };
    const onWindowBlur = () => {
      resetPointerTapState(pointerTapRef.current);
    };
    window.addEventListener('pointerup', onWindowPointerEnd, true);
    window.addEventListener('pointercancel', onWindowPointerEnd, true);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerEnd, true);
      window.removeEventListener('pointercancel', onWindowPointerEnd, true);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    recordPointerDown(pointerTapRef.current, {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      button: e.button,
      pointerType: e.pointerType,
    });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    recordPointerUp(pointerTapRef.current, e.pointerId);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // Ignore drag-pan releases (> 5px), multi-touch pinch gestures, and non-primary buttons
    if (!consumePointerClick(pointerTapRef.current, e.clientX, e.clientY, 5)) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // In Ruler Mode, clicking places geodesic measurement waypoints instead of selecting dossiers
    if (stateRef.current.rulerActive) {
      const t = transformRef.current;
      const wx = (x - t.x) / t.k;
      const wy = (y - t.y) / t.k;
      const [rawLon, rawLat] = invertGlobal(wx, wy);
      const lonLat = normalizeRulerPoint(rawLon, rawLat);
      setRulerPoints((prev) => (prev.length >= MAX_RULER_POINTS ? prev : [...prev, lonLat]));
      return;
    }

    // In Annotate Mode, clicking drops a persisted numbered classroom pin directly on the map
    if (stateRef.current.annotateActive && stateRef.current.onChangeAnnotations) {
      const existing = stateRef.current.annotations;
      if (existing.length >= MAX_ANNOTATIONS) return;
      const t = transformRef.current;
      const wx = (x - t.x) / t.k;
      const wy = (y - t.y) / t.k;
      const [rawLon, lat] = invertGlobal(wx, wy);
      const lon = normalizeLon(rawLon);
      const pin = createAnnotation({
        lon,
        lat,
        label: stateRef.current.pinDraftLabel,
        color: stateRef.current.pinDraftColor,
        dateISO: formatDayISO(dayRef ? dayRef.current : stateRef.current.currentDay),
        index: existing.length + 1,
      });
      stateRef.current.onChangeAnnotations([...existing, pin]);
      setPinDraftLabel('');
      return;
    }

    const bestHit = pickBestHitTarget(hitTargetsRef.current, x, y);
    if (bestHit && bestHit.entity) {
      onSelect(bestHit.entity);
      return;
    }

    const postWarZone = findPostWarZoneAtScreen(x, y);
    if (postWarZone) {
      onSelect({ kind: 'postwar_zone', data: postWarZone });
      return;
    }

    const country = findCountryAtScreen(x, y);
    if (country) onSelect({ kind: 'country', data: country });
    else onSelect(null);
  };

  const handleZoomBy = useCallback((factor: number) => {
    if (!canvasRef.current || !zoomBehaviorRef.current) return;
    stateRef.current.onManualViewportChange?.();
    const dur = resolveZoomTransitionDuration(280, stateRef.current.reducedMotion);
    if (dur === 0) {
      isFlyingRef.current = false;
      d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.scaleBy, factor);
      return;
    }
    isFlyingRef.current = true;
    d3Selection
      .select(canvasRef.current)
      .transition()
      .duration(dur)
      .on('start', () => {
        isFlyingRef.current = true;
      })
      .on(D3_TRANSITION_END_EVENTS, () => {
        isFlyingRef.current = false;
      })
      .call(zoomBehaviorRef.current.scaleBy, factor);
  }, []);

  useEffect(() => {
    if (!zoomControlRef) return;
    zoomControlRef.current = { zoomBy: handleZoomBy };
    return () => {
      zoomControlRef.current = null;
    };
  }, [zoomControlRef, handleZoomBy]);

  const handlePanToLonLat = useCallback((lon: number, lat: number) => {
    if (!canvasRef.current || !zoomBehaviorRef.current) return;
    isFlyingRef.current = false;
    stateRef.current.onStopTracking?.();
    stateRef.current.onManualViewportChange?.();
    const curT = transformRef.current;
    const curK = curT.k;
    const { width, height } = stateRef.current.size;
    const [wx, wy] = projectGlobal(lon, lat);
    const curCenterWx = curK > 0 ? (width / 2 - curT.x) / curK : wx;
    const wrappedWx = computeShortestWrapWorldX(wx, curCenterWx);
    const tx = width / 2 - wrappedWx * curK;
    const ty = constrainVerticalPanY(height / 2 - wy * curK, curK, height);
    const nextT = d3Zoom.zoomIdentity.translate(tx, ty).scale(curK);
    transformRef.current = nextT;
    d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, nextT);
  }, []);

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (stateRef.current.rulerActive || stateRef.current.annotateActive || !canvasRef.current || !zoomBehaviorRef.current) return;
    stateRef.current.onStopTracking?.();
    stateRef.current.onManualViewportChange?.();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const curT = transformRef.current;
    const nextK = clamp(curT.k * 1.75, 0.45, 16);
    const wx = (sx - curT.x) / curT.k;
    const wy = (sy - curT.y) / curT.k;
    const nextT = d3Zoom.zoomIdentity
      .translate(
        size.width / 2 - wx * nextK,
        constrainVerticalPanY(size.height / 2 - wy * nextK, nextK, size.height)
      )
      .scale(nextK);
    const dur = resolveZoomTransitionDuration(420, stateRef.current.reducedMotion);
    if (dur === 0) {
      isFlyingRef.current = false;
      transformRef.current = nextT;
      d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, nextT);
      return;
    }
    isFlyingRef.current = true;
    d3Selection
      .select(canvasRef.current)
      .transition()
      .duration(dur)
      .on('start', () => {
        isFlyingRef.current = true;
      })
      .on(D3_TRANSITION_END_EVENTS, () => {
        isFlyingRef.current = false;
      })
      .call(zoomBehaviorRef.current.transform, nextT);
  };

  void currentDay;

  const containerThemeBg = getMapTheme(mapTheme).containerBg;
  const activeAnnColors = getAnnotationColors(palette);
  const canvasAriaLabel = `Interactive World War II Global Atlas map (1931–1946)${
    selected ? ` — selected: ${selected.data.name}` : ''
  }${
    rulerActive
      ? ' — range ruler active'
      : annotateActive
      ? ' — map pin annotation mode active'
      : ''
  }`;

  return (
    <div
      ref={containerRef}
      style={{ backgroundColor: containerThemeBg }}
      className="relative w-full h-full overflow-hidden"
    >
      <canvas
        role="img"
        aria-label={canvasAriaLabel}
        ref={(el) => {
          canvasRef.current = el;
          if (exportCanvasRef) exportCanvasRef.current = el;
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onMouseMove={handlePointerMove}
        onMouseLeave={() => {
          pointerInsideRef.current = false;
          lastHoverPosRef.current = null;
          lastTooltipDayRef.current = -1;
          lastCenterCoordKeyRef.current = '';
          lastStaticSigRef.current = '';
          if (hoverRafRef.current) {
            cancelAnimationFrame(hoverRafRef.current);
            hoverRafRef.current = 0;
          }
          updateTooltipDOM(null);
          hoverCountryIdRef.current = null;
        }}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        className="block w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      <div
        ref={tooltipRef}
        style={{ display: 'none', top: 0, left: 0 }}
        className="no-print pointer-events-none absolute z-40 max-w-xs rounded-lg border border-[#d4a857]/40 bg-[#0c131d]/95 px-3 py-2 shadow-2xl backdrop-blur-md will-change-transform"
      >
        <div
          ref={tooltipBadgeRef}
          className="font-mono-tech text-[10px] tracking-wider text-[#d4a857] uppercase mb-0.5 truncate"
        />
        <div ref={tooltipTitleRef} className="text-xs font-semibold text-[#f4efe4] leading-snug" />
        <div ref={tooltipSubRef} className="text-[11px] text-[#a9b4c2] leading-snug mt-0.5" />
        <div ref={tooltipHintRef} className="text-[9.5px] text-[#d4a857]/75 mt-1 font-mono-tech">Click to inspect details</div>
      </div>

      {/* Interactive Geodesic Ruler & WWII Operational Range Readout */}
      {rulerActive && (
        <div
          style={{ right: `${chromeLayout.toolHudRightPx}px` }}
          className="no-print war-panel absolute top-16 z-30 w-[290px] max-w-[calc(100vw-24px)] rounded-xl p-3 border border-[#ffd666]/50 space-y-2 transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-[#ffd666]" />
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#ffd666]">
                Tactical Range Ruler ({rulerPoints.length}/{MAX_RULER_POINTS})
              </span>
            </div>
            <div className="flex items-center gap-1">
              {rulerPoints.length > 0 && (
                <>
                  <button
                    onClick={() => setRulerPoints((prev) => prev.slice(0, -1))}
                    aria-label="Undo last ruler waypoint"
                    title="Undo last waypoint"
                    className="p-1 rounded text-[#9aa6b5] hover:text-[#f5cc74] cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setRulerPoints([]);
                      setActiveRangeRingId(null);
                    }}
                    aria-label="Clear ruler measurement"
                    title="Clear measurement"
                    className="p-1 rounded text-[#9aa6b5] hover:text-[#ff8587] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {onToggleRuler && (
                <button
                  onClick={onToggleRuler}
                  aria-label="Exit Tactical Range Ruler"
                  title="Exit Ruler Mode (M or Esc)"
                  className="p-1 rounded text-[#9aa6b5] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {rulerPoints.length >= MAX_RULER_POINTS && (
            <div
              role="status"
              className="rounded-md border border-[#f5cc74]/55 bg-[#241b0c]/90 px-2 py-1 font-mono-tech text-[10px] text-[#ffe4a0]"
            >
              Waypoint limit reached ({MAX_RULER_POINTS} max) — undo or clear to measure a new route.
            </div>
          )}

          {rulerPoints.length < 2 ? (
            <p className="text-[11px] text-[#c5cfd9] leading-snug">
              {rulerPoints.length === 0
                ? 'Click anywhere on the map to place Pin #1, measure great-circle distance, or preview WWII combat range rings.'
                : 'Click a second location to measure a route — or click any WWII platform below to project its geodesic range ring around Pin #1.'}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 text-center rounded-lg bg-[#0d1521]/90 border border-white/10 p-2">
              <div>
                <div className="font-mono-tech text-xs font-bold text-[#fff0b3]">
                  {Math.round(rulerMetrics.totalKm).toLocaleString()}
                </div>
                <div className="font-mono-tech text-[10px] text-[#8d9bad]">KM</div>
              </div>
              <div>
                <div className="font-mono-tech text-xs font-bold text-[#d8efff]">
                  {Math.round(rulerMetrics.totalMiles).toLocaleString()}
                </div>
                <div className="font-mono-tech text-[10px] text-[#8d9bad]">MILES</div>
              </div>
              <div>
                <div className="font-mono-tech text-xs font-bold text-[#9be8d8]">
                  {Math.round(rulerMetrics.totalNauticalMiles).toLocaleString()}
                </div>
                <div className="font-mono-tech text-[10px] text-[#8d9bad]">NMI</div>
              </div>
            </div>
          )}

          {rulerPoints.length >= 1 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1 font-mono-tech text-[10px] uppercase tracking-wider text-[#8d9bad]">
                <span>WWII Combat Range Rings</span>
                {activeRangeBenchmark && (
                  <button
                    onClick={() => setActiveRangeRingId(null)}
                    className="text-[10px] text-[#7ec4ff] hover:text-white cursor-pointer"
                  >
                    Hide Ring
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {rulerMetrics.benchmarks.map(({ item, withinRange }) => {
                  const isRingActive = activeRangeRingId === item.id;
                  const showCheck = rulerPoints.length >= 2;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isRingActive}
                      onClick={() =>
                        setActiveRangeRingId((prev) => (prev === item.id ? null : item.id))
                      }
                      title={`${item.name} (${item.role}: ${item.radiusKm.toLocaleString()} km) — ${item.note}. Click to toggle geodesic range ring around Pin #1.`}
                      className={`rounded px-1.5 py-1 border text-[10px] font-mono-tech flex items-center justify-between gap-1 transition cursor-pointer ${
                        isRingActive
                          ? 'bg-[#12304a]/80 border-[#6ed6ff]/80 text-[#d8f4ff] shadow'
                          : showCheck && withinRange
                          ? 'bg-[#2a6046]/35 border-[#5ee8a7]/45 text-[#bdf7d8] hover:border-[#6ed6ff]/55'
                          : 'bg-[#121a26]/80 border-white/8 text-[#9aa8b8] hover:border-white/25 hover:text-[#dce4ee]'
                      }`}
                    >
                      <span className="truncate">{item.shortName}</span>
                      <span className="shrink-0">
                        {isRingActive ? '◎' : showCheck ? (withinRange ? '✓' : '✕') : `${Math.round(item.radiusKm / 100) / 10}k`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Classroom Map Pin Annotation Studio */}
      {annotateActive && !rulerActive && (
        <div
          style={{ right: `${chromeLayout.toolHudRightPx}px` }}
          className="no-print war-panel absolute top-16 z-30 w-[290px] max-w-[calc(100vw-24px)] rounded-xl p-3 border border-[#d4a857]/55 space-y-2.5 transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#f5cc74]" />
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#f5cc74]">
                Classroom Map Pins ({annotations.length}/{MAX_ANNOTATIONS})
              </span>
            </div>
            <div className="flex items-center gap-1">
              {annotations.length > 0 && onChangeAnnotations && (
                <>
                  <button
                    onClick={() => {
                      setConfirmClearPins(false);
                      onChangeAnnotations(annotations.slice(0, -1));
                    }}
                    aria-label="Undo last map pin"
                    title="Undo last pin"
                    className="p-1 rounded text-[#9aa6b5] hover:text-[#f5cc74] cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  {confirmClearPins ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setLastClearedPins(annotations);
                          setConfirmClearPins(false);
                          setEditingPinId(null);
                          onChangeAnnotations([]);
                        }}
                        aria-label="Confirm clear all map pins"
                        className="px-1.5 py-0.5 rounded bg-[#a9333a] hover:bg-[#c43b42] font-mono-tech text-[9.5px] font-semibold text-white cursor-pointer"
                      >
                        Clear?
                      </button>
                      <button
                        onClick={() => setConfirmClearPins(false)}
                        aria-label="Cancel clear all map pins"
                        className="px-1 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono-tech text-[9.5px] text-[#dce4ee] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmClearPins(true)}
                      aria-label="Clear all map pins"
                      title="Clear all pins"
                      className="p-1 rounded text-[#9aa6b5] hover:text-[#ff8587] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
              {onToggleAnnotate && (
                <button
                  onClick={onToggleAnnotate}
                  aria-label="Exit Classroom Map Pin Mode"
                  title="Exit Pin Mode (A or Esc)"
                  className="p-1 rounded text-[#9aa6b5] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {annotations.length >= MAX_ANNOTATIONS && (
            <div
              role="status"
              className="rounded-md border border-[#f5cc74]/55 bg-[#241b0c]/90 px-2 py-1 font-mono-tech text-[10px] text-[#ffe4a0]"
            >
              Pin limit reached ({MAX_ANNOTATIONS} max) — remove a pin to add another.
            </div>
          )}

          <div className="space-y-1.5">
            <input
              type="text"
              value={pinDraftLabel}
              onChange={(e) => setPinDraftLabel(e.target.value)}
              maxLength={60}
              aria-label="Next map pin label"
              placeholder="Next pin label (optional)…"
              className="w-full rounded-lg bg-[#0b121c] border border-white/12 px-2.5 py-1.5 text-[11px] text-[#f4efe4] placeholder-[#8d9bad] focus:outline-none focus:border-[#d4a857]/60"
            />
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                {(['gold', 'crimson', 'cyan', 'emerald'] as AnnotationColor[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setPinDraftColor(c)}
                    aria-label={`Pin color: ${activeAnnColors[c].name}`}
                    aria-pressed={pinDraftColor === c}
                    title={activeAnnColors[c].name}
                    style={{ backgroundColor: activeAnnColors[c].fill }}
                    className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                      pinDraftColor === c ? 'border-white scale-110' : 'border-black/40 opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-tech text-[9.5px] text-[#9aa6b5]">
                Click map to drop
              </span>
            </div>
          </div>

          {annotations.length === 0 && lastClearedPins && lastClearedPins.length > 0 && onChangeAnnotations && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-md border border-[#d4a857]/45 bg-[#19150b]/90 px-2 py-1 font-mono-tech text-[10px] text-[#f5de9c]"
            >
              <span>Cleared {lastClearedPins.length} pin{lastClearedPins.length === 1 ? '' : 's'}.</span>
              <button
                onClick={() => {
                  const restore = lastClearedPins;
                  setLastClearedPins(null);
                  onChangeAnnotations(restore);
                }}
                className="rounded px-1.5 py-0.5 bg-[#d4a857]/25 hover:bg-[#d4a857]/40 text-[#fff1c2] font-semibold cursor-pointer"
              >
                Undo Clear
              </button>
            </div>
          )}

          {annotations.length > 0 && (
            <div className="max-h-40 overflow-y-auto space-y-1 pt-1.5 border-t border-white/10">
              {annotations.map((pin, idx) => {
                const isEditing = editingPinId === pin.id;
                return (
                  <div
                    key={pin.id}
                    className="rounded-md bg-[#0f1724]/90 border border-white/8 px-2 py-1 space-y-1.5"
                  >
                    {isEditing && onChangeAnnotations ? (
                      <div
                        className="space-y-1.5"
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            closePinEditor(pin.id);
                          }
                        }}
                      >
                        <input
                          ref={editPinInputRef}
                          type="text"
                          value={editingPinLabel}
                          onChange={(e) => setEditingPinLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              onChangeAnnotations(
                                updateAnnotationDetails(annotations, pin.id, {
                                  label: editingPinLabel,
                                  color: editingPinColor,
                                })
                              );
                              closePinEditor(pin.id);
                            }
                          }}
                          maxLength={60}
                          aria-label={`Edit label for pin ${idx + 1}`}
                          className="w-full rounded bg-[#0a1019] border border-[#d4a857]/55 px-2 py-1 text-[11px] text-[#f4efe4] focus:outline-none"
                        />
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            {(['gold', 'crimson', 'cyan', 'emerald'] as AnnotationColor[]).map((c) => (
                              <button
                                key={c}
                                onClick={() => setEditingPinColor(c)}
                                aria-label={`Set pin color: ${activeAnnColors[c].name}`}
                                aria-pressed={editingPinColor === c}
                                style={{ backgroundColor: activeAnnColors[c].fill }}
                                className={`w-4 h-4 rounded-full border cursor-pointer ${
                                  editingPinColor === c ? 'border-white scale-110' : 'border-black/40 opacity-70'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                onChangeAnnotations(
                                  updateAnnotationDetails(annotations, pin.id, {
                                    label: editingPinLabel,
                                    color: editingPinColor,
                                  })
                                );
                                closePinEditor(pin.id);
                              }}
                              aria-label="Save pin changes"
                              className="p-1 rounded bg-[#2a6046]/60 hover:bg-[#2a6046] text-[#c8fae0] cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => closePinEditor(pin.id)}
                              aria-label="Cancel pin edit"
                              className="p-1 rounded bg-white/10 hover:bg-white/20 text-[#dce4ee] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          onClick={() => handlePanToLonLat(pin.lon, pin.lat)}
                          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer flex-1"
                        >
                          <span
                            className="w-4 h-4 rounded-full text-[9px] font-mono-tech font-bold text-[#090f17] flex items-center justify-center shrink-0"
                            style={{ backgroundColor: activeAnnColors[pin.color].fill }}
                          >
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] text-[#ebe5d8] truncate">{pin.label}</span>
                            <span className="block font-mono-tech text-[9px] text-[#8d9aa9]">{pin.dateISO}</span>
                          </span>
                        </button>
                        {onChangeAnnotations && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              ref={(el) => {
                                editPinBtnRefs.current[pin.id] = el;
                              }}
                              onClick={() => {
                                setEditingPinId(pin.id);
                                setEditingPinLabel(pin.label);
                                setEditingPinColor(pin.color);
                              }}
                              aria-label={`Edit pin ${idx + 1}: ${pin.label}`}
                              title="Edit pin label or color"
                              className="p-0.5 text-[#8a97a8] hover:text-[#f5cc74] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => onChangeAnnotations(annotations.filter((p) => p.id !== pin.id))}
                              aria-label={`Delete pin ${idx + 1}: ${pin.label}`}
                              title="Delete pin"
                              className="p-0.5 text-[#8a97a8] hover:text-[#ff8587] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Live Canvas Performance Telemetry HUD (Power-user toggle: Shift+D) */}
      {showPerfHud && (
        <div
          ref={perfHudRef}
          aria-live="off"
          style={{
            left: `${chromeLayout.perfHudLeftPx}px`,
            top: `${chromeLayout.perfHudTopPx}px`,
          }}
          className="no-print pointer-events-none absolute z-30 max-w-[calc(100vw-24px)] truncate rounded-md border border-[#5ee8a7]/45 bg-[#08121c]/92 px-3 py-1 font-mono-tech text-[10px] tracking-wider text-[#90f2c4] shadow-xl backdrop-blur-md transition-all"
        >
          PERF · MEASURING ENGINE...
        </div>
      )}

      {/* Interactive Tactical Overview Minimap */}
      <TacticalMinimap
        baked={baked}
        viewportRef={viewportBoxRef}
        viewportNotifyRef={minimapNotifyRef}
        markersRef={minimapMarkersRef}
        onNavigateToLonLat={handlePanToLonLat}
        leftSidebarOpen={leftPanelVisible && !presentationMode}
        leftPx={chromeLayout.minimapLeftPx}
        telemetryOpen={telemetryOpen}
        telemetryHeight={telemetryHeight}
        bottomClearancePx={bottomClearancePx}
        presentationMode={presentationMode}
        mapTheme={mapTheme}
        palette={palette}
      />

      {/* Dynamic Cartographic Scale Bar, Compass Rose & Cursor Lat/Lon Readout */}
      {chromeLayout.showScaleBar && (
        <div
          style={{
            bottom: `${chromeLayout.controlsBottomPx}px`,
            right: `${chromeLayout.scaleBarRightPx}px`,
          }}
          className="no-print hidden sm:flex items-center gap-3 pointer-events-none absolute z-20 rounded-lg border border-white/10 bg-[#0b121c]/82 backdrop-blur-md px-2.5 py-1.5 transition-[left,right] duration-200"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="text-[#d4a857] shrink-0"
          >
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
            <polygon points="12,3 14.3,12 12,10.5 9.7,12" fill="#f3d28e" />
            <polygon points="12,21 14.3,12 12,13.5 9.7,12" fill="currentColor" fillOpacity="0.45" />
            <text x="12" y="2.4" textAnchor="middle" fontSize="4.2" fill="#f3d28e" fontFamily="monospace">N</text>
          </svg>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <div
                ref={scaleBarLineRef}
                style={{ width: '76px' }}
                className="h-1.5 border-x border-b border-[#e8c67a] bg-gradient-to-r from-[#d4a857]/40 to-transparent"
              />
              <span
                ref={scaleBarTextRef}
                className="font-mono-tech text-[9.5px] text-[#e8dfcd] whitespace-nowrap"
              >
                1,000 km · 621 mi
              </span>
            </div>
            <span
              ref={coordReadoutRef}
              className="font-mono-tech text-[9px] text-[#8ea0b5] tracking-wide"
            >
              48.86°N  2.35°E
            </span>
          </div>
        </div>
      )}

      <div
        style={{
          bottom: `${chromeLayout.controlsBottomPx}px`,
          right: `${chromeLayout.zoomRightPx}px`,
        }}
        className="no-print absolute z-20 flex flex-col gap-1.5 transition-[left,right] duration-200"
      >
        {onToggleAnnotate && (
          <button
            onClick={onToggleAnnotate}
            title="Classroom Map Annotation Pins (Shortcut: A)"
            aria-label="Toggle Classroom Map Annotation Pins"
            aria-pressed={annotateActive}
            className={`war-panel relative w-9 h-9 rounded-lg flex items-center justify-center transition cursor-pointer ${
              annotateActive
                ? 'border-[#f5cc74]/85 bg-[#d4a857]/22 text-[#fff0b3]'
                : 'text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74]'
            }`}
          >
            <MapPin className="w-4 h-4" />
            {annotations.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#d4a857] text-[#090f17] font-mono-tech text-[8.5px] font-bold flex items-center justify-center">
                {annotations.length}
              </span>
            )}
          </button>
        )}
        {onToggleRuler && (
          <button
            onClick={onToggleRuler}
            aria-label="Toggle Great-Circle Distance and Range Ruler"
            title="Great-Circle Distance & WWII Range Ruler (Shortcut: M)"
            aria-pressed={rulerActive}
            className={`war-panel w-9 h-9 rounded-lg flex items-center justify-center transition cursor-pointer ${
              rulerActive
                ? 'border-[#ffd666]/80 bg-[#ffd666]/20 text-[#fff0b3]'
                : 'text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74]'
            }`}
          >
            <Ruler className="w-4 h-4" />
          </button>
        )}
        {onResetGlobalView && (
          <button
            onClick={onResetGlobalView}
            aria-label="Reset camera to full Global view"
            title="Reset to Full Global View (Shortcut: Home)"
            className="war-panel w-9 h-9 rounded-lg flex items-center justify-center text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74] transition cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => handleZoomBy(1.45)}
          aria-label="Zoom In"
          title="Zoom In (Shortcut: +)"
          className="war-panel w-9 h-9 rounded-lg flex items-center justify-center text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74] transition text-lg font-bold cursor-pointer"
        >
          +
        </button>
        <button
          onClick={() => handleZoomBy(0.68)}
          aria-label="Zoom Out"
          title="Zoom Out (Shortcut: -)"
          className="war-panel w-9 h-9 rounded-lg flex items-center justify-center text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74] transition text-lg font-bold cursor-pointer"
        >
          −
        </button>
      </div>
    </div>
  );
});
