import { HitTarget } from './drawOverlays';

const KIND_PRIORITY_BIAS: Record<HitTarget['kind'], number> = {
  battle: 0.0,
  unit: 0.04,
  landmark: 0.08,
  island: 0.12,
  fortification: 0.2,
  air: 0.28,
  naval: 0.34,
  postwar_zone: 0.4,
};

/**
 * Selects the best interactive map target under screen point (x, y) using
 * normalized radial proximity + entity specificity priority.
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
    const dx = x - h.x;
    const dy = y - h.y;
    const distSq = dx * dx + dy * dy;
    const rSq = h.r * h.r;
    if (distSq > rSq) continue;

    const normDist = Math.sqrt(distSq) / Math.max(1, h.r);
    const score = normDist + (KIND_PRIORITY_BIAS[h.kind] ?? 0.5);
    if (score < bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

/**
 * Clamps floating hover tooltip screen coordinates within viewport bounds
 * so tooltips never clip off the right, top, or bottom edge.
 */
export function clampTooltipPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  tipW = 276,
  tipH = 104
): { tx: number; ty: number } {
  const preferRight = x + 16 + tipW <= viewportW - 12;
  const tx = preferRight
    ? Math.max(12, x + 16)
    : Math.max(12, Math.min(viewportW - tipW - 12, x - tipW - 14));
  const ty = Math.max(60, Math.min(viewportH - tipH - 16, y - 68));
  return { tx, ty };
}
