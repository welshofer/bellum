import type { FrontlineTrack } from '../data/frontlines';
import { lerp } from '../utils/time';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from './constants';

export interface ProjectedKeyframe {
  day: number;
  pts: [number, number][];
}

export type WorldBBox = [minX: number, minY: number, maxX: number, maxY: number];

/** Computes the tight [minX, minY, maxX, maxY] bounding box of projected 2D world points. */
export function computePointsBBox(pts: readonly [number, number][], pad = 0): WorldBBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0];
    const y = pts[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (minX === Infinity) return [0, 0, 0, 0];
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

/** Fast axis-aligned bounding-box overlap test for viewport frustum culling. */
export function bboxesIntersect(a: WorldBBox, b: WorldBBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/** Fast point-in-bbox test with optional world-space radial padding for circular overlays. */
export function isPointInBBox(
  pt: readonly [number, number],
  box: WorldBBox,
  pad = 0
): boolean {
  return (
    pt[0] + pad >= box[0] &&
    pt[0] - pad <= box[2] &&
    pt[1] + pad >= box[1] &&
    pt[1] - pad <= box[3]
  );
}

/** Tests whether a horizontal world-space band [bandMinY, bandMaxY] intersects the viewport vertically. */
export function isVerticalBandVisible(
  bandMinY: number,
  bandMaxY: number,
  viewMinY: number,
  viewMaxY: number
): boolean {
  return bandMinY <= viewMaxY && bandMaxY >= viewMinY;
}

/** Merges multiple world-space bounding boxes into one tight enclosing WorldBBox. */
export function mergeWorldBBoxes(boxes: readonly WorldBBox[]): WorldBBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b[0] < minX) minX = b[0];
    if (b[1] < minY) minY = b[1];
    if (b[2] > maxX) maxX = b[2];
    if (b[3] > maxY) maxY = b[3];
  }
  return [minX, minY, maxX, maxY];
}

export function createHatchPattern(
  color: string,
  spacing = 8,
  lineWidth = 1.5,
  angleDeg = -45
): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = spacing * 2;
  c.height = spacing * 2;
  const g = c.getContext('2d');
  if (!g) return null;
  g.strokeStyle = color;
  g.lineWidth = lineWidth;
  g.beginPath();
  if (angleDeg < 0) {
    g.moveTo(-spacing, spacing * 2);
    g.lineTo(spacing * 2, -spacing);
    g.moveTo(0, spacing * 3);
    g.lineTo(spacing * 3, 0);
    g.moveTo(-spacing, spacing);
    g.lineTo(spacing, -spacing);
  } else {
    g.moveTo(-spacing, -spacing);
    g.lineTo(spacing * 2, spacing * 2);
    g.moveTo(spacing, -spacing);
    g.lineTo(spacing * 3, spacing);
    g.moveTo(-spacing, spacing);
    g.lineTo(spacing, spacing * 3);
  }
  g.stroke();
  return g.createPattern(c, 'repeat');
}

export interface ScreenLabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Applies an inverse-zoom transform (1 / clamp(k, 0.75, 24)) to cached world-space CanvasPatterns
 * so diagonal occupation hatching keeps crisp, constant screen density at every zoom level.
 */
export function applyPatternZoomScale(
  patterns: Record<string, CanvasPattern | null | undefined>,
  zoomK: number
): number {
  const safeK = Number.isFinite(zoomK) ? Math.max(0.75, Math.min(24, zoomK)) : 1;
  const inv = 1 / safeK;
  const matrix: DOMMatrix2DInit =
    typeof DOMMatrix !== 'undefined'
      ? new DOMMatrix().scale(inv, inv)
      : { a: inv, b: 0, c: 0, d: inv, e: 0, f: 0 };
  for (const key in patterns) {
    const pat = patterns[key];
    if (pat && typeof pat.setTransform === 'function') {
      pat.setTransform(matrix);
    }
  }
  return inv;
}

/**
 * Greedy screen-space AABB collision check for cartographic labels.
 * Returns true and records `box` when unobstructed; returns false if overlapping any placed box.
 */
