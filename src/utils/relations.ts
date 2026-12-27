import {
  AirOperation,
  BattleEvent,
  CountryProfile,
  FortificationLine,
  MilitaryUnit,
  NavalRoute,
  PacificIslandNode,
  PostWarZone,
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
  '124': ['normandy', 'd-day', 'battle of the atlantic', 'atlantic charter', 'dieppe', 'sicily', 'cassino', 'monte cassino', 'scheldt', 'juno', 'hong kong'],
  '036': ['coral sea', 'singapore', 'guadalcanal', 'el alamein', 'new guinea', 'kokoda', 'darwin', 'leyte', 'tobruk', 'java sea'],
  '076': ['gothic line', 'monte castello', 'battle of the atlantic'],
  '484': ['manila', 'battle of the atlantic'],
  '643': ['barbarossa', 'moscow', 'stalingrad', 'kursk', 'leningrad', 'bagration', 'berlin', 'manchuria', 'khalkhin', 'winter war'],
  '710': ['ethiopia', 'el alamein', 'tobruk', 'cassino'],
  '826': ['britain', 'dunkirk', 'el alamein', 'normandy', 'd-day', 'singapore', 'battle of the atlantic', 'atlantic charter', 'market garden', 'imphal', 'bismarck', 'blitz'],
  '392': ['pearl harbor', 'midway', 'guadalcanal', 'leyte', 'iwo jima', 'okinawa', 'hiroshima', 'nagasaki', 'singapore', 'nanjing', 'manchuria', 'coral sea', 'saipan'],
  '276': ['poland', 'france', 'battle of britain', 'barbarossa', 'stalingrad', 'kursk', 'normandy', 'bulge', 'berlin', 'dresden', 'anschluss', 'munich', 'bismarck'],
  '156': ['manchuria', 'marco polo', 'nanjing', 'shanghai', 'ichi-go', 'china', 'burma', 'imphal'],
  '554': ['el alamein', 'crete', 'cassino', 'coral sea', 'guadalcanal', 'greece'],
  '356': ['imphal', 'kohima', 'burma', 'singapore', 'el alamein', 'cassino', 'gothic line'],
  '642': ['ploiești', 'stalingrad', 'sevastopol', 'budapest'],
  '348': ['budapest', 'stalingrad', 'munich'],
  '688': ['greece', 'metaxas', 'budapest', 'iron curtain'],
  '352': ['bismarck', 'battle of the atlantic', 'convoy pq-17'],
  '304': ['battle of the atlantic', 'bismarck'],
  '540': ['coral sea', 'guadalcanal', 'cartwheel'],
  '148': ['el alamein', 'tunisia', 'liberation of paris'],
  '180': ['trinity', 'hiroshima'],
  '862': ['battle of the atlantic', 'el alamein', 'normandy'],
  '368': ['el alamein', 'iran crisis'],
  '760': ['el alamein', 'tobruk'],
  '626': ['java sea', 'kokoda'],
  '591': ['pearl harbor', 'battle of the atlantic', 'leyte'],
  '450': ['el alamein', 'singapore'],
};

const STRICT_NEUTRAL_COUNTRY_IDS: ReadonlySet<string> = new Set([
  '756', // Switzerland
  '372', // Ireland
  '620', // Portugal
  '752', // Sweden
  '792', // Turkey
]);

