import {
  AirOperation,
  BattleEvent,
  CountryProfile,
  FortificationLine,
  MilitaryUnit,
  NavalRoute,
  PacificIslandNode,
  SelectedEntity,
  TacticalLandmark,
  UnitBranch,
} from '../types/ww2';
import { BATTLE_EVENTS } from '../data/operations';
import { MILITARY_UNITS, getUnitParsedWaypoints, sampleUnitAtDay } from '../data/units';
import { PACIFIC_ISLAND_NODES } from '../data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../data/terrainAndTactical';
import { haversineKm } from '../map/projection';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseDateToDay } from './time';

export interface RelatedLink {
  id: string;
  label: string;
  sub: string;
  badge: string;
  entity: NonNullable<SelectedEntity>;
  jumpDate?: string;
  coords?: [number, number];
  zoom?: number;
}

const PARSED_BATTLES = BATTLE_EVENTS.map((b) => ({
  b,
  startDay: parseDateToDay(b.date),
  endDay: parseDateToDay(b.endDate),
}));

const PARSED_LANDMARKS = TACTICAL_LANDMARKS.map((lm) => ({
  lm,
  startDay: parseDateToDay(lm.startDate),
  endDay: parseDateToDay(lm.endDate),
}));

const COUNTRY_EVENT_KEYWORDS: Record<string, readonly string[]> = {
  '840': ['pearl harbor', 'midway', 'guadalcanal', 'normandy', 'd-day', 'iwo jima', 'okinawa', 'hiroshima', 'nagasaki', 'trinity', 'torch', 'bulge', 'leyte', 'saipan', 'coral sea'],
  '124': ['normandy', 'd-day', 'atlantic', 'dieppe', 'sicily', 'italy', 'cassino', 'scheldt', 'juno'],
  '036': ['coral sea', 'singapore', 'guadalcanal', 'el alamein', 'new guinea', 'kokoda', 'darwin', 'leyte'],
  '076': ['cassino', 'italy', 'italian', 'atlantic', 'monte cassino'],
  '643': ['barbarossa', 'moscow', 'stalingrad', 'kursk', 'leningrad', 'bagration', 'berlin', 'manchuria', 'khalkhin', 'winter war'],
  '826': ['britain', 'dunkirk', 'el alamein', 'normandy', 'd-day', 'singapore', 'atlantic', 'market garden', 'imphal', 'bismarck', 'blitz'],
  '392': ['pearl harbor', 'midway', 'guadalcanal', 'leyte', 'iwo jima', 'okinawa', 'hiroshima', 'nagasaki', 'singapore', 'nanjing', 'manchuria', 'coral sea', 'saipan'],
  '276': ['poland', 'france', 'britain', 'barbarossa', 'stalingrad', 'kursk', 'normandy', 'bulge', 'berlin', 'dresden', 'anschluss', 'munich', 'bismarck'],
  '156': ['manchuria', 'marco polo', 'nanjing', 'shanghai', 'ichigo', 'china', 'burma', 'imphal'],
  '554': ['el alamein', 'crete', 'cassino', 'coral sea', 'guadalcanal'],
  '356': ['imphal', 'kohima', 'burma', 'singapore', 'el alamein', 'cassino'],
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeIdiomCollisions(text: string): string {
  return text.replace(/turkey\s+shoot/gi, '');
}

function getUnitMinDistanceToBattleKm(
  unit: MilitaryUnit,
  bCoord: [number, number],
  bStart: number,
  bEnd: number
): { dist: number; coords: [number, number] } | null {
  const midDay = Math.floor((bStart + bEnd) / 2);
  let bestDist = Number.POSITIVE_INFINITY;
  let bestCoords: [number, number] | null = null;

  const sampleDays = [bStart, midDay, bEnd];
  for (const d of sampleDays) {
    const sample = sampleUnitAtDay(unit, d);
    if (!sample) continue;
    const dist = haversineKm(bCoord, [sample.lon, sample.lat]);
    if (dist < bestDist) {
      bestDist = dist;
      bestCoords = [sample.lon, sample.lat];
    }
  }

  const wps = getUnitParsedWaypoints(unit.id);
  for (const wp of wps) {
    if (wp.day < bStart - 5 || wp.day > bEnd + 5) continue;
    const dist = haversineKm(bCoord, [wp.lon, wp.lat]);
    if (dist < bestDist) {
      bestDist = dist;
      bestCoords = [wp.lon, wp.lat];
    }
  }

  return bestCoords ? { dist: bestDist, coords: bestCoords } : null;
}

const WIDE_RANGE_BRANCHES: ReadonlySet<UnitBranch> = new Set([
  'carrier',
  'battleship',
  'naval_fleet',
  'uboat',
  'convoy',
  'troopship',
  'bomber',
  'fighter',
]);

function isWideRangeEngagement(unit: MilitaryUnit, battle: BattleEvent): boolean {
  return (
    WIDE_RANGE_BRANCHES.has(unit.branch) ||
    battle.type === 'naval_battle' ||
    battle.type === 'air_battle' ||
    battle.type === 'amphibious'
  );
}

export function getRelatedForBattle(battle: BattleEvent, limit = 6): RelatedLink[] {
  const bStart = parseDateToDay(battle.date);
  const bEnd = parseDateToDay(battle.endDate);
  const bCoord: [number, number] = [battle.lon, battle.lat];
  const links: { link: RelatedLink; dist: number }[] = [];

  for (const u of MILITARY_UNITS) {
    const best = getUnitMinDistanceToBattleKm(u, bCoord, bStart, bEnd);
    if (!best) continue;
    const maxDist = isWideRangeEngagement(u, battle) ? 1150 : 950;
    if (best.dist <= maxDist) {
      links.push({
        dist: best.dist,
        link: {
          id: `u:${u.id}`,
          label: u.name,
          sub: `${u.shortCode} · ${u.commander}`,
          badge: 'UNIT',
          entity: { kind: 'unit', data: u },
          coords: best.coords,
          zoom: 3.0,
        },
      });
    }
  }

  for (const item of PARSED_LANDMARKS) {
    if (item.endDay < bStart - 30 || item.startDay > bEnd + 30) continue;
    const dist = haversineKm(bCoord, [item.lm.lon, item.lm.lat]);
    if (dist <= 320) {
      links.push({
        dist: dist * 0.6, // prioritize tight tactical sites
        link: {
          id: `lm:${item.lm.id}`,
          label: item.lm.name,
          sub: item.lm.subtitle,
          badge: 'SITE',
          entity: { kind: 'landmark', data: item.lm },
          jumpDate: item.lm.startDate,
          coords: [item.lm.lon, item.lm.lat],
          zoom: Math.max(5.2, item.lm.minZoom + 0.4),
        },
      });
    }
  }

  for (const isl of PACIFIC_ISLAND_NODES) {
    const dist = haversineKm(bCoord, [isl.lon, isl.lat]);
    if (dist <= 380) {
      links.push({
        dist: dist * 0.7,
        link: {
          id: `isl:${isl.id}`,
          label: isl.name,
          sub: isl.strategicRole,
          badge: 'ATOLL',
          entity: { kind: 'island', data: isl },
          coords: [isl.lon, isl.lat],
          zoom: 3.6,
        },
      });
    }
  }

  links.sort((a, b) => a.dist - b.dist);
  return links.slice(0, limit).map((x) => x.link);
}

export function getRelatedBattlesForUnit(unit: MilitaryUnit, limit = 5): RelatedLink[] {
  const wps = getUnitParsedWaypoints(unit.id);
  if (wps.length === 0) return [];
  const uStart = parseDateToDay(unit.startDate);
  const uEnd = parseDateToDay(unit.endDate);
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < uStart - 15 || item.startDay > uEnd + 15) continue;
    const best = getUnitMinDistanceToBattleKm(
      unit,
      [item.b.lon, item.b.lat],
      item.startDay,
      item.endDay
    );
    if (!best) continue;
    const maxDistKm = isWideRangeEngagement(unit, item.b) ? 1150 : 750;
    if (best.dist <= maxDistKm) {
      matched.push({
        dist: best.dist,
        day: item.startDay,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.4,
        },
      });
    }
  }

  matched.sort((a, b) => a.day - b.day || a.dist - b.dist);
  return matched.slice(0, limit).map((x) => x.link);
}

