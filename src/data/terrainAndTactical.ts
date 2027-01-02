import { TacticalLandmark } from '../types/ww2';
import { dayToDate, parseDateToDay } from '../utils/time';

export type { TacticalLandmark };

export interface ReliefFeature {
  id: string;
  name: string;
  kind: 'mountain' | 'marsh' | 'forest' | 'desert';
  polygon: [number, number][]; // [lon, lat] ring
  peaks?: [number, number][];  // Optional stylized alpine peak chevrons
}

// Strategic topographic barriers that physically shaped WWII strategy!
export const RELIEF_FEATURES: ReliefFeature[] = [
  {
    id: 'relief-alps',
    name: 'THE ALPS',
    kind: 'mountain',
    polygon: [
      [5.8, 44.3], [6.4, 46.1], [10.4, 47.5], [14.8, 47.5],
      [15.2, 46.4], [11.5, 45.8], [7.6, 44.2], [5.8, 44.3],
    ],
    peaks: [[6.86, 45.83], [8.5, 46.55], [10.8, 46.8], [12.7, 47.07], [14.0, 46.9]],
  },
  {
    id: 'relief-pyrenees',
    name: 'PYRENEES',
    kind: 'mountain',
    polygon: [
      [-1.8, 43.3], [3.2, 42.5], [2.8, 42.0], [-1.9, 42.7], [-1.8, 43.3],
    ],
    peaks: [[-0.5, 42.8], [0.65, 42.63], [1.9, 42.45]],
  },
  {
    id: 'relief-carpathians',
    name: 'CARPATHIANS',
    kind: 'mountain',
    polygon: [
      [18.2, 49.4], [22.5, 49.2], [25.8, 47.4], [26.4, 45.4],
      [22.4, 45.0], [24.8, 45.9], [23.8, 47.7], [20.5, 48.8], [18.2, 49.4],
    ],
    peaks: [[20.1, 49.15], [24.2, 47.9], [25.5, 45.6], [23.3, 45.3]],
  },
  {
    id: 'relief-apennines',
    name: 'APENNINES',
    kind: 'mountain',
    polygon: [
      [9.4, 44.5], [12.2, 43.8], [14.5, 41.8], [16.2, 39.2],
      [15.4, 39.0], [13.5, 41.5], [11.2, 43.5], [9.0, 44.2], [9.4, 44.5],
    ],
    peaks: [[11.0, 44.0], [13.55, 42.45], [15.4, 40.4]],
  },
  {
    id: 'relief-caucasus',
    name: 'CAUCASUS',
    kind: 'mountain',
    polygon: [
      [38.5, 44.5], [44.2, 43.4], [48.8, 41.2], [47.5, 40.3],
      [43.0, 42.2], [38.0, 43.7], [38.5, 44.5],
    ],
    peaks: [[40.5, 43.6], [42.44, 43.35], [44.5, 42.7], [46.8, 41.6]],
  },
  {
    id: 'relief-urals',
    name: 'URAL MOUNTAINS',
    kind: 'mountain',
    polygon: [
      [58.5, 65.0], [60.8, 61.0], [60.6, 56.5], [59.2, 52.5],
      [57.4, 52.8], [58.4, 57.5], [57.2, 63.5], [58.5, 65.0],
    ],
    peaks: [[59.5, 62.5], [59.8, 59.0], [59.2, 55.5], [58.4, 53.2]],
  },
  {
    id: 'relief-himalayas',
    name: 'HIMALAYAS ("THE HUMP")',
    kind: 'mountain',
    polygon: [
      [74.0, 36.2], [82.0, 31.6], [87.5, 29.8], [92.5, 29.3], [98.5, 28.0],
      [97.5, 25.4], [89.0, 26.8], [85.5, 27.2], [79.5, 29.6], [73.0, 33.8], [74.0, 36.2],
    ],
    peaks: [[76.5, 34.5], [81.0, 30.5], [86.9, 27.98], [92.5, 28.1], [96.8, 27.2]],
  },
  {
    id: 'relief-burma-hills',
    name: 'ARAKAN & CHIN HILLS',
    kind: 'mountain',
    polygon: [
      [93.0, 26.2], [94.8, 25.0], [94.6, 19.2], [93.4, 19.5], [92.6, 23.8], [93.0, 26.2],
    ],
    peaks: [[93.8, 24.6], [93.9, 21.8]],
  },
  {
    id: 'relief-pripyat',
    name: 'PRIPYAT MARSHES',
    kind: 'marsh',
    polygon: [
      [24.2, 52.4], [29.8, 52.5], [30.4, 51.3], [28.0, 50.9], [24.4, 51.3], [24.2, 52.4],
    ],
  },
  {
    id: 'relief-ardennes',
    name: 'ARDENNES FOREST',
    kind: 'forest',
    polygon: [
      [4.55, 50.45], [6.25, 50.55], [6.30, 49.70], [4.65, 49.65], [4.55, 50.45],
    ],
  },
  {
    id: 'relief-qattara',
    name: 'QATTARA DEPRESSION',
    kind: 'marsh',
    polygon: [
      [26.5, 30.25], [28.9, 30.20], [28.6, 29.15], [26.2, 29.25], [26.5, 30.25],
    ],
  },
  {
    id: 'relief-sahara',
    name: 'SAHARA DESERT',
    kind: 'desert',
    polygon: [
      [-8.0, 30.0], [9.0, 31.5], [25.0, 29.0], [31.5, 26.0],
      [29.0, 17.5], [10.0, 17.0], [-11.0, 19.0], [-8.0, 30.0],
    ],
  },
  {
    id: 'relief-owen-stanley',
    name: 'OWEN STANLEY RANGE',
    kind: 'mountain',
    polygon: [
      [146.5, -8.2], [147.8, -8.5], [149.2, -9.8], [148.6, -10.2],
      [147.2, -9.2], [146.2, -8.6], [146.5, -8.2],
    ],
    peaks: [[147.2, -8.7], [147.75, -9.0], [148.4, -9.5]],
  },
  {
    id: 'relief-dinaric-alps',
    name: 'DINARIC ALPS',
    kind: 'mountain',
    polygon: [
      [14.4, 45.6], [16.8, 44.8], [19.4, 43.7], [20.1, 42.3],
      [19.0, 42.0], [17.4, 43.3], [15.4, 44.3], [14.1, 45.2], [14.4, 45.6],
    ],
    peaks: [[15.8, 44.5], [17.8, 43.6], [19.1, 42.9]],
  },
  {
    id: 'relief-greater-khingan',
    name: 'GREATER KHINGAN',
    kind: 'mountain',
    polygon: [
      [120.5, 52.8], [123.5, 51.8], [122.4, 47.2], [119.5, 43.6],
      [117.6, 44.0], [119.8, 48.0], [119.6, 51.8], [120.5, 52.8],
    ],
    peaks: [[121.6, 51.0], [121.1, 48.2], [119.5, 45.5]],
  },
  {
    id: 'relief-malayan-jungle',
    name: 'MALAYAN JUNGLE',
    kind: 'forest',
    polygon: [
      [100.6, 6.2], [102.3, 5.8], [103.5, 2.3], [102.6, 1.9],
      [101.4, 3.6], [100.5, 5.1], [100.6, 6.2],
    ],
  },
];

