import { COUNTRIES, getCountryPhaseAtDay } from '../data/countries';
import { BATTLE_EVENTS } from '../data/operations';
import { PACIFIC_ISLAND_NODES, getIslandStateAtDay } from '../data/pacificIslands';
import { sampleTelemetryAtDay } from '../data/telemetry';
import { MILITARY_UNITS } from '../data/units';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from '../map/constants';
import { MilitaryUnit, Occupier } from '../types/ww2';
import { MAX_DAY, MIN_DAY, clamp, parseDateToDay } from './time';

const DUPLICATE_SUBREPUBLIC_IDS = new Set([
  '804',
  '112',
  '498',
  '191',
  '070',
  '705',
  '499',
  '807',
]);

const ELIGIBLE_COUNTRIES = COUNTRIES.filter((c) => !DUPLICATE_SUBREPUBLIC_IDS.has(c.id));

const KOREA_PARTITION_DAY = parseDateToDay('1945-08-15');
const SLOVAKIA_SPLIT_DAY = parseDateToDay('1939-03-14');
const FIN_CONTINUATION_START = parseDateToDay('1941-06-25');
const FIN_CONTINUATION_END = parseDateToDay('1944-09-18');
const ITALY_COBELLIGERENT_START = parseDateToDay('1943-10-13');

export type UnitBelligerentSide = 'axis' | 'allied' | 'soviet' | 'neutral';

/**
 * Classifies a military unit's allegiance at a specific timeline day.
 * Accounts for Finland's distinct phases: independent Winter War defender (neutral),
 * Continuation War co-belligerent (1941-06-25..1944-09-18 -> axis), and Lapland War
 * expulsion of German forces (1944-09-19+ -> allied).
 */
export function classifyUnitSideAtDay(
  faction: MilitaryUnit['faction'],
  day: number
): UnitBelligerentSide {
  if (faction === 'finland') {
    if (day >= FIN_CONTINUATION_START && day <= FIN_CONTINUATION_END) return 'axis';
    if (day > FIN_CONTINUATION_END) return 'allied';
    return 'neutral';
  }
  if (faction === 'italy') {
    return day >= ITALY_COBELLIGERENT_START ? 'allied' : 'axis';
  }
  if (faction === 'germany' || faction === 'japan') return 'axis';
  if (faction === 'ussr') return 'soviet';
  return 'allied';
}

const PARSED_UNIT_WINDOWS = MILITARY_UNITS.map((u) => ({
  start: parseDateToDay(u.startDate),
  end: parseDateToDay(u.endDate),
  hasWaypoints: u.waypoints.length > 0,
  faction: u.faction,
}));

const PARSED_BATTLE_WINDOWS = BATTLE_EVENTS.filter((b) => b.type !== 'political').map((b) => ({
  start: parseDateToDay(b.date) - 4,
  end: parseDateToDay(b.endDate) + 12,
}));

const SNAPSHOT_CACHE = new Map<number, GlobalWarSnapshot>();

export interface GlobalWarSnapshot {
  allied: number;
  axis: number;
  soviet: number;
  neutral: number;
  occupiedCount: number;
  axisOccupiedCount: number;
  vichyCount: number;
  totalNations: number;
  axisUnits: number;
  alliedUnits: number;
  sovietUnits: number;
  neutralUnits: number;
  totalActiveUnits: number;
  pacificAllied: number;
  pacificJapan: number;
  pacificContested: number;
  activeBattles: number;
}

const EURO_WAR_START_DAY = parseDateToDay('1939-09-01');

function isAxisMilitaryOccupier(occupier: Occupier): boolean {
  return (
    occupier === 'germany' ||
    occupier === 'japan' ||
    occupier === 'italy' ||
    occupier === 'axis_minor'
  );
}

export interface OccupationStatDisplay {
  count: number;
  label: string;
  tone: 'axis' | 'postwar';
  tooltip: string;
}

/**
 * Resolves the era-appropriate occupation stat headline and tooltip for InspectorPanel,
 * distinguishing pre-Sept 1939 colonial/interwar annexations, wartime direct Axis military
 * occupation (with separate Vichy collaborationist count), and post-war Allied/Soviet zones.
 */
