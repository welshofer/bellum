import { BattleEvent } from '../types/ww2';
import { MAX_DAY, MIN_DAY, TOTAL_DAYS, parseDateToDay } from './time';

export interface IntensityBucket {
  pct: number;
  widthPct: number;
  intensity: number; // Normalized 0..1
}

/**
 * Computes a normalized combat-tempo intensity profile across 1931–1946
 * from all tracked historical battles and turning points (weighted by importance).
 */
export function buildWarIntensityProfile(
  events: readonly BattleEvent[],
  buckets = 64
): IntensityBucket[] {
  const safeBuckets = Number.isFinite(buckets)
    ? Math.min(256, Math.max(8, Math.floor(buckets)))
    : 64;
  const parsed = events.map((e) => ({
    s: parseDateToDay(e.date),
    e: parseDateToDay(e.endDate),
    w: e.importance === 3 ? 2.2 : e.importance === 2 ? 1.2 : 0.7,
  }));

  const raw: number[] = new Array(safeBuckets).fill(0);
  const bucketDays = TOTAL_DAYS / safeBuckets;
  let maxVal = 0.001;

  for (let i = 0; i < safeBuckets; i++) {
    const bStart = MIN_DAY + i * bucketDays;
    const bEnd = bStart + bucketDays;
    let sum = 0;
    for (const ev of parsed) {
      if (ev.e >= bStart && ev.s <= bEnd) {
        sum += ev.w;
      }
    }
    raw[i] = sum;
    if (sum > maxVal) maxVal = sum;
  }

  // Subtle 3-tap smoothing so intensity swells organically
  const widthPct = 100 / safeBuckets;
  return raw.map((val, i) => {
    const prev = i > 0 ? raw[i - 1] : val;
    const next = i < safeBuckets - 1 ? raw[i + 1] : val;
    const smooth = (prev * 0.2 + val * 0.6 + next * 0.2) / maxVal;
    return {
      pct: i * widthPct,
      widthPct,
      intensity: Math.max(0, Math.min(1, Number(smooth.toFixed(3)))),
    };
  });
}

export function intensityToColor(intensity: number): string {
  if (intensity >= 0.72) return 'rgba(235, 76, 78, 0.72)';
  if (intensity >= 0.42) return 'rgba(240, 146, 66, 0.58)';
  if (intensity >= 0.16) return 'rgba(218, 178, 86, 0.40)';
  return 'rgba(130, 150, 175, 0.12)';
}

export function getTimelineDayPct(day: number): number {
  if (!Number.isFinite(day)) return 0;
  return Math.max(0, Math.min(100, ((day - MIN_DAY) / (MAX_DAY - MIN_DAY)) * 100));
}