export function tryPlaceScreenLabelBox(
  box: ScreenLabelBox,
  placed: ScreenLabelBox[],
  pad = 2
): boolean {
  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    if (
      box.x - pad < p.x + p.w + pad &&
      box.x + box.w + pad > p.x - pad &&
      box.y - pad < p.y + p.h + pad &&
      box.y + box.h + pad > p.y - pad
    ) {
      return false;
    }
  }
  placed.push(box);
  return true;
}

export interface StaggeredPillPlacement {
  x: number;
  y: number;
  needsLeader: boolean;
}

/**
 * Places a screen-space label pill around an anchor without overlapping any box in `placed`.
 * Tries centered vertical primary slots first (`needsLeader: false`), then fans horizontally
 * and diagonally (`needsLeader: true`) so dense clusters remain readable with a leader line
 * instead of silently vanishing after 3 vertical collisions.
 */
export function placeStaggeredPillBox(
  anchorX: number,
  anchorY: number,
  w: number,
  h: number,
  primaryCandidateYs: readonly number[],
  placed: ScreenLabelBox[],
  pad = 2
): StaggeredPillPlacement | null {
  const baseX = anchorX - w / 2;
  for (let i = 0; i < primaryCandidateYs.length; i++) {
    const cy = primaryCandidateYs[i];
    if (tryPlaceScreenLabelBox({ x: baseX, y: cy, w, h }, placed, pad)) {
      return { x: baseX, y: cy, needsLeader: false };
    }
  }
  const colShift = Math.ceil(w + Math.max(10, pad * 2 + 6));
  const rowStep = h + Math.max(6, pad * 2 + 2);
  const refY = primaryCandidateYs[0] ?? anchorY - h - 10;
  const radialOffsets: readonly [number, number][] = [
    [colShift, refY],
    [-colShift, refY],
    [colShift, refY + rowStep],
    [-colShift, refY + rowStep],
    [colShift, refY - rowStep],
    [-colShift, refY - rowStep],
    [0, refY - rowStep * 2],
    [0, anchorY + rowStep + 10],
  ];
  for (let i = 0; i < radialOffsets.length; i++) {
    const [dx, cy] = radialOffsets[i];
    const cx = anchorX + dx - w / 2;
    if (tryPlaceScreenLabelBox({ x: cx, y: cy, w, h }, placed, pad)) {
      return { x: cx, y: cy, needsLeader: true };
    }
  }
  return null;
}

/**
 * Resolves overlapping screen-space military unit positions by running pairwise unit-unit
 * separation FIRST and Priority-1 active battle-anchor clearance SECOND in every pass
 * so unit repulsion never shoves counters back onto battle starbursts.
 */
export function solveUnitCollisions(
  units: { x: number; y: number }[],
  battleAnchors: readonly { x: number; y: number; r: number }[],
  minDist: number,
  iterations = 6
): void {
  const pushClearOfBattles = (strength: number) => {
    for (let ui = 0; ui < units.length; ui++) {
      const uItem = units[ui];
      for (let bi = 0; bi < battleAnchors.length; bi++) {
        const ba = battleAnchors[bi];
        const dx = uItem.x - ba.x;
        const dy = uItem.y - (ba.y - 6);
        const d = Math.hypot(dx, dy);
        const keepClear = ba.r + 16;
        if (d < keepClear) {
          const push = (keepClear - d) * strength;
          if (d > 0.01) {
            uItem.x += (dx / d) * push;
            uItem.y += (dy / d) * push;
          } else {
            uItem.y += keepClear * strength;
          }
        }
      }
    }
  };

  for (let iter = 0; iter < iterations; iter++) {
    // 1. Repel units away from each other
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i];
        const b = units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < minDist && d > 0.01) {
          const push = (minDist - d) * 0.46;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        } else if (d <= 0.01) {
          a.x -= 10;
          b.x += 10;
        }
      }
    }
    // 2. Enforce Priority-1 battle-anchor clearance AFTER pairwise repulsion
    pushClearOfBattles(0.65);
  }
  // Final hard pass guarantees no unit finishes inside a Priority-1 battle keep-out radius
  pushClearOfBattles(1.0);
}

/**
 * Staggers closely-spaced D-Day Normandy beach callouts vertically so all 5 beaches
 * (Utah, Omaha, Gold, Juno, Sword) remain legible simultaneously at k >= 4.2.
 */
export function computeStaggeredBeachYOffset(index: number): number {
  return index % 2 === 0 ? -15 : -30;
}