export function getRelatedBattlesForIsland(island: PacificIslandNode, limit = 4): RelatedLink[] {
  const coord: [number, number] = [island.lon, island.lat];
  const matched: { link: RelatedLink; dist: number }[] = [];
  for (const item of PARSED_BATTLES) {
    const dist = haversineKm(coord, [item.b.lon, item.b.lat]);
    if (dist <= 650) {
      matched.push({
        dist,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.4,
        },
      });
    }
  }
  matched.sort((a, b) => a.dist - b.dist);
  return matched.slice(0, limit).map((x) => x.link);
}

export function getRelatedBattlesForLandmark(landmark: TacticalLandmark, limit = 3): RelatedLink[] {
  const coord: [number, number] = [landmark.lon, landmark.lat];
  const lStart = parseDateToDay(landmark.startDate);
  const lEnd = parseDateToDay(landmark.endDate);
  const matched: { link: RelatedLink; dist: number }[] = [];
  for (const item of PARSED_BATTLES) {
    if (item.endDay < lStart - 45 || item.startDay > lEnd + 45) continue;
    const dist = haversineKm(coord, [item.b.lon, item.b.lat]);
    if (dist <= 350) {
      matched.push({
        dist,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.5,
        },
      });
    }
  }
  matched.sort((a, b) => a.dist - b.dist);
  return matched.slice(0, limit).map((x) => x.link);
}

