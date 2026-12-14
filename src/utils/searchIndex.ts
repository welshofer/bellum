import { ClassroomChapter, SelectedEntity } from '../types/ww2';
import { COUNTRIES } from '../data/countries';
import { MILITARY_UNITS } from '../data/units';
import {
  AIR_OPERATIONS,
  BATTLE_EVENTS,
  CLASSROOM_CHAPTERS,
  NAVAL_ROUTES,
} from '../data/operations';
import { FORTIFICATIONS } from '../data/fortifications';
import { POSTWAR_ZONES } from '../data/frontlines';
import { PACIFIC_ISLAND_NODES } from '../data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../data/terrainAndTactical';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseDateToDay, parseStrictISODateToDay } from './time';

export type SearchCategory =
  | 'all'
  | 'battle'
  | 'unit'
  | 'country'
  | 'chapter'
  | 'sea_air'
  | 'site';

export interface SearchEntry {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  kindLabel: string;
  title: string;
  subtitle: string;
  dateHint?: string;
  jumpDate?: string;
  coords?: [number, number];
  zoom?: number;
  entity?: SelectedEntity;
  chapter?: ClassroomChapter;
  keywords: string;
  titleLower: string;
}

const SKIP_SUBREPUBLICS = new Set(['804', '112', '498', '191', '070', '705', '499', '807']);

