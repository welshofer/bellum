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
import { WWII_GLOSSARY } from '../data/primarySources';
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
  glossaryTerm?: string;
  aliases?: readonly string[];
  keywords: string;
  titleLower: string;
}

const SUBREPUBLIC_REGION_IDS = new Set(['804', '112', '498', '191', '070', '705', '499', '807']);
const DIACRITIC_RE = /[\u00c0-\u024f\u0300-\u036f\u1e00-\u1eff]/;
const DOTTED_INITIALISM_RE =
  /(^|[\s\-–—·'’‘“”`,;:/()[\]"!?])(u\.s\.s\.r\.?|u\.s\.a\.?|u\.s\.?|u\.k\.?)(?=$|[\s\-–—·'’‘“”`,;:/()[\]"!?]|\.(?=$|\s))/g;
const SHORT_CODE_HYPHEN_RE =
  /(^|[\s·'’‘“”`.,;:/()[\]"!?])(?:([a-z])[-–—]([a-z0-9]+)|([a-z]{2})[-–—](\d+[a-z]?))(?=$|[\s·'’‘“”`.,;:/()[\]"!?])/g;
const WORD_TRAILING_PUNCT_RE = /(?<=[a-z0-9])[!?]+/g;
const SEARCH_PUNCT_RE = /[-–—·'’‘“”`.,;:/()[\]"]+/g;

const COUNTRY_EXACT_ALIASES: Record<string, readonly string[]> = {
  '826': ['uk', 'britain', 'great britain', 'england', 'gbr'],
  '840': ['us', 'usa', 'america', 'united states of america'],
  '643': ['ussr', 'soviet union', 'soviets', 'russia'],
  '276': ['third reich', 'nazi germany', 'reich'],
  '392': ['imperial japan', 'empire of japan'],
  '156': ['roc', 'nationalist china', 'nanking', 'peking'],
  '804': ['ukraine'],
};

/** Curated default entries displayed when opening Global Search with an empty query. */
export const FEATURED_SEARCH_IDS: readonly string[] = [
  'battle:ev-pearl-harbor',
  'battle:ev-dday',
  'battle:ev-stalingrad',
  'battle:ev-midway',
  'unit:us-enterprise-cv6',
  'unit:us-1-inf-big-red-one',
  'fort:maginot-main',
  'ch:ch-04-blitzkrieg-britain',
  'ch:ch-10-imphal-saipan-dday',
  'country:276',
  'country:392',
  'country:840',
];

function foldDiacriticsLower(raw: string): string {
  if (!DIACRITIC_RE.test(raw)) return raw.toLowerCase();
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase();
}

function compactDottedInitialisms(folded: string): string {
  return folded.replace(DOTTED_INITIALISM_RE, (_m, lead: string, abbr: string) =>
    `${lead}${abbr.replace(/\./g, '')}`
  );
}

function compactShortAlnumCodes(folded: string): string {
  return folded.replace(
    SHORT_CODE_HYPHEN_RE,
    (_m, lead: string, a1?: string, b1?: string, a2?: string, b2?: string) =>
      `${lead}${a1 ? `${a1}${b1}` : `${a2}${b2}`}`
  );
}

/**
 * Strips Unicode diacritics, folds Polish ł/Ł, collapses dotted initialisms
 * ("U.S.", "U.K.", "U.S.A.", "U.S.S.R."), compacts short hyphenated WWII codes
 * (e.g., "V-E", "D-Day", "P-51", "T-34", "B-29", "U-Boat") without collapsing ISO dates,
 * normalizes remaining punctuation to spaces, and collapses whitespace.
 */
export function normalizeSearchText(raw: string): string {
  return compactShortAlnumCodes(compactDottedInitialisms(foldDiacriticsLower(raw)))
    .replace(WORD_TRAILING_PUNCT_RE, ' ')
    .replace(SEARCH_PUNCT_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildNormalizedKeywords(raw: string): string {
  const folded = compactDottedInitialisms(foldDiacriticsLower(raw));
  const base = folded
    .replace(WORD_TRAILING_PUNCT_RE, ' ')
    .replace(SEARCH_PUNCT_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Also preserve hyphen-compacted tokens (e.g., "D-Day" -> "dday", "P-51" -> "p51", "Iwo-Jima" -> "iwojima"),
  // common "saint" -> "st" abbreviations, and historical Romanization aliases in a single NFD pass.
  const extras: string[] = [];
  const hyphenated = folded.match(/[a-z0-9]+(?:[-–—][a-z0-9]+)+/g);
  if (hyphenated) {
    for (const h of hyphenated) {
      extras.push(h.replace(/[-–—]/g, ''));
    }
  }
  if (/\bsaint\b/.test(base)) {
    extras.push(base.replace(/\bsaint\b/g, 'st'));
  }
  if (/\bwwii\b|\bworld war ii\b/.test(base)) {
    extras.push('ww2');
  }
  if (/\bnanjing\b/.test(base)) {
    extras.push('nanking');
  }
  if (/\bbeijing\b/.test(base)) {
    extras.push('peking');
  }
  return extras.length > 0 ? `${base} ${extras.join(' ')}` : base;
}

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
      titleLower: normalizeSearchText(ch.title),
      keywords: buildNormalizedKeywords(`${ch.title} ${ch.eraTag} ${ch.summary} ${ch.dateRange} chapter ${ch.number}`),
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
      titleLower: normalizeSearchText(b.name),
      keywords: buildNormalizedKeywords(`${b.name} ${b.shortName} ${b.theater} ${b.commanders} ${b.date} ${b.summary}`),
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
      titleLower: normalizeSearchText(u.name),
      keywords: buildNormalizedKeywords(`${u.name} ${u.shortCode} ${u.commander} ${u.strength} ${u.branch} ${u.faction} ${u.theater} ${u.description}`),
    });
  }

  for (const c of COUNTRIES) {
    const isSubrepublic = SUBREPUBLIC_REGION_IDS.has(c.id);
    const leaders = Array.from(new Set(c.phases.map((p) => p.leader))).join(' ');
    const names = Array.from(new Set(c.phases.map((p) => p.officialName))).join(' ');
    const aliases = COUNTRY_EXACT_ALIASES[c.id];
    entries.push({
      id: `country:${c.id}`,
      category: 'country',
      kindLabel: isSubrepublic ? 'REGION' : 'NATION',
      title: c.name,
      subtitle: c.phases[0]?.officialName || c.iso3,
      coords: c.labelCoords,
      zoom: 2.3,
      entity: { kind: 'country', data: c },
      aliases,
      titleLower: normalizeSearchText(c.name),
      keywords: buildNormalizedKeywords(
        `${c.name} ${c.iso3} ${names} ${leaders}${aliases ? ` ${aliases.join(' ')}` : ''}`
      ),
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
      titleLower: normalizeSearchText(f.name),
      keywords: buildNormalizedKeywords(`${f.name} ${f.subtitle} ${f.description}`),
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
      titleLower: normalizeSearchText(a.name),
      keywords: buildNormalizedKeywords(`${a.name} ${a.aircraft} ${a.commander} ${a.targets.map((t) => t.name).join(' ')} ${a.description}`),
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
      titleLower: normalizeSearchText(n.name),
      keywords: buildNormalizedKeywords(`${n.name} ${n.type} ${n.description}`),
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
      titleLower: normalizeSearchText(isl.name),
      keywords: buildNormalizedKeywords(`${isl.name} ${isl.strategicRole} ${isl.phases.map((p) => p.note).join(' ')}`),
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
      titleLower: normalizeSearchText(lm.name),
      keywords: buildNormalizedKeywords(`${lm.name} ${lm.subtitle} ${lm.kind}`),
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
      titleLower: normalizeSearchText(pz.name),
      keywords: buildNormalizedKeywords(`${pz.name} ${pz.power} ${pz.description} postwar cold war`),
    });
  }

  const chapterById = new Map(CLASSROOM_CHAPTERS.map((ch) => [ch.id, ch]));

  for (const g of WWII_GLOSSARY) {
    const linkedCh = chapterById.get(g.chapterId) ?? chapterById.get('ch-14-postwar-global');
    const slug = normalizeSearchText(g.term).replace(/\s+/g, '-');
    entries.push({
      id: `glossary:${slug}`,
      category: 'chapter',
      kindLabel: 'GLOSSARY',
      title: g.term,
      subtitle: g.definition,
      dateHint: g.category.toUpperCase(),
      jumpDate: linkedCh?.jumpDate,
      coords: linkedCh?.camera.center,
      zoom: linkedCh?.camera.zoom,
      chapter: linkedCh,
      glossaryTerm: g.term,
      titleLower: normalizeSearchText(g.term),
      keywords: buildNormalizedKeywords(`${g.term} ${g.category} ${g.definition} glossary term`),
    });
  }

  return entries;
}

