import {
  RangeBenchmark,
  RouteMetrics,
  buildGeodesicRangeRingSegments,
  computeRouteMetrics,
} from '../utils/ruler';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { ScreenLabelBox, placeStaggeredPillBox, tryPlaceScreenLabelBox } from './geometry';
import {
  PROJECT_LAT_MAX,
  PROJECT_LAT_MIN,
  interpolateGreatCircle,
  kmToMiles,
  projectGlobal,
} from './projection';

/**
 * Resolves theme-aware pill stroke, pill text, and dashed ring stroke colors for Tactical Range Rings
 * so Archival Parchment uses warm antique brass/ink while Obsidian/Projector keep crisp cyan.
 */
export function resolveRangeRingPillColors(mapTheme: MapThemeId = 'obsidian'): {
  stroke: string;
  text: string;
  ringStroke: string;
} {
  const theme = getMapTheme(mapTheme);
  if (mapTheme === 'parchment') {
    return {
      stroke: theme.pillBorder,
      text: theme.pillText,
      ringStroke: 'rgba(232, 196, 126, 0.90)',
    };
  }
  return {
    stroke: 'rgba(110, 214, 255, 0.78)',
    text: '#c4ecff',
    ringStroke: 'rgba(110, 214, 255, 0.88)',
  };
}

/**
 * Computes the screen-space top y coordinate for a geodesic range-ring callout pill.
 * Places the pill cleanly above the ring's northern apex unless doing so would clip
 * beneath TopBar (< topClearancePx), flipping below apexY + 6 (clamped >= topClearancePx).
 */
export function computeRangeRingPillY(
  apexY: number,
  pillH: number,
  topClearancePx = 62
): number {
  const safeApex = Number.isFinite(apexY) ? apexY : topClearancePx;
  const safeH = Number.isFinite(pillH) && pillH > 0 ? pillH : 18;
  const aboveY = safeApex - safeH - 6;
  if (aboveY < topClearancePx) {
    return Math.max(topClearancePx, safeApex + 6);
  }
  return aboveY;
}

export interface DrawRulerParams {
  ctx: CanvasRenderingContext2D;
  points: [number, number][];
  activeRangeBenchmark?: RangeBenchmark | null;
  mapTheme?: MapThemeId;
  overlayTileShifts: number[];
  toScreenShift: (worldPt: [number, number], shift: number) => [number, number];
  onScreen: (x: number, y: number, pad?: number) => boolean;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
  placedLabels?: ScreenLabelBox[];
}

export interface CachedRulerGeometry {
  key: string;
  metrics: RouteMetrics;
  worldArcs: [number, number][][];
  worldPins: [number, number][];
  segLabels: string[];
  polarClippedSegments: boolean[];
}

let cachedRulerGeometry: CachedRulerGeometry | null = null;
let cachedRangeRing: { key: string; segments: [number, number][][] } | null = null;

function getCachedRangeRingSegments(
  center: [number, number],
  radiusKm: number
): [number, number][][] {
  const key = `${center[0].toFixed(4)},${center[1].toFixed(4)}|${radiusKm}`;
  if (cachedRangeRing && cachedRangeRing.key === key) {
    return cachedRangeRing.segments;
  }
  const segments = buildGeodesicRangeRingSegments(center, radiusKm, 4);
  cachedRangeRing = { key, segments };
  return segments;
}

export function buildRulerPointsKey(points: readonly [number, number][]): string {
  if (points.length === 0) return '';
  const parts: string[] = new Array(points.length);
  for (let i = 0; i < points.length; i++) {
    parts[i] = `${points[i][0].toFixed(4)},${points[i][1].toFixed(4)}`;
  }
  return parts.join(';');
}

/**
 * Memoizes route metrics and world-space projected great-circle polylines so
 * 60fps Canvas redraws perform zero redundant geodesic trig or allocations when waypoints are static.
 */
