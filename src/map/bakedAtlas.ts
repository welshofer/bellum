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
import { resolveCountryBaseFill } from '../utils/colors';
import { createLazyEraCache } from '../utils/perfUtils';
import { parseDateToDay } from '../utils/time';
import { GLOBAL_D3_PROJ, WORLD_H, WORLD_W, projectGlobal } from './projection';
import { DDAY_BEACHES, HistoricalBorderEra, OCEAN_LABELS, resolveCanonicalTopoId } from './constants';
import {
  buildGhostOutlinesByBenchmark,
  buildPolylineCumLengths,
  computePointsBBox,
  GHOST_TRACK_IDS_BY_BENCHMARK,
  makePolyPath2D,
  mergeWorldBBoxes,
  sampleQuadraticArc,
  type GhostOutlineEntry,
  type WorldBBox,
} from './geometry';
import { computeAirArcControlPoint, indexBakedCountries } from './drawOverlays';
export { buildGhostOutlinesByBenchmark, GHOST_TRACK_IDS_BY_BENCHMARK, indexBakedCountries };
export type { GhostOutlineEntry };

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
  const [, eqY] = projectGlobal(0, 0);
  const [leftEqX] = projectGlobal(-180, 0);
  const [rightEqX] = projectGlobal(180, 0);
  const [pmX, gratTopY] = projectGlobal(0, 82);
  const [, gratBotY] = projectGlobal(0, -60);
  const [dlX] = projectGlobal(180, 0);

  const equatorPath = new Path2D();
  equatorPath.moveTo(leftEqX, eqY);
  equatorPath.lineTo(rightEqX, eqY);

  const primeMeridianPath = new Path2D();
  primeMeridianPath.moveTo(pmX, gratTopY);
  primeMeridianPath.lineTo(pmX, gratBotY);

  const dateLinePath = new Path2D();
  dateLinePath.moveTo(dlX, gratTopY);
  dateLinePath.lineTo(dlX, gratBotY);

  const INDIA_BLOC = new Set(['356', '586', '050']);
  const USSR_BASE_BLOC = new Set(['643', '804', '112', '398', '268', '051', '031', '860', '795', '417', '762']);
  const USSR_WITH_BESSARABIA_BLOC = new Set([...USSR_BASE_BLOC, '498']);
  const USSR_EXPANDED_BLOC = new Set([...USSR_WITH_BESSARABIA_BLOC, '233', '428', '440']);
  const YUGO_BLOC = new Set(['688', '191', '070', '705', '499', '807']);
  const CZECH_BLOC = new Set(['203', '703']);
  const KOREA_BLOC = new Set(['408', '410']);
  const SUDAN_BLOC = new Set(['729', '728']); // Anglo-Egyptian Sudan (South Sudan did not exist until 2011)
  const ROMANIA_PRE1940_BLOC = new Set(['642', '498']); // Greater Romania + Bessarabia prior to June 28, 1940

  const buildHistoricalBorderMesh = (
    dissolveCzech: boolean,
    dissolveKorea: boolean,
    dissolveBessarabia: boolean,
    dissolveBaltics: boolean
  ) => {
    const ussrSet = dissolveBaltics
      ? USSR_EXPANDED_BLOC
      : dissolveBessarabia
      ? USSR_WITH_BESSARABIA_BLOC
      : USSR_BASE_BLOC;
    const sameBloc = (idA: string, idB: string) =>
      (INDIA_BLOC.has(idA) && INDIA_BLOC.has(idB)) ||
      (ussrSet.has(idA) && ussrSet.has(idB)) ||
      (YUGO_BLOC.has(idA) && YUGO_BLOC.has(idB)) ||
      (SUDAN_BLOC.has(idA) && SUDAN_BLOC.has(idB)) ||
      (!dissolveBessarabia && ROMANIA_PRE1940_BLOC.has(idA) && ROMANIA_PRE1940_BLOC.has(idB)) ||
      (dissolveCzech && CZECH_BLOC.has(idA) && CZECH_BLOC.has(idB)) ||
      (dissolveKorea && KOREA_BLOC.has(idA) && KOREA_BLOC.has(idB));

    const m = mesh(topoCountries, topoCountries.objects.countries, (a, b) => {
      const nameA = (a.properties as { name?: string } | undefined)?.name;
      const nameB = (b.properties as { name?: string } | undefined)?.name;
      const idA = resolveCanonicalTopoId(a.id, nameA);
      const idB = resolveCanonicalTopoId(b.id, nameB);
      if (idA === '010' || idB === '010') return false;
      if (a === b) return true;
      if (idA && idA === idB) return false;
      return !sameBloc(idA, idB);
    });
    return new Path2D(pathStr(m) || '');
  };

  const getBorderMesh = createLazyEraCache<HistoricalBorderEra, Path2D>((era) => {
    switch (era) {
      case 'pre1939':
        return buildHistoricalBorderMesh(true, true, false, false);
      case 'splitCzech':
        return buildHistoricalBorderMesh(false, true, false, false);
      case 'postBessarabia':
        return buildHistoricalBorderMesh(false, true, true, false);
      case 'wartime':
        return buildHistoricalBorderMesh(false, true, true, true);
      case 'postwar':
        return buildHistoricalBorderMesh(true, false, true, true);
    }
  });

  const countries = filteredCountries.map((f) => {
    const cid = resolveCanonicalTopoId(f.id, f.properties?.name);
    const profile = getCountryById(cid || undefined, f.properties?.name);
    const d = pathStr(f) || '';
    const bounds = pathStr.bounds(f);
    const p2d = new Path2D(d);
    return {
      id: cid || f.properties?.name || '',
      name: f.properties?.name || '',
      profile,
      baseFill: resolveCountryBaseFill(cid, profile?.id, 'classic'),
      path2D: p2d,
      bbox: [bounds[0][0], bounds[0][1], bounds[1][0], bounds[1][1]] as [number, number, number, number],
    };
  });

  const { profiledCountries, countriesByProfileId } = indexBakedCountries(countries);

  const germanyPath = countries.find((c) => c.id === '276')?.path2D || null;
  const austriaPath = countries.find((c) => c.id === '040')?.path2D || null;
  let excludeAustriaClipPath: Path2D | null = null;
  if (austriaPath) {
    const clip = new Path2D();
    clip.rect(0, 0, WORLD_W, WORLD_H);
    clip.addPath(austriaPath);
    excludeAustriaClipPath = clip;
  }
  const switzerlandPath = countries.find((c) => c.id === '756')?.path2D || null;
  const italyPath = countries.find((c) => c.id === '380')?.path2D || null;
  const hungaryPath = countries.find((c) => c.id === '348')?.path2D || null;
  const northKoreaPath = countries.find((c) => c.id === '408')?.path2D || null;
  const chinaPath = countries.find((c) => c.id === '156')?.path2D || null;

  const findCountryBBox = (id: string): WorldBBox | null =>
    countries.find((c) => c.id === id)?.bbox || null;
  const germanyBBox = findCountryBBox('276');
  const austriaBBox = findCountryBBox('040');
  const italyBBox = findCountryBBox('380');
  const hungaryBBox = findCountryBBox('348');
  const northKoreaBBox = findCountryBBox('408');
  const yugoIds = new Set(['688', '191', '070', '705', '499', '807']);
  const yugoslaviaBBox = mergeWorldBBoxes(
    countries.filter((c) => yugoIds.has(c.id)).map((c) => c.bbox)
  );

  const combinePaths = (ids: string[]): Path2D | null => {
    const idSet = new Set(ids);
    const p = new Path2D();
    let count = 0;
    for (const c of countries) {
      if (idSet.has(c.id)) {
        p.addPath(c.path2D);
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
  const norwayClipPath = combinePaths(['578']);

  const b1938 = borders1938Raw as unknown as GeoJSON.FeatureCollection;
  const ger1938F = b1938.features.find((f) => f.properties?.name === 'Germany') || null;
  const pol1938F = b1938.features.find((f) => f.properties?.name === 'Poland') || null;
  const rom1938F = b1938.features.find((f) => f.properties?.name === 'Romania') || null;
  const fin1938F = b1938.features.find((f) => f.properties?.name === 'Finland') || null;

  const ger1938Path = ger1938F ? new Path2D(pathStr(ger1938F) || '') : null;
  const pol1938Path = pol1938F ? new Path2D(pathStr(pol1938F) || '') : null;
  const rom1938Path = rom1938F ? new Path2D(pathStr(rom1938F) || '') : null;
  const fin1938Path = fin1938F ? new Path2D(pathStr(fin1938F) || '') : null;

  const featureBBox = (f: GeoJSON.Feature | null): WorldBBox | null => {
    if (!f) return null;
    const b = pathStr.bounds(f);
    return [b[0][0], b[0][1], b[1][0], b[1][1]];
  };
  const ger1938BBox = featureBBox(ger1938F);
  const pol1938BBox = featureBBox(pol1938F);
  const rom1938BBox = featureBBox(rom1938F);
  const fin1938BBox = featureBBox(fin1938F);

  const sudetenPath = makePolyPath2D(SUDETENLAND_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat)));
  const karafutoPts = KARAFUTO_KURILS_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat));
  const karafutoPath = makePolyPath2D(karafutoPts);
  const karafutoBBox = computePointsBBox(karafutoPts, 2);
  const transylvaniaPts = NORTHERN_TRANSYLVANIA_POLYGON.map(([lon, lat]) => projectGlobal(lon, lat));
  const transylvaniaPath = makePolyPath2D(transylvaniaPts);
  const transylvaniaBBox = computePointsBBox(transylvaniaPts, 2);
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

  const rivers = MAJOR_RIVERS.map((r) => {
    const pts = r.coordinates.map(([lon, lat]) => projectGlobal(lon, lat));
    const path2D = new Path2D();
    pts.forEach((p, idx) => {
      if (idx === 0) path2D.moveTo(p[0], p[1]);
      else path2D.lineTo(p[0], p[1]);
    });
    return { path2D, bbox: computePointsBBox(pts, 4) };
  });

  const ironCurtainPts = IRON_CURTAIN_LINE.map(([lon, lat]) => projectGlobal(lon, lat));
  const ironCurtainPath = new Path2D();
  ironCurtainPts.forEach((p, i) => {
    if (i === 0) ironCurtainPath.moveTo(p[0], p[1]);
    else ironCurtainPath.lineTo(p[0], p[1]);
  });
  const ironCurtainBBox = computePointsBBox(ironCurtainPts, 8);

  const korea38Pts = KOREA_38TH_PARALLEL.map(([lon, lat]) => projectGlobal(lon, lat));
  const korea38Path = new Path2D();
  korea38Pts.forEach((p, i) => {
    if (i === 0) korea38Path.moveTo(p[0], p[1]);
    else korea38Path.lineTo(p[0], p[1]);
  });
  const korea38BBox = computePointsBBox(korea38Pts, 8);

  const postwarZones = POSTWAR_ZONES.map((z) => ({
    zone: z,
    isAustria: z.id.includes('austria'),
    path2D: makePolyPath2D(z.coordinates.map(([lon, lat]) => projectGlobal(lon, lat))),
    labelPt: projectGlobal(z.labelCoords[0], z.labelCoords[1]),
  }));
  const postwarGermanyZones = postwarZones.filter((z) => !z.isAustria);
  const postwarAustriaZones = postwarZones.filter((z) => z.isAustria);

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
      bbox: computePointsBBox(pts, 14),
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
      cumLengths: buildPolylineCumLengths(pts),
      bbox: computePointsBBox(pts, 16),
      path2D,
      midPt: pts[Math.floor(pts.length / 2)] || null,
    };
  });

  const airOps = AIR_OPERATIONS.map((op) => {
    const originPt = projectGlobal(op.origin[0], op.origin[1]);
    const targets = op.targets.map((t, idx) => {
      const pt = projectGlobal(t.coords[0], t.coords[1]);
      const controlPt = computeAirArcControlPoint(originPt, pt, idx);
      const arcPts = sampleQuadraticArc(originPt, controlPt, pt, 10);
      return { name: t.name, pt, controlPt, arcPts };
    });
    return {
      op,
      startDay: parseDateToDay(op.startDate),
      endDay: parseDateToDay(op.endDate),
      originPt,
      targets,
      bbox: computePointsBBox([originPt, ...targets.map((t) => t.pt)], 48),
    };
  });

  const forceArrows = FORCE_ARROWS.map((a) => {
    const pts = a.points.map(([lon, lat]) => projectGlobal(lon, lat));
    return {
      arrow: a,
      startDay: parseDateToDay(a.startDate),
      endDay: parseDateToDay(a.endDate),
      pts,
      bbox: computePointsBBox(pts, 18),
    };
  });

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
  const ghostOutlinesByBenchmark = buildGhostOutlinesByBenchmark(frontlineTracks);
  const axisPeakOutlines = ghostOutlinesByBenchmark['peak-1942'];

  return {
    landPath,
    graticulePath,
    equatorPath,
    primeMeridianPath,
    dateLinePath,
    getBorderMesh,
    countries,
    profiledCountries,
    countriesByProfileId,
    germanyPath,
    austriaPath,
    excludeAustriaClipPath,
    switzerlandPath,
    italyPath,
    hungaryPath,
    northKoreaPath,
    chinaPath,
    germanyBBox,
    austriaBBox,
    italyBBox,
    hungaryBBox,
    northKoreaBBox,
    yugoslaviaBBox,
    manchuriaSovietClipPath,
    seAsiaClipPath,
    northAfricaClipPath,
    eastAfricaClipPath,
    yugoslaviaClipPath,
    norwayClipPath,
    ger1938Path,
    pol1938Path,
    ger1938BBox,
    pol1938BBox,
    rom1938Path,
    fin1938Path,
    rom1938BBox,
    fin1938BBox,
    sudetenPath,
    karafutoPath,
    karafutoBBox,
    transylvaniaPath,
    transylvaniaBBox,
    pacificIslands,
    reliefFeatures,
    tacticalLandmarks,
    axisPeakOutlines,
    ghostOutlinesByBenchmark,
    rivers,
    ironCurtainPath,
    ironCurtainBBox,
    korea38Path,
    korea38BBox,
    postwarZones,
    postwarGermanyZones,
    postwarAustriaZones,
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