let CACHED_INDEX: SearchEntry[] | null = null;
export function getSearchIndex(): SearchEntry[] {
  if (!CACHED_INDEX) CACHED_INDEX = buildSearchEntries();
  return CACHED_INDEX;
}

export interface DirectDateQueryMeta {
  iso: string;
  clamped: boolean;
  rawInput: string;
}

/**
 * Parses direct date queries ("1944-06-06", "1944-06", or "1942") into a clamped
 * ISO date plus explicit `clamped` flag when adjusted into the 1931–1946 atlas bounds.
 */
export function parseDirectDateQueryWithMeta(query: string): DirectDateQueryMeta | null {
  const q = query.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
    const day = parseStrictISODateToDay(q);
    if (day !== null) {
      const clampedDay = clamp(day, MIN_DAY, MAX_DAY);
      return {
        iso: formatDayISO(clampedDay),
        clamped: clampedDay !== day,
        rawInput: q,
      };
    }
    return null;
  }
  if (/^\d{4}-\d{2}$/.test(q)) {
    const day = parseStrictISODateToDay(`${q}-01`);
    if (day !== null) {
      const clampedDay = clamp(day, MIN_DAY, MAX_DAY);
      return {
        iso: formatDayISO(clampedDay),
        clamped: clampedDay !== day,
        rawInput: q,
      };
    }
    return null;
  }
  if (/^(193[1-9]|194[0-6])$/.test(q)) {
    const yr = Number(q);
    const iso = yr === 1931 ? '1931-09-18' : `${yr}-01-01`;
    const day = parseDateToDay(iso);
    const clampedDay = clamp(day, MIN_DAY, MAX_DAY);
    return {
      iso: formatDayISO(clampedDay),
      clamped: clampedDay !== day,
      rawInput: q,
    };
  }
  return null;
}

