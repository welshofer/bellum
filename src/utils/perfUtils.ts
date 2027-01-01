import { LayerVisibility, SelectedEntity } from '../types/ww2';
import { GhostBenchmarkId } from '../map/constants';
import { CartographicPalette } from './colors';
import { FactionSpotlight } from './factionFilter';
import { MapThemeId } from './mapThemes';

export interface StaticFrameKeyInput {
  day: number;
  tx: number;
  ty: number;
  k: number;
  width: number;
  height: number;
  dpr: number;
  palette: CartographicPalette;
  layers: LayerVisibility;
  selected: SelectedEntity;
  hoverCountryId: string | null;
  showAxisPeak: boolean;
  ghostBenchmark: GhostBenchmarkId;
  presentationMode: boolean;
  rulerActive: boolean;
  rulerPointCount: number;
  rulerSignature?: string;
  factionSpotlight?: FactionSpotlight;
  mapTheme?: MapThemeId;
  annotationCount?: number;
  annotationsSignature?: string;
  winterPillTopPx?: number;
  leftPanelVisible?: boolean;
  rightPanelVisible?: boolean;
  bottomClearancePx?: number;
  telemetryOpen?: boolean;
  telemetryHeight?: number;
}

/**
 * Produces a compact deterministic signature for a map frame's non-animated state.
 * Used in reduced-motion mode to skip redundant full-canvas redraws when idle.
 */
export function buildStaticFrameSignature(input: StaticFrameKeyInput): string {
  const ly = input.layers;
  const layerMask =
    (ly.political ? 1 : 0) |
    (ly.occupationShading ? 2 : 0) |
    (ly.frontlines ? 4 : 0) |
    (ly.units ? 8 : 0) |
    (ly.arrows ? 16 : 0) |
    (ly.fortifications ? 32 : 0) |
    (ly.airWar ? 64 : 0) |
    (ly.navalWar ? 128 : 0) |
    (ly.battles ? 256 : 0) |
    (ly.ukBuildup ? 512 : 0) |
    (ly.geography ? 1024 : 0) |
    (ly.seasons ? 2048 : 0) |
    (ly.labels ? 4096 : 0);

  const selKey = input.selected ? `${input.selected.kind}:${input.selected.data.id}` : '';
  return [
    input.day.toFixed(2),
    input.tx.toFixed(1),
    input.ty.toFixed(1),
    input.k.toFixed(4),
    input.width,
    input.height,
    input.dpr.toFixed(2),
    input.palette,
    layerMask,
    selKey,
    input.hoverCountryId || '',
    input.showAxisPeak ? input.ghostBenchmark : '',
    input.presentationMode ? '1' : '0',
    input.rulerActive ? `${input.rulerPointCount}:${input.rulerSignature ?? ''}` : '',
    input.factionSpotlight || 'all',
    input.mapTheme || 'obsidian',
    `${input.annotationCount ?? 0}:${input.annotationsSignature ?? ''}`,
    input.winterPillTopPx ?? 64,
    `${input.leftPanelVisible ? '1' : '0'}:${input.rightPanelVisible ? '1' : '0'}:${
      Number.isFinite(input.bottomClearancePx) ? Math.round(input.bottomClearancePx!) : 126
    }:${
      input.telemetryOpen
        ? `1:${Number.isFinite(input.telemetryHeight) ? Math.round(input.telemetryHeight!) : 122}`
        : '0'
    }`,
  ].join('|');
}

/**
 * Produces a cache key for sampling active military units on a given timeline day.
 */
export function buildUnitSampleCacheKey(
  day: number,
  layers: Pick<LayerVisibility, 'navalWar' | 'airWar' | 'ukBuildup'>
): string {
  const mask =
    (layers.navalWar ? 1 : 0) |
    (layers.airWar ? 2 : 0) |
    (layers.ukBuildup ? 4 : 0);
  return `${day.toFixed(2)}|${mask}`;
}

/**
 * Quantizes palette and clamped zoom scale so occupation hatch CanvasPattern
 * setTransform() calls run only when palette or effective zoom changes.
 */
export function buildPatternZoomKey(palette: CartographicPalette, zoomK: number): string {
  const safeK = Number.isFinite(zoomK) ? Math.max(0.75, Math.min(24, zoomK)) : 1;
  return `${palette}|${safeK.toFixed(4)}`;
}

/**
 * Serializes custom map annotations into a deterministic signature string
 * without intermediate array allocations.
 */