export interface BeachCalloutInput {
  x: number;
  y: number;
  width: number;
}

export interface BeachCalloutPosition {
  labelX: number;
  labelY: number;
  width: number;
}

/**
 * Fans closely spaced D-Day Normandy beach callout pills across two staggered rows
 * so adjacent labels never collide at any zoom level. When `placed` is provided,
 * shifts the coherent 2-row cluster across candidate bands above/below the shoreline
 * to stay clear of reserved battle pills and classroom pins while preserving all 5 labels.
 */
export function computeBeachCalloutPositions(
  beaches: readonly BeachCalloutInput[],
  minGap = 4,
  placed?: readonly ScreenLabelBox[],
  pillH = 12
): BeachCalloutPosition[] {
  const result: BeachCalloutPosition[] = new Array(beaches.length);
  const rows: number[][] = [[], []];
  for (let i = 0; i < beaches.length; i++) {
    rows[i % 2].push(i);
  }

  const rowXByIdx: number[] = new Array(beaches.length);
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const indices = rows[rowIdx].slice().sort((a, b) => beaches[a].x - beaches[b].x);
    if (indices.length === 0) continue;

    const placedX: number[] = new Array(indices.length);
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      let cx = beaches[idx].x;
      if (k > 0) {
        const prevIdx = indices[k - 1];
        const minCx = placedX[k - 1] + (beaches[prevIdx].width + beaches[idx].width) * 0.5 + minGap;
        if (cx < minCx) cx = minCx;
      }
      placedX[k] = cx;
    }

    // Re-center fanned row symmetrically around the mean anchor X
    let anchorSum = 0;
    let placedSum = 0;
    for (let k = 0; k < indices.length; k++) {
      anchorSum += beaches[indices[k]].x;
      placedSum += placedX[k];
    }
    const shiftX = (anchorSum - placedSum) / indices.length;
    for (let k = 0; k < indices.length; k++) {
      rowXByIdx[indices[k]] = placedX[k] + shiftX;
    }
  }

  const safePillH = Number.isFinite(pillH) ? Math.max(8, pillH) : 12;
  let maxCrossRowDy = 0;
  for (let i = 0; i < beaches.length; i++) {
    for (let j = i + 1; j < beaches.length; j++) {
      if (i % 2 === j % 2) continue;
      const halfSpan = (beaches[i].width + beaches[j].width) * 0.5;
      if (Math.abs(rowXByIdx[i] - rowXByIdx[j]) < halfSpan) {
        const dy = Math.abs(beaches[i].y - beaches[j].y);
        if (dy > maxCrossRowDy) maxCrossRowDy = dy;
      }
    }
  }
  const rowStep = Math.max(15, Math.ceil(safePillH + 2 + maxCrossRowDy));
  let chosenOffsets: readonly [number, number] = [
    computeStaggeredBeachYOffset(0),
    computeStaggeredBeachYOffset(1),
  ];

  if (placed && placed.length > 0 && beaches.length > 0) {
    const candidates: readonly (readonly [number, number])[] = [
      [chosenOffsets[0], chosenOffsets[1]],
      [15, 15 + rowStep],
      [-15 - rowStep - 4, -15 - rowStep * 2 - 4],
      [15 + rowStep + 4, 15 + rowStep * 2 + 4],
      [-15 - rowStep * 2 - 8, -15 - rowStep * 3 - 8],
      [15 + rowStep * 2 + 8, 15 + rowStep * 3 + 8],
    ];
    const pad = 2;
    let bestHits = Infinity;
    for (let c = 0; c < candidates.length; c++) {
      const cand = candidates[c];
      let hits = 0;
      for (let i = 0; i < beaches.length; i++) {
        const bx = rowXByIdx[i] - beaches[i].width * 0.5;
        const by = beaches[i].y + cand[i % 2] - safePillH * 0.5;
        const bw = beaches[i].width;
        for (let p = 0; p < placed.length; p++) {
          const ob = placed[p];
          if (
            bx - pad < ob.x + ob.w + pad &&
            bx + bw + pad > ob.x - pad &&
            by - pad < ob.y + ob.h + pad &&
            by + safePillH + pad > ob.y - pad
          ) {
            hits++;
            break;
          }
        }
      }
      if (hits < bestHits) {
        bestHits = hits;
        chosenOffsets = cand;
        if (hits === 0) break;
      }
    }
  }

  for (let i = 0; i < beaches.length; i++) {
    result[i] = {
      labelX: rowXByIdx[i],
      labelY: beaches[i].y + chosenOffsets[i % 2],
      width: beaches[i].width,
    };
  }
  return result;
}

