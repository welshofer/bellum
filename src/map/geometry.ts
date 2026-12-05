import { lerp } from '../utils/time';

export interface ProjectedKeyframe {
  day: number;
  pts: [number, number][];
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
    g.moveTo(-spacing * 2, spacing);
    g.lineTo(spacing, -spacing * 2);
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
