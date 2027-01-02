import { formatDayISO, lerp, parseDateToDay } from '../utils/time';

export interface TelemetryPoint {
  date: string;
  day: number;
  usnCarriers: number;     // Operational U.S./Allied fleet & light carriers in Pacific
  ijnCarriers: number;     // Operational IJN fleet & light carriers
  atlanticSunkK: number;   // Monthly Allied merchant tonnage sunk (thousands GRT/mo)
  alliedBuiltK: number;    // Monthly Allied merchant tonnage launched (Liberty ships, k GRT/mo)
  axisAircraftK: number;   // Annualized Axis warplane output (thousands/yr)
  alliedAircraftK: number; // Annualized Allied warplane output (thousands/yr)
  casualtiesM: number;     // Estimated cumulative global WWII military & civilian deaths (millions)
  eraSummary: string;
}

const RAW_TELEMETRY: Omit<TelemetryPoint, 'day'>[] = [
  { date: '1931-09-01', usnCarriers: 2, ijnCarriers: 3, atlanticSunkK: 0, alliedBuiltK: 90, axisAircraftK: 1, alliedAircraftK: 3, casualtiesM: 0.01, eraSummary: 'Manchuria incursion — global rearmament has barely begun' },
  { date: '1937-07-07', usnCarriers: 3, ijnCarriers: 5, atlanticSunkK: 0, alliedBuiltK: 140, axisAircraftK: 8, alliedAircraftK: 9, casualtiesM: 0.35, eraSummary: 'Full-scale Sino-Japanese War; German & Japanese rearmament accelerates' },
  { date: '1939-08-31', usnCarriers: 3, ijnCarriers: 6, atlanticSunkK: 0, alliedBuiltK: 158, axisAircraftK: 14, alliedAircraftK: 21, casualtiesM: 3.0, eraSummary: 'Eve of European war — Molotov–Ribbentrop Pact signed; North Atlantic still at peace' },
  { date: '1939-09-01', usnCarriers: 3, ijnCarriers: 6, atlanticSunkK: 195, alliedBuiltK: 160, axisAircraftK: 15, alliedAircraftK: 22, casualtiesM: 3.1, eraSummary: 'Europe erupts into war; U.S. still neutral ("Cash & Carry")' },
  { date: '1940-07-01', usnCarriers: 4, ijnCarriers: 7, atlanticSunkK: 390, alliedBuiltK: 190, axisAircraftK: 20, alliedAircraftK: 36, casualtiesM: 5.4, eraSummary: 'Fall of France unlocks French Atlantic U-Boat bases ("Happy Time")' },
  { date: '1941-06-22', usnCarriers: 3, ijnCarriers: 10, atlanticSunkK: 430, alliedBuiltK: 260, axisAircraftK: 24, alliedAircraftK: 58, casualtiesM: 9.2, eraSummary: 'Barbarossa opens Europe’s deadliest front; U.S. Lend-Lease (enacted Mar 1941) expands toward USSR' },
  { date: '1941-12-07', usnCarriers: 3, ijnCarriers: 10, atlanticSunkK: 520, alliedBuiltK: 340, axisAircraftK: 27, alliedAircraftK: 76, casualtiesM: 15.8, eraSummary: 'Pearl Harbor: Japan holds 10-to-3 Pacific carrier advantage!' },
  { date: '1942-06-03', usnCarriers: 3, ijnCarriers: 9, atlanticSunkK: 750, alliedBuiltK: 530, axisAircraftK: 33, alliedAircraftK: 117, casualtiesM: 22.3, eraSummary: 'Kido Butai approaches Midway; Atlantic U-Boat offensive near peak' },
  { date: '1942-06-07', usnCarriers: 3, ijnCarriers: 5, atlanticSunkK: 760, alliedBuiltK: 540, axisAircraftK: 33, alliedAircraftK: 118, casualtiesM: 22.5, eraSummary: 'Midway sinks 4 IJN carriers; Atlantic U-Boat losses hit deadly peak!' },
  { date: '1942-11-18', usnCarriers: 2, ijnCarriers: 6, atlanticSunkK: 720, alliedBuiltK: 740, axisAircraftK: 36, alliedAircraftK: 132, casualtiesM: 28.4, eraSummary: 'Axis Peak — yet U.S. Liberty Ship output overtakes U-Boat sinkings!' },
  { date: '1943-05-24', usnCarriers: 6, ijnCarriers: 6, atlanticSunkK: 265, alliedBuiltK: 1050, axisAircraftK: 45, alliedAircraftK: 162, casualtiesM: 35.6, eraSummary: '"Black May": Atlantic U-Boat wolfpacks defeated; Essex carriers arrive!' },
  { date: '1944-06-06', usnCarriers: 17, ijnCarriers: 9, atlanticSunkK: 82, alliedBuiltK: 1210, axisAircraftK: 68, alliedAircraftK: 196, casualtiesM: 52.0, eraSummary: 'Allied war production peaks (~196k aircraft/yr; 17 Pacific fleet & light carriers)' },
  { date: '1944-06-18', usnCarriers: 17, ijnCarriers: 9, atlanticSunkK: 78, alliedBuiltK: 1205, axisAircraftK: 67, alliedAircraftK: 195, casualtiesM: 52.5, eraSummary: 'Normandy bridgehead expands; Task Force 58 (15 fast carriers) confronts IJN off Saipan' },
  { date: '1944-06-21', usnCarriers: 17, ijnCarriers: 6, atlanticSunkK: 76, alliedBuiltK: 1200, axisAircraftK: 67, alliedAircraftK: 195, casualtiesM: 52.8, eraSummary: 'Philippine Sea ("Marianas Turkey Shoot") sinks 3 IJN carriers & breaks Japanese naval airpower' },
  { date: '1944-10-23', usnCarriers: 22, ijnCarriers: 6, atlanticSunkK: 50, alliedBuiltK: 1150, axisAircraftK: 58, alliedAircraftK: 189, casualtiesM: 60.0, eraSummary: 'MacArthur returns to Leyte; Imperial Japanese Navy commits its remaining fleet' },
  { date: '1944-10-26', usnCarriers: 22, ijnCarriers: 2, atlanticSunkK: 49, alliedBuiltK: 1145, axisAircraftK: 57, alliedAircraftK: 188, casualtiesM: 60.3, eraSummary: 'Leyte Gulf sinks 4 IJN carriers & Musashi; Japanese surface fleet crippled' },
  { date: '1944-11-01', usnCarriers: 22, ijnCarriers: 2, atlanticSunkK: 48, alliedBuiltK: 1140, axisAircraftK: 56, alliedAircraftK: 188, casualtiesM: 60.5, eraSummary: 'Leyte Gulf wipes out IJN fleet power; Axis fuel & industry collapsing' },
  { date: '1945-05-08', usnCarriers: 27, ijnCarriers: 2, atlanticSunkK: 35, alliedBuiltK: 920, axisAircraftK: 16, alliedAircraftK: 145, casualtiesM: 71.0, eraSummary: 'V-E Day — Nazi Germany surrenders; 27 Allied fleet & light carriers active across the Pacific' },
  { date: '1945-05-09', usnCarriers: 27, ijnCarriers: 2, atlanticSunkK: 0, alliedBuiltK: 915, axisAircraftK: 15, alliedAircraftK: 144, casualtiesM: 71.1, eraSummary: 'European war ends — Atlantic U-boats surrender while fierce fighting rages at Okinawa' },
  { date: '1945-08-15', usnCarriers: 28, ijnCarriers: 1, atlanticSunkK: 0, alliedBuiltK: 660, axisAircraftK: 0, alliedAircraftK: 96, casualtiesM: 74.9, eraSummary: 'Emperor Hirohito announces Japan’s surrender; wartime Axis production ceases' },
  { date: '1945-09-02', usnCarriers: 28, ijnCarriers: 1, atlanticSunkK: 0, alliedBuiltK: 620, axisAircraftK: 0, alliedAircraftK: 85, casualtiesM: 75.0, eraSummary: 'V-J Day — World War II ends; ~70–85 million perished globally' },
  { date: '1946-12-31', usnCarriers: 18, ijnCarriers: 0, atlanticSunkK: 0, alliedBuiltK: 280, axisAircraftK: 0, alliedAircraftK: 18, casualtiesM: 75.0, eraSummary: 'Post-War demobilization & beginning of the Cold War balance' },
];