/**
 * Samples a quadratic Bezier curve from p0 through control point ctrl to p1
 * into `segments + 1` points for accurate polyline hit-testing along curved flight arcs.
 */
export function sampleQuadraticArc(
  p0: [number, number],
  ctrl: [number, number],
  p1: [number, number],
  segments = 10
): [number, number][] {
  const n = Math.max(2, Math.min(32, Math.floor(segments)));
  const out: [number, number][] = new Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const inv = 1 - u;
    out[i] = [
      inv * inv * p0[0] + 2 * inv * u * ctrl[0] + u * u * p1[0],
      inv * inv * p0[1] + 2 * inv * u * ctrl[1] + u * u * p1[1],
    ];
  }
  return out;
}

/**
 * Precomputes cumulative Euclidean arc lengths for a projected 2D polyline so
 * animated convoys and tracers travel at constant geometric speed across uneven vertices.
 */
export function buildPolylineCumLengths(pts: readonly [number, number][]): number[] {
  const n = pts.length;
  if (n === 0) return [];
  const cum: number[] = new Array(n);
  cum[0] = 0;
  for (let i = 1; i < n; i++) {
    cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return cum;
}

/**
 * Samples a projected 2D polyline at normalized arc-length fraction `fraction` ∈ [0, 1]
 * in O(log N) using precomputed `cumLengths`.
 */
export function samplePolylineAtFraction(
  pts: readonly [number, number][],
  cumLengths: readonly number[],
  fraction: number
): [number, number] {
  const n = pts.length;
  if (n === 0) return [0, 0];
  if (n === 1) return [pts[0][0], pts[0][1]];
  const totalLen = cumLengths[n - 1] ?? 0;
  if (!Number.isFinite(totalLen) || totalLen <= 1e-9) {
    return [pts[0][0], pts[0][1]];
  }
  const f = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  if (f <= 0) return [pts[0][0], pts[0][1]];
  if (f >= 1) return [pts[n - 1][0], pts[n - 1][1]];

  const target = f * totalLen;
  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cumLengths[mid] <= target && target <= cumLengths[mid + 1]) {
      lo = mid;
      break;
    }
    if (cumLengths[mid + 1] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  const segIdx = Math.max(0, Math.min(n - 2, lo));
  const segLen = Math.max(1e-9, cumLengths[segIdx + 1] - cumLengths[segIdx]);
  const u = (target - cumLengths[segIdx]) / segLen;
  return [
    lerp(pts[segIdx][0], pts[segIdx + 1][0], u),
    lerp(pts[segIdx][1], pts[segIdx + 1][1], u),
  ];
}

export function makePolyPath2D(pts: [number, number][]): Path2D {
  const p = new Path2D();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) p.moveTo(pts[i][0], pts[i][1]);
    else p.lineTo(pts[i][0], pts[i][1]);
  }
  p.closePath();
  return p;
}

/** Taut closed Catmull-Rom cubic Bezier spline so morphing frontlines flow organically like ink. */
export function traceSmoothClosedSpline(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  tension = 0.42
): void {
  const n = pts.length;
  if (n < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const s = tension / 6;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const cp1x = p1[0] + (p2[0] - p0[0]) * s;
    const cp1y = p1[1] + (p2[1] - p0[1]) * s;
    const cp2x = p2[0] - (p3[0] - p1[0]) * s;
    const cp2y = p2[1] - (p3[1] - p1[1]) * s;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
  }
  ctx.closePath();
}

