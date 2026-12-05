import { COUNTRIES, getCountryPhaseAtDay } from '../data/countries';
import { BATTLE_EVENTS } from '../data/operations';
import { PACIFIC_ISLAND_NODES, getIslandStateAtDay } from '../data/pacificIslands';
import { sampleTelemetryAtDay } from '../data/telemetry';
import { MILITARY_UNITS, sampleUnitAtDay } from '../data/units';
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

const PARSED_BATTLE_WINDOWS = BATTLE_EVENTS.map((b) => ({
  start: parseDateToDay(b.date) - 4,
  end: parseDateToDay(b.endDate) + 12,
}));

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
  let allied = 0;
  let axis = 0;
  let soviet = 0;
  let neutral = 0;
  let occupiedCount = 0;

  for (const c of COUNTRIES) {
    if (DUPLICATE_SUBREPUBLIC_IDS.has(c.id)) continue;
    const ph = getCountryPhaseAtDay(c, day);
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
  for (const u of MILITARY_UNITS) {
    if (!sampleUnitAtDay(u, day)) continue;
    if (u.faction === 'germany' || u.faction === 'japan' || u.faction === 'italy' || u.faction === 'finland') {
      axisUnits++;
    } else if (u.faction === 'ussr') {
      sovietUnits++;
    } else {
      alliedUnits++;
    }
  }

  let pacificAllied = 0;
  let pacificJapan = 0;
  let pacificContested = 0;
  for (const node of PACIFIC_ISLAND_NODES) {
    const st = getIslandStateAtDay(node, day);
    if (st.owner === 'japan') pacificJapan++;
    else if (st.owner === 'contested') pacificContested++;
    else pacificAllied++;
  }

  let activeBattles = 0;
  for (const bw of PARSED_BATTLE_WINDOWS) {
    if (day >= bw.start && day <= bw.end) activeBattles++;
  }

  return {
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