export function getCachedRulerGeometry(points: [number, number][]): CachedRulerGeometry {
  const key = buildRulerPointsKey(points);
  if (cachedRulerGeometry && cachedRulerGeometry.key === key) {
    return cachedRulerGeometry;
  }

  const metrics = computeRouteMetrics(points);
  const worldArcs: [number, number][][] = [];
  const segLabels: string[] = [];
  const polarClippedSegments: boolean[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const arc = interpolateGreatCircle(points[i], points[i + 1], 28);
    const polarClipped = arc.some(([, la]) => la > PROJECT_LAT_MAX || la < PROJECT_LAT_MIN);
    polarClippedSegments.push(polarClipped);
    worldArcs.push(arc.map(([lo, la]) => projectGlobal(lo, la)));
    const rawKm = metrics.segmentKm[i];
    const segKm = Math.round(rawKm);
    const segMi = Math.round(kmToMiles(rawKm));
    segLabels.push(
      `${segKm.toLocaleString()} km (${segMi.toLocaleString()} mi)${polarClipped ? ' · Polar' : ''}`
    );
  }
  const worldPins = points.map(([lo, la]) => projectGlobal(lo, la));

  cachedRulerGeometry = { key, metrics, worldArcs, worldPins, segLabels, polarClippedSegments };
  return cachedRulerGeometry;
}

/**
 * Tests whether a projected screen-space polyline's bounding box intersects the viewport
 * (handling long segments whose endpoints lie outside the screen while the arc crosses through).
 */
export function isScreenPolylineVisible(
  screenPts: readonly [number, number][],
  onScreen: (x: number, y: number, pad?: number) => boolean,
  pad = 80
): boolean {
  if (screenPts.length === 0) return false;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < screenPts.length; i++) {
    const x = screenPts[i][0];
    const y = screenPts[i][1];
    if (onScreen(x, y, pad)) return true;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const cx = minX > 0 ? minX : maxX < 0 ? maxX : 0;
  const cy = minY > 0 ? minY : maxY < 0 ? maxY : 0;
  return onScreen(cx, cy, pad);
}

/**
 * Draws geodesic great-circle distance legs, km/mi segment tags, and numbered pins
 * for the interactive WWII operational range ruler.
 */