function buildSearchEntries(): SearchEntry[] {
  const entries: SearchEntry[] = [];

  for (const ch of CLASSROOM_CHAPTERS) {
    entries.push({
      id: `ch:${ch.id}`,
      category: 'chapter',
      kindLabel: `CH ${ch.number}`,
      title: ch.title,
      subtitle: `${ch.eraTag} · ${ch.dateRange}`,
      dateHint: ch.dateRange,
      jumpDate: ch.jumpDate,
      coords: ch.camera.center,
      zoom: ch.camera.zoom,
      chapter: ch,
      titleLower: ch.title.toLowerCase(),
      keywords: `${ch.title} ${ch.eraTag} ${ch.summary} ${ch.dateRange} chapter ${ch.number}`.toLowerCase(),
    });
  }

  for (const b of BATTLE_EVENTS) {
    entries.push({
      id: `battle:${b.id}`,
      category: 'battle',
      kindLabel: b.type === 'atomic' ? 'ATOMIC' : b.type === 'political' ? 'SUMMIT' : 'BATTLE',
      title: b.name,
      subtitle: `${b.theater} · ${b.commanders}`,
      dateHint: b.date,
      jumpDate: b.date,
      coords: [b.lon, b.lat],
      zoom: 3.4,
      entity: { kind: 'battle', data: b },
      titleLower: b.name.toLowerCase(),
      keywords: `${b.name} ${b.shortName} ${b.theater} ${b.commanders} ${b.date} ${b.summary}`.toLowerCase(),
    });
  }

  for (const u of MILITARY_UNITS) {
    const wp0 = u.waypoints[0];
    entries.push({
      id: `unit:${u.id}`,
      category: 'unit',
      kindLabel: u.branch.replace('_', ' ').toUpperCase(),
      title: u.name,
      subtitle: `${u.commander} · ${u.strength}`,
      dateHint: `${u.startDate.slice(0, 4)}–${u.endDate.slice(0, 4)}`,
      jumpDate: wp0 ? wp0.date : u.startDate,
      coords: wp0 ? [wp0.lon, wp0.lat] : undefined,
      zoom: 2.8,
      entity: { kind: 'unit', data: u },
      titleLower: u.name.toLowerCase(),
      keywords: `${u.name} ${u.shortCode} ${u.commander} ${u.branch} ${u.faction} ${u.theater} ${u.description}`.toLowerCase(),
    });
  }

  for (const c of COUNTRIES) {
    if (SKIP_SUBREPUBLICS.has(c.id)) continue;
    const leaders = Array.from(new Set(c.phases.map((p) => p.leader))).join(' ');
    const names = Array.from(new Set(c.phases.map((p) => p.officialName))).join(' ');
    entries.push({
      id: `country:${c.id}`,
      category: 'country',
      kindLabel: 'NATION',
      title: c.name,
      subtitle: c.phases[0]?.officialName || c.iso3,
      coords: c.labelCoords,
      zoom: 2.3,
      entity: { kind: 'country', data: c },
      titleLower: c.name.toLowerCase(),
      keywords: `${c.name} ${c.iso3} ${names} ${leaders}`.toLowerCase(),
    });
  }

  for (const f of FORTIFICATIONS) {
    const mid = f.coordinates[Math.floor(f.coordinates.length / 2)];
    entries.push({
      id: `fort:${f.id}`,
      category: 'site',
      kindLabel: 'DEFENSE LINE',
      title: f.name,
      subtitle: f.subtitle,
      dateHint: f.startDate.slice(0, 4),
      jumpDate: f.breachedDate || f.startDate,
      coords: mid,
      zoom: 3.6,
      entity: { kind: 'fortification', data: f },
      titleLower: f.name.toLowerCase(),
      keywords: `${f.name} ${f.subtitle} ${f.description}`.toLowerCase(),
    });
  }

  for (const a of AIR_OPERATIONS) {
    const tgt = a.targets[0]?.coords || a.origin;
    entries.push({
      id: `air:${a.id}`,
      category: 'sea_air',
      kindLabel: 'AIR OP',
      title: a.name,
      subtitle: `${a.aircraft} · ${a.commander}`,
      dateHint: a.startDate,
      jumpDate: a.startDate,
      coords: tgt,
      zoom: 2.8,
      entity: { kind: 'air', data: a },
      titleLower: a.name.toLowerCase(),
      keywords: `${a.name} ${a.aircraft} ${a.commander} ${a.targets.map((t) => t.name).join(' ')} ${a.description}`.toLowerCase(),
    });
  }

  for (const n of NAVAL_ROUTES) {
    const mid = n.coordinates[Math.floor(n.coordinates.length / 2)];
    entries.push({
      id: `naval:${n.id}`,
      category: 'sea_air',
      kindLabel: 'NAVAL',
      title: n.name,
      subtitle: n.description.slice(0, 86),
      dateHint: `${n.startDate.slice(0, 4)}–${n.endDate.slice(0, 4)}`,
      jumpDate: n.startDate,
      coords: mid,
      zoom: 1.9,
      entity: { kind: 'naval', data: n },
      titleLower: n.name.toLowerCase(),
      keywords: `${n.name} ${n.type} ${n.description}`.toLowerCase(),
    });
  }

  for (const isl of PACIFIC_ISLAND_NODES) {
    const contested = isl.phases.find((p) => p.owner === 'contested') || isl.phases[1] || isl.phases[0];
    entries.push({
      id: `island:${isl.id}`,
      category: 'site',
      kindLabel: 'PACIFIC ATOLL',
      title: isl.name,
      subtitle: isl.strategicRole,
      dateHint: contested?.startDate,
      jumpDate: contested?.startDate || '1942-06-04',
      coords: [isl.lon, isl.lat],
      zoom: 3.4,
      entity: { kind: 'island', data: isl },
      titleLower: isl.name.toLowerCase(),
      keywords: `${isl.name} ${isl.strategicRole} ${isl.phases.map((p) => p.note).join(' ')}`.toLowerCase(),
    });
  }

  for (const lm of TACTICAL_LANDMARKS) {
    entries.push({
      id: `landmark:${lm.id}`,
      category: 'site',
      kindLabel: 'TACTICAL SITE',
      title: lm.name,
      subtitle: lm.subtitle,
      dateHint: lm.startDate,
      jumpDate: lm.startDate,
      coords: [lm.lon, lm.lat],
      zoom: Math.max(5.2, lm.minZoom + 0.5),
      entity: { kind: 'landmark', data: lm },
      titleLower: lm.name.toLowerCase(),
      keywords: `${lm.name} ${lm.subtitle} ${lm.kind}`.toLowerCase(),
    });
  }

  for (const pz of POSTWAR_ZONES) {
    entries.push({
      id: `zone:${pz.id}`,
      category: 'site',
      kindLabel: '1945 ZONE',
      title: pz.name,
      subtitle: 'Post-War Allied Occupation Zone (1945–1946)',
      dateHint: '1945–1946',
      jumpDate: '1945-06-05',
      coords: pz.labelCoords,
      zoom: 4.5,
      entity: { kind: 'postwar_zone', data: pz },
      titleLower: pz.name.toLowerCase(),
      keywords: `${pz.name} ${pz.power} ${pz.description} postwar cold war`.toLowerCase(),
    });
  }

  return entries;
}