export function pointInRing(pt: [number, number], ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Smoothly interpolates projected frontline keyframe points at any fractional day using binary search. */
export function sampleProjectedKeyframes(
  kfs: ProjectedKeyframe[],
  day: number,
  smoothWeight = 0.38
): [number, number][] {
  const count = kfs.length;
  if (count === 0) return [];
  if (day <= kfs[0].day) return kfs[0].pts;
  if (day >= kfs[count - 1].day) return kfs[count - 1].pts;

  // Binary search for largest i with kfs[i].day <= day
  let lo = 0;
  let hi = count - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (kfs[mid].day <= day && day <= kfs[mid + 1].day) {
      lo = mid;
      break;
    }
    if (kfs[mid].day < day) lo = mid + 1;
    else hi = mid - 1;
  }

  const k0 = kfs[lo];
  const k1 = kfs[Math.min(count - 1, lo + 1)];
  const rawU = k1.day === k0.day ? 1 : (day - k0.day) / (k1.day - k0.day);
  const smoothU = rawU * rawU * (3 - 2 * rawU);
  const u = rawU * (1 - smoothWeight) + smoothU * smoothWeight;
  const len = Math.min(k0.pts.length, k1.pts.length);
  const arr: [number, number][] = new Array(len);
  for (let j = 0; j < len; j++) {
    arr[j] = [lerp(k0.pts[j][0], k1.pts[j][0], u), lerp(k0.pts[j][1], k1.pts[j][1], u)];
  }
  return arr;
}

export interface GhostOutlineEntry {
  trackId: string;
  controller: FrontlineTrack['controller'];
  pts: [number, number][];
  bbox: WorldBBox;
  color: string;
  isOcean: boolean;
}

/** Validated FRONTLINE_TRACKS IDs contributing to each multi-date ghost comparison benchmark. */
export const GHOST_TRACK_IDS_BY_BENCHMARK: Record<GhostBenchmarkId, readonly string[]> = {
  'barbarossa-1941': [
    'eastern-front-axis',
    'blitzkrieg-west-1940',
    'north-africa-axis-1940-43',
    'china-japan-1931-45',
  ],
  'peak-1942': [
    'eastern-front-axis',
    'blitzkrieg-west-1940',
    'north-africa-axis-1940-43',
    'china-japan-1931-45',
    'se-asia-burma-singapore-1941-45',
    'pacific-japan-perimeter-1941-45',
  ],
  'dday-1944': [
    'eastern-front-axis',
    'blitzkrieg-west-1940',
    'western-allies-1944-45',
    'italian-front-1943-45',
    'china-japan-1931-45',
    'se-asia-burma-singapore-1941-45',
    'pacific-japan-perimeter-1941-45',
  ],
  'veday-1945': [
    'western-allies-1944-45',
    'red-army-final-1945',
    'china-japan-1931-45',
    'se-asia-burma-singapore-1941-45',
    'pacific-japan-perimeter-1941-45',
  ],
};

export interface PrebakedGhostSourceTrack {
  track: FrontlineTrack;
  startDay: number;
  endDay: number;
  keyframes: ProjectedKeyframe[];
}

export function buildGhostOutlinesByBenchmark(
  tracks: readonly PrebakedGhostSourceTrack[]
): Record<GhostBenchmarkId, GhostOutlineEntry[]> {
  const ghostOutlinesByBenchmark: Record<GhostBenchmarkId, GhostOutlineEntry[]> = {
    'barbarossa-1941': [],
    'peak-1942': [],
    'dday-1944': [],
    'veday-1945': [],
  };
  for (const bm of GHOST_BENCHMARKS) {
    const allowedIds = new Set(GHOST_TRACK_IDS_BY_BENCHMARK[bm.id]);
    const out: GhostOutlineEntry[] = [];
    for (const item of tracks) {
      if (!allowedIds.has(item.track.id)) continue;
      if (bm.day < item.startDay || bm.day > item.endDay) continue;
      const pts = sampleProjectedKeyframes(item.keyframes, bm.day, 0);
      if (pts.length < 3) continue;
      const color =
        item.track.controller === 'japan'
          ? '#ff9e52'
          : item.track.controller === 'western_allies'
          ? '#7ec4ff'
          : item.track.controller === 'ussr'
          ? '#5ee8a7'
          : '#ff6b72';
      out.push({
        trackId: item.track.id,
        controller: item.track.controller,
        pts,
        bbox: computePointsBBox(pts, 18),
        color,
        isOcean: !!item.track.oceanPerimeter,
      });
    }
    ghostOutlinesByBenchmark[bm.id] = out;
  }
  return ghostOutlinesByBenchmark;
}