export function drawRulerOverlay({
  ctx,
  points,
  activeRangeBenchmark = null,
  mapTheme = 'obsidian',
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  placedLabels,
}: DrawRulerParams): void {
  if (points.length === 0) return;

  const theme = getMapTheme(mapTheme);
  const ringColors = resolveRangeRingPillColors(mapTheme);
  const pillFontPx = Number((9.5 * theme.labelFontScale).toFixed(1));
  const pillFont = `700 ${pillFontPx}px "IBM Plex Mono", monospace`;
  const pillH = Math.round(18 * theme.labelFontScale);
  const { worldArcs, worldPins, segLabels } = getCachedRulerGeometry(points);
  const ringSegments =
    activeRangeBenchmark && points[0]
      ? getCachedRangeRingSegments(points[0], activeRangeBenchmark.radiusKm)
      : null;
  const placedPills: ScreenLabelBox[] = placedLabels ?? [];
  ctx.save();
  for (const shift of overlayTileShifts) {
    // Optional geodesic WWII combat range ring centered on Pin #1
    if (ringSegments && activeRangeBenchmark) {
      let bestLabelPt: [number, number] | null = null;
      for (let si = 0; si < ringSegments.length; si++) {
        const seg = ringSegments[si];
        if (seg.length < 2) continue;
        const screenPts: [number, number][] = new Array(seg.length);
        for (let j = 0; j < seg.length; j++) {
          const sp = toScreenShift(seg[j], shift);
          screenPts[j] = sp;
          if (onScreen(sp[0], sp[1], 10) && (!bestLabelPt || sp[1] < bestLabelPt[1])) {
            bestLabelPt = sp;
          }
        }
        if (!isScreenPolylineVisible(screenPts, onScreen, 80)) continue;

        ctx.beginPath();
        for (let j = 0; j < screenPts.length; j++) {
          if (j === 0) ctx.moveTo(screenPts[j][0], screenPts[j][1]);
          else ctx.lineTo(screenPts[j][0], screenPts[j][1]);
        }
        ctx.strokeStyle = 'rgba(7, 13, 22, 0.68)';
        ctx.lineWidth = 4.2 * theme.strokeBoost;
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.strokeStyle = ringColors.ringStroke;
        ctx.lineWidth = 1.9 * theme.strokeBoost;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (bestLabelPt) {
        const ringLabel = `${activeRangeBenchmark.shortName} · ${activeRangeBenchmark.radiusKm.toLocaleString()} km`;
        ctx.font = pillFont;
        const rtw = measureCached(ctx, ringLabel) + 12;
        const rx = bestLabelPt[0] - rtw / 2;
        const ry = computeRangeRingPillY(bestLabelPt[1], pillH);
        if (tryPlaceScreenLabelBox({ x: rx, y: ry, w: rtw, h: pillH }, placedPills, 2)) {
          ctx.fillStyle = theme.pillBg;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rtw, pillH, 4);
          ctx.fill();
          ctx.strokeStyle = ringColors.stroke;
          ctx.lineWidth = 1 * theme.strokeBoost;
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = ringColors.text;
          ctx.fillText(ringLabel, rx + rtw / 2, ry + pillH / 2);
        }
      }
    }

    for (let i = 0; i < worldArcs.length; i++) {
      const worldArc = worldArcs[i];
      if (worldArc.length < 2) continue;
      const screenPts: [number, number][] = new Array(worldArc.length);
      for (let j = 0; j < worldArc.length; j++) {
        screenPts[j] = toScreenShift(worldArc[j], shift);
      }
      if (!isScreenPolylineVisible(screenPts, onScreen, 80)) continue;

      ctx.beginPath();
      for (let j = 0; j < screenPts.length; j++) {
        const sp = screenPts[j];
        if (j === 0) ctx.moveTo(sp[0], sp[1]);
        else ctx.lineTo(sp[0], sp[1]);
      }
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.78)';
      ctx.lineWidth = 5 * theme.strokeBoost;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.strokeStyle = '#ffd666';
      ctx.lineWidth = 2.4 * theme.strokeBoost;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const mid = screenPts[Math.floor(screenPts.length / 2)];
      const segLabel = segLabels[i];
      ctx.font = pillFont;
      const tw = measureCached(ctx, segLabel) + 12;
      const primaryX = mid[0] - tw / 2;
      const primaryY = mid[1] - Math.round(pillH / 2) - 1;
      const placedPill = tryPlaceScreenLabelBox({ x: primaryX, y: primaryY, w: tw, h: pillH }, placedPills, 3)
        ? { x: primaryX, y: primaryY, needsLeader: false }
        : placeStaggeredPillBox(mid[0], mid[1], tw, pillH, [mid[1] - (pillH + 17), mid[1] + 15], placedPills, 3);
      if (placedPill) {
        const { x: pillX, y: pillY, needsLeader } = placedPill;
        if (needsLeader) {
          const lx = Math.max(pillX, Math.min(mid[0], pillX + tw));
          const ly = Math.max(pillY, Math.min(mid[1], pillY + pillH));
          ctx.beginPath();
          ctx.moveTo(mid[0], mid[1]);
          ctx.lineTo(lx, ly);
          ctx.strokeStyle = 'rgba(255, 214, 102, 0.7)';
          ctx.lineWidth = 1.1 * theme.strokeBoost;
          ctx.stroke();
        }
        ctx.fillStyle = theme.pillBg;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, tw, pillH, 4);
        ctx.fill();
        ctx.strokeStyle = theme.pillBorder;
        ctx.lineWidth = 1 * theme.strokeBoost;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.pillText;
        ctx.fillText(segLabel, pillX + tw / 2, pillY + pillH / 2);
      }
    }

    for (let i = 0; i < worldPins.length; i++) {
      const sp = toScreenShift(worldPins[i], shift);
      if (!onScreen(sp[0], sp[1], 24)) continue;
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0c131d';
      ctx.fill();
      ctx.strokeStyle = '#ffd666';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.font = '700 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff2c2';
      ctx.fillText(String(i + 1), sp[0], sp[1] + 0.5);
    }
  }
  ctx.restore();
}
