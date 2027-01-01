import { POSTWAR_ZONES } from '../data/frontlines';
import type { PostWarZone } from '../types/ww2';
import { HitTarget } from './drawOverlays';
import { pointInRing } from './geometry';

const KIND_PRIORITY_BIAS: Record<HitTarget['kind'], number> = {
  battle: 0.0,
  annotation: 0.02,
  unit: 0.04,
  landmark: 0.08,
  island: 0.12,
  fortification: 0.2,
  uk_site: 0.24,
  pocket: 0.26,
  air: 0.28,
  naval: 0.34,
  arrow: 0.36,
  postwar_zone: 0.4,
};

/**
 * Minimum Euclidean screen distance (px) from point (px, py) to a screen-space polyline.
 */
export function minDistToScreenPolyline(
  px: number,
  py: number,
  pts: readonly [number, number][],
  closed = false
): number {
  if (pts.length === 0) return Infinity;
  if (pts.length === 1) return Math.hypot(px - pts[0][0], py - pts[0][1]);
  let bestSq = Infinity;
  const segCount = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const lenSq = abx * abx + aby * aby;
    let t = 0;
    if (lenSq > 1e-9) {
      t = ((px - a[0]) * abx + (py - a[1]) * aby) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const dx = px - (a[0] + abx * t);
    const dy = py - (a[1] + aby * t);
    const dSq = dx * dx + dy * dy;
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}

/**
 * Selects the best interactive map target under screen point (x, y) using
 * normalized radial/segment/polygon proximity + entity specificity priority.
 * Avoids raw draw-order shadowing when units, battles, landmarks, and routes overlap.
 */
export function pickBestHitTarget(
  targets: readonly HitTarget[],
  x: number,
  y: number
): HitTarget | null {
  let best: HitTarget | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < targets.length; i++) {
    const h = targets[i];
    let normDist = Infinity;

    if (h.worldPolygon && h.worldPolygon.length >= 3 && h.worldTransform && h.worldTransform.k > 0) {
      const { tx, ty, k, shift } = h.worldTransform;
      const wx = (x - tx) / k - shift;
      const wy = (y - ty) / k;
      if (pointInRing([wx, wy], h.worldPolygon)) {
        normDist = 0.55;
      } else {
        const edgeDist = minDistToScreenPolyline(wx, wy, h.worldPolygon, true) * k;
        if (edgeDist <= h.r) {
          normDist = edgeDist / Math.max(1, h.r);
        }
      }
    } else if (h.worldPolyline && h.worldPolyline.length >= 2 && h.worldTransform && h.worldTransform.k > 0) {
      const { tx, ty, k, shift } = h.worldTransform;
      const wx = (x - tx) / k - shift;
      const wy = (y - ty) / k;
      const segDist = minDistToScreenPolyline(wx, wy, h.worldPolyline, false) * k;
      if (segDist <= h.r) {
        normDist = segDist / Math.max(1, h.r);
      }
    } else if (h.polygon && h.polygon.length >= 3) {
      if (pointInRing([x, y], h.polygon)) {
        normDist = 0.55;
      } else {
        const edgeDist = minDistToScreenPolyline(x, y, h.polygon, true);
        if (edgeDist <= h.r) {
          normDist = edgeDist / Math.max(1, h.r);
        }
      }
    } else if (h.polyline && h.polyline.length >= 2) {
      const segDist = minDistToScreenPolyline(x, y, h.polyline, false);
      if (segDist <= h.r) {
        normDist = segDist / Math.max(1, h.r);
      }
    } else {
      const dx = x - h.x;
      const dy = y - h.y;
      const distSq = dx * dx + dy * dy;
      const rSq = h.r * h.r;
      if (distSq <= rSq) {
        normDist = Math.sqrt(distSq) / Math.max(1, h.r);
      }
    }

    if (!Number.isFinite(normDist)) continue;
    const score = normDist + (h.priorityBias ?? KIND_PRIORITY_BIAS[h.kind] ?? 0.5);
    if (score < bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

export interface TooltipInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/**
 * Clamps floating hover tooltip screen coordinates within viewport bounds & HUD insets
 * so tooltips never clip off edges or slide behind open sidebars/timeline bars.
 */
export function clampTooltipPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  tipW = 276,
  tipH = 104,
  insets?: TooltipInsets
): { tx: number; ty: number } {
  const leftEdge = Math.max(12, insets?.left ?? 12);
  const rightEdge = Math.max(leftEdge + tipW, viewportW - Math.max(12, insets?.right ?? 12));
  const topEdge = Math.max(60, insets?.top ?? 60);
  const bottomEdge = Math.max(topEdge + tipH, viewportH - Math.max(16, insets?.bottom ?? 16));

  const preferRight = x + 16 + tipW <= rightEdge;
  const tx = preferRight
    ? Math.max(leftEdge, Math.min(rightEdge - tipW, x + 16))
    : Math.max(leftEdge, Math.min(rightEdge - tipW, x - tipW - 14));
  const ty = Math.max(topEdge, Math.min(bottomEdge - tipH, y - 68));
  return { tx, ty };
}

/**
 * Resolves a Post-War Occupation Zone only when political borders are enabled,
 * the active date is after V-E Day, and the clicked/hovered point lies inside
 * the clipped Germany or Austria national polygon (preventing oversized bounding
 * hulls from hijacking neighboring countries).
 */
export function findClippedPostWarZone(
  lonLat: [number, number],
  opts: {
    day: number;
    veDay: number;
    politicalEnabled: boolean;
    inGermany: boolean;
    inAustria: boolean;
  }
): PostWarZone | null {
  if (!opts.politicalEnabled || opts.day <= opts.veDay) return null;
  if (!opts.inGermany && !opts.inAustria) return null;
  for (const zone of POSTWAR_ZONES) {
    const isAustria = zone.id.includes('austria');
    if (isAustria ? !opts.inAustria : !opts.inGermany) continue;
    if (pointInRing(lonLat, zone.coordinates)) {
      return zone;
    }
  }
  return null;
}

export interface PointerTapState {
  activeIds: Set<number>;
  wasMultiTouch: boolean;
  buttonValid: boolean;
  downPos: { x: number; y: number } | null;
}

export function createPointerTapState(): PointerTapState {
  return {
    activeIds: new Set<number>(),
    wasMultiTouch: false,
    buttonValid: true,
    downPos: null,
  };
}

/**
 * Tracks active pointer IDs and primary-button validity so multi-touch pinch-zoom
 * gestures (>1 active pointer) and non-primary mouse buttons never fire map click actions.
 */
export function recordPointerDown(
  state: PointerTapState,
  ev: { pointerId: number; clientX: number; clientY: number; button: number; pointerType?: string }
): void {
  const isFirst = state.activeIds.size === 0;
  state.activeIds.add(ev.pointerId);
  if (state.activeIds.size > 1) {
    state.wasMultiTouch = true;
    return;
  }
  if (isFirst) {
    state.wasMultiTouch = false;
    state.buttonValid =
      ev.pointerType === 'mouse' ? ev.button === 0 : ev.button === 0 || ev.button === -1;
    state.downPos = state.buttonValid ? { x: ev.clientX, y: ev.clientY } : null;
  }
}

export function recordPointerUp(state: PointerTapState, pointerId: number): void {
  state.activeIds.delete(pointerId);
}

/**
 * Resets pointer tap tracking state completely (e.g. on window blur) so an
 * off-canvas drag or window switch can never leave stale pointerIds latched.
 */
export function resetPointerTapState(state: PointerTapState): void {
  state.activeIds.clear();
  state.wasMultiTouch = false;
  state.buttonValid = true;
  state.downPos = null;
}

/**
 * Evaluates whether a canvas click event represents a clean single-pointer primary tap
 * within `maxDistPx` of pointerdown, consuming and resetting gesture state cleanly.
 */
export function consumePointerClick(
  state: PointerTapState,
  clientX: number,
  clientY: number,
  maxDistPx = 5
): boolean {
  const down = state.downPos;
  const wasMulti = state.wasMultiTouch;
  const validBtn = state.buttonValid;
  state.downPos = null;
  if (state.activeIds.size === 0) {
    state.wasMultiTouch = false;
    state.buttonValid = true;
  }
  if (wasMulti || !validBtn) return false;
  if (down && Math.hypot(clientX - down.x, clientY - down.y) > maxDistPx) {
    return false;
  }
  return true;
}

export interface HistoricalTerritoryPickFlags {
  preBessarabia?: boolean;
  preWinterWarEnd?: boolean;
  hasViennaTransylvania?: boolean;
  hasKarafutoJapan?: boolean;
  inRom1938?: boolean;
  inFin1938?: boolean;
  inTransylvania?: boolean;
  inKarafuto?: boolean;
}

/**
 * Resolves historical territory picking priority in exact reverse drawWorldBase painter's order
 * (Northern Transylvania -> Finnish Karelia -> Romanian Bessarabia -> Austria exclusion ->
 * 1938 Germany -> 1938 Poland Kresy -> Japanese Karafuto/Kurils) so clicks inside visually painted
 * historical borders select the active sovereign rather than underlying modern polygons.
 */
export function resolveHistoricalPickPriority(
  isPostWarEurope: boolean,
  prePolPartition: boolean,
  inGer1938: boolean,
  inPol1938: boolean,
  inAustria = false,
  extra?: HistoricalTerritoryPickFlags
): '276' | '616' | '348' | '246' | '642' | '392' | null {
  if (!isPostWarEurope) {
    if (extra?.hasViennaTransylvania && extra.inTransylvania) return '348';
    if (extra?.preWinterWarEnd && extra.inFin1938) return '246';
    if (extra?.preBessarabia && extra.inRom1938) return '642';
    if (inAustria) return null;
    if (inGer1938) return '276';
    if (prePolPartition && inPol1938) return '616';
  }
  if (extra?.hasKarafutoJapan && extra.inKarafuto) return '392';
  return null;
}

/**
 * Determines whether a stationary hovered tooltip should re-evaluate on an integer-day
 * transition during timeline playback/scrubbing, avoiding redundant per-frame lookups
 * when the date is unchanged or the user is panning, flying, or using a map tool.
 */
export function shouldRefreshHoveredTooltip(params: {
  pointerInside: boolean;
  hasHoverPos: boolean;
  isToolMode: boolean;
  isFlying: boolean;
  lastTooltipDay: number;
  currentIntDay: number;
}): boolean {
  if (!params.pointerInside || !params.hasHoverPos) return false;
  if (params.isToolMode || params.isFlying) return false;
  if (!Number.isFinite(params.currentIntDay)) return false;
  return params.lastTooltipDay !== params.currentIntDay;
}
