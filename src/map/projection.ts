import * as d3Geo from 'd3-geo';
import { clamp } from '../utils/time';

// =========================================================================
// GLOBAL MILLER CYLINDRICAL PROJECTION (Fixed World Width = 2048px)
// Resolution-independent -> Path2D baked ONCE at startup, tiles seamlessly across ±180° Pacific!
// =========================================================================
export const WORLD_W = 2048;
export const WORLD_H = 1260;
export const WORLD_CACHE_SCALE = 2; // Fixed 4096×2520 world-space political base cache (0ms pan/zoom!)

/**
 * Computes half-resolution offscreen canvas dimensions for the smooth ocean radial gradient,
 * saving >90% VRAM vs full DPR-scaled buffers while upscaling seamlessly on GPU blit.
 */
export function computeOceanBufferSize(
  cssWidth: number,
  cssHeight: number
): { width: number; height: number; scale: number } {
  const safeW = Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : 128;
  const safeH = Number.isFinite(cssHeight) && cssHeight > 0 ? cssHeight : 128;
  const scale = 0.5;
  return {
    width: Math.max(64, Math.ceil(safeW * scale)),
    height: Math.max(64, Math.ceil(safeH * scale)),
    scale,
  };
}

const SCALE = WORLD_W / (2 * Math.PI);
const HALF_W = WORLD_W / 2;
const HALF_H = WORLD_H * 0.56; // Shifts equator slightly down since Antarctica is omitted
const EARTH_RADIUS_KM = 6371.0088;

const rawMiller = ((lambda: number, phi: number): [number, number] => [
  lambda,
  1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamp(phi, -1.35, 1.42))),
]) as d3Geo.GeoRawProjection;

rawMiller.invert = (x: number, y: number): [number, number] => [
  x,
  2.5 * Math.atan(Math.exp(0.8 * y)) - (5 * Math.PI) / 8,
];

export const GLOBAL_D3_PROJ = d3Geo
  .geoProjection(rawMiller)
  .scale(SCALE)
  .translate([HALF_W, HALF_H])
  .precision(0.35);

export const PROJECT_LAT_MIN = -62;
export const PROJECT_LAT_MAX = 78;

export function clampProjectedLat(lat: number): number {
  return clamp(lat, PROJECT_LAT_MIN, PROJECT_LAT_MAX);
}

// Instant analytical projection supporting continuous unwrapped longitudes (e.g. Pearl Harbor = 202.05°)!
export function projectGlobal(lon: number, lat: number): [number, number] {
  const radLon = (lon * Math.PI) / 180;
  const radLat = (clampProjectedLat(lat) * Math.PI) / 180;
  const x = HALF_W + radLon * SCALE;
  const y = HALF_H - 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * radLat)) * SCALE;
  return [x, y];
}

export const INVERT_LAT_MIN = -85;
export const INVERT_LAT_MAX = 85;
export const CAMERA_SNAPSHOT_LAT_MIN = -65;
export const CAMERA_SNAPSHOT_LAT_MAX = 80;

export function clampCameraSnapshotLat(lat: number): number {
  return clamp(lat, CAMERA_SNAPSHOT_LAT_MIN, CAMERA_SNAPSHOT_LAT_MAX);
}

export function invertGlobal(wx: number, wy: number): [number, number] {
  const lon = (((wx - HALF_W) / SCALE) * 180) / Math.PI;
  const yNorm = (HALF_H - wy) / SCALE;
  const radLat = 2.5 * Math.atan(Math.exp(0.8 * yNorm)) - (5 * Math.PI) / 8;
  const lat = clamp((radLat * 180) / Math.PI, INVERT_LAT_MIN, INVERT_LAT_MAX);
  return [lon, lat];
}

export function normalizeLon(lon: number): number {
  let wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180 && lon > 0) wrapped = 180;
  return wrapped;
}

