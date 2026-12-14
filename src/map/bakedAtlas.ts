import * as d3Geo from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-50m.json';
import landAtlas from 'world-atlas/land-50m.json';
import borders1938Raw from '../data/borders1938.json';

import { getCountryById } from '../data/countries';
import { FORTIFICATIONS, KEY_CITIES, MAJOR_RIVERS, TERRAIN_ZONES } from '../data/fortifications';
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
import { PACIFIC_ISLAND_NODES } from '../data/pacificIslands';
import { PARSED_TACTICAL_LANDMARKS, RELIEF_FEATURES } from '../data/terrainAndTactical';
import {
  AIR_OPERATIONS,
  BATTLE_EVENTS,
  FORCE_ARROWS,
  NAVAL_ROUTES,
  UK_STAGING_MARKERS,
} from '../data/operations';
import { getCountryBaseFill } from '../utils/colors';
import { parseDateToDay } from '../utils/time';
import { GLOBAL_D3_PROJ, projectGlobal } from './projection';
import { DDAY_BEACHES, GHOST_BENCHMARKS, GhostBenchmarkId, OCEAN_LABELS } from './constants';
import { makePolyPath2D, sampleProjectedKeyframes } from './geometry';
import { indexBakedCountries } from './drawOverlays';
export { indexBakedCountries };

export function buildBakedGlobalAtlas() {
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
      if (a === b) return true;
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

  const { profiledCountries, countriesByProfileId } = indexBakedCountries(countries);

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

  // Pre-bake Multi-Date Ghost Comparison Outlines across 4 pivotal WWII benchmarks!
  const ghostTrackIds = new Set([
    'eastern-front-axis',
    'western-front-axis',
    'north-africa-axis-1940-43',
    'china-japan-1931-45',
    'se-asia-burma-singapore-1941-45',
    'pacific-japan-perimeter-1941-45',
    'western-front-allies-1944-45',
    'eastern-front-soviet-1944-45',
  ]);
  const ghostOutlinesByBenchmark: Record<
    GhostBenchmarkId,
    { pts: [number, number][]; color: string; isOcean: boolean }[]
  > = {
    'barbarossa-1941': [],
    'peak-1942': [],
    'dday-1944': [],
    'veday-1945': [],
  };
  for (const bm of GHOST_BENCHMARKS) {
    const out: { pts: [number, number][]; color: string; isOcean: boolean }[] = [];
    for (const item of frontlineTracks) {
      if (!ghostTrackIds.has(item.track.id)) continue;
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
      out.push({ pts, color, isOcean: !!item.track.oceanPerimeter });
    }
    ghostOutlinesByBenchmark[bm.id] = out;
  }
  const axisPeakOutlines = ghostOutlinesByBenchmark['peak-1942'];

  return {
    landPath,
    graticulePath,
    bordersPre1939Path,
    bordersWartimePath,
    bordersPostWarPath,
    countries,
    profiledCountries,
    countriesByProfileId,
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
    ghostOutlinesByBenchmark,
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
    korea38LabelPt: projectGlobal(129.8, 38.0),
  };
}

export type BakedGlobalAtlas = ReturnType<typeof buildBakedGlobalAtlas>;

let CACHED_BAKED: BakedGlobalAtlas | null = null;
export function getBakedAtlas(): BakedGlobalAtlas {
  if (!CACHED_BAKED) CACHED_BAKED = buildBakedGlobalAtlas();
  return CACHED_BAKED;
}
