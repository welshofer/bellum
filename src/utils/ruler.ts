import * as d3Geo from 'd3-geo';
import {
  WORLD_W,
  clampProjectedLat,
  haversineKm,
  isWorldWrapSeam,
  kmToMiles,
  kmToNauticalMiles,
  normalizeLon,
  projectGlobal,
} from '../map/projection';

export const MAX_RULER_POINTS = 25;
export const EARTH_RADIUS_KM = 6371.0088;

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
 * Converts a surface distance in kilometers to a great-circle angular radius in degrees.
 */
export function kmToGreatCircleDeg(km: number): number {
  if (!Number.isFinite(km) || km <= 0) return 0.1;
  const deg = (km / EARTH_RADIUS_KM) * (180 / Math.PI);
  return Math.max(0.1, Math.min(179.5, deg));
}

/**
 * Generates projected world-space polyline segments for a true spherical geodesic
 * combat range ring centered at `[lon, lat]`, splitting antimeridian seams cleanly
 * so Pacific/Date Line circles never streak across the globe.
 */
export function buildGeodesicRangeRingSegments(
  center: [number, number],
  radiusKm: number,
  precisionDeg = 4
): [number, number][][] {
  const safeCenter = normalizeRulerPoint(center[0], center[1]);
  const deg = kmToGreatCircleDeg(radiusKm);
  const circle = d3Geo.geoCircle().center(safeCenter).radius(deg).precision(precisionDeg)();
  const ring = circle.coordinates?.[0];
  if (!ring || ring.length < 3) return [];

  const segments: [number, number][][] = [];
  let current: [number, number][] = [];
  let prevWorld: [number, number] | null = null;

  for (let i = 0; i < ring.length; i++) {
    const [rawLon, rawLat] = ring[i];
    const worldPt = projectGlobal(normalizeLon(rawLon), clampProjectedLat(rawLat));
    if (prevWorld && isWorldWrapSeam(prevWorld[0], worldPt[0])) {
      // Unwrap step across WORLD_W so segments meet seamlessly at x=0 and x=WORLD_W when tiled
      const goingEast = prevWorld[0] > worldPt[0];
      const exitX = goingEast ? WORLD_W : 0;
      const enterX = goingEast ? 0 : WORLD_W;
      const unwrappedDx = goingEast
        ? worldPt[0] + WORLD_W - prevWorld[0]
        : worldPt[0] - WORLD_W - prevWorld[0];
      const rawT = unwrappedDx !== 0 ? (exitX - prevWorld[0]) / unwrappedDx : 0.5;
      const t = Math.max(0, Math.min(1, rawT));
      const seamY = prevWorld[1] + (worldPt[1] - prevWorld[1]) * t;
      if (Math.abs(prevWorld[0] - exitX) > 1e-6 || Math.abs(prevWorld[1] - seamY) > 1e-6) {
        current.push([exitX, seamY]);
      }
      if (current.length >= 2) segments.push(current);
      current =
        Math.abs(worldPt[0] - enterX) > 1e-6 || Math.abs(worldPt[1] - seamY) > 1e-6
          ? [[enterX, seamY], worldPt]
          : [worldPt];
    } else {
      current.push(worldPt);
    }
    prevWorld = worldPt;
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

/**
 * Normalizes a clicked map coordinate from any horizontally wrapped globe tile
 * into canonical lon [-180, 180] and valid Miller projection lat [-62, 78].
 */
export function normalizeRulerPoint(rawLon: number, rawLat: number): [number, number] {
  const lon = Number.isFinite(rawLon) ? normalizeLon(rawLon) : 0;
  const lat = Number.isFinite(rawLat) ? clampProjectedLat(rawLat) : 0;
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