/**
 * Minimum zoom threshold enforced for tactical landmarks co-located within 0.25°
 * of a Pacific island node so regional Pacific markers remain cleanly clickable
 * without overlap until the user zooms into tactical island scale.
 */
export const TACTICAL_ISLAND_CO_LOCATION_MIN_ZOOM = 5.0;

/**
 * Determines whether a tactical landmark should render at the current canvas scale `k`.
 * Unselected landmarks respect `minZoom` (preventing regional Pacific icon overlap),
 * while an actively selected landmark (e.g., jumped to from Search, Inspector Relations,
 * or a deep-link URL on <=1280px viewports) always renders its pin, halo, and pill.
 */
export function shouldRenderTacticalLandmark(
  k: number,
  minZoom: number,
  isSelected: boolean
): boolean {
  return isSelected || k >= minZoom;
}

// Multi-Scale Tactical Zoom-In Landmarks (auto-fade in smoothly when zooming past zoom >= 4.4!)
export const TACTICAL_LANDMARKS: TacticalLandmark[] = [
  // NORMANDY (June–August 1944)
  { id: 'tac-pegasus', name: 'Pegasus Bridge', subtitle: '6th Airborne glider coup de main (00:16 D-Day)', lon: -0.274, lat: 49.242, startDate: '1944-06-05', endDate: '1944-08-25', minZoom: 5.5, kind: 'bridge' },
  { id: 'tac-pointe-du-hoc', name: 'Pointe du Hoc', subtitle: 'U.S. Rangers scale 100ft cliffs on D-Day', lon: -0.989, lat: 49.396, startDate: '1944-06-05', endDate: '1944-08-15', minZoom: 5.5, kind: 'fortress' },
  { id: 'tac-st-mere', name: 'Ste-Mère-Église', subtitle: '82nd Airborne drop zone — first town freed by U.S. troops on D-Day (04:30 AM)', lon: -1.317, lat: 49.409, startDate: '1944-06-05', endDate: '1944-08-15', minZoom: 5.2, kind: 'dropzone' },
  { id: 'tac-carentan', name: 'Carentan', subtitle: '101st Airborne links Utah & Omaha beaches', lon: -1.248, lat: 49.305, startDate: '1944-06-06', endDate: '1944-08-15', minZoom: 5.8, kind: 'dropzone' },
  { id: 'tac-mulberry', name: 'Mulberry Harbors', subtitle: 'Towed artificial steel ports at Arromanches', lon: -0.622, lat: 49.348, startDate: '1944-06-09', endDate: '1944-10-15', minZoom: 5.4, kind: 'harbor' },

  // MARKET GARDEN (Sept 1944)
  { id: 'tac-arnhem-bridge', name: 'Arnhem Road Bridge', subtitle: '"A Bridge Too Far" — British 1st Airborne', lon: 5.912, lat: 51.975, startDate: '1944-09-17', endDate: '1944-10-05', minZoom: 4.8, kind: 'bridge' },
  { id: 'tac-nijmegen-bridge', name: 'Nijmegen Bridge', subtitle: '82nd Airborne Waal River boat assault', lon: 5.870, lat: 51.849, startDate: '1944-09-17', endDate: '1944-10-15', minZoom: 5.2, kind: 'bridge' },

  // BATTLE OF THE BULGE (Dec 1944 – Jan 1945)
  { id: 'tac-bastogne', name: 'Bastogne ("NUTS!")', subtitle: '101st Airborne holds key 7-road junction', lon: 5.718, lat: 50.001, startDate: '1944-12-16', endDate: '1945-01-25', minZoom: 4.6, kind: 'fortress' },
  { id: 'tac-celles', name: 'Celles (Panzer High Tide)', subtitle: '2nd Panzer Div halted 4 mi short of Meuse River!', lon: 5.008, lat: 50.228, startDate: '1944-12-22', endDate: '1945-01-15', minZoom: 5.0, kind: 'ridge' },
  { id: 'tac-st-vith', name: 'St. Vith Crossroads', subtitle: 'U.S. 7th Armored delays German timetable 6 days', lon: 6.126, lat: 50.281, startDate: '1944-12-16', endDate: '1945-01-25', minZoom: 5.2, kind: 'fortress' },

  // RHINE CROSSING (March 1945)
  { id: 'tac-remagen', name: 'Ludendorff Bridge (Remagen)', subtitle: 'Captured intact Mar 7, 1945; collapsed Mar 17 after carrying 25,000 troops across the Rhine!', lon: 7.243, lat: 50.579, startDate: '1945-03-07', endDate: '1945-03-25', minZoom: 4.6, kind: 'bridge' },

  // STALINGRAD (Aug 1942 – Feb 1943)
  { id: 'tac-mamayev', name: 'Mamayev Kurgan', subtitle: 'Key central height changing hands repeatedly', lon: 44.537, lat: 48.742, startDate: '1942-09-01', endDate: '1943-02-05', minZoom: 4.5, kind: 'ridge' },
  { id: 'tac-volga-ferries', name: 'Volga River Crossings', subtitle: 'Soviet lifeline ferrying 62nd Army under fire', lon: 44.58, lat: 48.71, startDate: '1942-09-01', endDate: '1943-02-05', minZoom: 4.8, kind: 'crossing' },
  { id: 'tac-pitomnik', name: 'Pitomnik Airfield', subtitle: 'Primary Luftwaffe airlift strip inside Stalingrad Kessel (lost Jan 16, 1943; Gumrak was final strip)', lon: 44.23, lat: 48.77, startDate: '1942-11-23', endDate: '1943-01-16', minZoom: 4.8, kind: 'dropzone' },

  // EL ALAMEIN (July – Nov 1942)
  { id: 'tac-qattara-bottleneck', name: 'Qattara Bottleneck (40 mi)', subtitle: 'Impassable salt quicksand blocks flanking south!', lon: 28.70, lat: 30.15, startDate: '1942-06-25', endDate: '1942-11-15', minZoom: 3.6, kind: 'ridge' },
  { id: 'tac-devils-gardens', name: '"Devil’s Gardens" Minefields', subtitle: '500,000 Axis mines breached by Montgomery Oct 23', lon: 28.88, lat: 30.78, startDate: '1942-07-05', endDate: '1942-11-08', minZoom: 4.4, kind: 'fortress' },

  // DUNKIRK, MEDITERRANEAN & EASTERN FRONT ICONIC SITES
  { id: 'tac-dunkirk-mole', name: 'Dunkirk East Mole', subtitle: 'Narrow wooden pier where ~240,000 troops boarded rescue ships', lon: 2.37, lat: 51.05, startDate: '1940-05-24', endDate: '1940-06-06', minZoom: 4.5, kind: 'harbor' },
  { id: 'tac-tobruk-perimeter', name: 'Tobruk Fortress Perimeter', subtitle: '30-mile defense ring held 241 days by the "Rats of Tobruk"', lon: 23.96, lat: 32.08, startDate: '1941-04-10', endDate: '1941-12-10', minZoom: 3.8, kind: 'fortress' },
  { id: 'tac-sevastopol', name: 'Sevastopol Fortress', subtitle: '250-day Black Sea siege pounded by 800mm Dora railway gun', lon: 33.52, lat: 44.61, startDate: '1941-10-30', endDate: '1942-07-08', minZoom: 4.0, kind: 'fortress' },
  { id: 'tac-prokhorovka', name: 'Prokhorovka Tank Field', subtitle: 'Close-quarters clash of Soviet T-34s & German armor at Kursk', lon: 36.73, lat: 51.04, startDate: '1943-07-05', endDate: '1943-08-23', minZoom: 4.4, kind: 'ridge' },
  { id: 'tac-monte-cassino', name: 'Monte Cassino Abbey', subtitle: '1,700ft Gustav Line bastion stormed by Polish II Corps (May 1944)', lon: 13.81, lat: 41.49, startDate: '1944-01-17', endDate: '1944-05-25', minZoom: 4.4, kind: 'fortress' },
  { id: 'tac-anzio', name: 'Anzio Beachhead', subtitle: 'Allied amphibious end-run behind German lines for 4 brutal months', lon: 12.63, lat: 41.45, startDate: '1944-01-22', endDate: '1944-05-30', minZoom: 4.6, kind: 'harbor' },
  { id: 'tac-auschwitz', name: 'Auschwitz-Birkenau (Liberation)', subtitle: 'Largest Nazi extermination camp complex; freed Jan 27, 1945', lon: 19.20, lat: 50.03, startDate: '1945-01-20', endDate: '1945-05-15', minZoom: 4.0, kind: 'memorial' },
  { id: 'tac-torgau-elbe', name: 'Torgau Elbe Bridge ("Elbe Day")', subtitle: 'U.S. 69th Inf & Soviet 58th Guards shake hands Apr 25, 1945', lon: 13.01, lat: 51.56, startDate: '1945-04-22', endDate: '1945-05-15', minZoom: 4.4, kind: 'bridge' },

  // BURMA-INDIA & PACIFIC ICONIC TACTICAL SITES
  { id: 'tac-kohima-court', name: 'Kohima Tennis Court', subtitle: 'Hand-to-hand mountain siege halting Japan’s invasion of India', lon: 94.10, lat: 25.67, startDate: '1944-04-04', endDate: '1944-06-25', minZoom: 3.5, kind: 'ridge' },
  { id: 'tac-corregidor', name: 'Corregidor ("The Rock")', subtitle: 'Malinta Tunnel island fortress guarding Manila Bay', lon: 120.58, lat: 14.39, startDate: '1941-12-20', endDate: '1942-05-10', minZoom: 5.2, kind: 'fortress' },
  { id: 'tac-henderson-field', name: 'Henderson Field (Guadalcanal)', subtitle: 'Cactus Air Force dirt strip anchoring the Australia lifeline', lon: 160.05, lat: -9.43, startDate: '1942-08-07', endDate: '1943-02-15', minZoom: 5.2, kind: 'dropzone' },
  { id: 'tac-tinian-north', name: 'Tinian North Field', subtitle: '4 B-29 runways — busiest airfield on Earth & Enola Gay launch', lon: 145.63, lat: 15.07, startDate: '1944-08-15', endDate: '1945-09-02', minZoom: 5.2, kind: 'dropzone' },
  { id: 'tac-battleship-row', name: 'Battleship Row / Ford Is.', subtitle: 'USS Arizona, Oklahoma & Pacific Fleet moorings', lon: 202.05, lat: 21.36, startDate: '1941-12-01', endDate: '1942-01-15', minZoom: 5.2, kind: 'harbor' },
  { id: 'tac-suribachi', name: 'Mt. Suribachi', subtitle: 'U.S. Marines capture volcano & raise iconic flag Feb 23, 1945', lon: 141.29, lat: 24.75, startDate: '1945-02-19', endDate: '1945-03-26', minZoom: 5.2, kind: 'ridge' },
  { id: 'tac-shuri-line', name: 'Shuri Defense Line', subtitle: 'Deep Okinawan tunnel fortress & Kamikaze defense', lon: 127.72, lat: 26.22, startDate: '1945-04-01', endDate: '1945-06-25', minZoom: 5.2, kind: 'fortress' },
];