export function resolveOccupationStatDisplay(
  snapshot: Pick<GlobalWarSnapshot, 'axisOccupiedCount' | 'vichyCount' | 'occupiedCount'>,
  day: number
): OccupationStatDisplay {
  if (snapshot.axisOccupiedCount > 0) {
    if (day < EURO_WAR_START_DAY) {
      return {
        count: snapshot.axisOccupiedCount,
        label: 'Pre-War Occ.',
        tone: 'axis',
        tooltip: `${snapshot.axisOccupiedCount} territories under pre-war Japanese, Italian, or German occupation/annexation`,
      };
    }
    const vichyNote =
      snapshot.vichyCount > 0 ? ` (+${snapshot.vichyCount} Vichy collaborationist)` : '';
    return {
      count: snapshot.axisOccupiedCount,
      label: 'Axis Occ.',
      tone: 'axis',
      tooltip: `${snapshot.axisOccupiedCount} territories under direct Axis military occupation${vichyNote}`,
    };
  }
  if (snapshot.occupiedCount > 0) {
    return {
      count: snapshot.occupiedCount,
      label: 'Post-War Zones',
      tone: 'postwar',
      tooltip: `${snapshot.occupiedCount} territories under Allied or Soviet occupation administration`,
    };
  }
  return {
    count: 0,
    label: day < EURO_WAR_START_DAY ? 'Pre-War Occ.' : 'Axis Occ.',
    tone: 'postwar',
    tooltip: 'No territories currently under military occupation',
  };
}

/**
 * Computes real-time global geopolitical control, military deployment counts,
 * Pacific island ownership, and active engagements for any timeline day (1931–1946).
 */
export function computeGlobalWarSnapshot(day: number): GlobalWarSnapshot {
  const keyDay = Number.isFinite(day) ? clamp(Math.floor(day), MIN_DAY, MAX_DAY) : MIN_DAY;
  const cached = SNAPSHOT_CACHE.get(keyDay);
  if (cached) return cached;

  let allied = 0;
  let axis = 0;
  let soviet = 0;
  let neutral = 0;
  let occupiedCount = 0;
  let axisOccupiedCount = 0;
  let vichyCount = 0;

  for (const c of ELIGIBLE_COUNTRIES) {
    // Deduplicate territories prior to historical partition
    if (c.id === '410' && keyDay < KOREA_PARTITION_DAY) continue;
    if (c.id === '703' && keyDay < SLOVAKIA_SPLIT_DAY) continue;

    const ph = getCountryPhaseAtDay(c, keyDay);
    const axisOcc = isAxisMilitaryOccupier(ph.occupier);
    const isVichy = ph.occupier === 'vichy';
    if (ph.occupier) occupiedCount++;
    if (axisOcc) axisOccupiedCount++;
    if (isVichy) vichyCount++;

    if (ph.alignment === 'allied') {
      allied++;
    } else if (axisOcc || isVichy || ph.alignment === 'axis' || ph.alignment === 'axis_cobelligerent') {
      axis++;
    } else if (c.id === '643' || ph.alignment === 'soviet' || ph.occupier === 'ussr') {
      soviet++;
    } else if (
      ph.alignment === 'contested' ||
      ph.alignment === 'allied_zones' ||
      ph.occupier === 'western_allies'
    ) {
      allied++;
    } else {
      neutral++;
    }
  }

  let axisUnits = 0;
  let alliedUnits = 0;
  let sovietUnits = 0;
  let neutralUnits = 0;
  for (const uw of PARSED_UNIT_WINDOWS) {
    if (!uw.hasWaypoints || keyDay < uw.start || keyDay > uw.end) continue;
    const side = classifyUnitSideAtDay(uw.faction, keyDay);
    if (side === 'axis') axisUnits++;
    else if (side === 'soviet') sovietUnits++;
    else if (side === 'allied') alliedUnits++;
    else neutralUnits++;
  }

  let pacificAllied = 0;
  let pacificJapan = 0;
  let pacificContested = 0;
  for (const node of PACIFIC_ISLAND_NODES) {
    const st = getIslandStateAtDay(node, keyDay);
    if (st.owner === 'japan') pacificJapan++;
    else if (st.owner === 'contested') pacificContested++;
    else pacificAllied++;
  }

  let activeBattles = 0;
  for (const bw of PARSED_BATTLE_WINDOWS) {
    if (keyDay >= bw.start && keyDay <= bw.end) activeBattles++;
  }

  const snap: GlobalWarSnapshot = {
    allied,
    axis,
    soviet,
    neutral,
    occupiedCount,
    axisOccupiedCount,
    vichyCount,
    totalNations: Math.max(1, allied + axis + soviet + neutral),
    axisUnits,
    alliedUnits,
    sovietUnits,
    neutralUnits,
    totalActiveUnits: axisUnits + alliedUnits + sovietUnits + neutralUnits,
    pacificAllied,
    pacificJapan,
    pacificContested,
    activeBattles,
  };
  if (SNAPSHOT_CACHE.size > 512) SNAPSHOT_CACHE.clear();
  SNAPSHOT_CACHE.set(keyDay, snap);
  return snap;
}

