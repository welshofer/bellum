import { COUNTRIES, getCountryPhaseAtDay } from '../data/countries';
import { BATTLE_EVENTS } from '../data/operations';
import { PACIFIC_ISLAND_NODES, getIslandStateAtDay } from '../data/pacificIslands';
import { sampleTelemetryAtDay } from '../data/telemetry';
import { MILITARY_UNITS } from '../data/units';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from '../map/constants';
import { parseDateToDay } from './time';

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

const PARSED_UNIT_WINDOWS = MILITARY_UNITS.map((u) => ({
  start: parseDateToDay(u.startDate),
  end: parseDateToDay(u.endDate),
  hasWaypoints: u.waypoints.length > 0,
  side:
    u.faction === 'germany' || u.faction === 'japan' || u.faction === 'italy' || u.faction === 'finland'
      ? ('axis' as const)
      : u.faction === 'ussr'
      ? ('soviet' as const)
      : ('allied' as const),
}));

const PARSED_BATTLE_WINDOWS = BATTLE_EVENTS.map((b) => ({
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
  totalNations: number;
  axisUnits: number;
  alliedUnits: number;
  sovietUnits: number;
  totalActiveUnits: number;
  pacificAllied: number;
  pacificJapan: number;
  pacificContested: number;
  activeBattles: number;
}

/**
 * Computes real-time global geopolitical control, military deployment counts,
 * Pacific island ownership, and active engagements for any timeline day (1931–1946).
 */
export function computeGlobalWarSnapshot(day: number): GlobalWarSnapshot {
  const keyDay = Math.floor(day);
  const cached = SNAPSHOT_CACHE.get(keyDay);
  if (cached) return cached;

  let allied = 0;
  let axis = 0;
  let soviet = 0;
  let neutral = 0;
  let occupiedCount = 0;

  for (const c of ELIGIBLE_COUNTRIES) {
    const ph = getCountryPhaseAtDay(c, keyDay);
    if (ph.occupier) occupiedCount++;

    if (
      ph.occupier === 'germany' ||
      ph.occupier === 'japan' ||
      ph.occupier === 'italy' ||
      ph.occupier === 'axis_minor'
    ) {
      axis++;
    } else if (ph.alignment === 'axis' || ph.alignment === 'axis_cobelligerent') {
      axis++;
    } else if (ph.alignment === 'soviet' || ph.occupier === 'ussr') {
      soviet++;
    } else if (ph.alignment === 'allied' || ph.alignment === 'allied_zones') {
      allied++;
    } else {
      neutral++;
    }
  }

  let axisUnits = 0;
  let alliedUnits = 0;
  let sovietUnits = 0;
  for (const uw of PARSED_UNIT_WINDOWS) {
    if (!uw.hasWaypoints || keyDay < uw.start || keyDay > uw.end) continue;
    if (uw.side === 'axis') axisUnits++;
    else if (uw.side === 'soviet') sovietUnits++;
    else alliedUnits++;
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
    totalNations: Math.max(1, allied + axis + soviet + neutral),
    axisUnits,
    alliedUnits,
    sovietUnits,
    totalActiveUnits: axisUnits + alliedUnits + sovietUnits,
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
  { snap: GlobalWarSnapshot; tm: ReturnType<typeof sampleTelemetryAtDay>; day: number; shortLabel: string }
>();

function getBenchmarkBaseline(id: GhostBenchmarkId) {
  const hit = BENCHMARK_SNAPSHOT_CACHE.get(id);
  if (hit) return hit;
  const meta = GHOST_BENCHMARKS.find((b) => b.id === id) || GHOST_BENCHMARKS[1];
  const entry = {
    snap: computeGlobalWarSnapshot(meta.day),
    tm: sampleTelemetryAtDay(meta.day),
    day: meta.day,
    shortLabel: meta.shortLabel,
  };
  BENCHMARK_SNAPSHOT_CACHE.set(id, entry);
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
  const base = getBenchmarkBaseline(benchmarkId);
  const curSnap = computeGlobalWarSnapshot(currentDay);
  const curTm = sampleTelemetryAtDay(currentDay);

  return {
    benchmarkId,
    benchmarkShortLabel: base.shortLabel,
    daysDelta: Math.round(currentDay - base.day),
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
