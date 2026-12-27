import { parseDateToDay } from '../utils/time';

export type GhostBenchmarkId = 'barbarossa-1941' | 'peak-1942' | 'dday-1944' | 'veday-1945';

export interface GhostBenchmarkMeta {
  id: GhostBenchmarkId;
  shortLabel: string;
  label: string;
  date: string;
  day: number;
}

export const GHOST_BENCHMARKS: GhostBenchmarkMeta[] = [
  { id: 'barbarossa-1941', shortLabel: 'Dec ’41', label: 'Gates of Moscow & Pearl Harbor Eve (Dec 5, 1941)', date: '1941-12-05', day: parseDateToDay('1941-12-05') },
  { id: 'peak-1942', shortLabel: 'Peak ’42', label: 'Axis Maximum Global Extent (Nov 18, 1942)', date: '1942-11-18', day: parseDateToDay('1942-11-18') },
  { id: 'dday-1944', shortLabel: 'D-Day ’44', label: 'Normandy Eve & Fortress Europe (Jun 6, 1944)', date: '1944-06-06', day: parseDateToDay('1944-06-06') },
  { id: 'veday-1945', shortLabel: 'V-E ’45', label: 'V-E Day Elbe Linkup & Okinawa (May 8, 1945)', date: '1945-05-08', day: parseDateToDay('1945-05-08') },
];

