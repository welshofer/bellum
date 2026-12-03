import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3Geo from 'd3-geo';
import * as d3Selection from 'd3-selection';
import * as d3Zoom from 'd3-zoom';
import 'd3-transition';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-50m.json';
import landAtlas from 'world-atlas/land-50m.json';
import borders1938Raw from '../data/borders1938.json';

import {
  CountryProfile,
  LayerVisibility,
  SelectedEntity,
} from '../types/ww2';
import { getCountryById, getCountryPhaseAtDay } from '../data/countries';
import {
  FORTIFICATIONS,
  KEY_CITIES,
  MAJOR_RIVERS,
  TERRAIN_ZONES,
} from '../data/fortifications';
import {
  ENCIRCLEMENT_POCKETS,
  FRONTLINE_TRACKS,
  IRON_CURTAIN_LINE,
  KARAFUTO_KURILS_POLYGON,
  KOREA_38TH_PARALLEL,
  NORTHERN_TRANSYLVANIA_POLYGON,
  POSTWAR_ZONES,
  SUDETENLAND_POLYGON,
  alignRingToPrevious,
  resampleClosedRing,
} from '../data/frontlines';
import { PACIFIC_ISLAND_NODES, getIslandStateAtDay } from '../data/pacificIslands';
import {
  PARSED_TACTICAL_LANDMARKS,
  RELIEF_FEATURES,
  getNorthernWinterIntensity,
} from '../data/terrainAndTactical';
import { MILITARY_UNITS, SampledUnitState, getUnitParsedWaypoints, sampleUnitAtDay } from '../data/units';
import {
  AIR_OPERATIONS,
  BATTLE_EVENTS,
  FORCE_ARROWS,
  NAVAL_ROUTES,
  UK_STAGING_MARKERS,
} from '../data/operations';
import {
  FACTION_COLORS,
  POSTWAR_ZONE_COLORS,
  POWER_SHADING,
  getCountryBaseFill,
} from '../utils/colors';
import { clamp, lerp, parseDateToDay } from '../utils/time';

interface EuropeMapProps {
  currentDay: number;
  dayRef: React.MutableRefObject<number>;
  layers: LayerVisibility;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  targetCamera: { center: [number, number]; zoom: number; seq: number } | null;
  presentationMode: boolean;
  rightPanelVisible: boolean;
  showAxisPeak?: boolean;
  telemetryOpen?: boolean;
}

interface HitTarget {
  kind: 'unit' | 'battle' | 'fortification' | 'air' | 'naval' | 'postwar_zone';
  x: number;
  y: number;
  r: number;
  label: string;
  sub: string;
  entity: SelectedEntity;
}

// =========================================================================
// GLOBAL MILLER CYLINDRICAL PROJECTION (Fixed World Width = 2048px)
// Resolution-independent -> Path2D baked ONCE at startup, tiles seamlessly across ±180° Pacific!
// =========================================================================
const WORLD_W = 2048;
const WORLD_H = 1260;
const SCALE = WORLD_W / (2 * Math.PI);
const HALF_W = WORLD_W / 2;
const HALF_H = WORLD_H * 0.56; // Shifts equator slightly down since Antarctica is omitted

const rawMiller = ((lambda: number, phi: number): [number, number] => [
  lambda,
  1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamp(phi, -1.35, 1.42))),
]) as d3Geo.GeoRawProjection;

rawMiller.invert = (x: number, y: number): [number, number] => [
  x,
  2.5 * Math.atan(Math.exp(0.8 * y)) - (5 * Math.PI) / 8,
];

const GLOBAL_D3_PROJ = d3Geo
  .geoProjection(rawMiller)
  .scale(SCALE)
  .translate([HALF_W, HALF_H])
  .precision(0.35);

// Instant analytical projection supporting continuous unwrapped longitudes (e.g. Pearl Harbor = 202.05°)!
function projectGlobal(lon: number, lat: number): [number, number] {
  const radLon = (lon * Math.PI) / 180;
  const radLat = (clamp(lat, -62, 78) * Math.PI) / 180;
  const x = HALF_W + radLon * SCALE;
  const y = HALF_H - 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * radLat)) * SCALE;
  return [x, y];
}

function invertGlobal(wx: number, wy: number): [number, number] {
  const lon = (((wx - HALF_W) / SCALE) * 180) / Math.PI;
  const yNorm = (HALF_H - wy) / SCALE;
  const radLat = 2.5 * Math.atan(Math.exp(0.8 * yNorm)) - (5 * Math.PI) / 8;
  const lat = (radLat * 180) / Math.PI;
  return [lon, lat];
}

const OCEAN_LABELS: { name: string; lon: number; lat: number; size: number; minZoom?: number }[] = [
  { name: 'NORTH ATLANTIC OCEAN', lon: -36.0, lat: 36.0, size: 12 },
  { name: 'SOUTH ATLANTIC OCEAN', lon: -16.0, lat: -18.0, size: 11 },
  { name: 'PACIFIC OCEAN', lon: 175.0, lat: 12.0, size: 13 },
  { name: 'SOUTH PACIFIC OCEAN', lon: 205.0, lat: -22.0, size: 11 },
  { name: 'INDIAN OCEAN', lon: 76.0, lat: -14.0, size: 12 },
  { name: 'NORTH SEA', lon: 3.3, lat: 56.2, size: 9, minZoom: 2.0 },
  { name: 'ENGLISH CHANNEL', lon: -1.8, lat: 49.95, size: 8, minZoom: 2.8 },
  { name: 'MEDITERRANEAN SEA', lon: 15.0, lat: 35.2, size: 10, minZoom: 1.5 },
  { name: 'SOUTH CHINA SEA', lon: 114.0, lat: 13.5, size: 9.5, minZoom: 1.3 },
  { name: 'PHILIPPINE SEA', lon: 134.0, lat: 19.0, size: 9.5, minZoom: 1.3 },
  { name: 'CORAL SEA', lon: 156.0, lat: -16.5, size: 9.5, minZoom: 1.3 },
  { name: 'SEA OF JAPAN', lon: 134.5, lat: 39.5, size: 8.5, minZoom: 1.8 },
  { name: 'BAY OF BENGAL', lon: 88.5, lat: 13.5, size: 9.5, minZoom: 1.5 },
  { name: 'BARENTS SEA', lon: 34.0, lat: 71.8, size: 9, minZoom: 1.8 },
];

const GLOBAL_HUBS = new Set([
  'New York', 'San Francisco', 'London', 'Berlin', 'Moscow', 'Cairo',
  'New Delhi', 'Chongqing', 'Beijing', 'Tokyo', 'Singapore', 'Manila',
  'Sydney', 'Pearl Harbor', 'Stalingrad',
]);

const DDAY_BEACHES: { name: string; lon: number; lat: number }[] = [
  { name: 'UTAH', lon: -1.17, lat: 49.41 },
  { name: 'OMAHA', lon: -0.88, lat: 49.37 },
  { name: 'GOLD', lon: -0.57, lat: 49.34 },
  { name: 'JUNO', lon: -0.45, lat: 49.33 },
  { name: 'SWORD', lon: -0.27, lat: 49.29 },
];

// Precomputed Date Constants
const VE_DAY = parseDateToDay('1945-05-08');
const VJ_DAY = parseDateToDay('1945-09-02');
const ANSCHLUSS_DAY = parseDateToDay('1938-03-12');
const MUNICH_DAY = parseDateToDay('1938-10-01');
const PRAGUE_DAY = parseDateToDay('1939-03-15');
const POLAND_START = parseDateToDay('1939-09-01');
const POLAND_END = parseDateToDay('1939-10-06');
const NORWAY_START = parseDateToDay('1940-04-09');
const NORWAY_END = parseDateToDay('1940-06-11');
const WEST_START = parseDateToDay('1940-05-10');
const VICHY_START = parseDateToDay('1940-06-22');
const VICHY_END = parseDateToDay('1942-11-10');
const ROM_BESS_DAY = parseDateToDay('1940-06-28');
const BALKANS_START = parseDateToDay('1941-04-06');
const BALKANS_END = parseDateToDay('1941-06-05');
const BARBAROSSA_DAY = parseDateToDay('1941-06-22');
const ITALY_ARM_DAY = parseDateToDay('1943-09-08');
const ITALY_END_DAY = parseDateToDay('1945-05-02');
const IRON_CURTAIN_DAY = parseDateToDay('1946-03-05');
const KOREA_SPLIT_DAY = parseDateToDay('1945-08-15');
const BOB_START = parseDateToDay('1940-07-01');
const BOB_END = parseDateToDay('1940-11-15');
const DDAY_START = parseDateToDay('1944-06-05');
const DDAY_END = parseDateToDay('1944-07-25');
const BLACK_PIT_START = parseDateToDay('1940-08-01');
const BLACK_PIT_END = parseDateToDay('1943-05-24');
const CHINA_START = parseDateToDay('1931-09-18');
const SE_ASIA_START = parseDateToDay('1941-12-08');
const AFRICA_START = parseDateToDay('1940-09-13');
const AFRICA_END = parseDateToDay('1943-05-13');
const EAST_AFRICA_START = parseDateToDay('1935-10-03');
const EAST_AFRICA_END = parseDateToDay('1941-11-27');
const WINTER_WAR_END = parseDateToDay('1940-03-13');
const KARAFUTO_END = parseDateToDay('1945-08-25');
const VIENNA_AWARD_START = parseDateToDay('1940-08-30');
const VIENNA_AWARD_END = parseDateToDay('1944-10-25');
const PACIFIC_NODES_START = parseDateToDay('1941-11-15');

function createHatchPattern(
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

function makePolyPath2D(pts: [number, number][]): Path2D {
  const p = new Path2D();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) p.moveTo(pts[i][0], pts[i][1]);
    else p.lineTo(pts[i][0], pts[i][1]);
  }
  p.closePath();
  return p;
}