let CACHED_INDEX: SearchEntry[] | null = null;
export function getSearchIndex(): SearchEntry[] {
  if (!CACHED_INDEX) CACHED_INDEX = buildSearchEntries();
  return CACHED_INDEX;
}

/** Parses direct date queries such as "1944-06-06", "1944-06", or "1942" into a clamped ISO date. */
export function parseDirectDateQuery(query: string): string | null {
  const q = query.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
    const day = parseStrictISODateToDay(q);
    if (day !== null) return formatDayISO(clamp(day, MIN_DAY, MAX_DAY));
    return null;
  }
  if (/^\d{4}-\d{2}$/.test(q)) {
    const day = parseStrictISODateToDay(`${q}-01`);
    if (day !== null) return formatDayISO(clamp(day, MIN_DAY, MAX_DAY));
    return null;
  }
  if (/^(193[1-9]|194[0-6])$/.test(q)) {
    const yr = Number(q);
    const iso = yr === 1931 ? '1931-09-18' : `${yr}-01-01`;
    return formatDayISO(clamp(parseDateToDay(iso), MIN_DAY, MAX_DAY));
  }
  return null;
}

export function searchAtlas(
  query: string,
  category: SearchCategory = 'all',
  limit = 24
): SearchEntry[] {
  const index = getSearchIndex();
  const q = query.slice(0, 160).trim().toLowerCase();

  const filtered = category === 'all' ? index : index.filter((e) => e.category === category);
  if (!q) {
    // Curated high-interest defaults when opening search with empty query
    const featuredIds = [
      'battle:battle-pearl-harbor',
      'battle:battle-dday',
      'battle:battle-stalingrad',
      'battle:battle-midway',
      'unit:us-enterprise-cv6',
      'unit:us-1-inf-big-red-one',
      'fort:maginot-main',
      'ch:ch-04-blitzkrieg-britain',
      'ch:ch-10-imphal-saipan-dday',
      'country:276',
      'country:392',
      'country:840',
    ];
    const featured: SearchEntry[] = [];
    for (const id of featuredIds) {
      const hit = filtered.find((e) => e.id === id);
      if (hit) featured.push(hit);
    }
    if (featured.length >= 6) return featured.slice(0, limit);
    return filtered.slice(0, limit);
  }

  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 10);
  const scored: { entry: SearchEntry; score: number }[] = [];

  for (const entry of filtered) {
    let matchesAll = true;
    for (const tok of tokens) {
      if (!entry.keywords.includes(tok)) {
        matchesAll = false;
        break;
      }
    }
    if (!matchesAll) continue;

    let score = 10;
    if (entry.titleLower === q) score += 120;
    else if (entry.titleLower.startsWith(q)) score += 75;
    else if (entry.titleLower.includes(q)) score += 45;
    else {
      for (const tok of tokens) {
        if (entry.titleLower.includes(tok)) score += 18;
      }
    }
    if (entry.category === 'battle') score += 6;
    if (entry.category === 'unit') score += 4;
    if (entry.category === 'country') score += 3;

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return scored.slice(0, limit).map((s) => s.entry);
}