export const TELEMETRY_SERIES: TelemetryPoint[] = RAW_TELEMETRY.map((p) => ({
  ...p,
  day: parseDateToDay(p.date),
}));

export function sampleTelemetryAtDay(day: number): TelemetryPoint {
  const n = TELEMETRY_SERIES.length;
  if (!Number.isFinite(day) || day <= TELEMETRY_SERIES[0].day) return TELEMETRY_SERIES[0];
  const last = TELEMETRY_SERIES[n - 1];
  if (day >= last.day) return last;

  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (day < TELEMETRY_SERIES[mid].day) hi = mid - 1;
    else if (day >= TELEMETRY_SERIES[mid + 1].day) lo = mid + 1;
    else {
      lo = mid;
      break;
    }
  }

  const a = TELEMETRY_SERIES[lo];
  const b = TELEMETRY_SERIES[Math.min(n - 1, lo + 1)];
  const u = b.day === a.day ? 1 : (day - a.day) / (b.day - a.day);
  return {
    date: formatDayISO(day),
    day,
    usnCarriers: Math.round(lerp(a.usnCarriers, b.usnCarriers, u)),
    ijnCarriers: Math.round(lerp(a.ijnCarriers, b.ijnCarriers, u)),
    atlanticSunkK: Math.round(lerp(a.atlanticSunkK, b.atlanticSunkK, u)),
    alliedBuiltK: Math.round(lerp(a.alliedBuiltK, b.alliedBuiltK, u)),
    axisAircraftK: Math.round(lerp(a.axisAircraftK, b.axisAircraftK, u)),
    alliedAircraftK: Math.round(lerp(a.alliedAircraftK, b.alliedAircraftK, u)),
    casualtiesM: Number(lerp(a.casualtiesM, b.casualtiesM, u).toFixed(1)),
    eraSummary: a.eraSummary,
  };
}