// Taut closed Catmull-Rom cubic Bezier spline so morphing frontlines flow organically like ink!
function traceSmoothClosedSpline(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  tension = 0.42
) {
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

const WORLD_CACHE_SCALE = 2; // Fixed 4096×2520 world-space political base cache (0ms pan/zoom!)

function pointInRing(pt: [number, number], ring: [number, number][]): boolean {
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

// Countries whose active wartime occupation is painted smoothly by a morphing frontline track
function isHandledByMorphTrack(countryId: string, day: number): boolean {
  if (countryId === '156' && day >= CHINA_START && day <= VJ_DAY) return true; // China/Manchuria smooth sweep
  if ((countryId === '104' || countryId === '458' || countryId === '702') && day >= SE_ASIA_START && day <= VJ_DAY) {
    return true; // Burma, Malaya, Singapore smooth sweep
  }
  if (day > VE_DAY) return false;
  if (countryId === '250' || countryId === '056' || countryId === '528' || countryId === '442') {
    return day >= WEST_START;
  }
  if (countryId === '616') return day >= POLAND_START;
  if (countryId === '804' || countryId === '112' || countryId === '643') return day >= BARBAROSSA_DAY;
  if (countryId === '233' || countryId === '428' || countryId === '440') return day >= BARBAROSSA_DAY;
  if (countryId === '578') return day >= NORWAY_START && day <= NORWAY_END;
  if (
    countryId === '688' || countryId === '191' || countryId === '070' ||
    countryId === '705' || countryId === '499' || countryId === '807' || countryId === '300'
  ) {
    return day >= BALKANS_START && day <= BALKANS_END;
  }
  if ((countryId === '434' || countryId === '818' || countryId === '788') && day >= AFRICA_START && day <= AFRICA_END) {
    return true;
  }
  if (countryId === '231' && day >= EAST_AFRICA_START && day <= EAST_AFRICA_END) {
    return true; // East African Campaign morphing tracks
  }
  return false;
}

// =========================================================================
// PRE-BAKE ALL GLOBAL GEOMETRY ONCE AT MODULE INIT (ZERO RESIZE RE-BAKING!)
// =========================================================================
function buildBakedGlobalAtlas() {
  const topoCountries = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name: string }>;
  }>;
  const topoLand = landAtlas as unknown as Topology<{
    land: GeometryCollection;
  }>;
  const allCountries = feature(topoCountries, topoCountries.objects.countries);
  const allLand = feature(topoLand, topoLand.objects.land);

  const pathStr = d3Geo.geoPath(GLOBAL_D3_PROJ);

  // Exclude Antarctica ('010') so the entire inhabited globe fills the canvas dramatically!
  const filteredCountries = allCountries.features.filter((f) => String(f.id).padStart(3, '0') !== '010');

  const landNoAntarctica: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: allLand.features.map((lf) => {
      if (lf.geometry.type !== 'MultiPolygon') return lf;
      return {
        ...lf,
        geometry: {
          type: 'MultiPolygon',
          coordinates: lf.geometry.coordinates.filter((poly) => {
            const ring = poly[0];
            for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 8))) {
              if (ring[i][1] > -61) return true;
            }
            return false;
          }),
        },
      };
    }),
  };

  const landPath = new Path2D(pathStr(landNoAntarctica) || '');
  const graticulePath = new Path2D(pathStr(d3Geo.geoGraticule().step([20, 20])()) || '');

  // Historical Border Meshes: Dissolve modern post-WWII internal borders (India/Pakistan/Bangladesh, USSR republics, Yugoslavia, unified pre-1939 Czechoslovakia & unified pre-Aug 1945 Korea!)
  const INDIA_BLOC = new Set(['356', '586', '050']);
  const USSR_BASE_BLOC = new Set(['643', '804', '112', '398', '268', '051', '031', '860', '795', '417', '762']);
  const USSR_EXPANDED_BLOC = new Set([...USSR_BASE_BLOC, '233', '428', '440', '498']);
  const YUGO_BLOC = new Set(['688', '191', '070', '705', '499', '807']);
  const CZECH_BLOC = new Set(['203', '703']);
  const KOREA_BLOC = new Set(['408', '410']);

  const buildHistoricalBorderMesh = (dissolveCzech: boolean, dissolveKorea: boolean, dissolveBaltics: boolean) => {
    const ussrSet = dissolveBaltics ? USSR_EXPANDED_BLOC : USSR_BASE_BLOC;
    const sameBloc = (idA: string, idB: string) =>
      (INDIA_BLOC.has(idA) && INDIA_BLOC.has(idB)) ||
      (ussrSet.has(idA) && ussrSet.has(idB)) ||
      (YUGO_BLOC.has(idA) && YUGO_BLOC.has(idB)) ||
      (dissolveCzech && CZECH_BLOC.has(idA) && CZECH_BLOC.has(idB)) ||
      (dissolveKorea && KOREA_BLOC.has(idA) && KOREA_BLOC.has(idB));

    const m = mesh(topoCountries, topoCountries.objects.countries, (a, b) => {
      const idA = a.id ? String(a.id).padStart(3, '0') : '';
      const idB = b.id ? String(b.id).padStart(3, '0') : '';
      if (idA === '010' || idB === '010') return false;
      if (a === b) return true; // Keep crisp coastlines
      return !sameBloc(idA, idB);
    });
    return new Path2D(pathStr(m) || '');
  };

  const bordersPre1939Path = buildHistoricalBorderMesh(true, true, false);
  const bordersWartimePath = buildHistoricalBorderMesh(false, true, true);
  const bordersPostWarPath = buildHistoricalBorderMesh(true, false, true);

  const countries = filteredCountries.map((f) => {
    const cid = f.id ? String(f.id).padStart(3, '0') : '';
    const profile = getCountryById(cid || undefined, f.properties?.name);
    const d = pathStr(f) || '';
    const bounds = pathStr.bounds(f);
    const p2d = new Path2D(d);
    return {
      id: cid || f.properties?.name || '',
      name: f.properties?.name || '',
      profile,
      baseFill: profile ? getCountryBaseFill(profile.id) : getCountryBaseFill(cid),
      path2D: p2d,
      bbox: [bounds[0][0], bounds[0][1], bounds[1][0], bounds[1][1]] as [number, number, number, number],
    };
  });

  const germanyPath = countries.find((c) => c.id === '276')?.path2D || null;
  const austriaPath = countries.find((c) => c.id === '040')?.path2D || null;
  const switzerlandPath = countries.find((c) => c.id === '756')?.path2D || null;
  const italyPath = countries.find((c) => c.id === '380')?.path2D || null;
  const chinaPath = countries.find((c) => c.id === '156')?.path2D || null;

  const combinePaths = (ids: string[]): Path2D | null => {
    const p = new Path2D();
    let count = 0;
    for (const id of ids) {
      const found = countries.find((c) => c.id === id);
      if (found) {
        p.addPath(found.path2D);
        count++;
      }
    }
    return count > 0 ? p : null;
  };
  const manchuriaSovietClipPath = combinePaths(['156', '408']);
  const seAsiaClipPath = combinePaths(['104', '458', '702', '356']);
  const northAfricaClipPath = combinePaths(['434', '818', '788']);
  const eastAfricaClipPath = combinePaths(['231', '232', '706']);
  const yugoslaviaClipPath = combinePaths(['688', '191', '070', '705', '499', '807']);

  const b1938 = borders1938Raw as unknown as GeoJSON.FeatureCollection;
  const ger1938F = b1938.features.find((f) => f.properties?.name === 'Germany') || null;
  const pol1938F = b1938.features.find((f) => f.properties?.name === 'Poland') || null;
  const rom1938F = b1938.features.find((f) => f.properties?.name === 'Romania') || null;
  const fin1938F = b1938.features.find((f) => f.properties?.name === 'Finland') || null;

  const ger1938Path = ger1938F ? new Path2D(pathStr(ger1938F) || '') : null;
  const pol1938Path = pol1938F ? new Path2D(pathStr(pol1938F) || '') : null;
  const rom1938Path = rom1938F ? new Path2D(pathStr(rom1938F) || '') : null;
  const fin1938Path = fin1938F ? new Path2D(pathStr(fin1938F) || '') : null;

  const sudetenPath = makePolyPath2D(SUDETENLAND_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat)));
  const karafutoPath = makePolyPath2D(KARAFUTO_KURILS_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat)));
  const transylvaniaPath = makePolyPath2D(NORTHERN_TRANSYLVANIA_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat)));
  const pacificIslands = PACIFIC_ISLAND_NODES.map((node) => ({
    node,
    pt: projectGlobal(node.lon, node.lat),
  }));

  const reliefFeatures = RELIEF_FEATURES.map((rf) => ({
    rf,
    path2D: makePolyPath2D(rf.polygon.map(([lon, lat]) => projectGlobal(lon, lat))),
    peaks: (rf.peaks || []).map(([lon, lat]) => projectGlobal(lon, lat)),
  }));

  const tacticalLandmarks = PARSED_TACTICAL_LANDMARKS.map((item) => ({
    ...item,
    pt: projectGlobal(item.lm.lon, item.lm.lat),
  }));

  const riversPath = new Path2D();
  for (const r of MAJOR_RIVERS) {
    r.coordinates.forEach(([lon, lat], idx) => {
      const p = projectGlobal(lon, lat);
      if (idx === 0) riversPath.moveTo(p[0], p[1]);
      else riversPath.lineTo(p[0], p[1]);
    });
  }

  const ironCurtainPath = new Path2D();
  IRON_CURTAIN_LINE.forEach(([lon, lat], i) => {
    const p = projectGlobal(lon, lat);
    if (i === 0) ironCurtainPath.moveTo(p[0], p[1]);
    else ironCurtainPath.lineTo(p[0], p[1]);
  });

  const korea38Path = new Path2D();
  KOREA_38TH_PARALLEL.forEach(([lon, lat], i) => {
    const p = projectGlobal(lon, lat);
    if (i === 0) korea38Path.moveTo(p[0], p[1]);
    else korea38Path.lineTo(p[0], p[1]);
  });

  const postwarZones = POSTWAR_ZONES.map((z) => ({
    zone: z,
    isAustria: z.id.includes('austria'),
    path2D: makePolyPath2D(z.coordinates.map(([lon, lat]) => projectGlobal(lon, lat))),
    labelPt: projectGlobal(z.labelCoords[0], z.labelCoords[1]),
  }));

  const frontlineTracks = FRONTLINE_TRACKS.map((tr) => {
    const numVerts = tr.oceanPerimeter ? 44 : 52;
    let prevResampled: [number, number][] | null = null;
    const keyframes = tr.keyframes.map((kf) => {
      let resampled = resampleClosedRing(kf.ring, numVerts);
      if (prevResampled) {
        resampled = alignRingToPrevious(prevResampled, resampled);
      }
      prevResampled = resampled;
      return {
        day: parseDateToDay(kf.date),
        pts: resampled.map(([lon, lat]) => projectGlobal(lon, lat)),
      };
    });
    return {
      track: tr,
      startDay: parseDateToDay(tr.startDate),
      endDay: parseDateToDay(tr.endDate),
      keyframes,
    };
  });

  const fortifications = FORTIFICATIONS.map((f) => {
    const pts = f.coordinates.map(([lon, lat]) => projectGlobal(lon, lat));
    const linePath = new Path2D();
    pts.forEach((p, idx) => (idx === 0 ? linePath.moveTo(p[0], p[1]) : linePath.lineTo(p[0], p[1])));
    return {
      fort: f,
      startDay: parseDateToDay(f.startDate),
      endDay: parseDateToDay(f.endDate),
      breachedDay: f.breachedDate ? parseDateToDay(f.breachedDate) : Infinity,
      pts,
      linePath,
      midPt: pts[Math.floor(pts.length / 2)] || null,
    };
  });

  const navalRoutes = NAVAL_ROUTES.map((r) => {
    const pts = r.coordinates.map(([lon, lat]) => projectGlobal(lon, lat));
    const path2D = new Path2D();
    pts.forEach((p, idx) => (idx === 0 ? path2D.moveTo(p[0], p[1]) : path2D.lineTo(p[0], p[1])));
    if (r.type === 'uboat_zone') path2D.closePath();
    return {
      route: r,
      startDay: parseDateToDay(r.startDate),
      endDay: parseDateToDay(r.endDate),
      pts,
      path2D,
      midPt: pts[Math.floor(pts.length / 2)] || null,
    };
  });

  const airOps = AIR_OPERATIONS.map((op) => ({
    op,
    startDay: parseDateToDay(op.startDate),
    endDay: parseDateToDay(op.endDate),
    originPt: projectGlobal(op.origin[0], op.origin[1]),
    targets: op.targets.map((t) => ({ name: t.name, pt: projectGlobal(t.coords[0], t.coords[1]) })),
  }));

  const forceArrows = FORCE_ARROWS.map((a) => ({
    arrow: a,
    startDay: parseDateToDay(a.startDate),
    endDay: parseDateToDay(a.endDate),
    pts: a.points.map(([lon, lat]) => projectGlobal(lon, lat)),
  }));

  const pockets = ENCIRCLEMENT_POCKETS.map((pk) => ({
    pocket: pk,
    startDay: parseDateToDay(pk.startDate),
    endDay: parseDateToDay(pk.endDate),
    pt: projectGlobal(pk.lon, pk.lat),
  }));

  const ukSites = UK_STAGING_MARKERS.map((s) => ({
    site: s,
    startDay: parseDateToDay(s.startDate),
    endDay: parseDateToDay(s.endDate),
    pt: projectGlobal(s.lon, s.lat),
  }));

  const battles = BATTLE_EVENTS.map((b) => ({
    battle: b,
    startDay: parseDateToDay(b.date),
    endDay: parseDateToDay(b.endDate),
    pt: projectGlobal(b.lon, b.lat),
  }));

  const cities = KEY_CITIES.map((c) => ({ city: c, pt: projectGlobal(c.lon, c.lat) }));
  const oceans = OCEAN_LABELS.map((o) => ({ ocean: o, pt: projectGlobal(o.lon, o.lat) }));
  const terrains = TERRAIN_ZONES.map((tz) => ({ tz, pt: projectGlobal(tz.lon, tz.lat) }));
  const beaches = DDAY_BEACHES.map((b) => ({ beach: b, pt: projectGlobal(b.lon, b.lat) }));

  // Pre-bake Axis Maximum Extent Ghost Outlines (Nov 18, 1942 — Europe, North Africa, Asia & Pacific!)
  const peakDay = parseDateToDay('1942-11-18');
  const peakTrackIds = new Set([
    'eastern-front-axis',
    'western-front-axis',
    'north-africa-axis-1940-43',
    'china-japan-1931-45',
    'se-asia-burma-singapore-1941-45',
    'pacific-japan-perimeter-1941-45',
  ]);
  const axisPeakOutlines: { pts: [number, number][]; color: string; isOcean: boolean }[] = [];
  for (const item of frontlineTracks) {
    if (!peakTrackIds.has(item.track.id)) continue;
    const kfs = item.keyframes;
    let pts = kfs[0].pts;
    for (let i = 0; i < kfs.length - 1; i++) {
      if (peakDay >= kfs[i].day && peakDay <= kfs[i + 1].day) {
        const u = kfs[i + 1].day === kfs[i].day ? 1 : (peakDay - kfs[i].day) / (kfs[i + 1].day - kfs[i].day);
        pts = kfs[i].pts.map((p, idx) => [lerp(p[0], kfs[i + 1].pts[idx][0], u), lerp(p[1], kfs[i + 1].pts[idx][1], u)]);
        break;
      }
    }
    axisPeakOutlines.push({
      pts,
      color: item.track.controller === 'japan' ? '#ff9e52' : '#ff6b72',
      isOcean: !!item.track.oceanPerimeter,
    });
  }

  return {
    landPath,
    graticulePath,
    bordersPre1939Path,
    bordersWartimePath,
    bordersPostWarPath,
    countries,
    germanyPath,
    austriaPath,
    switzerlandPath,
    italyPath,
    chinaPath,
    manchuriaSovietClipPath,
    seAsiaClipPath,
    northAfricaClipPath,
    eastAfricaClipPath,
    yugoslaviaClipPath,
    ger1938Path,
    pol1938Path,
    rom1938Path,
    fin1938Path,
    sudetenPath,
    karafutoPath,
    transylvaniaPath,
    pacificIslands,
    reliefFeatures,
    tacticalLandmarks,
    axisPeakOutlines,
    riversPath,
    ironCurtainPath,
    korea38Path,
    postwarZones,
    frontlineTracks,
    fortifications,
    navalRoutes,
    airOps,
    forceArrows,
    pockets,
    ukSites,
    battles,
    cities,
    oceans,
    terrains,
    beaches,
    radarPt: projectGlobal(0.1, 51.05),
    vichyLabelPt: projectGlobal(3.3, 45.2),
    blackPitLabelPt: projectGlobal(-29.5, 58.6),
  };
}

let CACHED_BAKED: ReturnType<typeof buildBakedGlobalAtlas> | null = null;
function getBakedAtlas() {
  if (!CACHED_BAKED) CACHED_BAKED = buildBakedGlobalAtlas();
  return CACHED_BAKED;
}

