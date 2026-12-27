import { IslandOwner, IslandPhase, PacificIslandNode } from '../types/ww2';
import { parseDateToDay } from '../utils/time';

export type { IslandOwner, IslandPhase, PacificIslandNode };

export const PACIFIC_ISLAND_NODES: PacificIslandNode[] = [
  {
    id: 'isl-pearl-harbor',
    name: 'Pearl Harbor',
    lon: 202.05,
    lat: 21.35,
    strategicRole: 'U.S. Pacific Fleet Headquarters & Main Staging Hub',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Territory of Hawaii — Pacific Fleet Base' },
      { startDate: '1941-12-07', owner: 'contested', note: 'ATTACKED BY KIDO BUTAI — 8 battleships damaged/sunk; U.S. carriers survive at sea!' },
      { startDate: '1941-12-09', owner: 'allies', note: 'Salvaged & expanded into the logistical launchpad of the Pacific War' },
    ],
  },
  {
    id: 'isl-midway',
    name: 'Midway',
    lon: 182.63,
    lat: 28.21,
    strategicRole: 'Western Sentry Atoll — Turning Point of the Pacific War',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Naval Air Station Midway' },
      { startDate: '1942-06-04', owner: 'contested', note: 'BATTLE OF MIDWAY — U.S. dive bombers sink 4 IJN fleet carriers!' },
      { startDate: '1942-06-08', owner: 'allies', note: 'Firmly held by USA; submarine & air patrol hub' },
    ],
  },
  {
    id: 'isl-wake',
    name: 'Wake Is.',
    lon: 166.65,
    lat: 19.28,
    strategicRole: 'Central Pacific Airfield Outpost',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Marine garrison & Pan Am clipper base' },
      { startDate: '1941-12-08', owner: 'contested', note: '15-day heroic Marine defense repels first Japanese landing!' },
      { startDate: '1941-12-23', owner: 'japan', note: 'Captured by Japan; isolated & bypassed until V-J Day' },
      { startDate: '1945-09-04', owner: 'allies', note: 'Japanese garrison surrenders to U.S. Marines' },
    ],
  },
  {
    id: 'isl-attu',
    name: 'Attu / Kiska',
    lon: 173.18,
    lat: 52.88,
    strategicRole: 'Aleutian Islands — Only U.S. North American Territory Occupied by Japan',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Territory of Alaska (Aleutian Chain)' },
      { startDate: '1942-06-07', owner: 'japan', note: 'Captured by Japan as Midway diversion — Arctic garrison' },
      { startDate: '1943-05-11', owner: 'contested', note: 'Battle of Attu — fierce sub-arctic U.S. liberation assault!' },
      { startDate: '1943-05-30', owner: 'contested', note: 'Attu recaptured May 30; Japanese garrison still occupies neighboring Kiska' },
      { startDate: '1943-08-15', owner: 'allies', note: 'Operation Cottage — U.S./Canadian troops land on evacuated Kiska; Aleutians cleared!' },
    ],
  },
  {
    id: 'isl-guam',
    name: 'Guam',
    lon: 144.79,
    lat: 13.44,
    strategicRole: 'U.S. Mariana Islands Naval & B-29 Base',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Pacific outpost surrounded by Japanese Mandates' },
      { startDate: '1941-12-08', owner: 'contested', note: 'Overwhelmed by Japanese amphibious assault' },
      { startDate: '1941-12-10', owner: 'japan', note: 'Occupied by Imperial Japan (Omiya-jima)' },
      { startDate: '1944-07-21', owner: 'contested', note: 'U.S. Marines & Army storm Guam in 3-week battle' },
      { startDate: '1944-08-10', owner: 'allies', note: 'Liberated — becomes Nimitz’s forward Pacific HQ & B-29 base!' },
    ],
  },
  {
    id: 'isl-saipan',
    name: 'Saipan & Tinian',
    lon: 145.75,
    lat: 15.19,
    strategicRole: 'Inner Defense Ring — B-29 Superfortress Launchpad to Tokyo',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Japanese South Seas Mandate fortress' },
      { startDate: '1944-06-15', owner: 'contested', note: 'BATTLE OF SAIPAN, TINIAN & PHILIPPINE SEA — breaches Japan’s inner perimeter!' },
      { startDate: '1944-08-01', owner: 'allies', note: 'Saipan (Jul 9) & Tinian (Aug 1) secured — Tinian North Field becomes the busiest B-29 airbase on Earth!' },
    ],
  },
  {
    id: 'isl-hongkong',
    name: 'Hong Kong',
    lon: 114.17,
    lat: 22.32,
    strategicRole: 'British Crown Colony & South China Sea Entrepôt',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'British & Canadian garrison' },
      { startDate: '1941-12-08', owner: 'contested', note: '18-day Battle of Hong Kong' },
      { startDate: '1941-12-25', owner: 'japan', note: 'Surrenders on "Black Christmas" 1941' },
      { startDate: '1945-08-30', owner: 'allies', note: 'Royal Navy re-enters Hong Kong' },
    ],
  },
  {
    id: 'isl-bataan',
    name: 'Bataan / Manila',
    lon: 120.52,
    lat: 14.58,
    strategicRole: 'Luzon Fortress — Heroic 5-Month U.S./Filipino Stand',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'U.S. Commonwealth of the Philippines (MacArthur HQ)' },
      { startDate: '1941-12-08', owner: 'contested', note: 'Bataan & Corregidor hold out for 5 months, disrupting Japan’s timetable!' },
      { startDate: '1942-05-06', owner: 'japan', note: 'Corregidor falls; Filipino & U.S. guerrillas fight on' },
      { startDate: '1945-01-09', owner: 'contested', note: 'Lingayen Gulf landing & brutal Battle of Manila' },
      { startDate: '1945-03-04', owner: 'allies', note: 'Manila liberated; Philippines gains independence July 4, 1946' },
    ],
  },
  {
    id: 'isl-leyte',
    name: 'Leyte',
    lon: 125.00,
    lat: 11.24,
    strategicRole: 'MacArthur’s Return & Largest Naval Battle in History',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'Philippine Commonwealth' },
      { startDate: '1942-05-25', owner: 'japan', note: 'Japanese occupation of central Philippines' },
      { startDate: '1944-10-20', owner: 'contested', note: 'MacArthur wades ashore + Battle of Leyte Gulf destroys IJN!' },
      { startDate: '1944-12-26', owner: 'allies', note: 'Allied staging base for Luzon liberation' },
    ],
  },
  {
    id: 'isl-singapore',
    name: 'Singapore',
    lon: 103.82,
    lat: 1.35,
    strategicRole: '"Gibraltar of the East" — Britain’s Main Asian Naval Base',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'British Imperial Fortress & Royal Navy base' },
      { startDate: '1942-02-08', owner: 'contested', note: 'Japanese 25th Army crosses Johor Strait into Singapore Island' },
      { startDate: '1942-02-15', owner: 'japan', note: 'Fall of Singapore — 80,000 Commonwealth troops captured' },
      { startDate: '1945-09-12', owner: 'allies', note: 'Lord Mountbatten accepts formal Japanese surrender in Singapore' },
    ],
  },
  {
    id: 'isl-rabaul',
    name: 'Rabaul',
    lon: 152.17,
    lat: -4.20,
    strategicRole: 'Japan’s Giant South Pacific Air & Naval Fortress (Bypassed!)',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'Australian Territory of New Guinea' },
      { startDate: '1942-01-23', owner: 'contested', note: 'Japanese amphibious capture of Simpson Harbour' },
      { startDate: '1942-01-26', owner: 'japan', note: 'Fortified by 100,000 troops — neutralized & leapfrogged by Operation Cartwheel!' },
      { startDate: '1945-09-06', owner: 'allies', note: 'Cut-off garrison surrenders after V-J Day' },
    ],
  },
  {
    id: 'isl-port-moresby',
    name: 'Port Moresby',
    lon: 147.18,
    lat: -9.44,
    strategicRole: 'Gateway to Australia — Saved at Coral Sea & Kokoda Track',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'Australian Papua strategic harbor' },
      { startDate: '1942-05-04', owner: 'contested', note: 'Battle of the Coral Sea & Kokoda Track stop Japan 30 miles short!' },
      { startDate: '1942-11-16', owner: 'allies', note: 'MacArthur & Australian forces launch SW Pacific counteroffensive' },
    ],
  },
  {
    id: 'isl-guadalcanal',
    name: 'Guadalcanal',
    lon: 160.16,
    lat: -9.43,
    strategicRole: 'Henderson Field — First Major U.S. Land Offensive in the Pacific',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'British Solomon Islands Protectorate' },
      { startDate: '1942-05-03', owner: 'japan', note: 'Japan occupies nearby Tulagi seaplane base across Ironbottom Sound' },
      { startDate: '1942-07-06', owner: 'japan', note: 'Japanese engineers begin building Lunga Point airfield on Guadalcanal — threatening U.S.-Australia lifeline' },
      { startDate: '1942-08-07', owner: 'contested', note: '6-month slugfest by land, sea & air around Henderson Field!' },
      { startDate: '1943-02-09', owner: 'allies', note: 'Japan evacuates — strategic initiative permanently shifts to Allies!' },
    ],
  },
  {
    id: 'isl-tarawa',
    name: 'Tarawa',
    lon: 172.98,
    lat: 1.42,
    strategicRole: 'Gilbert Islands — First Central Pacific Amphibious Assault',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'British Gilbert & Ellice Islands' },
      { startDate: '1941-12-10', owner: 'japan', note: 'Fortified Japanese coral-atoll bastion' },
      { startDate: '1943-11-20', owner: 'contested', note: '76-hour bloody Marine assault teaches amphibious doctrine for entire Pacific!' },
      { startDate: '1943-11-23', owner: 'allies', note: 'Betio secured Nov 23 — Central Pacific island-hopping drive begins' },
    ],
  },
  {
    id: 'isl-kwajalein',
    name: 'Kwajalein',
    lon: 167.73,
    lat: 8.72,
    strategicRole: 'Marshall Islands — First Pre-War Japanese Territory Captured',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Pre-war Japanese Mandate naval lagoon' },
      { startDate: '1944-01-31', owner: 'contested', note: 'Operation Flintlock — overwhelming U.S. naval gunfire & amphibious assault' },
      { startDate: '1944-02-04', owner: 'allies', note: 'Major U.S. fleet anchorage pushing west toward the Marianas' },
    ],
  },
  {
    id: 'isl-peleliu',
    name: 'Peleliu',
    lon: 134.25,
    lat: 7.01,
    strategicRole: 'Palau Islands — Brutal Coral-Ridge Cave Defense',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Japanese Palau Mandate airfield' },
      { startDate: '1944-09-15', owner: 'contested', note: '2-month attrition battle against deep coral-ridge defenses' },
      { startDate: '1944-11-27', owner: 'allies', note: 'Secured by U.S. Marines & 81st Infantry Division' },
    ],
  },
  {
    id: 'isl-iwo-jima',
    name: 'Iwo Jima',
    lon: 141.31,
    lat: 24.78,
    strategicRole: 'Emergency B-29 Landing Strip & P-51 Escort Base (750 mi to Tokyo)',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Japanese Volcano Islands fortress under Gen. Kuribayashi' },
      { startDate: '1945-02-19', owner: 'contested', note: '36-day volcanic-ash assault; flag raised atop Mt. Suribachi Feb 23!' },
      { startDate: '1945-03-26', owner: 'allies', note: 'Saves over 2,200 crippled B-29 bombers returning from Japan!' },
    ],
  },
  {
    id: 'isl-palembang',
    name: 'Palembang (Sumatra Oil)',
    lon: 104.76,
    lat: -2.99,
    strategicRole: 'Dutch East Indies Oil Refineries — Japan’s #1 Strategic Objective',
    phases: [
      { startDate: '1931-09-01', owner: 'allies', note: 'Dutch East Indies — richest aviation-fuel refineries in SE Asia' },
      { startDate: '1942-02-14', owner: 'contested', note: 'Japanese paratroopers drop directly onto Palembang refineries!' },
      { startDate: '1942-02-16', owner: 'japan', note: 'Captured by Japan — fuels IJN until U.S. submarines sever tankers in 1944' },
      { startDate: '1945-08-17', owner: 'allies', note: 'Japanese surrender; Indonesian independence proclaimed' },
    ],
  },
  {
    id: 'isl-truk',
    name: 'Truk Lagoon (Chuuk)',
    lon: 151.85,
    lat: 7.42,
    strategicRole: '"Gibraltar of the Pacific" — Japan’s Combined Fleet Base (Bypassed!)',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Fortified Japanese South Seas Mandate Combined Fleet headquarters' },
      { startDate: '1944-02-17', owner: 'contested', note: 'Operation Hailstone — U.S. Task Force 58 sinks 40+ Japanese ships in 2 days!' },
      { startDate: '1944-02-20', owner: 'japan', note: 'Neutralized & bypassed by island-hopping; isolated until V-J Day' },
      { startDate: '1945-09-02', owner: 'allies', note: 'Starving garrison surrenders without an invasion ever needed' },
    ],
  },
  {
    id: 'isl-ulithi',
    name: 'Ulithi Atoll',
    lon: 139.73,
    lat: 9.97,
    strategicRole: 'Giant Secret U.S. Fleet Anchorage Staging Leyte, Iwo Jima & Okinawa',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Japanese Caroline Islands weather & radio station' },
      { startDate: '1944-09-23', owner: 'allies', note: 'Captured unopposed — holds 700+ U.S. warships as floating fleet city!' },
    ],
  },
  {
    id: 'isl-bikini',
    name: 'Bikini Atoll',
    lon: 165.38,
    lat: 11.60,
    strategicRole: 'Marshall Islands Atoll — Site of Operation Crossroads Nuclear Tests',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Remote Japanese Marshall Islands Mandate atoll' },
      { startDate: '1944-03-29', owner: 'allies', note: 'Secured by U.S. forces during Marshall Islands sweep' },
      { startDate: '1946-07-01', owner: 'contested', note: 'Operation Crossroads — post-war atomic tests against 95 target warships' },
      { startDate: '1946-07-26', owner: 'allies', note: 'Contaminated test lagoon ushering in the Cold War nuclear arms race' },
    ],
  },
  {
    id: 'isl-okinawa',
    name: 'Okinawa',
    lon: 127.80,
    lat: 26.33,
    strategicRole: 'Doorstep of Japan — Largest Pacific Amphibious Battle',
    phases: [
      { startDate: '1931-09-01', owner: 'japan', note: 'Japanese Ryukyu Prefecture' },
      { startDate: '1945-04-01', owner: 'contested', note: '82-day "Typhoon of Steel" & mass Kamikaze attacks against U.S. fleet!' },
      { startDate: '1945-06-22', owner: 'allies', note: 'Captured — staging base for planned invasion of Japanese Home Islands' },
    ],
  },
];

interface ParsedIslandPhase {
  day: number;
  owner: IslandOwner;
  note: string;
}

const ISLAND_CACHE = new Map<string, ParsedIslandPhase[]>();
for (const isl of PACIFIC_ISLAND_NODES) {
  ISLAND_CACHE.set(
    isl.id,
    isl.phases.map((p) => ({ day: parseDateToDay(p.startDate), owner: p.owner, note: p.note }))
  );
}

export function getIslandStateAtDay(node: PacificIslandNode, day: number): { owner: IslandOwner; note: string } {
  const list = ISLAND_CACHE.get(node.id);
  if (!list || list.length === 0) return { owner: 'allies', note: '' };
  let lo = 0;
  let hi = list.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].day <= day) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const active = list[best];
  return { owner: active.owner, note: active.note };
}
