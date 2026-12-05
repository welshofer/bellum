import {
  BattleEvent,
  CountryProfile,
  MilitaryUnit,
  PacificIslandNode,
  SelectedEntity,
  TacticalLandmark,
} from '../types/ww2';
import { BATTLE_EVENTS } from '../data/operations';
import { MILITARY_UNITS, getUnitParsedWaypoints, sampleUnitAtDay } from '../data/units';
import { PACIFIC_ISLAND_NODES } from '../data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../data/terrainAndTactical';
import { haversineKm } from '../map/projection';
import { parseDateToDay } from './time';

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

export function getRelatedForBattle(battle: BattleEvent, limit = 6): RelatedLink[] {
  const bStart = parseDateToDay(battle.date);
  const bEnd = parseDateToDay(battle.endDate);
  const midDay = Math.floor((bStart + bEnd) / 2);
  const bCoord: [number, number] = [battle.lon, battle.lat];
  const links: { link: RelatedLink; dist: number }[] = [];

  for (const u of MILITARY_UNITS) {
    const sample = sampleUnitAtDay(u, midDay) || sampleUnitAtDay(u, bStart);
    if (!sample) continue;
    const dist = haversineKm(bCoord, [sample.lon, sample.lat]);
    if (dist <= 950) {
      links.push({
        dist,
        link: {
          id: `u:${u.id}`,
          label: u.name,
          sub: `${u.shortCode} · ${u.commander}`,
          badge: 'UNIT',
          entity: { kind: 'unit', data: u },
          coords: [sample.lon, sample.lat],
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
    const midDay = Math.floor((item.startDay + item.endDay) / 2);
    const sample = sampleUnitAtDay(unit, midDay);
    if (!sample) continue;
    const dist = haversineKm([item.b.lon, item.b.lat], [sample.lon, sample.lat]);
    if (dist <= 750) {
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
  const matched: { link: RelatedLink; score: number; day: number }[] = [];
  for (const item of PARSED_BATTLES) {
    const dist = haversineKm(country.labelCoords, [item.b.lon, item.b.lat]);
    const textHit =
      item.b.name.toLowerCase().includes(nameLower) ||
      item.b.theater.toLowerCase().includes(nameLower);
    if (dist <= 950 || textHit) {
      const score = (textHit ? 0 : 400) + dist - item.b.importance * 120;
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