export const EuropeMap: React.FC<EuropeMapProps> = ({
  currentDay,
  dayRef,
  layers,
  selected,
  onSelect,
  targetCamera,
  presentationMode,
  rightPanelVisible,
  showAxisPeak = false,
  telemetryOpen = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const oceanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitCtxRef = useRef<CanvasRenderingContext2D | null>(null);

  const [size, setSize] = useState({ width: 1200, height: 760 });
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
    badge?: string;
  } | null>(null);

  const transformRef = useRef<d3Zoom.ZoomTransform>(d3Zoom.zoomIdentity);
  const initializedViewRef = useRef<boolean>(false);
  const zoomBehaviorRef = useRef<d3Zoom.ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const hoverCountryIdRef = useRef<string | null>(null);
  const oceanCacheKeyRef = useRef<string>('');
  const worldBaseCacheKeyRef = useRef<string>('');
  const springOffsetsRef = useRef<Map<string, { dx: number; dy: number }>>(new Map());

  const stateRef = useRef({ currentDay, layers, selected, size, presentationMode, showAxisPeak });
  stateRef.current = { currentDay, layers, selected, size, presentationMode, showAxisPeak };

  const baked = useMemo(() => getBakedAtlas(), []);

  // Measure responsive container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 100 && height > 100) {
          setSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Configure D3 Zoom + Pan (unlimited horizontal pan for seamless globe navigation!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sel = d3Selection.select(canvas);
    const zb = d3Zoom
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.45, 16])
      .on('zoom', (event) => {
        transformRef.current = event.transform;
      });
    zoomBehaviorRef.current = zb;
    sel.call(zb);

    return () => {
      sel.on('.zoom', null);
    };
  }, []);

  // Set clean initial Global View once measured (frames Americas → Europe/Africa → Asia/Japan cleanly!)
  useEffect(() => {
    if (initializedViewRef.current || !canvasRef.current || !zoomBehaviorRef.current || size.width < 200) return;
    initializedViewRef.current = true;
    const initCenter = projectGlobal(22, 22);
    const k = clamp((size.width / WORLD_W) * 0.84, 0.48, 1.15);
    const tx = size.width / 2 - initCenter[0] * k;
    const ty = size.height / 2 - initCenter[1] * k;
    const initT = d3Zoom.zoomIdentity.translate(tx, ty).scale(k);
    transformRef.current = initT;
    d3Selection.select(canvasRef.current).call(zoomBehaviorRef.current.transform, initT);
  }, [size.width, size.height]);

  // Smooth animated camera transitions (handles unwrapped >180° Pacific framing seamlessly!)
  useEffect(() => {
    if (!targetCamera || !canvasRef.current || !zoomBehaviorRef.current) return;
    const pt = projectGlobal(targetCamera.center[0], targetCamera.center[1]);
    // Scale relative to viewport width so zoom presets look consistent on any monitor!
    const baseFit = size.width / WORLD_W;
    const k = clamp(targetCamera.zoom * baseFit * 1.45, 0.45, 14);
    const tx = size.width / 2 - pt[0] * k;
    const ty = size.height / 2 - pt[1] * k;
    const newTransform = d3Zoom.zoomIdentity.translate(tx, ty).scale(k);
    d3Selection
      .select(canvasRef.current)
      .transition()
      .duration(780)
      .call(zoomBehaviorRef.current.transform, newTransform);
  }, [targetCamera, size.width, size.height]);

  // Cached consistent occupier hatch patterns
  const patternsRef = useRef<Record<string, CanvasPattern | null>>({});
  useEffect(() => {
    patternsRef.current = {
      germany: createHatchPattern(POWER_SHADING.germany.hatch, 7, 1.5, -45),
      japan: createHatchPattern(POWER_SHADING.japan.hatch, 7, 1.5, 45),
      ussr: createHatchPattern(POWER_SHADING.ussr.hatch, 8, 1.4, -45),
      western_allies: createHatchPattern(POWER_SHADING.western_allies.hatch, 8, 1.4, -45),
      italy: createHatchPattern(POWER_SHADING.italy.hatch, 8, 1.5, -45),
      vichy: createHatchPattern(POWER_SHADING.vichy.hatch, 9, 1.2, 45),
      axis_minor: createHatchPattern(POWER_SHADING.axis_ally.hatch, 9, 1.3, -45),
      allied_zones: createHatchPattern('rgba(160, 185, 230, 0.35)', 9, 1.3, -45),
      usa_zone: createHatchPattern(POSTWAR_ZONE_COLORS.usa.hatch, 8, 1.4, -45),
      uk_zone: createHatchPattern(POSTWAR_ZONE_COLORS.uk.hatch, 8, 1.4, -45),
      france_zone: createHatchPattern(POSTWAR_ZONE_COLORS.france.hatch, 8, 1.4, -45),
      ussr_zone: createHatchPattern(POSTWAR_ZONE_COLORS.ussr.hatch, 8, 1.4, -45),
      blackPit: createHatchPattern('rgba(225, 65, 65, 0.25)', 10, 1.2, 45),
    };
    const hc = document.createElement('canvas');
    hc.width = 2;
    hc.height = 2;
    hitCtxRef.current = hc.getContext('2d');
  }, []);

  // =========================================================================
  // MAIN LOCKED-60-FPS SEAMLESS GLOBAL RENDER LOOP
  // =========================================================================
  useEffect(() => {
    let rafId = 0;

    const render = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const day = dayRef ? dayRef.current : stateRef.current.currentDay;
      const { layers: ly, selected: sel, size: sz } = stateRef.current;
      const bk = baked;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(sz.width * dpr);
      const targetH = Math.floor(sz.height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        oceanCacheKeyRef.current = '';
      }

      if (!oceanCanvasRef.current) oceanCanvasRef.current = document.createElement('canvas');
      if (oceanCanvasRef.current.width !== targetW || oceanCanvasRef.current.height !== targetH) {
        oceanCanvasRef.current.width = targetW;
        oceanCanvasRef.current.height = targetH;
        oceanCacheKeyRef.current = '';
      }

      if (!worldBaseCanvasRef.current) {
        worldBaseCanvasRef.current = document.createElement('canvas');
        worldBaseCanvasRef.current.width = WORLD_W * WORLD_CACHE_SCALE;
        worldBaseCanvasRef.current.height = WORLD_H * WORLD_CACHE_SCALE;
      }

      if (!frontCanvasRef.current) frontCanvasRef.current = document.createElement('canvas');
      if (frontCanvasRef.current.width !== targetW || frontCanvasRef.current.height !== targetH) {
        frontCanvasRef.current.width = targetW;
        frontCanvasRef.current.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const t = transformRef.current;
      const k = t.k;
      const animSec = nowMs * 0.001;
      const isPostWarEurope = day > VE_DAY;
      const prePolPartition = day < POLAND_END;
      const preBessarabia = day < ROM_BESS_DAY;
      const preAnschluss = day < ANSCHLUSS_DAY;
      const preWinterWarEnd = day < WINTER_WAR_END;
      const hasKarafutoJapan = day < KARAFUTO_END;
      const hasViennaTransylvania = day >= VIENNA_AWARD_START && day <= VIENNA_AWARD_END;

      // Compute which horizontal world tiles (e.g. -WORLD_W, 0, +WORLD_W) intersect viewport!
      const minTile = Math.floor((-t.x - 160) / (WORLD_W * k));
      const maxTile = Math.floor((sz.width - t.x + 160) / (WORLD_W * k));
      const tileShifts: number[] = [];
      for (let ti = minTile; ti <= maxTile; ti++) {
        tileShifts.push(ti * WORLD_W);
      }
      if (tileShifts.length === 0) tileShifts.push(0);
      // Unwrapped Pacific overlays (>180° up to ~245°) also belong on tile (minTile - 1) so Hawaii/California align on Global view!
      const overlayTileShifts: number[] = [(minTile - 1) * WORLD_W, ...tileShifts];

      // ------------------------------------------------------------------
      // LAYER A1: VIEWPORT OCEAN GRADIENT (Cached ONLY on resize — 0ms on pan/zoom/play!)
      // ------------------------------------------------------------------
      const oceanKey = `${targetW}|${targetH}`;
      if (oceanCacheKeyRef.current !== oceanKey) {
        oceanCacheKeyRef.current = oceanKey;
        const octx = oceanCanvasRef.current.getContext('2d');
        if (octx) {
          octx.save();
          octx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const oceanGrad = octx.createRadialGradient(
            sz.width * 0.5, sz.height * 0.45, sz.width * 0.08,
            sz.width * 0.5, sz.height * 0.5, sz.width * 0.9
          );
          oceanGrad.addColorStop(0, '#12273c');
          oceanGrad.addColorStop(0.55, '#0c1c2d');
          oceanGrad.addColorStop(1, '#07111c');
          octx.fillStyle = oceanGrad;
          octx.fillRect(0, 0, sz.width, sz.height);
          octx.restore();
        }
      }

      // ------------------------------------------------------------------
      // LAYER A2: WORLD-SPACE POLITICAL BASE ATLAS (4096×2520 — ZERO pan/zoom re-rasterization!)
      // Redraws ONLY ~4 times across the entire 1931-1946 era!
      // ------------------------------------------------------------------
      const worldEraKey = `${ly.political ? 1 : 0}|${ly.geography ? 1 : 0}|${isPostWarEurope ? 1 : 0}|${preAnschluss ? 1 : 0}|${prePolPartition ? 1 : 0}|${preBessarabia ? 1 : 0}|${preWinterWarEnd ? 1 : 0}|${hasKarafutoJapan ? 1 : 0}|${hasViennaTransylvania ? 1 : 0}`;
      if (worldBaseCacheKeyRef.current !== worldEraKey) {
        worldBaseCacheKeyRef.current = worldEraKey;
        const wb = worldBaseCanvasRef.current.getContext('2d');
        if (wb) {
          wb.save();
          wb.setTransform(1, 0, 0, 1, 0, 0);
          wb.clearRect(0, 0, WORLD_W * WORLD_CACHE_SCALE, WORLD_H * WORLD_CACHE_SCALE);
          wb.scale(WORLD_CACHE_SCALE, WORLD_CACHE_SCALE);

          // Continental shelf bathymetry double-halo glow
          wb.strokeStyle = 'rgba(72, 148, 208, 0.12)';
          wb.lineWidth = 8.5;
          wb.stroke(bk.landPath);
          wb.strokeStyle = 'rgba(92, 174, 232, 0.28)';
          wb.lineWidth = 2.8;
          wb.stroke(bk.landPath);
          wb.fillStyle = '#182430';
          wb.fill(bk.landPath);

          if (ly.political) {
            for (const c of bk.countries) {
              wb.fillStyle = c.baseFill;
              wb.fill(c.path2D);
            }

            wb.save();
            wb.clip(bk.landPath);

            // Japanese South Sakhalin (Karafuto) & Kuril Islands (1931 -> Aug 25, 1945)
            if (hasKarafutoJapan) {
              wb.fillStyle = getCountryBaseFill('392');
              wb.fill(bk.karafutoPath);
            }

            // Pre-May 1945 Authentic 1938 European Borders (East Prussia, Silesia, 1938 Poland Kresy, Finnish Karelia!)
            if (!isPostWarEurope) {
              if (bk.pol1938Path && prePolPartition) {
                wb.fillStyle = getCountryBaseFill('616');
                wb.fill(bk.pol1938Path);
                wb.strokeStyle = 'rgba(240, 232, 212, 0.45)';
                wb.lineWidth = 0.7;
                wb.stroke(bk.pol1938Path);
              }

              if (bk.ger1938Path) {
                wb.fillStyle = getCountryBaseFill('276');
                wb.fill(bk.ger1938Path);
                wb.strokeStyle = 'rgba(255, 220, 210, 0.45)';
                wb.lineWidth = 0.75;
                wb.stroke(bk.ger1938Path);
              }

              if (bk.austriaPath) {
                wb.fillStyle = getCountryBaseFill('040');
                wb.fill(bk.austriaPath);
              }

              if (bk.rom1938Path && preBessarabia) {
                wb.fillStyle = getCountryBaseFill('642');
                wb.fill(bk.rom1938Path);
              }

              if (bk.fin1938Path && preWinterWarEnd) {
                wb.fillStyle = getCountryBaseFill('246');
                wb.fill(bk.fin1938Path);
              }

              if (hasViennaTransylvania) {
                wb.fillStyle = getCountryBaseFill('348');
                wb.fill(bk.transylvaniaPath);
              }
            }
            wb.restore();
          } else {
            wb.fillStyle = '#252f3a';
            wb.fill(bk.landPath);
          }

          // Baked Shaded Topographic Relief (Mountains, Pripyat Marshes, Ardennes Forest, Qattara, Sahara!)
          if (ly.geography) {
            wb.save();
            wb.clip(bk.landPath);
            for (const item of bk.reliefFeatures) {
              const kind = item.rf.kind;
              if (kind === 'mountain') {
                wb.fillStyle = 'rgba(14, 12, 10, 0.24)';
                wb.fill(item.path2D);
                wb.strokeStyle = 'rgba(235, 222, 195, 0.14)';
                wb.lineWidth = 0.85;
                wb.stroke(item.path2D);
                // Stylized alpine ridge chevrons
                wb.strokeStyle = 'rgba(238, 228, 205, 0.34)';
                wb.lineWidth = 0.7;
                for (const pk of item.peaks) {
                  wb.beginPath();
                  wb.moveTo(pk[0] - 2.8, pk[1] + 2.0);
                  wb.lineTo(pk[0], pk[1] - 2.2);
                  wb.lineTo(pk[0] + 2.8, pk[1] + 2.0);
                  wb.stroke();
                }
              } else if (kind === 'marsh') {
                wb.fillStyle = 'rgba(22, 72, 82, 0.36)';
                wb.fill(item.path2D);
                wb.strokeStyle = 'rgba(110, 190, 200, 0.28)';
                wb.lineWidth = 0.7;
                wb.setLineDash([2.5, 2.5]);
                wb.stroke(item.path2D);
                wb.setLineDash([]);
              } else if (kind === 'forest') {
                wb.fillStyle = 'rgba(16, 56, 26, 0.36)';
                wb.fill(item.path2D);
                wb.strokeStyle = 'rgba(92, 168, 102, 0.28)';
                wb.lineWidth = 0.7;
                wb.stroke(item.path2D);
              } else if (kind === 'desert') {
                wb.fillStyle = 'rgba(204, 164, 98, 0.14)';
                wb.fill(item.path2D);
              }
            }
            wb.restore();
          }
          wb.restore();
        }
      }

      // Blit cached ocean + world-space political base atlas in ~0.2ms (locked 60–120 FPS pan/zoom!)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(oceanCanvasRef.current, 0, 0);

      for (const shift of tileShifts) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.x + shift * k, t.y);
        ctx.scale(k, k);

        // Graticule lines
        ctx.strokeStyle = 'rgba(150, 185, 220, 0.075)';
        ctx.lineWidth = 0.7 / k;
        ctx.stroke(bk.graticulePath);

        // GPU-accelerated world-space political base blit
        ctx.drawImage(worldBaseCanvasRef.current, 0, 0, WORLD_W, WORLD_H);

        // 1. Live Crisp Country-Level Occupation & Coalition Shading (~12 active countries, 0.3ms!)
        if (ly.political && ly.occupationShading) {
          if (day >= MUNICH_DAY && day < PRAGUE_DAY) {
            ctx.fillStyle = POWER_SHADING.germany.fill;
            ctx.fill(bk.sudetenPath);
            if (patternsRef.current.germany) {
              ctx.fillStyle = patternsRef.current.germany;
              ctx.fill(bk.sudetenPath);
            }
          }

          for (const c of bk.countries) {
            if (!c.profile) continue;
            if (isHandledByMorphTrack(c.profile.id, day)) continue;
            if (isPostWarEurope && (c.profile.id === '276' || c.profile.id === '040')) continue;

            const phase = getCountryPhaseAtDay(c.profile, day);

            // Vichy North Africa (1940-Nov 1942)
            if (
              (c.profile.id === '012' || c.profile.id === '504' || c.profile.id === '788') &&
              day >= VICHY_START &&
              day <= parseDateToDay('1942-11-07')
            ) {
              ctx.fillStyle = POWER_SHADING.vichy.fill;
              ctx.fill(c.path2D);
              continue;
            }

            if (phase.occupier && phase.occupier !== 'allied_zones') {
              const pKey = phase.occupier === 'axis_minor' ? 'axis_minor' : phase.occupier;
              const style =
                phase.occupier === 'germany'
                  ? POWER_SHADING.germany
                  : phase.occupier === 'japan'
                  ? POWER_SHADING.japan
                  : phase.occupier === 'ussr'
                  ? POWER_SHADING.ussr
                  : phase.occupier === 'western_allies'
                  ? POWER_SHADING.western_allies
                  : phase.occupier === 'italy'
                  ? POWER_SHADING.italy
                  : phase.occupier === 'vichy'
                  ? POWER_SHADING.vichy
                  : POWER_SHADING.axis_ally;

              ctx.fillStyle = style.fill;
              ctx.fill(c.path2D);
              const pat = patternsRef.current[pKey];
              if (pat) {
                ctx.fillStyle = pat;
                ctx.fill(c.path2D);
              }
            } else if (phase.alignment === 'axis_cobelligerent') {
              ctx.fillStyle = POWER_SHADING.axis_ally.fill;
              ctx.fill(c.path2D);
            }
          }

          if (bk.italyPath && day >= ITALY_ARM_DAY && day <= ITALY_END_DAY) {
            ctx.fillStyle = POWER_SHADING.germany.fill;
            ctx.fill(bk.italyPath);
            if (patternsRef.current.germany) {
              ctx.fillStyle = patternsRef.current.germany;
              ctx.fill(bk.italyPath);
            }
          }
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // LAYER B: CONTINUOUS SUB-DAY CATMULL-ROM SPLINE FRONTLINES (Zero stepping!)
      // ------------------------------------------------------------------
      if (ly.frontlines) {
        const fctx = frontCanvasRef.current.getContext('2d');
        if (fctx) {
          fctx.setTransform(1, 0, 0, 1, 0, 0);
          fctx.clearRect(0, 0, targetW, targetH);

          let drewLandFront = false;
          for (const shift of tileShifts) {
            fctx.save();
            fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            fctx.translate(t.x + shift * k, t.y);
            fctx.scale(k, k);

            for (const item of bk.frontlineTracks) {
              if (item.track.oceanPerimeter) continue;
              if (day < item.startDay || day > item.endDay) continue;
              const kfs = item.keyframes;
              if (kfs.length === 0) continue;

              let pts: [number, number][];
              if (day <= kfs[0].day) pts = kfs[0].pts;
              else if (day >= kfs[kfs.length - 1].day) pts = kfs[kfs.length - 1].pts;
              else {
                pts = kfs[kfs.length - 1].pts;
                for (let i = 0; i < kfs.length - 1; i++) {
                  const k0 = kfs[i];
                  const k1 = kfs[i + 1];
                  if (day >= k0.day && day <= k1.day) {
                    const rawU = k1.day === k0.day ? 1 : (day - k0.day) / (k1.day - k0.day);
                    const smoothU = rawU * rawU * (3 - 2 * rawU);
                    const u = rawU * 0.62 + smoothU * 0.38;
                    const len = Math.min(k0.pts.length, k1.pts.length);
                    const arr: [number, number][] = new Array(len);
                    for (let j = 0; j < len; j++) {
                      arr[j] = [lerp(k0.pts[j][0], k1.pts[j][0], u), lerp(k0.pts[j][1], k1.pts[j][1], u)];
                    }
                    pts = arr;
                    break;
                  }
                }
              }
              if (pts.length < 3) continue;
              drewLandFront = true;

              const trackClip =
                item.track.id === 'china-japan-1931-45'
                  ? bk.chinaPath
                  : item.track.id === 'manchuria-soviet-1945'
                  ? bk.manchuriaSovietClipPath
                  : item.track.id === 'se-asia-burma-singapore-1941-45'
                  ? bk.seAsiaClipPath
                  : item.track.id === 'north-africa-axis-1940-43' || item.track.id === 'north-africa-allies-1940-43'
                  ? bk.northAfricaClipPath
                  : item.track.id === 'east-africa-italy-1935-41' || item.track.id === 'east-africa-allies-1941'
                  ? bk.eastAfricaClipPath
                  : item.track.id === 'yugoslav-partisans-1942-45'
                  ? bk.yugoslaviaClipPath
                  : null;

              fctx.save();
              if (trackClip) fctx.clip(trackClip);

              const splineTension = item.track.controller === 'vichy' ? 0.2 : 0.42;
              traceSmoothClosedSpline(fctx, pts, splineTension);

              if (item.track.clearsOpposing) {
                fctx.save();
                fctx.globalCompositeOperation = 'destination-out';
                fctx.fillStyle = '#000';
                fctx.fill();
                fctx.restore();
              }

              const ctrl = item.track.controller;
              const style =
                ctrl === 'germany'
                  ? POWER_SHADING.germany
                  : ctrl === 'japan'
                  ? POWER_SHADING.japan
                  : ctrl === 'western_allies'
                  ? POWER_SHADING.western_allies
                  : ctrl === 'ussr'
                  ? POWER_SHADING.ussr
                  : ctrl === 'italy'
                  ? POWER_SHADING.italy
                  : POWER_SHADING.vichy;

              fctx.fillStyle = style.fill;
              fctx.fill();

              if (ly.occupationShading && ctrl !== 'vichy') {
                const pat = patternsRef.current[ctrl];
                if (pat) {
                  fctx.fillStyle = pat;
                  fctx.fill();
                }
              }

              fctx.save();
              fctx.lineJoin = 'round';
              if (ctrl !== 'vichy') {
                fctx.strokeStyle = 'rgba(8, 12, 18, 0.72)';
                fctx.lineWidth = 3.2 / k;
                fctx.stroke();
              }
              fctx.strokeStyle = style.stroke;
              fctx.lineWidth = (ctrl === 'vichy' ? 1.5 : 2.0) / k;
              if (ctrl === 'vichy') fctx.setLineDash([4 / k, 3 / k]);
              fctx.stroke();
              fctx.restore();
              fctx.restore();
            }
            fctx.restore();
          }

          if (drewLandFront) {
            fctx.save();
            fctx.globalCompositeOperation = 'destination-out';
            for (const shift of tileShifts) {
              if (!bk.switzerlandPath) continue;
              fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              fctx.translate(t.x + shift * k, t.y);
              fctx.scale(k, k);
              fctx.fillStyle = '#000';
              fctx.fill(bk.switzerlandPath);
            }
            fctx.restore();

            const combinedLand = new Path2D();
            const dm = new DOMMatrix();
            for (const shift of tileShifts) {
              dm.a = dpr * k;
              dm.b = 0;
              dm.c = 0;
              dm.d = dpr * k;
              dm.e = dpr * (t.x + shift * k);
              dm.f = dpr * t.y;
              combinedLand.addPath(bk.landPath, dm);
            }
            fctx.save();
            fctx.setTransform(1, 0, 0, 1, 0, 0);
            fctx.globalCompositeOperation = 'destination-in';
            fctx.fillStyle = '#000';
            fctx.fill(combinedLand);
            fctx.restore();

            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(frontCanvasRef.current, 0, 0);
            ctx.restore();
          }
        }

        // 3. Pacific Ocean Defensive Perimeter (Smooth Organic Spline!)
        for (const item of bk.frontlineTracks) {
          if (!item.track.oceanPerimeter) continue;
          if (day < item.startDay || day > item.endDay) continue;
          const kfs = item.keyframes;
          let pts: [number, number][];
          if (day <= kfs[0].day) pts = kfs[0].pts;
          else if (day >= kfs[kfs.length - 1].day) pts = kfs[kfs.length - 1].pts;
          else {
            pts = kfs[kfs.length - 1].pts;
            for (let i = 0; i < kfs.length - 1; i++) {
              const k0 = kfs[i];
              const k1 = kfs[i + 1];
              if (day >= k0.day && day <= k1.day) {
                const rawU = k1.day === k0.day ? 1 : (day - k0.day) / (k1.day - k0.day);
                const smoothU = rawU * rawU * (3 - 2 * rawU);
                const u = rawU * 0.6 + smoothU * 0.4;
                const len = Math.min(k0.pts.length, k1.pts.length);
                const arr: [number, number][] = new Array(len);
                for (let j = 0; j < len; j++) {
                  arr[j] = [lerp(k0.pts[j][0], k1.pts[j][0], u), lerp(k0.pts[j][1], k1.pts[j][1], u)];
                }
                pts = arr;
                break;
              }
            }
          }
          if (pts.length < 3) continue;

          for (const shift of overlayTileShifts) {
            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.translate(t.x + shift * k, t.y);
            ctx.scale(k, k);
            traceSmoothClosedSpline(ctx, pts, 0.46);
            ctx.fillStyle = 'rgba(225, 92, 42, 0.14)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 148, 82, 0.88)';
            ctx.lineWidth = 2.2 / k;
            ctx.setLineDash([7 / k, 4 / k]);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // ------------------------------------------------------------------
      // LAYER C: CRISP VECTOR POST-WAR ZONES, BORDERS, RIVERS, IRON CURTAIN & 38TH PARALLEL
      // (Always razor-sharp vector strokes at ANY zoom level!)
      // ------------------------------------------------------------------
      for (const shift of tileShifts) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.x + shift * k, t.y);
        ctx.scale(k, k);

        if (isPostWarEurope && ly.political) {
          for (const pz of bk.postwarZones) {
            const clipPath = pz.isAustria ? bk.austriaPath : bk.germanyPath;
            if (!clipPath) continue;
            const style = POSTWAR_ZONE_COLORS[pz.zone.power];
            const patKey = `${pz.zone.power}_zone`;
            ctx.save();
            ctx.clip(clipPath);
            ctx.fillStyle = style.fill;
            ctx.fill(pz.path2D);
            if (ly.occupationShading && patternsRef.current[patKey]) {
              ctx.fillStyle = patternsRef.current[patKey]!;
              ctx.fill(pz.path2D);
            }
            ctx.strokeStyle = style.stroke;
            ctx.lineWidth = 1.4 / k;
            ctx.stroke(pz.path2D);
            ctx.restore();
          }
        }

        if (ly.political) {
          const activeBordersPath =
            day < PRAGUE_DAY
              ? bk.bordersPre1939Path
              : day < KOREA_SPLIT_DAY
              ? bk.bordersWartimePath
              : bk.bordersPostWarPath;
          ctx.strokeStyle = 'rgba(232, 224, 206, 0.30)';
          ctx.lineWidth = 0.65 / k;
          ctx.stroke(activeBordersPath);
        }

        if (day >= IRON_CURTAIN_DAY && ly.frontlines) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 85, 85, 0.92)';
          ctx.lineWidth = 2.8 / k;
          ctx.setLineDash([8 / k, 4 / k]);
          ctx.stroke(bk.ironCurtainPath);
          ctx.restore();
        }

        if (day >= KOREA_SPLIT_DAY && ly.frontlines) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 95, 95, 0.95)';
          ctx.lineWidth = 2.4 / k;
          ctx.setLineDash([5 / k, 3 / k]);
          ctx.stroke(bk.korea38Path);
          ctx.restore();
        }

        if (ly.geography) {
          ctx.strokeStyle = 'rgba(108, 178, 224, 0.36)';
          ctx.lineWidth = 1.1 / k;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke(bk.riversPath);
        }

        // Dynamic Seasonal Northern Winter Snow & Frost Veil (Nov–Mar — Finland, Moscow, Stalingrad, Ardennes!)
        if (ly.seasons) {
          const winter = getNorthernWinterIntensity(day);
          if (winter.intensity > 0.03) {
            const snowSouthLat = lerp(65, 45.5, winter.intensity);
            const snowTopY = projectGlobal(0, 77)[1];
            const snowMidY = projectGlobal(0, snowSouthLat + 8)[1];
            const snowBotY = projectGlobal(0, snowSouthLat)[1];
            ctx.save();
            ctx.clip(bk.landPath);
            const frostGrad = ctx.createLinearGradient(0, snowTopY, 0, snowBotY);
            frostGrad.addColorStop(0, `rgba(228, 242, 255, ${(winter.intensity * 0.34).toFixed(3)})`);
            frostGrad.addColorStop(
              clamp((snowMidY - snowTopY) / Math.max(1, snowBotY - snowTopY), 0.1, 0.9),
              `rgba(216, 236, 255, ${(winter.intensity * 0.18).toFixed(3)})`
            );
            frostGrad.addColorStop(1, 'rgba(216, 236, 255, 0)');
            ctx.fillStyle = frostGrad;
            ctx.fillRect(0, snowTopY, WORLD_W, snowBotY - snowTopY);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // LAYER E+: ANIMATED MILITARY OVERLAYS (Rendered across visible wrapped tiles!)
      // ------------------------------------------------------------------
      const hits: HitTarget[] = [];
      const toScreenShift = (pt: [number, number], shift: number): [number, number] => [
        (pt[0] + shift) * k + t.x,
        pt[1] * k + t.y,
      ];
      const onScreen = (sx: number, sy: number, pad = 60) =>
        sx >= -pad && sx <= sz.width + pad && sy >= -pad && sy <= sz.height + pad;

      // World-Space Vector Animations per visible tile shift (includes minTile-1 for >180° unwrapped Pacific!)
      for (const shift of overlayTileShifts) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(t.x + shift * k, t.y);
        ctx.scale(k, k);

        // Hovered / Selected Country Gold Highlight
        if (ly.political) {
          const selectedCountryId = sel?.kind === 'country' ? sel.data.id : null;
          if (selectedCountryId || hoverCountryIdRef.current) {
            for (const c of bk.countries) {
              if (!c.profile) continue;
              const isSel = selectedCountryId === c.profile.id;
              const isHov = hoverCountryIdRef.current === c.profile.id;
              if (isSel || isHov) {
                ctx.strokeStyle = isSel ? '#f5cc74' : 'rgba(245, 215, 145, 0.85)';
                ctx.lineWidth = (isSel ? 2.2 : 1.4) / k;
                ctx.stroke(c.path2D);
              }
            }
          }
        }

        // Post-War Zone Hit Targets
        if (isPostWarEurope && ly.political) {
          for (const pz of bk.postwarZones) {
            const lp = toScreenShift(pz.labelPt, shift);
            if (onScreen(lp[0], lp[1])) {
              hits.push({
                kind: 'postwar_zone',
                x: lp[0],
                y: lp[1],
                r: 16,
                label: pz.zone.name,
                sub: 'Post-War Allied Occupation Zone (1945–1946)',
                entity: { kind: 'postwar_zone', data: pz.zone },
              });
            }
          }
        }

        // Fortifications
        if (ly.fortifications) {
          for (const item of bk.fortifications) {
            if (day < item.startDay || day > item.endDay) continue;
            const { fort, pts, linePath, midPt } = item;
            const breached = day >= item.breachedDay;
            const isSel = sel?.kind === 'fortification' && sel.data.id === fort.id;

            ctx.save();
            if (fort.style === 'maginot') {
              ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(130, 190, 255, 0.45)' : '#63b7ff';
              ctx.lineWidth = (isSel ? 4.0 : 2.8) / k;
              if (breached) ctx.setLineDash([4 / k, 4 / k]);
              ctx.stroke(linePath);
              ctx.setLineDash([]);
              ctx.fillStyle = isSel ? '#ffe082' : '#96d0ff';
              const r = 3.0 / k;
              for (let i = 0; i < pts.length - 1; i++) {
                const mx = (pts[i][0] + pts[i + 1][0]) / 2;
                const my = (pts[i][1] + pts[i + 1][1]) / 2;
                const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
                ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
                ctx.fillRect(-r * 0.7, -r * 1.4, r * 1.4, r * 1.4);
                ctx.restore();
              }
            } else if (fort.style === 'siegfried') {
              ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(255, 160, 120, 0.45)' : '#f59f45';
              ctx.lineWidth = (isSel ? 3.8 : 2.6) / k;
              if (breached) ctx.setLineDash([4 / k, 4 / k]);
              ctx.stroke(linePath);
              ctx.setLineDash([]);
              ctx.fillStyle = isSel ? '#ffe082' : '#ffb866';
              const r = 3.2 / k;
              for (let i = 0; i < pts.length - 1; i++) {
                const mx = (pts[i][0] + pts[i + 1][0]) / 2;
                const my = (pts[i][1] + pts[i + 1][1]) / 2;
                const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
                ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
                ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(0, -r * 1.6); ctx.lineTo(r, 0); ctx.closePath();
                ctx.fill();
                ctx.restore();
              }
            } else if (fort.style === 'atlantic_wall') {
              ctx.strokeStyle = isSel ? '#ffe082' : 'rgba(240, 102, 102, 0.85)';
              ctx.lineWidth = (isSel ? 3.2 : 2.0) / k;
              ctx.setLineDash([5 / k, 3 / k]);
              ctx.stroke(linePath);
            } else {
              ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(220, 210, 180, 0.35)' : '#e6cf8b';
              ctx.lineWidth = (isSel ? 3.2 : 2.2) / k;
              ctx.setLineDash([5 / k, 3 / k]);
              ctx.stroke(linePath);
            }
            ctx.restore();

            if (midPt) {
              const mp = toScreenShift(midPt, shift);
              if (onScreen(mp[0], mp[1])) {
                hits.push({
                  kind: 'fortification',
                  x: mp[0],
                  y: mp[1],
                  r: 14,
                  label: fort.name,
                  sub: fort.subtitle,
                  entity: { kind: 'fortification', data: fort },
                });
              }
            }
          }
        }

        // Global Naval Routes (Atlantic, Pacific, US Sources, Arctic, Persian Corridor, Kido Butai, Bismarck)
        if (ly.navalWar) {
          for (const item of bk.navalRoutes) {
            if (day < item.startDay || day > item.endDay) continue;
            const { route, pts, path2D, midPt } = item;
            ctx.save();
            if (route.type === 'uboat_zone') {
              const pulse = 0.22 + 0.08 * Math.sin(animSec * 2.2);
              ctx.fillStyle = `rgba(215, 50, 56, ${pulse})`;
              ctx.fill(path2D);
              if (patternsRef.current.blackPit) {
                ctx.fillStyle = patternsRef.current.blackPit;
                ctx.fill(path2D);
              }
              ctx.strokeStyle = 'rgba(245, 92, 92, 0.72)';
              ctx.lineWidth = 1.6 / k;
              ctx.setLineDash([6 / k, 4 / k]);
              ctx.stroke(path2D);
            } else {
              const isRaider = route.type === 'raider_track';
              const isTroopship = route.type === 'troopship';
              const isAmphib = route.type === 'amphibious';
              const isPacific = route.type === 'convoy_pacific';
              ctx.strokeStyle = isRaider
                ? 'rgba(255, 118, 72, 0.88)'
                : isTroopship
                ? 'rgba(100, 215, 255, 0.80)'
                : isAmphib
                ? 'rgba(130, 228, 255, 0.92)'
                : isPacific
                ? 'rgba(98, 202, 255, 0.70)'
                : 'rgba(110, 185, 235, 0.56)';
              ctx.lineWidth = (isAmphib ? 2.4 : isTroopship || isPacific ? 2.0 : 1.6) / k;
              ctx.setLineDash([7 / k, 5 / k]);
              ctx.lineDashOffset = -(animSec * 22) / k;
              ctx.stroke(path2D);

              if (!isRaider && pts.length >= 2) {
                const numShips = isAmphib || isPacific ? 5 : 3;
                ctx.setLineDash([]);
                ctx.fillStyle = isTroopship || isPacific ? '#8ae6ff' : '#d2eeff';
                for (let n = 0; n < numShips; n++) {
                  const prog = (animSec * (isTroopship ? 0.14 : 0.08) + n / numShips) % 1;
                  const segFloat = prog * (pts.length - 1);
                  const si = Math.min(pts.length - 2, Math.floor(segFloat));
                  const sf = segFloat - si;
                  const sx = lerp(pts[si][0], pts[si + 1][0], sf);
                  const sy = lerp(pts[si][1], pts[si + 1][1], sf);
                  ctx.beginPath();
                  ctx.arc(sx, sy, (isTroopship || isPacific ? 2.8 : 2.2) / k, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
            ctx.restore();

            if (midPt) {
              const mp = toScreenShift(midPt, shift);
              if (onScreen(mp[0], mp[1])) {
                hits.push({
                  kind: 'naval',
                  x: mp[0],
                  y: mp[1],
                  r: 16,
                  label: route.name,
                  sub: route.type === 'uboat_zone' ? 'U-Boat Kill Zone (Closed May 1943)' : 'Global Maritime Lifeline',
                  entity: { kind: 'naval', data: route },
                });
              }
            }
          }
        }

        // Battle of Britain Chain Home Radar Waves
        if (ly.airWar && day >= BOB_START && day <= BOB_END) {
          ctx.save();
          for (let w = 0; w < 3; w++) {
            const phase = (animSec * 0.65 + w / 3) % 1;
            const radius = (10 + phase * 48) / k;
            ctx.beginPath();
            ctx.arc(bk.radarPt[0], bk.radarPt[1], radius, 0.15 * Math.PI, 0.88 * Math.PI);
            ctx.strokeStyle = `rgba(82, 235, 175, ${(1 - phase) * 0.65})`;
            ctx.lineWidth = 1.6 / k;
            ctx.stroke();
          }
          ctx.restore();
        }

        // UK Build-Up Staging Circles
        if (ly.ukBuildup) {
          const pulse = 0.65 + 0.35 * Math.sin(animSec * 2.8);
          for (const item of bk.ukSites) {
            if (day < item.startDay || day > item.endDay) continue;
            const rad = (item.site.kind === 'airfield_cluster' ? 13 : 10) / k;
            ctx.save();
            ctx.beginPath();
            ctx.arc(item.pt[0], item.pt[1], rad, 0, Math.PI * 2);
            if (item.site.kind === 'deception') {
              ctx.fillStyle = `rgba(242, 198, 72, ${0.18 * pulse})`;
              ctx.fill();
              ctx.setLineDash([3 / k, 2.5 / k]);
              ctx.strokeStyle = '#f5cb5c';
              ctx.lineWidth = 1.5 / k;
              ctx.stroke();
            } else {
              ctx.fillStyle = `rgba(92, 176, 250, ${0.22 * pulse})`;
              ctx.fill();
              ctx.strokeStyle = 'rgba(130, 208, 255, 0.8)';
              ctx.lineWidth = 1.2 / k;
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Operational Force Arrows (including Pacific Island-Hopping Chains!)
        if (ly.arrows) {
          for (const item of bk.forceArrows) {
            if (day < item.startDay || day > item.endDay || item.pts.length < 2) continue;
            const { arrow, pts } = item;
            const progress = clamp((day - item.startDay) / Math.max(1, (item.endDay - item.startDay) * 0.75), 0.12, 1);

            const drawn: [number, number][] = [pts[0]];
            const totalSegs = pts.length - 1;
            const targetFloat = progress * totalSegs;
            for (let i = 0; i < totalSegs; i++) {
              if (i + 1 <= targetFloat) drawn.push(pts[i + 1]);
              else {
                const frac = clamp(targetFloat - i, 0, 1);
                if (frac > 0.01) {
                  drawn.push([lerp(pts[i][0], pts[i + 1][0], frac), lerp(pts[i][1], pts[i + 1][1], frac)]);
                }
                break;
              }
            }
            if (drawn.length < 2) continue;

            const fCol = FACTION_COLORS[arrow.faction]?.arrow || '#e64548';
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(drawn[0][0], drawn[0][1]);
            for (let i = 1; i < drawn.length - 1; i++) {
              const xc = (drawn[i][0] + drawn[i + 1][0]) / 2;
              const yc = (drawn[i][1] + drawn[i + 1][1]) / 2;
              ctx.quadraticCurveTo(drawn[i][0], drawn[i][1], xc, yc);
            }
            const tip = drawn[drawn.length - 1];
            const prev = drawn[drawn.length - 2];
            ctx.lineTo(tip[0], tip[1]);

            ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.lineWidth = 5.6 / k;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.strokeStyle = fCol;
            ctx.lineWidth = 3.3 / k;
            if (arrow.kind === 'airborne' || arrow.kind === 'amphibious' || arrow.kind === 'island_hop') {
              ctx.setLineDash([7 / k, 4 / k]);
              ctx.lineDashOffset = -(animSec * 24) / k;
            }
            ctx.stroke();

            const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
            const headLen = 10.0 / k;
            ctx.setLineDash([]);
            ctx.fillStyle = fCol;
            ctx.beginPath();
            ctx.moveTo(tip[0] + Math.cos(ang) * (headLen * 0.4), tip[1] + Math.sin(ang) * (headLen * 0.4));
            ctx.lineTo(tip[0] - headLen * Math.cos(ang - 0.55), tip[1] - headLen * Math.sin(ang - 0.55));
            ctx.lineTo(tip[0] - headLen * Math.cos(ang + 0.55), tip[1] - headLen * Math.sin(ang + 0.55));
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#0c1118';
            ctx.lineWidth = 0.8 / k;
            ctx.stroke();
            ctx.restore();
          }
        }

        // Global Strategic Air War, The Hump Airlift, B-29s, V-Rockets & Atomic Missions!
        if (ly.airWar) {
          for (const item of bk.airOps) {
            if (day < item.startDay || day > item.endDay) continue;
            const { op, originPt: oPt, targets } = item;
            const isVWeapon = op.type === 'v1_v2';
            const isAtomic = op.type === 'atomic';
            const isAirlift = op.type === 'airlift';
            const isAxis = op.faction === 'germany' || op.faction === 'japan';
            const isRAF = op.faction === 'uk';
            const strokeCol = isAtomic
              ? '#fff099'
              : isVWeapon
              ? '#ff5ee2'
              : isAirlift
              ? '#6ef2d6'
              : isAxis
              ? '#ff7847'
              : isRAF
              ? '#9cb3ff'
              : '#6cd2ff';

            targets.forEach((tgt, idx) => {
              const tPt = tgt.pt;
              const mx = (oPt[0] + tPt[0]) / 2;
              const my = (oPt[1] + tPt[1]) / 2;
              const dx = tPt[0] - oPt[0];
              const dy = tPt[1] - oPt[1];
              const dist = Math.hypot(dx, dy) || 1;
              const curveLift = (idx % 2 === 0 ? -1 : 1) * Math.min(dist * 0.16, 42 / k);
              const cx = mx - (dy / dist) * curveLift;
              const cy = my + (dx / dist) * curveLift;

              ctx.save();
              ctx.beginPath();
              ctx.moveTo(oPt[0], oPt[1]);
              ctx.quadraticCurveTo(cx, cy, tPt[0], tPt[1]);
              ctx.strokeStyle = strokeCol;
              ctx.globalAlpha = isAtomic ? 0.8 : 0.52;
              ctx.lineWidth = (isAtomic ? 2.3 : isVWeapon ? 1.8 : 1.45) / k;
              ctx.setLineDash([4 / k, 4 / k]);
              ctx.lineDashOffset = -(animSec * (isVWeapon ? 42 : 20)) / k;
              ctx.stroke();
              ctx.restore();

              const flightU = (animSec * (isVWeapon ? 0.52 : 0.22) + idx * 0.27) % 1;
              const inv = 1 - flightU;
              const bx = inv * inv * oPt[0] + 2 * inv * flightU * cx + flightU * flightU * tPt[0];
              const by = inv * inv * oPt[1] + 2 * inv * flightU * cy + flightU * flightU * tPt[1];
              const tx = 2 * inv * (cx - oPt[0]) + 2 * flightU * (tPt[0] - cx);
              const ty = 2 * inv * (cy - oPt[1]) + 2 * flightU * (tPt[1] - cy);
              const bAng = Math.atan2(ty, tx);

              ctx.save();
              ctx.translate(bx, by);
              ctx.rotate(bAng);
              ctx.fillStyle = strokeCol;
              const sPlane = (isVWeapon ? 4.4 : 5.2) / k;
              ctx.beginPath();
              if (isVWeapon) {
                ctx.moveTo(sPlane * 1.3, 0);
                ctx.lineTo(-sPlane, -sPlane * 0.55);
                ctx.lineTo(-sPlane * 0.5, 0);
                ctx.lineTo(-sPlane, sPlane * 0.55);
              } else {
                ctx.moveTo(sPlane, 0);
                ctx.lineTo(0, -sPlane * 0.25);
                ctx.lineTo(-sPlane * 0.2, -sPlane * 1.25);
                ctx.lineTo(-sPlane * 0.55, -sPlane * 1.25);
                ctx.lineTo(-sPlane * 0.4, -sPlane * 0.2);
                ctx.lineTo(-sPlane * 1.1, -sPlane * 0.45);
                ctx.lineTo(-sPlane * 1.1, sPlane * 0.45);
                ctx.lineTo(-sPlane * 0.4, sPlane * 0.2);
                ctx.lineTo(-sPlane * 0.55, sPlane * 1.25);
                ctx.lineTo(-sPlane * 0.2, sPlane * 1.25);
                ctx.lineTo(0, sPlane * 0.25);
              }
              ctx.closePath();
              ctx.fill();
              ctx.restore();

              const burst = (animSec * (isAtomic ? 0.85 : 1.1) + idx * 0.37) % 1;
              ctx.save();
              ctx.beginPath();
              ctx.arc(tPt[0], tPt[1], (2.5 + burst * (isAtomic ? 18 : 9)) / k, 0, Math.PI * 2);
              ctx.strokeStyle = strokeCol;
              ctx.globalAlpha = (1 - burst) * (isAtomic ? 0.95 : 0.72);
              ctx.lineWidth = (isAtomic ? 2.5 : 1.4) / k;
              ctx.stroke();
              ctx.restore();

              if (idx === 0) {
                const tp = toScreenShift(tPt, shift);
                if (onScreen(tp[0], tp[1])) {
                  hits.push({
                    kind: 'air',
                    x: tp[0],
                    y: tp[1],
                    r: 14,
                    label: op.name,
                    sub: `${op.aircraft} → ${tgt.name}`,
                    entity: { kind: 'air', data: op },
                  });
                }
              }
            });
          }
        }

        // Ghost Axis Peak Extent Overlay (Nov 18, 1942 comparison outline across all theaters!)
        if (stateRef.current.showAxisPeak) {
          ctx.save();
          for (const pk of bk.axisPeakOutlines) {
            traceSmoothClosedSpline(ctx, pk.pts, 0.42);
            ctx.strokeStyle = 'rgba(8, 12, 18, 0.65)';
            ctx.lineWidth = 4.0 / k;
            ctx.setLineDash([9 / k, 5 / k]);
            ctx.stroke();

            ctx.strokeStyle = pk.color;
            ctx.lineWidth = 2.0 / k;
            ctx.setLineDash([9 / k, 5 / k]);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Encirclement Pockets
        if (ly.frontlines) {
          const pulse = 0.7 + 0.3 * Math.sin(animSec * 4.0);
          for (const item of bk.pockets) {
            if (day < item.startDay || day > item.endDay) continue;
            const rad = Math.max(8 / k, item.pocket.radiusDeg * 5.2);
            ctx.save();
            ctx.beginPath();
            ctx.arc(item.pt[0], item.pt[1], rad, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 196, 61, ${0.14 * pulse})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 185, 55, ${0.85 * pulse})`;
            ctx.lineWidth = 2.0 / k;
            ctx.setLineDash([4 / k, 3 / k]);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // ------------------------------------------------------------------
      // SCREEN-SPACE LABELS, GLOBAL UNITS & BATTLE EMBLEMS (Priority Zero-Overlap Solver!)
      // ------------------------------------------------------------------
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Priority 1: Precompute visible active Battle anchors so Cities & Units avoid overlapping them!
      const activeBattleAnchors: { x: number; y: number; r: number; id: string }[] = [];
      if (ly.battles) {
        for (const item of bk.battles) {
          const active = day >= item.startDay - 4 && day <= item.endDay + 12;
          if (!active) continue;
          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 30)) continue;
            activeBattleAnchors.push({ x: sp[0], y: sp[1], r: item.battle.importance === 3 ? 34 : 28, id: item.battle.id });
            break;
          }
        }
      }

      if (ly.labels) {
        // Oceans
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const shift of tileShifts) {
          for (const item of bk.oceans) {
            if (item.ocean.minZoom && k < item.ocean.minZoom) continue;
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 80)) continue;
            ctx.font = `600 ${Math.round(item.ocean.size)}px "Cinzel", Georgia, serif`;
            ctx.fillStyle = 'rgba(130, 175, 215, 0.28)';
            ctx.fillText(item.ocean.name, sp[0], sp[1]);
          }
        }

        // Terrain
        if (ly.geography && k >= 1.5) {
          ctx.font = `italic 600 9.5px "Inter", sans-serif`;
          ctx.fillStyle = 'rgba(218, 206, 176, 0.56)';
          for (const shift of tileShifts) {
            for (const item of bk.terrains) {
              if (item.tz.name === 'ARDENNES' && k < 3.0) continue;
              const sp = toScreenShift(item.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              ctx.fillText(item.tz.name, sp[0], sp[1]);
            }
          }
        }

        // Key Global Cities (smartly dodges nearby active Battle badges!)
        for (const shift of tileShifts) {
          for (const item of bk.cities) {
            if (item.city.tier === 2 && k < 1.9) continue;
            if (k < 0.92 && !GLOBAL_HUBS.has(item.city.name)) continue;
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 20)) continue;

            if (isPostWarEurope && (item.city.name === 'Berlin' || item.city.name === 'Vienna')) {
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
              ctx.fillStyle = '#0c1118';
              ctx.fill();
              const qCols = ['#3579b8', '#2c8899', '#5965b3', '#317a57'];
              qCols.forEach((qc, qi) => {
                ctx.beginPath();
                ctx.moveTo(sp[0], sp[1]);
                ctx.arc(sp[0], sp[1], 5, (qi * Math.PI) / 2, ((qi + 1) * Math.PI) / 2);
                ctx.closePath();
                ctx.fillStyle = qc;
                ctx.fill();
              });
              ctx.strokeStyle = '#f5d285';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], 5.5, 0, Math.PI * 2);
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], item.city.tier === 1 ? 2.6 : 2.0, 0, Math.PI * 2);
              ctx.fillStyle = '#f5ecd9';
              ctx.fill();
              ctx.strokeStyle = '#0a1017';
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            // Flip city text cleanly below dot when a battle starburst sits right on top of it
            let nearBattle = false;
            for (const ba of activeBattleAnchors) {
              if (Math.abs(sp[0] - ba.x) < 34 && Math.abs(sp[1] - ba.y) < 26) {
                nearBattle = true;
                break;
              }
            }

            ctx.font = item.city.tier === 1 ? '600 10px "Inter", sans-serif' : '500 9px "Inter", sans-serif';
            const lx = nearBattle ? sp[0] : sp[0] + 5;
            const lyPos = nearBattle ? sp[1] + 13 : sp[1];
            ctx.textAlign = nearBattle ? 'center' : 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(8, 12, 18, 0.88)';
            ctx.fillText(item.city.name, lx + 1, lyPos + 1);
            ctx.fillStyle = item.city.tier === 1 ? '#f4efe4' : '#d2dae4';
            ctx.fillText(item.city.name, lx, lyPos);
          }

          // Post-War Zone Labels
          if (isPostWarEurope && k >= 2.2) {
            ctx.textAlign = 'center';
            ctx.font = '700 9.5px "IBM Plex Mono", monospace';
            const shortNames: Record<string, string> = {
              'zone-british-germany': 'BRITISH ZONE',
              'zone-us-germany': 'U.S. ZONE',
              'zone-french-germany': 'FRENCH',
              'zone-soviet-germany': 'SOVIET ZONE',
            };
            for (const pz of bk.postwarZones) {
              const txt = shortNames[pz.zone.id];
              if (!txt) continue;
              const sp = toScreenShift(pz.labelPt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              ctx.fillStyle = 'rgba(0,0,0,0.82)';
              ctx.fillText(txt, sp[0] + 1, sp[1] + 1);
              ctx.fillStyle = '#ffffff';
              ctx.fillText(txt, sp[0], sp[1]);
            }
          }

          // Korea 38th Parallel Label (Aug 1945+)
          if (day >= KOREA_SPLIT_DAY && k >= 1.5) {
            const kp = toScreenShift(projectGlobal(129.8, 38.0), shift);
            if (onScreen(kp[0], kp[1])) {
              ctx.textAlign = 'left';
              ctx.font = '700 8.5px "IBM Plex Mono", monospace';
              ctx.fillStyle = '#ff8c8c';
              ctx.fillText('38TH PARALLEL', kp[0] + 4, kp[1]);
            }
          }

          // Vichy France Label
          if (day >= VICHY_START && day <= VICHY_END && k >= 1.8) {
            const vp = toScreenShift(bk.vichyLabelPt, shift);
            if (onScreen(vp[0], vp[1])) {
              ctx.textAlign = 'center';
              ctx.font = '700 9.5px "Cinzel", serif';
              ctx.fillStyle = '#edd2f0';
              ctx.fillText('VICHY FRANCE', vp[0], vp[1]);
            }
          }

          // Mid-Atlantic Black Pit Label
          if (ly.navalWar && day >= BLACK_PIT_START && day <= BLACK_PIT_END) {
            const bp = toScreenShift(bk.blackPitLabelPt, shift);
            if (onScreen(bp[0], bp[1])) {
              ctx.textAlign = 'center';
              ctx.font = '700 9.5px "IBM Plex Mono", monospace';
              ctx.fillStyle = '#ff8c8c';
              ctx.fillText('MID-ATLANTIC "BLACK PIT"', bp[0], bp[1] - 4);
              ctx.font = '500 8px "Inter", sans-serif';
              ctx.fillStyle = 'rgba(255, 190, 190, 0.82)';
              ctx.fillText('U-Boat Air Gap (Closed May 1943)', bp[0], bp[1] + 7);
            }
          }

          // D-Day 5 Beaches Labels
          if (day >= DDAY_START && day <= DDAY_END && k >= 4.2) {
            ctx.textAlign = 'center';
            ctx.font = '700 8.5px "IBM Plex Mono", monospace';
            for (const b of bk.beaches) {
              const sp = toScreenShift(b.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              ctx.fillStyle = '#6ec8ff';
              ctx.beginPath();
              ctx.arc(sp[0], sp[1], 3.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = 'rgba(10,16,24,0.85)';
              ctx.fillRect(sp[0] - 20, sp[1] - 18, 40, 12);
              ctx.fillStyle = '#9be0ff';
              ctx.fillText(b.beach.name, sp[0], sp[1] - 11);
            }
          }

          // UK Build-Up Staging Pill Badges
          if (ly.ukBuildup && k >= 3.8) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '600 8px "IBM Plex Mono", monospace';
            for (const item of bk.ukSites) {
              if (day < item.startDay || day > item.endDay) continue;
              const sp = toScreenShift(item.pt, shift);
              if (!onScreen(sp[0], sp[1])) continue;
              const yOff = item.site.id === 'uk-solent-mulberry' ? -20 : 20;
              const tw = ctx.measureText(item.site.label).width + 8;
              ctx.fillStyle = 'rgba(10, 16, 24, 0.86)';
              ctx.beginPath();
              ctx.roundRect(sp[0] - tw / 2, sp[1] + yOff - 6, tw, 12, 3);
              ctx.fill();
              ctx.strokeStyle = item.site.kind === 'deception' ? 'rgba(245, 203, 92, 0.55)' : 'rgba(130, 208, 255, 0.45)';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.fillStyle = item.site.kind === 'deception' ? '#ffe082' : '#b2e2ff';
              ctx.fillText(item.site.label, sp[0], sp[1] + yOff);
            }
          }
          // Multi-Scale Tactical Zoom-In Battleground Landmarks (auto-fade in at high zoom!)
          for (const item of bk.tacticalLandmarks) {
            if (day < item.startDay || day > item.endDay) continue;
            if (k < item.lm.minZoom) continue;
            const alpha = clamp((k - item.lm.minZoom) / 0.8 + 0.35, 0.35, 1);
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 30)) continue;

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(sp[0], sp[1]);
            // Crisp tactical gold-cyan diamond
            ctx.fillStyle = item.lm.kind === 'bridge' || item.lm.kind === 'crossing' ? '#7ee4ff' : '#ffd875';
            ctx.strokeStyle = '#09101a';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, -4.5);
            ctx.lineTo(4.5, 0);
            ctx.lineTo(0, 4.5);
            ctx.lineTo(-4.5, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.font = '700 8.5px "IBM Plex Mono", monospace';
            const tw = ctx.measureText(item.lm.name).width + 8;
            ctx.fillStyle = 'rgba(9, 14, 22, 0.88)';
            ctx.beginPath();
            ctx.roundRect(7, -7, tw, 13, 3);
            ctx.fill();
            ctx.strokeStyle = 'rgba(245, 208, 118, 0.45)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#fff0c2';
            ctx.fillText(item.lm.name, 11, -0.2);
            ctx.restore();

            hits.push({
              kind: 'fortification',
              x: sp[0],
              y: sp[1],
              r: 12,
              label: item.lm.name,
              sub: item.lm.subtitle,
              entity: null,
            });
          }
        }
      }

      // Interactive Complete Multi-Year Unit Journey Trail ("Follow This Unit"!)
      if (sel?.kind === 'unit') {
        const wps = getUnitParsedWaypoints(sel.data.id);
        const fCol = FACTION_COLORS[sel.data.faction] || FACTION_COLORS.allies;
        if (wps.length >= 2) {
          for (const shift of overlayTileShifts) {
            const screenPts = wps.map((w) => ({
              wp: w,
              sp: toScreenShift(projectGlobal(w.lon, w.lat), shift),
            }));
            const anyVis = screenPts.some((p) => onScreen(p.sp[0], p.sp[1], 80));
            if (!anyVis) continue;

            ctx.save();
            // Past & Future Campaign Segments
            for (let i = 0; i < screenPts.length - 1; i++) {
              const a = screenPts[i];
              const b = screenPts[i + 1];
              if (Math.hypot(b.sp[0] - a.sp[0], b.sp[1] - a.sp[1]) > sz.width * 0.85) continue;
              const isPast = b.wp.day <= day;
              ctx.beginPath();
              ctx.moveTo(a.sp[0], a.sp[1]);
              ctx.lineTo(b.sp[0], b.sp[1]);
              ctx.strokeStyle = 'rgba(8, 12, 18, 0.72)';
              ctx.lineWidth = isPast ? 5.2 : 3.4;
              ctx.setLineDash(isPast ? [] : [6, 5]);
              ctx.stroke();

              ctx.strokeStyle = isPast ? '#ffe082' : fCol.border;
              ctx.globalAlpha = isPast ? 0.92 : 0.65;
              ctx.lineWidth = isPast ? 2.6 : 1.7;
              ctx.stroke();
            }

            // Dated Milestone Dots along Unit Odyssey
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            for (let i = 0; i < screenPts.length; i++) {
              const p = screenPts[i];
              if (!onScreen(p.sp[0], p.sp[1], 24)) continue;
              const isReached = p.wp.day <= day;
              ctx.beginPath();
              ctx.arc(p.sp[0], p.sp[1], isReached ? 4.2 : 3.2, 0, Math.PI * 2);
              ctx.fillStyle = isReached ? '#ffe082' : '#0f1722';
              ctx.fill();
              ctx.strokeStyle = isReached ? '#0b1017' : fCol.border;
              ctx.lineWidth = 1.4;
              ctx.stroke();

              // Small dated milestone tag (YYYY-MM)
              const yrMo = sel.data.waypoints[i]?.date.slice(0, 7) || '';
              if (yrMo) {
                ctx.font = '700 8px "IBM Plex Mono", monospace';
                const tw = ctx.measureText(yrMo).width + 6;
                ctx.fillStyle = 'rgba(10, 15, 24, 0.88)';
                ctx.beginPath();
                ctx.roundRect(p.sp[0] - tw / 2, p.sp[1] - 18, tw, 12, 3);
                ctx.fill();
                ctx.strokeStyle = isReached ? 'rgba(255, 224, 130, 0.6)' : 'rgba(140, 185, 235, 0.4)';
                ctx.lineWidth = 0.7;
                ctx.stroke();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = isReached ? '#fff2bd' : '#c6d6e8';
                ctx.fillText(yrMo, p.sp[0], p.sp[1] - 12);
              }
            }
            ctx.restore();
            break;
          }
        }
      }

      // Ghost Axis Peak Legend Pill when active
      if (stateRef.current.showAxisPeak) {
        ctx.save();
        ctx.font = '700 9.5px "IBM Plex Mono", monospace';
        const pillTxt = '--- GHOST COMPARISON: AXIS PEAK EXTENT (NOV 1942) ---';
        const tw = ctx.measureText(pillTxt).width + 18;
        const px = sz.width / 2 - tw / 2;
        const py = stateRef.current.presentationMode ? 124 : 90;
        ctx.fillStyle = 'rgba(42, 14, 18, 0.88)';
        ctx.beginPath();
        ctx.roundRect(px, py, tw, 20, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 118, 122, 0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd0d2';
        ctx.fillText(pillTxt, sz.width / 2, py + 10.2);
        ctx.restore();
      }

      // Dynamic Northern Winter Season Atmospheric Indicator Pill (top center below TopBar!)
      if (ly.seasons) {
        const winter = getNorthernWinterIntensity(day);
        if (winter.label) {
          ctx.save();
          ctx.font = '600 9.5px "IBM Plex Mono", monospace';
          const pillTxt = `❄ ${winter.label}`;
          const tw = ctx.measureText(pillTxt).width + 18;
          const px = sz.width / 2 - tw / 2;
          const py = stateRef.current.presentationMode ? 98 : 64;
          ctx.fillStyle = 'rgba(14, 28, 46, 0.86)';
          ctx.beginPath();
          ctx.roundRect(px, py, tw, 20, 10);
          ctx.fill();
          ctx.strokeStyle = 'rgba(162, 214, 255, 0.48)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ccebff';
          ctx.fillText(pillTxt, sz.width / 2, py + 10.2);
          ctx.restore();
        }
      }
      // ------------------------------------------------------------------
      if (ly.frontlines && day >= PACIFIC_NODES_START) {
        for (const item of bk.pacificIslands) {
          const ist = getIslandStateAtDay(item.node, day);
          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 24)) continue;

            const isContested = ist.owner === 'contested';
            const fillCol =
              ist.owner === 'japan'
                ? '#f0863a'
                : ist.owner === 'contested'
                ? '#ffcf48'
                : '#4da8ff';

            ctx.save();
            ctx.translate(sp[0], sp[1]);
            if (isContested) {
              const pulse = (animSec * 1.9) % 1;
              ctx.beginPath();
              ctx.arc(0, 0, 6 + pulse * 12, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(255, 110, 64, ${(1 - pulse) * 0.92})`;
              ctx.lineWidth = 2.0;
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(0, 0, isContested ? 5.6 : 4.2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(9, 15, 24, 0.85)';
            ctx.fill();
            ctx.strokeStyle = fillCol;
            ctx.lineWidth = isContested ? 2.2 : 1.7;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, isContested ? 2.4 : 1.8, 0, Math.PI * 2);
            ctx.fillStyle = fillCol;
            ctx.fill();
            ctx.restore();

            if (k >= 1.1) {
              hits.push({
                kind: 'battle',
                x: sp[0],
                y: sp[1],
                r: 10,
                label: `${item.node.name} — ${ist.owner === 'japan' ? 'IMPERIAL JAPAN' : ist.owner === 'contested' ? 'CONTESTED BATTLE!' : 'ALLIED CONTROL'}`,
                sub: ist.note,
                entity: {
                  kind: 'country',
                  data: getCountryById(ist.owner === 'japan' ? '392' : '840')!,
                },
              });
            }
            break;
          }
        }
      }

      // ------------------------------------------------------------------
      // GLOBAL MILITARY UNITS (GROUND, PANZER, AIRBORNE, CARRIERS, FLEETS, CONVOYS, SUBS)
      // ------------------------------------------------------------------
      if (ly.units) {
        const activeUnits: SampledUnitState[] = [];
        for (const u of MILITARY_UNITS) {
          if (
            (u.branch === 'uboat' || u.branch === 'naval_fleet' || u.branch === 'carrier' || u.branch === 'battleship' || u.branch === 'convoy' || u.branch === 'troopship') &&
            !ly.navalWar
          ) {
            continue;
          }
          if ((u.branch === 'bomber' || u.branch === 'fighter') && !ly.airWar && !ly.ukBuildup) {
            continue;
          }
          const sampled = sampleUnitAtDay(u, day);
          if (sampled) activeUnits.push(sampled);
        }

        // Map each unit to its best visible wrapped screen coordinate
        const positioned: { su: SampledUnitState; x: number; y: number; ox: number; oy: number; shift: number }[] = [];
        for (const su of activeUnits) {
          const wpt = projectGlobal(su.lon, su.lat);
          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(wpt, shift);
            if (onScreen(sp[0], sp[1], 45)) {
              positioned.push({ su, x: sp[0], y: sp[1], ox: sp[0], oy: sp[1], shift });
              break; // Render each unit cleanly once in primary visible wrap
            }
          }
        }

        // Unified Priority Collision Solver: Repel units from each other AND from fixed Battle badges, then spring-damp!
        const minDist = k < 1.2 ? 32 : k < 2.5 ? 38 : 44;
        for (let iter = 0; iter < 6; iter++) {
          // 1. Repel units away from fixed Battle badges (Priority 1)
          for (const uItem of positioned) {
            for (const ba of activeBattleAnchors) {
              const dx = uItem.x - ba.x;
              const dy = uItem.y - (ba.y - 6); // Account for battle label pill above starburst
              const d = Math.hypot(dx, dy);
              const keepClear = ba.r + 16;
              if (d < keepClear) {
                const push = (keepClear - d) * 0.65;
                if (d > 0.01) {
                  uItem.x += (dx / d) * push;
                  uItem.y += (dy / d) * push;
                } else {
                  uItem.y += keepClear * 0.65;
                }
              }
            }
          }
          // 2. Repel units away from each other
          for (let i = 0; i < positioned.length; i++) {
            for (let j = i + 1; j < positioned.length; j++) {
              const a = positioned[i];
              const b = positioned[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const d = Math.hypot(dx, dy);
              if (d < minDist && d > 0.01) {
                const push = (minDist - d) * 0.46;
                const ux = dx / d;
                const uy = dy / d;
                a.x -= ux * push; a.y -= uy * push;
                b.x += ux * push; b.y += uy * push;
              } else if (d <= 0.01) {
                a.x -= 10; b.x += 10;
              }
            }
          }
        }

        // Exponential spring damping so displaced counters glide smoothly with zero jitter!
        const springs = springOffsetsRef.current;
        for (const item of positioned) {
          const targetDx = item.x - item.ox;
          const targetDy = item.y - item.oy;
          const prev = springs.get(item.su.unit.id);
          if (prev) {
            const dx = prev.dx + (targetDx - prev.dx) * 0.24;
            const dy = prev.dy + (targetDy - prev.dy) * 0.24;
            prev.dx = dx;
            prev.dy = dy;
            item.x = item.ox + dx;
            item.y = item.oy + dy;
          } else {
            springs.set(item.su.unit.id, { dx: targetDx, dy: targetDy });
          }
        }

        // Subtle tapered tactical motion wakes behind moving units + leader lines for displaced counters
        for (const item of positioned) {
          const { su, shift } = item;
          if (su.isMoving && su.trail.length >= 2) {
            const fCol = FACTION_COLORS[su.unit.faction] || FACTION_COLORS.allies;
            ctx.save();
            ctx.lineCap = 'round';
            for (let ti = 0; ti < su.trail.length - 1; ti++) {
              const p0 = toScreenShift(projectGlobal(su.trail[ti][0], su.trail[ti][1]), shift);
              const p1 = toScreenShift(projectGlobal(su.trail[ti + 1][0], su.trail[ti + 1][1]), shift);
              if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 180) continue; // skip wrap seam
              const frac = (ti + 1) / (su.trail.length - 1);
              ctx.beginPath();
              ctx.moveTo(p0[0], p0[1]);
              ctx.lineTo(p1[0], p1[1]);
              ctx.strokeStyle = fCol.border;
              ctx.globalAlpha = frac * 0.42 * su.opacity;
              ctx.lineWidth = 1.0 + frac * 1.8;
              ctx.stroke();
            }
            ctx.restore();
          }

          if (Math.hypot(item.x - item.ox, item.y - item.oy) > 14) {
            ctx.save();
            ctx.globalAlpha = su.opacity;
            ctx.beginPath();
            ctx.moveTo(item.ox, item.oy);
            ctx.lineTo(item.x, item.y);
            ctx.strokeStyle = 'rgba(235, 224, 195, 0.45)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(item.ox, item.oy, 2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(245, 218, 145, 0.75)';
            ctx.fill();
            ctx.restore();
          }
        }

        for (const item of positioned) {
          const { su, x, y, shift } = item;
          const fCol = FACTION_COLORS[su.unit.faction] || FACTION_COLORS.allies;
          const isSelected = sel?.kind === 'unit' && sel.data.id === su.unit.id;
          const isDeception = su.status === 'deception';

          ctx.save();
          ctx.globalAlpha = su.opacity;

          if (su.status === 'airborne_drop' && su.dropOrigin) {
            const orig = toScreenShift(projectGlobal(su.dropOrigin[0], su.dropOrigin[1]), shift);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(orig[0], orig[1]);
            ctx.quadraticCurveTo((orig[0] + x) / 2, Math.min(orig[1], y) - 36, x, y);
            ctx.strokeStyle = '#ffe58f';
            ctx.lineWidth = 1.8;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -animSec * 30;
            ctx.stroke();
            ctx.restore();

            const chuteBob = Math.sin(animSec * 4.5) * 3.5;
            const cy = y - 22 + chuteBob;
            ctx.beginPath();
            ctx.arc(x, cy, 8, Math.PI, 0);
            ctx.closePath();
            ctx.fillStyle = '#fff9e6';
            ctx.fill();
            ctx.strokeStyle = '#d4a857';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - 7, cy); ctx.lineTo(x, cy + 10);
            ctx.moveTo(x, cy); ctx.lineTo(x, cy + 10);
            ctx.moveTo(x + 7, cy); ctx.lineTo(x, cy + 10);
            ctx.strokeStyle = 'rgba(255, 245, 210, 0.85)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }

          if (su.status === 'attacking' || su.status === 'encircled') {
            const pPhase = (animSec * (su.status === 'encircled' ? 2.4 : 1.5)) % 1;
            ctx.beginPath();
            ctx.arc(x, y, 12 + pPhase * 11, 0, Math.PI * 2);
            ctx.strokeStyle =
              su.status === 'encircled'
                ? `rgba(255, 195, 55, ${(1 - pPhase) * 0.95})`
                : `rgba(255, 92, 92, ${(1 - pPhase) * 0.78})`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }

          const cw = isSelected ? 32 : 28;
          const ch = isSelected ? 21 : 18;
          ctx.save();
          ctx.translate(x, y);

          // Crisp directional heading chevron when unit is actively advancing/sailing!
          if (su.isMoving) {
            const rad = (-su.headingDeg * Math.PI) / 180;
            const distR = Math.max(cw, ch) * 0.64;
            ctx.save();
            ctx.rotate(rad);
            ctx.fillStyle = isSelected ? '#ffe082' : fCol.border;
            ctx.beginPath();
            ctx.moveTo(distR + 5, 0);
            ctx.lineTo(distR - 1, -3.5);
            ctx.lineTo(distR - 1, 3.5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.beginPath();
          ctx.roundRect(-cw / 2 + 1.5, -ch / 2 + 2, cw, ch, 3);
          ctx.fill();

          ctx.fillStyle = isDeception ? 'rgba(32, 46, 66, 0.82)' : fCol.bg;
          ctx.strokeStyle = isSelected ? '#ffe082' : isDeception ? '#f5cb5c' : fCol.border;
          ctx.lineWidth = isSelected ? 2.3 : 1.4;
          if (isDeception) ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 3);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = isSelected ? '#ffe082' : fCol.border;
          ctx.font = '700 7px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(su.unit.echelon, 0, -ch / 2 - 1);

          ctx.strokeStyle = fCol.text;
          ctx.fillStyle = fCol.text;
          ctx.lineWidth = 1.3;
          const br = su.unit.branch;
          if (br === 'panzer' || br === 'mechanized') {
            ctx.beginPath();
            ctx.roundRect(-8, -4.2, 16, 8.4, 4.2);
            ctx.stroke();
            if (br === 'mechanized') {
              ctx.beginPath();
              ctx.moveTo(-10, -6); ctx.lineTo(10, 6);
              ctx.moveTo(10, -6); ctx.lineTo(-10, 6);
              ctx.stroke();
            }
          } else if (br === 'infantry' || br === 'fortress') {
            ctx.beginPath();
            ctx.moveTo(-10, -6); ctx.lineTo(10, 6);
            ctx.moveTo(10, -6); ctx.lineTo(-10, 6);
            ctx.stroke();
            if (br === 'fortress') ctx.fillRect(-3.5, -3.5, 7, 7);
          } else if (br === 'airborne') {
            ctx.beginPath();
            ctx.moveTo(-9, 2);
            ctx.quadraticCurveTo(-4.5, -5, 0, 1);
            ctx.quadraticCurveTo(4.5, -5, 9, 2);
            ctx.stroke();
          } else if (br === 'mountain') {
            ctx.beginPath();
            ctx.moveTo(-7, 5); ctx.lineTo(0, -5); ctx.lineTo(7, 5);
            ctx.closePath();
            ctx.fill();
          } else if (br === 'uboat') {
            ctx.beginPath();
            ctx.ellipse(0, 2, 9.5, 3, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(-2, -4.5, 4, 4);
            ctx.fillRect(0, -7, 1.2, 3);
          } else if (br === 'carrier') {
            // Iconic Aircraft Carrier Flat-Top + Island Superstructure!
            ctx.fillRect(-10.5, 0, 21, 3);
            ctx.beginPath();
            ctx.moveTo(-9, 3); ctx.lineTo(9, 3); ctx.lineTo(7, 6); ctx.lineTo(-7, 6);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(3, -4.5, 3.5, 4.5); // Bridge island
            ctx.fillRect(-7, -2.5, 6, 1.5);  // Parked plane silhouettes
          } else if (br === 'battleship' || br === 'naval_fleet') {
            ctx.beginPath();
            ctx.moveTo(-10, 1.5); ctx.lineTo(10, 1.5); ctx.lineTo(7.5, 5); ctx.lineTo(-8, 5);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(-5, -3.5, 9, 5);
            ctx.fillRect(-1.5, -6.5, 3, 3);
          } else if (br === 'convoy' || br === 'troopship') {
            ctx.beginPath();
            ctx.moveTo(-9.5, 1.5); ctx.lineTo(9.5, 1.5); ctx.lineTo(7.5, 5); ctx.lineTo(-7.5, 5);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(-5, -4, 3, 5);
            ctx.fillRect(1, -4, 3, 5);
          } else if (br === 'bomber' || br === 'fighter') {
            ctx.beginPath();
            ctx.moveTo(0, -6); ctx.lineTo(2, -1); ctx.lineTo(9, 1); ctx.lineTo(2, 2.5);
            ctx.lineTo(0, 6); ctx.lineTo(-2, 2.5); ctx.lineTo(-9, 1); ctx.lineTo(-2, -1);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.font = '700 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', 0, 0.5);
          }

          ctx.font = '600 7.5px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const tag = su.unit.shortCode;
          const tw = ctx.measureText(tag).width + 6;
          ctx.fillStyle = 'rgba(9, 14, 21, 0.85)';
          ctx.fillRect(-tw / 2, ch / 2 + 2, tw, 10.5);
          ctx.fillStyle = isDeception ? '#ffe082' : '#ebe6d9';
          ctx.fillText(tag, 0, ch / 2 + 3.5);
          ctx.restore();
          ctx.restore(); // Restore unit opacity group

          hits.push({
            kind: 'unit',
            x,
            y,
            r: 18,
            label: su.unit.name,
            sub: su.note || `${su.status.replace('_', ' ').toUpperCase()} — ${su.unit.commander}`,
            entity: { kind: 'unit', data: su.unit },
          });
        }
      }

      // ------------------------------------------------------------------
      // GLOBAL BATTLE & TURNING-POINT MARKERS
      // ------------------------------------------------------------------
      if (ly.battles) {
        for (const item of bk.battles) {
          const active = day >= item.startDay - 4 && day <= item.endDay + 12;
          const recent = day > item.endDay + 12 && day <= item.endDay + 75;
          if (!active && !recent) continue;

          for (const shift of overlayTileShifts) {
            const sp = toScreenShift(item.pt, shift);
            if (!onScreen(sp[0], sp[1], 30)) continue;

            const ev = item.battle;
            const isSelected = sel?.kind === 'battle' && sel.data.id === ev.id;
            const isAtomic = ev.type === 'atomic';

            ctx.save();
            ctx.globalAlpha = active ? 1 : 0.42;
            ctx.translate(sp[0], sp[1]);

            if (active) {
              const p = (animSec * 1.4) % 1;
              ctx.beginPath();
              ctx.arc(0, 0, 8 + p * (isAtomic ? 24 : 16), 0, Math.PI * 2);
              ctx.strokeStyle = isAtomic
                ? `rgba(255, 240, 140, ${(1 - p) * 0.98})`
                : ev.type === 'political'
                ? `rgba(235, 195, 92, ${(1 - p) * 0.9})`
                : `rgba(255, 118, 72, ${(1 - p) * 0.95})`;
              ctx.lineWidth = isAtomic ? 2.6 : 2;
              ctx.stroke();
            }

            const r = ev.importance === 3 ? 8.5 : 6.8;
            ctx.beginPath();
            if (ev.type === 'political') {
              ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
            } else {
              for (let i = 0; i < 16; i++) {
                const rad = i % 2 === 0 ? r * 1.25 : r * 0.58;
                const a = (i * Math.PI) / 8;
                if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
                else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
              }
              ctx.closePath();
            }

            ctx.fillStyle = isAtomic
              ? '#fff29e'
              : ev.type === 'political'
              ? '#d4a857'
              : ev.victor === 'axis'
              ? '#e64548'
              : ev.victor === 'ussr'
              ? '#3ec987'
              : '#4ea8f5';
            ctx.fill();
            ctx.strokeStyle = isSelected ? '#ffffff' : '#0b1017';
            ctx.lineWidth = isSelected ? 2.2 : 1.3;
            ctx.stroke();

            if (active) {
              ctx.font = '700 9.5px "Inter", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              const txt = ev.shortName;
              const tw = ctx.measureText(txt).width + 10;
              ctx.fillStyle = 'rgba(11, 16, 24, 0.92)';
              ctx.beginPath();
              ctx.roundRect(-tw / 2, -r - 18, tw, 15, 3);
              ctx.fill();
              ctx.strokeStyle = isAtomic ? '#fff099' : 'rgba(212, 168, 87, 0.55)';
              ctx.lineWidth = 0.9;
              ctx.stroke();
              ctx.fillStyle = isAtomic ? '#fff8cc' : '#f8e6bd';
              ctx.fillText(txt, 0, -r - 6);
            }
            ctx.restore();

            hits.push({
              kind: 'battle',
              x: sp[0],
              y: sp[1],
              r: 16,
              label: ev.name,
              sub: `${ev.date} • ${ev.theater}`,
              entity: { kind: 'battle', data: ev },
            });
            break;
          }
        }
      }

      ctx.restore();
      hitTargetsRef.current = hits;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [baked, dayRef]);

  // ULTRA-FAST WRAPPED Global Country Hit-Testing (< 0.05ms!)
  const findCountryAtScreen = (sx: number, sy: number): CountryProfile | null => {
    const hctx = hitCtxRef.current;
    if (!hctx) return null;
    const t = transformRef.current;
    const rawWx = (sx - t.x) / t.k;
    const wx = ((rawWx % WORLD_W) + WORLD_W) % WORLD_W;
    const wy = (sy - t.y) / t.k;

    for (const c of baked.countries) {
      if (!c.profile) continue;
      const [minX, minY, maxX, maxY] = c.bbox;
      if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
      if (hctx.isPointInPath(c.path2D, wx, wy)) {
        return c.profile;
      }
    }
    return null;
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const targets = hitTargetsRef.current;
    for (let i = targets.length - 1; i >= 0; i--) {
      const h = targets[i];
      if (Math.hypot(x - h.x, y - h.y) <= h.r) {
        hoverCountryIdRef.current = null;
        setHoverInfo({
          x,
          y,
          title: h.label,
          subtitle: h.sub,
          badge: h.kind.replace('_', ' ').toUpperCase(),
        });
        return;
      }
    }

    const country = findCountryAtScreen(x, y);
    if (country) {
      hoverCountryIdRef.current = country.id;
      const phase = getCountryPhaseAtDay(country, dayRef ? dayRef.current : stateRef.current.currentDay);
      setHoverInfo({
        x,
        y,
        title: country.name,
        subtitle: `${phase.statusLabel} • ${phase.leader}`,
        badge: phase.officialName,
      });
    } else {
      hoverCountryIdRef.current = null;
      setHoverInfo(null);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const targets = hitTargetsRef.current;
    for (let i = targets.length - 1; i >= 0; i--) {
      const h = targets[i];
      if (Math.hypot(x - h.x, y - h.y) <= h.r) {
        onSelect(h.entity);
        return;
      }
    }

    const activeDay = dayRef ? dayRef.current : stateRef.current.currentDay;
    if (activeDay > VE_DAY) {
      const t = transformRef.current;
      const rawWx = (x - t.x) / t.k;
      const wx = ((rawWx % WORLD_W) + WORLD_W) % WORLD_W;
      const wy = (y - t.y) / t.k;
      const lonLat = invertGlobal(wx, wy);
      for (const zone of POSTWAR_ZONES) {
        if (pointInRing(lonLat, zone.coordinates)) {
          onSelect({ kind: 'postwar_zone', data: zone });
          return;
        }
      }
    }

    const country = findCountryAtScreen(x, y);
    if (country) onSelect({ kind: 'country', data: country });
    else onSelect(null);
  };

  const handleZoomBy = (factor: number) => {
    if (!canvasRef.current || !zoomBehaviorRef.current) return;
    d3Selection
      .select(canvasRef.current)
      .transition()
      .duration(280)
      .call(zoomBehaviorRef.current.scaleBy, factor);
  };

  void currentDay;

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#08121d]">
      <canvas
        ref={canvasRef}
        onMouseMove={handlePointerMove}
        onMouseLeave={() => {
          setHoverInfo(null);
          hoverCountryIdRef.current = null;
        }}
        onClick={handleClick}
        className="block w-full h-full cursor-grab active:cursor-grabbing"
      />

      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-30 max-w-xs rounded-lg border border-[#d4a857]/40 bg-[#0c131d]/95 px-3 py-2 shadow-2xl backdrop-blur-md"
          style={{
            left: Math.min(hoverInfo.x + 16, size.width - 270),
            top: Math.max(12, hoverInfo.y - 68),
          }}
        >
          {hoverInfo.badge && (
            <div className="font-mono-tech text-[10px] tracking-wider text-[#d4a857] uppercase mb-0.5 truncate">
              {hoverInfo.badge}
            </div>
          )}
          <div className="text-xs font-semibold text-[#f4efe4] leading-snug">{hoverInfo.title}</div>
          <div className="text-[11px] text-[#a9b4c2] leading-snug mt-0.5">{hoverInfo.subtitle}</div>
          <div className="text-[9.5px] text-[#d4a857]/75 mt-1 font-mono-tech">Click to inspect details</div>
        </div>
      )}

      <div
        className={`absolute z-20 flex flex-col gap-1.5 transition-all duration-200 ${
          presentationMode ? 'bottom-24' : telemetryOpen ? 'bottom-[238px]' : 'bottom-32'
        } ${rightPanelVisible ? 'right-[364px]' : 'right-4'}`}
      >
        <button
          onClick={() => handleZoomBy(1.45)}
          title="Zoom In"
          className="war-panel w-9 h-9 rounded-lg flex items-center justify-center text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74] transition text-lg font-bold cursor-pointer"
        >
          +
        </button>
        <button
          onClick={() => handleZoomBy(0.68)}
          title="Zoom Out"
          className="war-panel w-9 h-9 rounded-lg flex items-center justify-center text-[#efeae0] hover:border-[#d4a857]/60 hover:text-[#f5cc74] transition text-lg font-bold cursor-pointer"
        >
          −
        </button>
      </div>
    </div>
  );
};