export interface StrategicDelta {
  benchmarkId: GhostBenchmarkId;
  benchmarkShortLabel: string;
  daysDelta: number;
  axisNationsDelta: number;
  alliedNationsDelta: number;
  usnCarriersDelta: number;
  ijnCarriersDelta: number;
  alliedAirDeltaK: number;
  pacificJapanDelta: number;
}

const BENCHMARK_SNAPSHOT_CACHE = new Map<
  GhostBenchmarkId,
  {
    id: GhostBenchmarkId;
    snap: GlobalWarSnapshot;
    tm: ReturnType<typeof sampleTelemetryAtDay>;
    day: number;
    shortLabel: string;
  }
>();

function getBenchmarkBaseline(id: GhostBenchmarkId) {
  const meta = GHOST_BENCHMARKS.find((b) => b.id === id) || GHOST_BENCHMARKS[1];
  const hit = BENCHMARK_SNAPSHOT_CACHE.get(meta.id);
  if (hit) return hit;
  const entry = {
    id: meta.id,
    snap: computeGlobalWarSnapshot(meta.day),
    tm: sampleTelemetryAtDay(meta.day),
    day: meta.day,
    shortLabel: meta.shortLabel,
  };
  BENCHMARK_SNAPSHOT_CACHE.set(meta.id, entry);
  return entry;
}

/**
 * Computes signed strategic shifts from a historical Ghost Benchmark date to `currentDay`
 * (positive = increase since benchmark date; negative = decrease since benchmark date).
 */
export function computeStrategicDelta(
  currentDay: number,
  benchmarkId: GhostBenchmarkId
): StrategicDelta {
  const safeDay = Number.isFinite(currentDay) ? clamp(currentDay, MIN_DAY, MAX_DAY) : MIN_DAY;
  const base = getBenchmarkBaseline(benchmarkId);
  const curSnap = computeGlobalWarSnapshot(safeDay);
  const curTm = sampleTelemetryAtDay(safeDay);

  return {
    benchmarkId: base.id,
    benchmarkShortLabel: base.shortLabel,
    daysDelta: Math.round(safeDay - base.day),
    axisNationsDelta: curSnap.axis - base.snap.axis,
    alliedNationsDelta: curSnap.allied - base.snap.allied,
    usnCarriersDelta: Math.round(curTm.usnCarriers - base.tm.usnCarriers),
    ijnCarriersDelta: Math.round(curTm.ijnCarriers - base.tm.ijnCarriers),
    alliedAirDeltaK: Math.round(curTm.alliedAircraftK - base.tm.alliedAircraftK),
    pacificJapanDelta: curSnap.pacificJapan - base.snap.pacificJapan,
  };
}

export function formatSignedDelta(n: number, suffix = ''): string {
  if (n > 0) return `+${n}${suffix}`;
  return `${n}${suffix}`;
}