/**
 * Finds the most prominent historical battles/crises tied geographically or by name to a country.
 */
export function getRelatedBattlesForCountry(country: CountryProfile, limit = 5): RelatedLink[] {
  const nameLower = country.name.toLowerCase();
  const nameRe = new RegExp(`\\b${escapeRegExp(nameLower)}\\b`, 'i');
  const keywords = COUNTRY_EVENT_KEYWORDS[country.id] || [];
  const matched: { link: RelatedLink; score: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    const dist = haversineKm(country.labelCoords, [item.b.lon, item.b.lat]);
    const cleanName = sanitizeIdiomCollisions(item.b.name);
    const cleanTheater = sanitizeIdiomCollisions(item.b.theater);
    const directTextHit = nameRe.test(cleanName) || nameRe.test(cleanTheater);
    let aliasHit = false;
    if (!directTextHit && keywords.length > 0) {
      const corpus = `${cleanName} ${item.b.shortName} ${cleanTheater} ${item.b.commanders}`.toLowerCase();
      aliasHit = keywords.some((kw) => corpus.includes(kw));
    }

    if (dist <= 950 || directTextHit || aliasHit) {
      const score =
        (directTextHit ? 0 : aliasHit ? 120 : 400) +
        Math.min(dist, aliasHit ? 2500 : dist) -
        item.b.importance * 120;
      matched.push({
        score,
        day: item.startDay,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'EVENT',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.3,
        },
      });
    }
  }
  matched.sort((a, b) => a.score - b.score || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

/**
 * Returns the middle anchor coordinate along a polyline for camera focusing.
 */
export function getPolylineFocusCoords(
  coords: readonly [number, number][]
): [number, number] | undefined {
  if (coords.length === 0) return undefined;
  return coords[Math.floor(coords.length / 2)];
}

function minDistanceToPointsKm(
  target: [number, number],
  points: readonly [number, number][]
): number {
  let best = Number.POSITIVE_INFINITY;
  for (const pt of points) {
    const d = haversineKm(target, pt);
    if (d < best) best = d;
  }
  return best;
}

function unwrapDeltaLon(lonA: number, lonB: number): number {
  let d = lonB - lonA;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Shortest great-circle distance (km) from a point to a polyline, projecting onto
 * every segment [points[i], points[i+1]] with antimeridian-safe longitude unwrapping.
 */
export function minDistanceToPolylineKm(
  target: [number, number],
  points: readonly [number, number][]
): number {
  if (points.length === 0) return Number.POSITIVE_INFINITY;
  if (points.length === 1) return haversineKm(target, points[0]);

  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dLonAB = unwrapDeltaLon(a[0], b[0]);
    const dLatAB = b[1] - a[1];
    const dLonAT = unwrapDeltaLon(a[0], target[0]);
    const dLatAT = target[1] - a[1];
    const cosLat = Math.max(0.1, Math.cos((((a[1] + b[1]) * 0.5) * Math.PI) / 180));
    const vx = dLonAB * cosLat;
    const vy = dLatAB;
    const lenSq = vx * vx + vy * vy;
    const t =
      lenSq > 1e-12
        ? clamp((dLonAT * cosLat * vx + dLatAT * vy) / lenSq, 0, 1)
        : 0;
    let projLon = a[0] + dLonAB * t;
    while (projLon > 180) projLon -= 360;
    while (projLon < -180) projLon += 360;
    const projLat = a[1] + dLatAB * t;
    const d = haversineKm(target, [projLon, projLat]);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Finds battles overlapping a fortification line's active window and geographical corridor.
 */
export function getRelatedBattlesForFortification(
  fort: FortificationLine,
  limit = 4
): RelatedLink[] {
  if (fort.coordinates.length === 0) return [];
  const fStart = parseDateToDay(fort.startDate);
  const fEnd = parseDateToDay(fort.endDate);
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < fStart - 30 || item.startDay > fEnd + 30) continue;
    const dist = minDistanceToPolylineKm([item.b.lon, item.b.lat], fort.coordinates);
    if (dist <= 600) {
      matched.push({
        dist,
        day: item.startDay,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.4,
        },
      });
    }
  }

  matched.sort((a, b) => a.dist - b.dist || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

/**
 * Finds battles connected in time and airspace to a strategic or tactical air campaign.
 */
export function getRelatedBattlesForAirOp(airOp: AirOperation, limit = 4): RelatedLink[] {
  const anchors: [number, number][] = [
    airOp.origin,
    ...airOp.targets.map((t) => t.coords),
  ];
  const aStart = parseDateToDay(airOp.startDate);
  const aEnd = parseDateToDay(airOp.endDate);
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < aStart - 30 || item.startDay > aEnd + 30) continue;
    const dist = minDistanceToPointsKm([item.b.lon, item.b.lat], anchors);
    if (dist <= 850) {
      matched.push({
        dist,
        day: item.startDay,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.4,
        },
      });
    }
  }

  matched.sort((a, b) => a.dist - b.dist || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

/**
 * Finds battles overlapping a maritime convoy, patrol, or amphibious route's corridor and era.
 */
export function getRelatedBattlesForNavalRoute(
  route: NavalRoute,
  limit = 4
): RelatedLink[] {
  if (route.coordinates.length === 0) return [];
  const rStart = parseDateToDay(route.startDate);
  const rEnd = parseDateToDay(route.endDate);
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < rStart - 30 || item.startDay > rEnd + 30) continue;
    const dist = minDistanceToPolylineKm([item.b.lon, item.b.lat], route.coordinates);
    if (dist <= 1200) {
      matched.push({
        dist,
        day: item.startDay,
        link: {
          id: `b:${item.b.id}`,
          label: item.b.name,
          sub: `${item.b.date} · ${item.b.theater}`,
          badge: 'BATTLE',
          entity: { kind: 'battle', data: item.b },
          jumpDate: item.b.date,
          coords: [item.b.lon, item.b.lat],
          zoom: 3.0,
        },
      });
    }
  }

  matched.sort((a, b) => a.dist - b.dist || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

export interface UnitItineraryState {
  activeIndex: number; // -1 if before first waypoint
  completedCount: number;
  totalCount: number;
  progressPct: number;
  statuses: ('completed' | 'active' | 'upcoming')[];
}

/**
 * Computes timeline completion and per-waypoint state for a military unit on a given day.
 */
export function computeUnitItineraryState(unit: MilitaryUnit, currentDay: number): UnitItineraryState {
  const wps = getUnitParsedWaypoints(unit.id);
  const totalCount = wps.length;
  if (totalCount === 0) {
    return { activeIndex: -1, completedCount: 0, totalCount: 0, progressPct: 0, statuses: [] };
  }

  let activeIndex = -1;
  for (let i = 0; i < totalCount; i++) {
    if (currentDay >= wps[i].day) {
      activeIndex = i;
    } else {
      break;
    }
  }

  const firstDay = wps[0].day;
  const lastDay = wps[totalCount - 1].day;
  const progressPct =
    currentDay < firstDay
      ? 0
      : currentDay >= lastDay
      ? 100
      : Math.round(((currentDay - firstDay) / Math.max(1, lastDay - firstDay)) * 100);

  const statuses: ('completed' | 'active' | 'upcoming')[] = wps.map((_, idx) => {
    if (activeIndex < 0) return 'upcoming';
    if (idx < activeIndex) return 'completed';
    if (idx === activeIndex) return 'active';
    return 'upcoming';
  });

  const completedCount = activeIndex < 0 ? 0 : activeIndex + 1;
  return { activeIndex, completedCount, totalCount, progressPct, statuses };
}

export interface BattleReplayPlan {
  startDay: number;
  startDateISO: string;
  center: [number, number];
  zoom: number;
  speedDaysPerSec: number;
}

/**
 * Generates a slow-motion tactical campaign replay framing for any historical battle.
 */
export function computeBattleReplayPlan(battle: BattleEvent): BattleReplayPlan {
  const startDay = clamp(parseDateToDay(battle.date) - 3, MIN_DAY, MAX_DAY);
  return {
    startDay,
    startDateISO: formatDayISO(startDay),
    center: [battle.lon, battle.lat],
    zoom: 3.8,
    speedDaysPerSec: 1.5,
  };
}