export const OCEAN_LABELS: { name: string; lon: number; lat: number; size: number; minZoom?: number }[] = [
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

export const GLOBAL_HUBS = new Set([
  'New York', 'San Francisco', 'London', 'Berlin', 'Moscow', 'Cairo',
  'New Delhi', 'Chongqing', 'Beijing', 'Tokyo', 'Singapore', 'Manila',
  'Sydney', 'Pearl Harbor', 'Stalingrad',
]);

export const DDAY_BEACHES: { name: string; lon: number; lat: number }[] = [
  { name: 'UTAH', lon: -1.17, lat: 49.41 },
  { name: 'OMAHA', lon: -0.88, lat: 49.37 },
  { name: 'GOLD', lon: -0.57, lat: 49.34 },
  { name: 'JUNO', lon: -0.45, lat: 49.33 },
  { name: 'SWORD', lon: -0.27, lat: 49.29 },
];

// Precomputed Date Constants (zero per-frame date parsing!)
export const VE_DAY = parseDateToDay('1945-05-08');
export const VJ_DAY = parseDateToDay('1945-09-02');
export const ANSCHLUSS_DAY = parseDateToDay('1938-03-12');
export const MUNICH_DAY = parseDateToDay('1938-10-01');
export const PRAGUE_DAY = parseDateToDay('1939-03-15');
export const POLAND_START = parseDateToDay('1939-09-01');
export const POLAND_END = parseDateToDay('1939-10-06');
export const NORWAY_START = parseDateToDay('1940-04-09');
export const NORWAY_END = parseDateToDay('1940-06-11');
export const WEST_START = parseDateToDay('1940-05-10');
export const VICHY_START = parseDateToDay('1940-06-22');
export const VICHY_NAFRICA_END = parseDateToDay('1942-11-07');
export const VICHY_END = parseDateToDay('1942-11-14');
export const ROM_BESS_DAY = parseDateToDay('1940-06-28');
export const BALTIC_ANNEX_DAY = parseDateToDay('1940-08-06');
export const BALKANS_START = parseDateToDay('1941-04-06');
export const BALKANS_END = parseDateToDay('1941-06-05');
export const BARBAROSSA_DAY = parseDateToDay('1941-06-22');
export const ITALY_ARM_DAY = parseDateToDay('1943-09-08');
export const ITALY_END_DAY = parseDateToDay('1945-05-02');
export const IRON_CURTAIN_DAY = parseDateToDay('1946-03-05');
export const KOREA_SPLIT_DAY = parseDateToDay('1945-08-15');
export const BOB_START = parseDateToDay('1940-07-01');
export const BOB_END = parseDateToDay('1940-11-15');
export const DDAY_START = parseDateToDay('1944-06-05');
export const DDAY_END = parseDateToDay('1944-07-25');
export const BLACK_PIT_START = parseDateToDay('1940-08-01');
export const BLACK_PIT_END = parseDateToDay('1943-05-24');
export const CHINA_START = parseDateToDay('1931-09-18');
export const SE_ASIA_START = parseDateToDay('1941-12-08');
export const AFRICA_START = parseDateToDay('1940-09-13');
export const AFRICA_END = parseDateToDay('1943-05-13');
export const EAST_AFRICA_START = parseDateToDay('1935-10-03');
export const EAST_AFRICA_END = parseDateToDay('1941-11-27');
export const WINTER_WAR_END = parseDateToDay('1940-03-13');
export const KARAFUTO_END = parseDateToDay('1945-08-25');
export const VIENNA_AWARD_START = parseDateToDay('1940-08-30');
export const VIENNA_AWARD_END = parseDateToDay('1944-10-25');
export const PACIFIC_NODES_START = parseDateToDay('1941-11-15');
export const YUGO_PARTISAN_START = parseDateToDay('1942-11-01');
export const HUNGARY_RED_ARMY_START = parseDateToDay('1944-08-20');
export const HUNGARY_GERMAN_END = parseDateToDay('1945-04-04');
export const MANCHURIA_START = parseDateToDay('1945-08-09');
export const MANCHURIA_END = parseDateToDay('1945-12-31');

const UNNAMED_TOPO_NAME_TO_ID: Record<string, string> = {
  Kosovo: '688',
  'N. Cyprus': '196',
  Somaliland: '706',
  'Siachen Glacier': '356',
};

/**
 * Resolves a Natural Earth TopoJSON feature's canonical 3-digit numeric ISO ID,
 * mapping unnamed disputed territories (Kosovo, N. Cyprus, Somaliland, Siachen Glacier)
 * onto their historical 1931-1946 parent entities.
 */
export function resolveCanonicalTopoId(
  id: string | number | undefined | null,
  name?: string
): string {
  if (id !== undefined && id !== null && String(id).trim() !== '') {
    return String(id).padStart(3, '0');
  }
  if (name && UNNAMED_TOPO_NAME_TO_ID[name]) {
    return UNNAMED_TOPO_NAME_TO_ID[name];
  }
  return '';
}

export type HistoricalBorderEra = 'pre1939' | 'splitCzech' | 'postBessarabia' | 'wartime' | 'postwar';

/**
 * Maps any timeline day onto the exact historical border dissolution mesh:
 * - pre1939: unified Czechoslovakia, unified Korea, independent Baltic States, Greater Romania
 * - splitCzech (Mar 15 1939..Jun 27 1940): Slovakia separated, Greater Romania & Baltic States intact
 * - postBessarabia (Jun 28 1940..Aug 5 1940): Bessarabia/Moldova annexed by USSR, Baltics still independent
 * - wartime (Aug 6 1940..Aug 14 1945): Baltic States/Bessarabia dissolved into USSR, unified Korea
 * - postwar (Aug 15 1945+): restored Czechoslovakia, divided Korea (38th parallel)
 */
export function resolveBorderEra(day: number): HistoricalBorderEra {
  if (day < PRAGUE_DAY) return 'pre1939';
  if (day < ROM_BESS_DAY) return 'splitCzech';
  if (day < BALTIC_ANNEX_DAY) return 'postBessarabia';
  if (day < KOREA_SPLIT_DAY) return 'wartime';
  return 'postwar';
}

/** Countries whose active wartime occupation is painted smoothly by a morphing frontline track. */
export function isHandledByMorphTrack(countryId: string, day: number): boolean {
  if (countryId === '156' && day >= CHINA_START && day <= VJ_DAY) return true;
  if ((countryId === '104' || countryId === '458' || countryId === '702') && day >= SE_ASIA_START && day <= VJ_DAY) {
    return true;
  }
  if (countryId === '408' && day >= KOREA_SPLIT_DAY && day <= MANCHURIA_END) return true;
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
  if ((countryId === '434' || countryId === '818') && day >= AFRICA_START && day <= AFRICA_END) {
    return true;
  }
  if (countryId === '788' && day > VICHY_NAFRICA_END && day <= AFRICA_END) {
    return true;
  }
  if (countryId === '231' && day >= EAST_AFRICA_START && day <= EAST_AFRICA_END) {
    return true;
  }
  return false;
}

/**
 * Countries whose opposing wartime occupation is composited onto frontCanvas (when frontlines are enabled)
 * so advancing clearsOpposing tracks (Italian Front, Yugoslav Partisans, Red Army in Hungary, August Storm
 * in North Korea) cleanly erase opposing fill via destination-out instead of double-hatching.
 */
export function isFrontCanvasBaseOccupation(countryId: string, day: number): boolean {
  if (countryId === '380') {
    return day >= ITALY_ARM_DAY && day < ITALY_END_DAY;
  }
  if (countryId === '348') {
    return day >= HUNGARY_RED_ARMY_START && day <= HUNGARY_GERMAN_END;
  }
  if (countryId === '408') {
    return day >= MANCHURIA_START && day < KOREA_SPLIT_DAY;
  }
  if (
    countryId === '688' ||
    countryId === '191' ||
    countryId === '070' ||
    countryId === '705' ||
    countryId === '499' ||
    countryId === '807'
  ) {
    return day >= YUGO_PARTISAN_START && day <= VE_DAY;
  }
  return false;
}

/**
 * Determines whether country-level base occupation shading should be skipped
 * because another active layer (morphing frontline tracks, frontCanvas Italy/Yugoslavia
 * base, or post-war 4-power occupation zones) already paints that territory.
 * When frontlines are toggled OFF, morph/frontCanvas skips are disabled so all
 * nations retain accurate country-level occupation shading.
 */
export function shouldSkipCountryBaseOccupation(
  countryId: string,
  day: number,
  frontlinesEnabled: boolean,
  isPostWarEurope: boolean
): boolean {
  if (frontlinesEnabled && isHandledByMorphTrack(countryId, day)) return true;
  if (frontlinesEnabled && isFrontCanvasBaseOccupation(countryId, day)) return true;
  if (isPostWarEurope && (countryId === '276' || countryId === '040')) return true;
  return false;
}

/**
 * Checks whether a (possibly fractional) playback day falls within an inclusive
 * integer-day range `[startDay, endDay]`, ensuring morph tracks and military
 * overlays stay active through the full final integer day (preventing 1-day
 * blank handoff flashes when country base occupation keys off `Math.floor(day)`).
 */
export function isDayInInclusiveRange(day: number, startDay: number, endDay: number): boolean {
  if (!Number.isFinite(day)) return false;
  const intDay = Math.floor(day);
  return intDay >= startDay && intDay <= endDay;
}

export interface WorldEraFlags {
  intDay: number;
  isPostWarEurope: boolean;
  prePolPartition: boolean;
  preBessarabia: boolean;
  preWinterWarEnd: boolean;
  hasKarafutoJapan: boolean;
  hasViennaTransylvania: boolean;
}

export type FrontlineClipKey =
  | 'china'
  | 'manchuriaSoviet'
  | 'seAsia'
  | 'northAfrica'
  | 'eastAfrica'
  | 'yugoslavia'
  | 'norway';

/**
 * Resolves the regional land clip group for a frontline track so broad
 * keyframe polygons never spill occupation shading into neutral neighbors
 * (e.g., Operation Weserübung clipping strictly to Norway '578' so neutral
 * northern Sweden remains unshaded).
 */
export function resolveFrontlineClipKey(trackId: string): FrontlineClipKey | null {
  switch (trackId) {
    case 'china-japan-1931-45':
      return 'china';
    case 'manchuria-soviet-1945':
      return 'manchuriaSoviet';
    case 'se-asia-burma-singapore-1941-45':
      return 'seAsia';
    case 'north-africa-italy-1940-41':
    case 'north-africa-axis-1940-43':
    case 'north-africa-allies-1940-43':
      return 'northAfrica';
    case 'east-africa-italy-1935-41':
    case 'east-africa-allies-1941':
      return 'eastAfrica';
    case 'yugoslav-partisans-1942-45':
      return 'yugoslavia';
    case 'norway-weserubung-1940':
      return 'norway';
    default:
      return null;
  }
}

/**
 * Resolves discrete historical world-base and era flags on the floored integer day
 * so fractional 60fps playback never snaps V-E Day post-war occupation zones or
 * territorial transfers prematurely during the final wartime day.
 */
export function resolveWorldEraFlags(day: number): WorldEraFlags {
  const intDay = Number.isFinite(day) ? Math.floor(day) : 0;
  return {
    intDay,
    isPostWarEurope: intDay > VE_DAY,
    prePolPartition: intDay < POLAND_END,
    preBessarabia: intDay < ROM_BESS_DAY,
    preWinterWarEnd: intDay < WINTER_WAR_END,
    hasKarafutoJapan: intDay < KARAFUTO_END,
    hasViennaTransylvania: intDay >= VIENNA_AWARD_START && intDay <= VIENNA_AWARD_END,
  };
}