const COMPASS_STOPWORDS: ReadonlySet<string> = new Set(['north', 'south', 'east', 'west']);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractCountryNameAliases(name: string): string[] {
  const trimmed = name.trim();
  const match = /^([^(]+?)\s*\(([^)]+)\)\s*$/.exec(trimmed);
  if (!match) return trimmed ? [trimmed] : [];

  const base = match[1].trim();
  const innerRaw = match[2].trim();
  const aliases: string[] = [];
  const seen = new Set<string>();
  const addAlias = (candidate: string) => {
    const clean = candidate.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    aliases.push(clean);
  };

  addAlias(base);
  for (const partRaw of innerRaw.split('/')) {
    const part = partRaw.trim();
    if (!part) continue;
    if (COMPASS_STOPWORDS.has(part.toLowerCase())) {
      addAlias(`${part} ${base}`);
    } else if (part.length >= 3) {
      addAlias(part);
    }
  }
  return aliases;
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
  'submarine',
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
          jumpDate: battle.date,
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
          jumpDate: battle.date,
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
    if (dist <= 900) {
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
  const nameRegexes = extractCountryNameAliases(country.name).map(
    (alias) => new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'i')
  );
  const keywords = COUNTRY_EVENT_KEYWORDS[country.id] || [];
  const isStrictNeutral = STRICT_NEUTRAL_COUNTRY_IDS.has(country.id);
  const matched: { link: RelatedLink; score: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    const dist = haversineKm(country.labelCoords, [item.b.lon, item.b.lat]);
    const cleanName = sanitizeIdiomCollisions(item.b.name);
    const cleanTheater = sanitizeIdiomCollisions(item.b.theater);
    const directTextHit = nameRegexes.some((re) => re.test(cleanName) || re.test(cleanTheater));
    let aliasHit = false;
    if (!directTextHit && keywords.length > 0) {
      const corpus = `${cleanName} ${item.b.shortName} ${cleanTheater} ${item.b.commanders}`.toLowerCase();
      aliasHit = keywords.some((kw) => corpus.includes(kw));
    }

    if ((!isStrictNeutral && dist <= 950) || directTextHit || aliasHit) {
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

const STRATEGIC_SUPPLY_FORT_BATTLES: Record<string, readonly string[]> = {
  'burma-ledo-road': ['ev-wuhan-1938', 'ev-hong-kong-1941', 'ev-singapore-fall', 'ev-imphal-kohima'],
  'persian-corridor': ['ev-stalingrad', 'ev-el-alamein', 'ev-kursk', 'ev-iran-crisis-1946'],
};

const STRATEGIC_NAVAL_LIFELINE_BATTLES: Record<string, readonly string[]> = {
  'naval-cape-persian-corridor': ['ev-el-alamein', 'ev-stalingrad', 'ev-imphal-kohima', 'ev-black-may'],
};

function resolveCuratedBattleLinks(
  ids: readonly string[] | undefined,
  limit: number,
  zoom: number
): RelatedLink[] {
  if (!ids || ids.length === 0) return [];
  const out: RelatedLink[] = [];
  for (const id of ids) {
    const item = PARSED_BATTLES.find((x) => x.b.id === id);
    if (!item) continue;
    out.push({
      id: `b:${item.b.id}`,
      label: item.b.name,
      sub: `${item.b.date} · ${item.b.theater}`,
      badge: 'BATTLE',
      entity: { kind: 'battle', data: item.b },
      jumpDate: item.b.date,
      coords: [item.b.lon, item.b.lat],
      zoom,
    });
    if (out.length >= limit) break;
  }
  return out;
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
    if (item.endDay < fStart - 21 || item.startDay > fEnd + 21) continue;
    const dist = minDistanceToPolylineKm([item.b.lon, item.b.lat], fort.coordinates);
    if (dist <= 480) {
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

  if (matched.length === 0) {
    return resolveCuratedBattleLinks(STRATEGIC_SUPPLY_FORT_BATTLES[fort.id], limit, 3.4);
  }

  matched.sort((a, b) => a.dist - b.dist || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

/**
 * Finds battles connected in time and airspace along every origin -> target corridor
 * of a strategic or tactical air campaign.
 */
export function getRelatedBattlesForAirOp(airOp: AirOperation, limit = 4): RelatedLink[] {
  const aStart = parseDateToDay(airOp.startDate);
  const aEnd = parseDateToDay(airOp.endDate);
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < aStart - 21 || item.startDay > aEnd + 21) continue;
    const pt: [number, number] = [item.b.lon, item.b.lat];
    let dist = haversineKm(pt, airOp.origin);
    for (const target of airOp.targets) {
      const legDist = minDistanceToPolylineKm(pt, [airOp.origin, target.coords]);
      if (legDist < dist) dist = legDist;
    }
    if (dist <= 650) {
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
  const maxDistKm = route.type === 'amphibious' ? 1150 : 900;
  const matched: { link: RelatedLink; dist: number; day: number }[] = [];

  for (const item of PARSED_BATTLES) {
    if (item.endDay < rStart - 21 || item.startDay > rEnd + 21) continue;
    const dist = minDistanceToPolylineKm([item.b.lon, item.b.lat], route.coordinates);
    if (dist <= maxDistKm) {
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

  if (matched.length === 0) {
    return resolveCuratedBattleLinks(STRATEGIC_NAVAL_LIFELINE_BATTLES[route.id], limit, 3.0);
  }

  matched.sort((a, b) => a.dist - b.dist || a.day - b.day);
  return matched.slice(0, limit).map((x) => x.link);
}

const POSTWAR_EUROPEAN_MILESTONE_IDS: ReadonlySet<string> = new Set([
  'ev-potsdam',
  'ev-nuremberg',
  'ev-iron-curtain',
  'ev-yalta-1945',
  'ev-berlin',
]);

const POSTWAR_CUTOFF_DAY = parseDateToDay('1945-04-16');

/**
 * Finds post-war conferences, tribunals, and Cold War partition milestones tied to an Allied occupation zone.
 */
export function getRelatedBattlesForPostWarZone(
  zone: PostWarZone,
  limit = 4
): RelatedLink[] {
  const matched: { link: RelatedLink; rank: number; day: number }[] = [];
  for (const item of PARSED_BATTLES) {
    const isCanonical = POSTWAR_EUROPEAN_MILESTONE_IDS.has(item.b.id);
    const dist = haversineKm(zone.labelCoords, [item.b.lon, item.b.lat]);
    const isLocalPostWar = item.startDay >= POSTWAR_CUTOFF_DAY && dist <= 750;
    if (!isCanonical && !isLocalPostWar) continue;

    let rank = 5 + dist / 1000;
    if (item.b.id === 'ev-potsdam') {
      rank = 0;
    } else if (item.b.id === 'ev-nuremberg') {
      rank = zone.id === 'zone-us-germany' ? 0.5 : zone.country === 'germany' ? 1.5 : 3;
    } else if (item.b.id === 'ev-iron-curtain') {
      rank = zone.power === 'ussr' || zone.country === 'austria' ? 1 : 2;
    } else if (item.b.id === 'ev-yalta-1945') {
      rank = 2.5;
    } else if (item.b.id === 'ev-berlin') {
      rank = zone.country === 'germany' ? 3.5 : 4;
    }

    matched.push({
      rank,
      day: item.startDay,
      link: {
        id: `b:${item.b.id}`,
        label: item.b.name,
        sub: `${item.b.date} · ${item.b.theater}`,
        badge: 'POST-WAR',
        entity: { kind: 'battle', data: item.b },
        jumpDate: item.b.date,
        coords: [item.b.lon, item.b.lat],
        zoom: 3.3,
      },
    });
  }

  matched.sort((a, b) => a.rank - b.rank || a.day - b.day);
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