/** Geodesic great-circle distance in kilometers (Haversine formula). */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLon = ((normalizeLon(b[0]) - normalizeLon(a[0])) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function kmToMiles(km: number): number {
  return km * 0.621371;
}

export function kmToNauticalMiles(km: number): number {
  return km * 0.539957;
}

/** True ground kilometers per world-pixel horizontally at a given latitude. */
export function kmPerWorldPxAtLat(lat: number): number {
  const rad = (clamp(lat, -78, 78) * Math.PI) / 180;
  const earthCircumferenceKm = 2 * Math.PI * EARTH_RADIUS_KM;
  return (earthCircumferenceKm * Math.cos(rad)) / WORLD_W;
}

const NICE_SCALE_KM = [1, 2, 5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 4000, 5000];

export function chooseScaleBar(
  kmPerScreenPx: number,
  maxWidthPx = 112
): { km: number; miles: number; widthPx: number } {
  const safeKmPx = Math.max(0.01, kmPerScreenPx);
  let chosenKm = NICE_SCALE_KM[0];
  for (const step of NICE_SCALE_KM) {
    if (step / safeKmPx <= maxWidthPx) {
      chosenKm = step;
    } else {
      break;
    }
  }
  const widthPx = clamp(chosenKm / safeKmPx, 28, maxWidthPx);
  return { km: chosenKm, miles: Math.round(kmToMiles(chosenKm)), widthPx };
}

/** Interpolates a shortest-path great-circle arc between two [lon, lat] points, unwrapping longitudes continuously in O(1) per sample. */
export function interpolateGreatCircle(
  a: [number, number],
  b: [number, number],
  segments = 32
): [number, number][] {
  const safeALon = Number.isFinite(a[0]) ? a[0] : 0;
  const safeALat = Number.isFinite(a[1]) ? clamp(a[1], -89.9, 89.9) : 0;
  const safeBLon = Number.isFinite(b[0]) ? b[0] : 0;
  const safeBLat = Number.isFinite(b[1]) ? clamp(b[1], -89.9, 89.9) : 0;
  const safeSegments = Number.isFinite(segments) ? clamp(Math.floor(segments), 1, 256) : 32;

  const baseLon = Math.abs(safeALon) > 720 ? normalizeLon(safeALon) : safeALon;
  const interp = d3Geo.geoInterpolate([normalizeLon(safeALon), safeALat], [normalizeLon(safeBLon), safeBLat]);
  const pts: [number, number][] = [];
  let prevLon = baseLon;
  for (let i = 0; i <= safeSegments; i++) {
    const raw = interp(i / safeSegments);
    const rawLon = Number.isFinite(raw[0]) ? raw[0] : prevLon;
    const rawLat = Number.isFinite(raw[1]) ? raw[1] : safeALat;
    let lon: number;
    if (i === 0) {
      lon = baseLon;
    } else {
      const delta = ((((rawLon - prevLon + 180) % 360) + 360) % 360) - 180;
      lon = prevLon + delta;
    }
    prevLon = lon;
    pts.push([lon, rawLat]);
  }
  return pts;
}

/**
 * Returns true only when a targetCamera command carries a fresh sequence number
 * that has not yet been applied, preventing viewport resizes from replaying stale jumps.
 */
export function shouldApplyTargetCamera(
  targetSeq: number | null | undefined,
  lastAppliedSeq: number
): boolean {
  return typeof targetSeq === 'number' && Number.isFinite(targetSeq) && targetSeq > lastAppliedSeq;
}

export const D3_TRANSITION_END_EVENTS = 'end interrupt cancel' as const;

/**
 * Resolves D3 camera transition duration, returning 0 when reducedMotion is active
 * so callers can bypass async transitions and apply transforms synchronously.
 */
export function resolveZoomTransitionDuration(defaultMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return Number.isFinite(defaultMs) && defaultMs > 0 ? defaultMs : 0;
}

/**
 * Returns true when a camera target should snap immediately without an animated
 * transition (first deep-link mount before the view is initialized, or Reduced Motion).
 */
export function shouldSnapTargetCamera(
  lastAppliedSeq: number,
  initializedView: boolean,
  reducedMotion: boolean
): boolean {
  return reducedMotion || (lastAppliedSeq === 0 && !initializedView);
}

/**
 * Adjusts a pan/zoom transform across a pure viewport resize so the exact world coordinate
 * currently at the center of the viewport stays centered without snapping back to old presets.
 */
export function adjustTransformOnResize(
  transform: { x: number; y: number; k: number },
  prevSize: { width: number; height: number },
  nextSize: { width: number; height: number }
): { x: number; y: number; k: number } {
  if (
    prevSize.width < 100 ||
    prevSize.height < 100 ||
    nextSize.width < 100 ||
    nextSize.height < 100
  ) {
    return transform;
  }
  return {
    x: transform.x + (nextSize.width - prevSize.width) / 2,
    y: transform.y + (nextSize.height - prevSize.height) / 2,
    k: transform.k,
  };
}

/**
 * Computes horizontal world tile offsets intersecting the viewport, plus symmetric
 * ±1 neighbor tiles for overlays that unwrap east (>180°) or west (<-180°) across the antimeridian.
 */
export function computeTileShifts(
  tx: number,
  k: number,
  viewportWidth: number
): { tileShifts: number[]; overlayTileShifts: number[] } {
  const safeK = Math.max(0.05, k);
  const minTile = Math.floor((-tx - 160) / (WORLD_W * safeK));
  const maxTile = Math.floor((viewportWidth - tx + 160) / (WORLD_W * safeK));
  const tileShifts: number[] = [];
  for (let ti = minTile; ti <= maxTile; ti++) {
    tileShifts.push(ti * WORLD_W);
  }
  if (tileShifts.length === 0) tileShifts.push(0);
  const overlayTileShifts: number[] = [
    (minTile - 1) * WORLD_W,
    ...tileShifts,
    (maxTile + 1) * WORLD_W,
  ];
  return { tileShifts, overlayTileShifts };
}

/**
 * Picks the visible tile shift that places a world coordinate closest to the horizontal
 * viewport center, preventing global-view Pacific entities from snapping to an edge wrap.
 */
export function pickClosestVisibleShift(
  worldX: number,
  overlayTileShifts: readonly number[],
  tx: number,
  k: number,
  viewportWidth: number,
  pad = 45
): { shift: number; sx: number } | null {
  const centerX = viewportWidth / 2;
  let best: { shift: number; sx: number; dist: number } | null = null;
  for (let i = 0; i < overlayTileShifts.length; i++) {
    const shift = overlayTileShifts[i];
    const sx = (worldX + shift) * k + tx;
    if (sx < -pad || sx > viewportWidth + pad) continue;
    const dist = Math.abs(sx - centerX);
    if (!best || dist < best.dist) {
      best = { shift, sx, dist };
    }
  }
  return best ? { shift: best.shift, sx: best.sx } : null;
}

/**
 * Detects a true globe horizontal wrap discontinuity in zoom-invariant world space
 * (horizontal delta > half a world width), preserving legitimate long-range Pacific legs at all zooms.
 */
export function isWorldWrapSeam(worldX0: number, worldX1: number): boolean {
  return Math.abs(worldX1 - worldX0) > WORLD_W * 0.5;
}

/**
 * Returns the horizontally wrapped world-X copy of `targetWx` closest to `currentCenterWx`,
 * ensuring camera flights across the ±180° Pacific antimeridian (or after multi-globe pans)
 * always travel along the shortest path instead of spinning across the entire planet.
 */
export function computeShortestWrapWorldX(targetWx: number, currentCenterWx: number): number {
  if (!Number.isFinite(targetWx) || !Number.isFinite(currentCenterWx)) return targetWx;
  return targetWx + Math.round((currentCenterWx - targetWx) / WORLD_W) * WORLD_W;
}

/**
 * Clamps vertical D3 zoom translation y while leaving horizontal x unconstrained
 * for seamless 360-degree globe wrapping, preventing dragging into empty polar void.
 */
export function constrainVerticalPanY(
  y: number,
  k: number,
  viewportHeight: number,
  padPx = 140
): number {
  if (!Number.isFinite(viewportHeight) || viewportHeight < 100) return y;
  const scaledH = WORLD_H * k;
  const pad = Math.min(padPx, viewportHeight * 0.28);
  const minY = Math.min(viewportHeight - scaledH, 0) - pad;
  const maxY = Math.max(viewportHeight - scaledH, 0) + pad;
  return clamp(y, minY, maxY);
}

export interface MinimapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Projects a world-space viewport box onto minimap canvas pixels with exact vertical clipping
 * and a single seamless full-width rectangle whenever >= 1 full globe is visible.
 */
export function computeMinimapRects(
  vp: { wx: number; wy: number; ww: number; wh: number },
  miniWidthPx: number,
  miniHeightPx: number
): MinimapRect[] {
  const sx = miniWidthPx / WORLD_W;
  const sy = miniHeightPx / WORLD_H;

  const rawY0 = clamp(vp.wy * sy, 0, miniHeightPx);
  const rawY1 = clamp((vp.wy + vp.wh) * sy, 0, miniHeightPx);
  const h = Math.max(2, rawY1 - rawY0);
  const y = Math.min(rawY0, Math.max(0, miniHeightPx - h));

  if (vp.ww >= WORLD_W - 1e-3) {
    return [{ x: 0, y, w: miniWidthPx, h }];
  }

  const normWx = ((vp.wx % WORLD_W) + WORLD_W) % WORLD_W;
  const bx = normWx * sx;
  const bw = Math.max(4, vp.ww * sx);
  if (bx + bw <= miniWidthPx) {
    return [{ x: bx, y, w: bw, h }];
  }
  const rightW = Math.max(1, miniWidthPx - bx);
  const leftW = Math.max(1, bx + bw - miniWidthPx);
  return [
    { x: bx, y, w: rightW, h },
    { x: 0, y, w: leftW, h },
  ];
}

export type MinimapStrokeSegment = [x1: number, y1: number, x2: number, y2: number];

/**
 * Generates inset stroke segments for minimap viewport rectangle(s).
 * When split across the ±180° Pacific antimeridian (`rects.length === 2`), omits the interior
 * vertical seam walls at x=miniW (right half) and x=0 (left half) for clean open brackets.
 */
export function buildMinimapStrokeEdges(
  rects: readonly MinimapRect[],
  miniW: number,
  miniH: number,
  inset = 1.2
): MinimapStrokeSegment[] {
  const segs: MinimapStrokeSegment[] = [];
  const isSplit = rects.length === 2;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const omitRight = isSplit && i === 0;
    const omitLeft = isSplit && i === 1;
    const x0 = omitLeft ? 0 : clamp(r.x, inset, miniW - inset);
    const x1 = omitRight ? miniW : clamp(r.x + r.w, inset, miniW - inset);
    const y0 = clamp(r.y, inset, miniH - inset);
    const y1 = clamp(r.y + r.h, inset, miniH - inset);
    segs.push([x0, y0, x1, y0]);
    segs.push([x0, y1, x1, y1]);
    if (!omitLeft) segs.push([x0, y0, x0, y1]);
    if (!omitRight) segs.push([x1, y0, x1, y1]);
  }
  return segs;
}

/**
 * Adaptive polling backoff for TacticalMinimap: active 80ms (~12.5Hz) while viewport moves,
 * relaxing to 250ms (4Hz) after `threshold` consecutive stationary ticks.
 */
export function computeMinimapPollDelayMs(
  idleTicks: number,
  activeMs = 80,
  idleMs = 250,
  threshold = 5
): number {
  return idleTicks >= threshold ? idleMs : activeMs;
}