export const PARSED_TACTICAL_LANDMARKS = TACTICAL_LANDMARKS.map((lm) => ({
  lm,
  startDay: parseDateToDay(lm.startDate),
  endDay: parseDateToDay(lm.endDate),
}));

/**
 * Returns smooth Northern Hemisphere winter intensity (0..1) and a theater-aware
 * atmospheric banner label for any timeline day and optional viewport center.
 * Peaks in January–early February (1.0), tapers smoothly in November and March!
 */
export function getNorthernWinterIntensity(
  day: number,
  viewCenterLon?: number,
  viewCenterLat?: number
): { intensity: number; label: string | null } {
  const dt = dayToDate(day);
  const m = dt.getUTCMonth(); // 0=Jan .. 11=Dec
  const d = dt.getUTCDate();
  const monthFloat = m + (d - 1) / 30.5; // 0..12

  // Distance in months from peak winter (Jan 18 -> monthFloat ~ 0.58)
  let dist = Math.abs(monthFloat - 0.58);
  if (dist > 6) dist = 12 - dist;

  if (dist > 2.25) return { intensity: 0, label: null };
  const t = 1 - dist / 2.25;
  const intensity = t * t * (3 - 2 * t); // Smoothstep winter curve

  let label: string | null = null;
  if (intensity > 0.45) {
    if (viewCenterLat !== undefined && Number.isFinite(viewCenterLat) && viewCenterLat < 15) {
      return { intensity, label: null };
    }
    const hasLon = viewCenterLon !== undefined && Number.isFinite(viewCenterLon);
    const normLon = hasLon ? ((((viewCenterLon + 180) % 360) + 360) % 360) - 180 : 0;
    const isEuroAtlantic = !hasLon || (normLon >= -45 && normLon <= 65);

    if (isEuroAtlantic) {
      const yr = dt.getUTCFullYear();
      if ((yr === 1939 && m === 11) || (yr === 1940 && m <= 2)) label = 'ARCTIC WINTER (-40°C — FINLAND)';
      else if ((yr === 1941 && m === 11) || (yr === 1942 && m <= 2)) label = 'RUSSIAN WINTER (-35°C — MOSCOW)';
      else if ((yr === 1942 && m === 11) || (yr === 1943 && m <= 1)) label = 'STEPPE BLIZZARD (-30°C — STALINGRAD)';
      else if ((yr === 1943 && m === 11) || (yr === 1944 && m <= 1)) label = 'WINTER OFFENSIVE (ITALY & DNIEPER)';
      else if ((yr === 1944 && m === 11) || (yr === 1945 && m === 0)) label = 'FREEZING FOG & SNOW (ARDENNES)';
      else if (yr === 1945 && m === 1) label = 'WINTER FRONT (ODER & RHINELAND)';
      else label = 'NORTHERN WINTER FRONT';
    } else if (normLon >= 100 && normLon <= 180 && (viewCenterLat === undefined || viewCenterLat >= 30)) {
      label = 'EAST ASIA / NORTH PACIFIC WINTER';
    } else {
      label = 'NORTHERN HEMISPHERE WINTER';
    }
  }
  return { intensity, label };
}
