import { haversineKm, kmToMiles, kmToNauticalMiles, normalizeLon } from '../map/projection';
import { clamp } from './time';

export interface RangeBenchmark {
  id: string;
  name: string;
  shortName: string;
  role: string;
  radiusKm: number;
  note: string;
}

export const WW2_RANGE_BENCHMARKS: RangeBenchmark[] = [
  { id: 'panzer-iv', name: 'Panzer IV Tank', shortName: 'Panzer IV', role: 'Road Range', radiusKm: 200, note: 'Single-tank fuel reach' },
  { id: 'spitfire', name: 'Spitfire Mk V', shortName: 'Spitfire', role: 'Combat Radius', radiusKm: 390, note: 'Cross-Channel escort limit' },
  { id: 'p51d', name: 'P-51D Mustang', shortName: 'P-51D', role: 'Escort Radius', radiusKm: 1370, note: 'UK → Berlin & back' },
  { id: 'b17', name: 'B-17G Bomber', shortName: 'B-17G', role: 'Combat Radius', radiusKm: 1450, note: 'Loaded bombing mission' },
  { id: 'b29', name: 'B-29 Superfortress', shortName: 'B-29', role: 'Combat Radius', radiusKm: 2600, note: 'Tinian → Tokyo & back' },
  { id: 'uboat', name: 'Type VII U-Boat', shortName: 'U-Boat VII', role: 'Patrol Range', radiusKm: 15100, note: 'Trans-Atlantic wolfpack' },
];

export interface RouteMetrics {
  segmentKm: number[];
  totalKm: number;
  totalMiles: number;
  totalNauticalMiles: number;
  benchmarks: { item: RangeBenchmark; withinRange: boolean }[];
}

/**
 * Normalizes a clicked map coordinate from any horizontally wrapped globe tile
 * into canonical lon [-180, 180] and valid Miller projection lat [-62, 78].
 */
export function normalizeRulerPoint(rawLon: number, rawLat: number): [number, number] {
  const lon = Number.isFinite(rawLon) ? normalizeLon(rawLon) : 0;
  const lat = Number.isFinite(rawLat) ? clamp(rawLat, -62, 78) : 0;
  return [lon, lat];
}

export function computeRouteMetrics(points: [number, number][]): RouteMetrics {
  const segmentKm: number[] = [];
  let totalKm = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const d = haversineKm(points[i], points[i + 1]);
    segmentKm.push(d);
    totalKm += d;
  }
  return {
    segmentKm,
    totalKm,
    totalMiles: kmToMiles(totalKm),
    totalNauticalMiles: kmToNauticalMiles(totalKm),
    benchmarks: WW2_RANGE_BENCHMARKS.map((item) => ({
      item,
      withinRange: totalKm > 0 && totalKm <= item.radiusKm,
    })),
  };
}