/** Parses direct date queries such as "1944-06-06", "1944-06", or "1942" into a clamped ISO date. */
export function parseDirectDateQuery(query: string): string | null {
  return parseDirectDateQueryWithMeta(query)?.iso ?? null;
}

export interface SearchAtlasResult {
  items: SearchEntry[];
  totalMatches: number;
}

export function searchAtlasWithMeta(
  query: string,
  category: SearchCategory = 'all',
  limit = 24
): SearchAtlasResult {
  const index = getSearchIndex();
  const q = normalizeSearchText(query.slice(0, 160));

  const filtered = category === 'all' ? index : index.filter((e) => e.category === category);
  if (!q) {
    // Curated high-interest defaults when opening search with empty query
    const featured: SearchEntry[] = [];
    for (const id of FEATURED_SEARCH_IDS) {
      const hit = filtered.find((e) => e.id === id);
      if (hit) featured.push(hit);
    }
    if (category === 'all' && featured.length >= 6) {
      return { items: featured.slice(0, limit), totalMatches: filtered.length };
    }
    if (featured.length > 0) {
      const featuredSet = new Set(featured.map((e) => e.id));
      const rest = filtered.filter((e) => !featuredSet.has(e.id));
      return { items: [...featured, ...rest].slice(0, limit), totalMatches: filtered.length };
    }
    return { items: filtered.slice(0, limit), totalMatches: filtered.length };
  }

  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 10);
  const scored: { entry: SearchEntry; score: number }[] = [];

  for (const entry of filtered) {
    let matchesAll = true;
    for (const tok of tokens) {
      const matched =
        tok.length <= 2
          ? entry.keywords.startsWith(tok) || entry.keywords.includes(` ${tok}`)
          : entry.keywords.includes(tok);
      if (!matched) {
        matchesAll = false;
        break;
      }
    }
    if (!matchesAll) continue;

    let score = 10;
    if (entry.titleLower === q || entry.aliases?.includes(q)) score += 120;
    else if (entry.titleLower.startsWith(q)) score += 75;
    else if (entry.titleLower.includes(q)) score += 45;
    else {
      for (const tok of tokens) {
        const titleHit =
          tok.length <= 2
            ? entry.titleLower.startsWith(tok) || entry.titleLower.includes(` ${tok}`)
            : entry.titleLower.includes(tok);
        if (titleHit) score += 18;
      }
    }
    if (tokens.length > 1) {
      const paddedKw = ` ${entry.keywords} `;
      for (const tok of tokens) {
        if (tok.length <= 2 && paddedKw.includes(` ${tok} `)) {
          score += 12;
        }
      }
    }
    if (entry.category === 'battle') score += 6;
    if (entry.category === 'unit') score += 4;
    if (entry.category === 'country') score += 3;

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return {
    items: scored.slice(0, limit).map((s) => s.entry),
    totalMatches: scored.length,
  };
}

export function searchAtlas(
  query: string,
  category: SearchCategory = 'all',
  limit = 24
): SearchEntry[] {
  return searchAtlasWithMeta(query, category, limit).items;
}