export function buildAnnotationsSignature(
  annotations: readonly { id: string; lon: number; lat: number; color: string; label: string }[]
): string {
  if (annotations.length === 0) return '';
  let out = '';
  for (let i = 0; i < annotations.length; i++) {
    const a = annotations[i];
    if (i > 0) out += ';';
    out += `${a.id}:${a.lon}:${a.lat}:${a.color}:${a.label}`;
  }
  return out;
}

export interface MinimapViewportBox {
  wx: number;
  wy: number;
  ww: number;
  wh: number;
}

/**
 * Produces a quantized signature for the minimap viewport rectangle so idle
 * polling ticks skip redundant canvas clear/blit/stroke cycles.
 */
export function buildMinimapViewportSignature(vp: MinimapViewportBox): string {
  return `${vp.wx.toFixed(1)}|${vp.wy.toFixed(1)}|${vp.ww.toFixed(1)}|${vp.wh.toFixed(1)}`;
}

/**
 * Prunes inactive unit spring offsets and resets all offsets across large timeline jumps
 * (> resetThresholdDays) so units do not retain unbounded entries or rubber-band across eras.
 * Returns true if the map was fully reset due to a large timeline jump.
 */
export function pruneSpringOffsets<T>(
  springs: Map<string, T>,
  activeIds: ReadonlySet<string>,
  dayDelta: number,
  resetThresholdDays = 30
): boolean {
  if (Math.abs(dayDelta) > resetThresholdDays) {
    springs.clear();
    return true;
  }
  for (const id of springs.keys()) {
    if (!activeIds.has(id)) {
      springs.delete(id);
    }
  }
  return false;
}

/**
 * Computes a frame-rate-independent exponential spring interpolation factor from a
 * reference 60Hz alpha (16.667ms/frame). Returns 1.0 (instant snap) in reduced-motion mode.
 */
export function computeSpringAlpha(
  dtMs: number,
  baseAlpha60Hz: number,
  reducedMotion: boolean
): number {
  if (reducedMotion) return 1;
  const clampedBase = Math.min(Math.max(baseAlpha60Hz, 0), 1);
  if (clampedBase === 0 || clampedBase === 1) return clampedBase;
  const safeDt = Number.isFinite(dtMs) ? Math.min(Math.max(dtMs, 1), 100) : 16.667;
  return 1 - Math.pow(1 - clampedBase, safeDt / (1000 / 60));
}

export interface PerfCounters {
  frames: number;
  totalRenderMs: number;
  frontHits: number;
  frontTotal: number;
  lastFlushMs: number;
}

/** Resets rolling Perf HUD accumulators so hidden-tab gaps never produce false 0 FPS telemetry. */
export function resetPerfCounters(ps: PerfCounters): void {
  ps.frames = 0;
  ps.totalRenderMs = 0;
  ps.frontHits = 0;
  ps.frontTotal = 0;
  ps.lastFlushMs = 0;
}

export interface CanvasCacheKeyRefs {
  ocean: { current: string };
  worldBase: { current: string };
  front: { current: string };
  frontHasContent: { current: boolean };
  lastStaticSig: { current: string };
}

/**
 * Invalidates all offscreen canvas cache keys and reduced-motion idle signatures
 * so StrictMode remounts, HMR reloads, or context restores never blit blank caches.
 */
export function resetCanvasCacheKeys(refs: CanvasCacheKeyRefs): void {
  refs.ocean.current = '';
  refs.worldBase.current = '';
  refs.front.current = '';
  refs.frontHasContent.current = false;
  refs.lastStaticSig.current = '';
}

/**
 * Determines whether a render frame can safely skip full-canvas redraw when
 * camera/date/UI state is unchanged and either reducedMotion is enabled or the
 * previous frame drew zero live animated overlays.
 */
export function shouldSkipStaticCanvasFrame(params: {
  reducedMotion: boolean;
  hasActiveAnimations: boolean;
  isFlying: boolean;
  trackingMoved: boolean;
  springsSettled: boolean;
  staticSig: string;
  lastStaticSig: string;
}): boolean {
  if (params.isFlying || params.trackingMoved || !params.springsSettled) return false;
  if (!params.reducedMotion && params.hasActiveAnimations) return false;
  if (!params.lastStaticSig) return false;
  return params.staticSig === params.lastStaticSig;
}

/**
 * Creates a lightweight memoizing getter keyed by era/enum value so heavy
 * historical geometry meshes build lazily on first demand instead of all at cold start.
 */
export function createLazyEraCache<K extends string, V>(
  builder: (key: K) => V
): (key: K) => V {
  const cache = new Map<K, V>();
  return (key: K): V => {
    const existing = cache.get(key);
    if (existing !== undefined) return existing;
    const built = builder(key);
    cache.set(key, built);
    return built;
  };
}
