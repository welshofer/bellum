import { PostWarZone } from '../types/ww2';
import { lerp, parseDateToDay } from '../utils/time';

export interface MorphKeyframe {
  date: string;
  ring: [number, number][]; // Fixed-length ring for clean vertex-to-vertex interpolation
}

export interface FrontlineTrack {
  id: string;
  label: string;
  controller: 'germany' | 'japan' | 'western_allies' | 'ussr' | 'vichy' | 'italy';
  startDate: string;
  endDate: string;
  /** When true, this advancing front cleanly erases opposing occupation shading underneath before applying its own */
  clearsOpposing?: boolean;
  /** When true, renders over BOTH ocean and land as a Pacific naval/island control perimeter */
  oceanPerimeter?: boolean;
  keyframes: MorphKeyframe[];
}

// Deterministic CW-normalized arc-length resampler for closed rings:
// Ensures every keyframe has consistent winding and uniform N vertices for zero-twist spline morphing!
export function resampleClosedRing(ring: [number, number][], targetCount = 52): [number, number][] {
  const n = ring.length;
  if (n < 3) return ring;

  // Strip duplicate closing point if present
  let pts =
    Math.hypot(ring[n - 1][0] - ring[0][0], ring[n - 1][1] - ring[0][1]) < 1e-6
      ? ring.slice(0, n - 1)
      : ring.slice();
  const m = pts.length;
  if (m < 3) return ring;

  // Normalize winding direction (consistent CW in lon/lat space: signedArea > 0)
  let signedArea = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % m];
    signedArea += (b[0] - a[0]) * (b[1] + a[1]);
  }
  if (signedArea < 0) {
    pts = pts.reverse();
  }

  const cum: number[] = new Array(m + 1);
  cum[0] = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const totalLen = cum[m];
  if (totalLen <= 1e-9) return pts;

  const out: [number, number][] = new Array(targetCount);
  let segIdx = 0;
  for (let k = 0; k < targetCount; k++) {
    const targetDist = (k / targetCount) * totalLen;
    while (segIdx < m - 1 && cum[segIdx + 1] < targetDist) segIdx++;
    const segStart = cum[segIdx];
    const segLen = Math.max(1e-9, cum[segIdx + 1] - segStart);
    const u = (targetDist - segStart) / segLen;
    const a = pts[segIdx];
    const b = pts[(segIdx + 1) % m];
    out[k] = [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  }
  return out;
}

// Minimum-energy cyclic rotation alignment between consecutive resampled rings (guarantees ZERO morph twist!)
export function alignRingToPrevious(
  prev: [number, number][],
  next: [number, number][]
): [number, number][] {
  const n = Math.min(prev.length, next.length);
  if (n < 3) return next;
  let bestOff = 0;
  let bestCost = Infinity;
  for (let off = 0; off < n; off++) {
    let cost = 0;
    for (let i = 0; i < n; i++) {
      const a = prev[i];
      const b = next[(i + off) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      cost += dx * dx + dy * dy;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestOff = off;
    }
  }
  if (bestOff === 0) return next;
  return [...next.slice(bestOff), ...next.slice(0, bestOff)];
}

// Helper to interpolate a resampled polygon track smoothly at any fractional day!
export function sampleTrackPolygon(track: FrontlineTrack, day: number): [number, number][] | null {
  const start = parseDateToDay(track.startDate);
  const end = parseDateToDay(track.endDate);
  if (day < start || day > end) return null;

  const kfs = track.keyframes;
  if (kfs.length === 0) return null;

  const firstDay = parseDateToDay(kfs[0].date);
  if (day <= firstDay) return kfs[0].ring;

  for (let i = 0; i < kfs.length - 1; i++) {
    const d0 = parseDateToDay(kfs[i].date);
    const d1 = parseDateToDay(kfs[i + 1].date);
    if (day >= d0 && day <= d1) {
      const t = d1 === d0 ? 1 : (day - d0) / (d1 - d0);
      const r0 = kfs[i].ring;
      const r1 = kfs[i + 1].ring;
      const len = Math.min(r0.length, r1.length);
      const out: [number, number][] = new Array(len);
      for (let j = 0; j < len; j++) {
        out[j] = [lerp(r0[j][0], r1[j][0], t), lerp(r0[j][1], r1[j][1], t)];
      }
      return out;
    }
  }
  return kfs[kfs.length - 1].ring;
}

export const FRONTLINE_TRACKS: FrontlineTrack[] = [
  // =========================================================================
  // 1. POLAND CAMPAIGN (Sept 1 - Oct 6, 1939, then stays partitioned until Barbarossa!)
  // =========================================================================
  {
    id: 'poland-germany-1939',
    label: 'German Invasion & Occupation of Western Poland',
    controller: 'germany',
    startDate: '1939-09-01',
    endDate: '1941-06-21',
    keyframes: [
      {
        date: '1939-09-01',
        ring: [
          [16.0, 54.6], [17.4, 53.5], [16.5, 52.4], [17.6, 51.2],
          [18.3, 50.1], [18.5, 49.4], [14.8, 49.5], [14.6, 54.3],
        ],
      },
      {
        date: '1939-09-10',
        ring: [
          [18.7, 54.6], [20.5, 53.4], [20.2, 52.3], [20.6, 51.2],
          [21.6, 50.0], [22.4, 49.3], [14.8, 49.5], [14.6, 54.3],
        ],
      },
      {
        date: '1939-09-20',
        ring: [
          [22.5, 54.4], [23.3, 53.2], [23.5, 52.1], [23.7, 51.0],
          [23.5, 49.8], [22.8, 49.2], [14.8, 49.5], [14.6, 54.3],
        ],
      },
      {
        date: '1939-10-06',
        ring: [
          [22.9, 54.3], [23.3, 53.1], [23.6, 52.1], [23.9, 50.9],
          [23.0, 49.5], [22.5, 49.1], [14.8, 49.5], [14.6, 54.3],
        ],
      },
      {
        date: '1941-06-21',
        ring: [
          [22.9, 54.3], [23.3, 53.1], [23.6, 52.1], [23.9, 50.9],
          [23.0, 49.5], [22.5, 49.1], [14.8, 49.5], [14.6, 54.3],
        ],
      },
    ],
  },
  {
    id: 'poland-soviet-1939',
    label: 'Soviet Advance into Eastern Poland (Molotov-Ribbentrop)',
    controller: 'ussr',
    startDate: '1939-09-17',
    endDate: '1941-06-21',
    keyframes: [
      {
        date: '1939-09-17',
        ring: [
          [27.6, 55.5], [27.0, 53.8], [26.8, 52.0], [26.2, 50.3],
          [26.0, 48.7], [28.2, 48.7], [28.5, 55.5],
        ],
      },
      {
        date: '1939-09-28',
        ring: [
          [23.1, 54.3], [23.3, 53.1], [23.6, 52.1], [23.9, 50.9],
          [23.0, 49.1], [28.2, 48.7], [28.5, 55.5],
        ],
      },
      {
        date: '1941-06-21',
        ring: [
          [23.1, 54.3], [23.3, 53.1], [23.6, 52.1], [23.9, 50.9],
          [23.0, 49.1], [28.2, 48.7], [28.5, 55.5],
        ],
      },
    ],
  },

  // =========================================================================
  // 2. NORWAY CAMPAIGN (Apr 9 - Jun 10, 1940) — Smooth northward German sweep!
  // =========================================================================
  {
    id: 'norway-weserubung-1940',
    label: 'Operation Weserübung (German Conquest of Norway)',
    controller: 'germany',
    startDate: '1940-04-09',
    endDate: '1940-06-11',
    keyframes: [
      {
        date: '1940-04-09',
        ring: [[4.5, 58.0], [11.8, 58.8], [11.8, 60.4], [4.5, 60.6]],
      },
      {
        date: '1940-05-05',
        ring: [[4.5, 58.0], [13.5, 59.5], [14.0, 64.5], [5.0, 64.2]],
      },
      {
        date: '1940-06-11',
        ring: [[4.5, 58.0], [14.5, 61.0], [31.5, 71.2], [10.0, 71.0]],
      },
    ],
  },

  // =========================================================================
  // 3. WESTERN EUROPE: BLITZKRIEG (May 10, 1940) -> OCCUPIED FRANCE -> CASE ANTON (Nov 1942) -> LIBERATION (1944-45)
  // One seamless continuous German Western Occupation polygon — ZERO sudden flashing!
  // =========================================================================
  {
    id: 'blitzkrieg-west-1940',
    label: 'German Western Occupation (Blitzkrieg -> Case Anton -> D-Day)',
    controller: 'germany',
    startDate: '1940-05-10',
    endDate: '1945-05-08',
    keyframes: [
      {
        date: '1940-05-10',
        ring: [
          [7.15, 53.3], [6.75, 52.3], [6.10, 51.4], [6.02, 50.8],
          [6.15, 50.1], [6.40, 49.45], [7.55, 49.0], [7.58, 47.6],
          [7.68, 48.3], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-05-14', // Netherlands falls, razor-sharp Ardennes Panzer wedge breaks across Meuse at Sedan & Dinant!
        ring: [
          [4.3, 53.4], [4.0, 52.0], [4.5, 51.3], [4.85, 50.65], [4.45, 50.15],
          [4.20, 49.75], [4.95, 49.55], [5.65, 49.40], [7.3, 49.0], [7.55, 47.6],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-05-20', // SICKLE CUT PANZER CORRIDOR reaches English Channel at Abbeville — Allies split in two!
        ring: [
          [4.2, 53.4], [3.85, 51.85], [3.55, 51.15], [3.10, 50.65], [1.45, 50.25],
          [1.65, 49.90], [2.95, 49.70], [4.35, 49.52], [6.2, 49.3], [7.55, 47.6],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-05-28', // Belgium surrenders, Allies compressed into Dunkirk perimeter
        ring: [
          [4.2, 53.4], [2.9, 51.4], [2.6, 51.0], [1.3, 50.5],
          [1.5, 49.9], [3.8, 49.5], [6.2, 49.3], [7.55, 47.6],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-06-05', // Dunkirk evacuated -> Fall Rot begins across Somme
        ring: [
          [4.2, 53.4], [2.0, 51.2], [1.5, 50.8], [1.2, 50.1],
          [1.6, 49.6], [3.8, 49.3], [6.2, 49.1], [7.55, 47.6],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-06-14', // Paris falls!
        ring: [
          [4.2, 53.4], [2.0, 51.2], [0.2, 49.8], [-0.4, 49.2],
          [1.5, 48.6], [3.4, 48.3], [5.8, 48.1], [7.50, 47.5],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1940-06-22', // Armistice — Occupied Northern & Atlantic France
        ring: [
          [4.2, 53.4], [-2.0, 50.2], [-5.2, 48.5], [-2.2, 43.2],
          [-0.2, 43.6], [1.1, 46.8], [3.9, 46.8], [6.2, 46.4],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1942-11-10', // Holds Northern/Atlantic Zone until Case Anton
        ring: [
          [4.2, 53.4], [-2.0, 50.2], [-5.2, 48.5], [-2.2, 43.2],
          [-0.2, 43.6], [1.1, 46.8], [3.9, 46.8], [6.2, 46.4],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1942-11-15', // CASE ANTON! Smoothly occupies Vichy Southern France down to the Mediterranean!
        ring: [
          [4.2, 53.4], [-2.0, 50.2], [-5.2, 48.5], [-2.2, 43.2],
          [0.0, 42.3], [3.4, 42.3], [5.8, 43.0], [7.6, 43.7],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
      {
        date: '1945-05-08', // Held underneath — cleanly pushed back pixel-by-pixel by Western Allies liberation track on top!
        ring: [
          [4.2, 53.4], [-2.0, 50.2], [-5.2, 48.5], [-2.2, 43.2],
          [0.0, 42.3], [3.4, 42.3], [5.8, 43.0], [7.6, 43.7],
          [7.58, 47.6], [7.55, 49.0], [6.10, 51.4], [7.15, 53.3],
        ],
      },
    ],
  },

  // VICHY FRANCE "ZONE LIBRE" (June 22, 1940 - Nov 14, 1942) — shrinks smoothly during Case Anton!
  {
    id: 'vichy-zone-libre',
    label: 'Vichy France (Unoccupied Zone Libre)',
    controller: 'vichy',
    startDate: '1940-06-22',
    endDate: '1942-11-14',
    keyframes: [
      {
        date: '1940-06-22',
        ring: [
          [-0.2, 43.3], [1.1, 46.8], [3.9, 46.8], [6.2, 46.4],
          [7.4, 45.8], [7.6, 43.7], [5.4, 43.1], [3.2, 42.3], [-0.2, 42.6],
        ],
      },
      {
        date: '1942-11-10',
        ring: [
          [-0.2, 43.3], [1.1, 46.8], [3.9, 46.8], [6.2, 46.4],
          [7.4, 45.8], [7.6, 43.7], [5.4, 43.1], [3.2, 42.3], [-0.2, 42.6],
        ],
      },
      {
        date: '1942-11-14',
        ring: [
          [4.0, 43.3], [4.5, 43.5], [5.2, 43.5], [5.8, 43.4],
          [6.2, 43.3], [6.0, 43.2], [5.4, 43.1], [4.6, 43.1], [4.0, 43.3],
        ],
      },
    ],
  },

  // =========================================================================
  // 4. BALKANS CAMPAIGN (Apr 6 - Jun 1, 1941) — Smooth sweep across Yugoslavia & Greece!
  // =========================================================================
  {
    id: 'balkans-marita-1941',
    label: 'Operation Marita (Axis Conquest of Yugoslavia & Greece)',
    controller: 'germany',
    startDate: '1941-04-06',
    endDate: '1941-06-05',
    keyframes: [
      {
        date: '1941-04-06',
        ring: [[15.0, 46.5], [22.8, 44.5], [23.5, 42.2], [21.8, 41.8], [15.5, 45.8]],
      },
      {
        date: '1941-04-17', // Yugoslavia surrenders, Panzers driving south of Thessaloniki
        ring: [[13.8, 46.5], [23.5, 44.5], [26.2, 41.0], [21.5, 39.2], [15.0, 43.5]],
      },
      {
        date: '1941-04-28', // Athens falls!
        ring: [[13.8, 46.5], [23.5, 44.5], [26.5, 40.8], [24.2, 36.5], [15.5, 42.5]],
      },
      {
        date: '1941-06-01', // Crete falls!
        ring: [[13.8, 46.5], [23.5, 44.5], [26.8, 40.8], [26.2, 34.8], [15.5, 42.5]],
      },
      {
        date: '1941-06-05', // Closing hold matching track endDate
        ring: [[13.8, 46.5], [23.5, 44.5], [26.8, 40.8], [26.2, 34.8], [15.5, 42.5]],
      },
    ],
  },

  // =========================================================================
  // 5. EASTERN FRONT — BARBAROSSA TO V-E DAY (June 22, 1941 - May 8, 1945)
  // Western anchor sits cleanly along Germany's 1938 eastern border (Pomerania/Silesia)
  // so ALL of occupied Poland + Eastern Front has seamless continuous German crimson shading!
  // =========================================================================
  {
    id: 'eastern-front-axis',
    label: 'Eastern Front — German Occupied Soviet & Polish Territory',
    controller: 'germany',
    startDate: '1941-06-22',
    endDate: '1945-05-08',
    keyframes: [
      {
        date: '1941-06-22', // Barbarossa Launch Line
        ring: [
          [21.2, 55.8], [23.5, 54.4], [23.6, 52.2], [24.0, 50.6],
          [25.5, 48.6], [28.2, 46.8], [29.0, 45.2], [23.0, 49.0],
          [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1941-07-16', // Baltics, Minsk, Smolensk approach
        ring: [
          [26.5, 59.4], [29.0, 57.5], [31.5, 55.0], [30.2, 52.0],
          [29.4, 50.0], [29.6, 47.5], [30.2, 46.2], [23.0, 49.0],
          [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1941-09-25', // Leningrad encircled, Smolensk held, giant Kiev Dnieper salient, Odessa siege!
        ring: [
          [29.6, 59.85], [30.8, 59.75], [31.5, 58.6], [32.3, 57.3], [33.6, 55.8],
          [34.2, 54.4], [33.5, 52.8], [34.4, 50.8], [35.4, 49.1], [35.2, 47.4],
          [34.2, 46.1], [33.7, 45.4], [30.8, 46.4], [28.8, 45.3], [24.2, 48.2],
          [21.0, 49.2], [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1941-12-05', // MAXIMUM 1941 EXTENT — Moscow pincer jaws (Klin/Khimki & Tula), Sevastopol holds!
        ring: [
          [30.2, 59.85], [31.5, 59.65], [33.2, 58.2], [35.6, 56.9], [37.25, 55.92],
          [36.65, 55.45], [37.85, 54.15], [38.2, 52.6], [37.4, 50.4], [38.6, 48.2],
          [39.7, 47.2], [36.4, 45.2], [34.2, 44.7], [33.7, 45.2], [29.0, 45.4],
          [24.0, 48.4], [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1942-03-01', // Moscow Counteroffensive leaves the iconic RZHEV SALIENT pointing at Moscow!
        ring: [
          [30.1, 59.85], [31.2, 59.4], [32.0, 57.8], [33.4, 56.8], [34.9, 56.25],
          [34.8, 55.1], [33.8, 54.2], [35.8, 53.2], [36.7, 51.2], [37.2, 49.5],
          [38.5, 47.5], [36.2, 45.2], [34.0, 44.6], [29.2, 45.4], [24.0, 48.4],
          [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1942-11-18', // MAXIMUM WWII AXIS EXTENT: Voronezh -> Don Bend -> Stalingrad Volga -> Caucasus (Mozdok/Nalchik)!
        ring: [
          [30.2, 59.85], [31.5, 59.3], [32.3, 57.5], [34.7, 56.2], [34.6, 54.8],
          [36.4, 53.0], [39.1, 51.65], [40.8, 50.1], [43.4, 49.4], [44.52, 48.72],
          [44.8, 46.5], [44.7, 43.7], [42.5, 43.4], [39.7, 44.0], [37.8, 44.7],
          [34.0, 44.4], [29.2, 45.4], [24.0, 48.4], [18.8, 49.4], [17.8, 50.8],
          [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1943-02-05', // Stalingrad surrendered, Caucasus evacuated into Kuban bridgehead!
        ring: [
          [30.4, 59.85], [31.6, 59.2], [32.2, 57.3], [34.2, 55.9], [34.6, 54.5],
          [36.2, 53.1], [37.2, 51.4], [38.2, 49.6], [39.4, 47.4], [38.4, 45.2],
          [37.4, 44.8], [34.0, 44.4], [29.2, 45.4], [24.0, 48.4], [18.8, 49.4],
          [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1943-07-05', // ICONIC BATTLE OF KURSK SALIENT (Orel north jaw -> Kursk bulge -> Belgorod/Kharkov south jaw)!
        ring: [
          [30.4, 59.85], [31.4, 59.0], [31.2, 57.1], [32.6, 55.2], [34.8, 53.8],
          [36.5, 52.95], [35.2, 52.35], [34.45, 51.65], [35.4, 50.85], [37.1, 50.45],
          [37.4, 49.2], [38.6, 47.8], [38.9, 47.1], [37.6, 45.1], [34.0, 44.4],
          [29.2, 45.4], [24.0, 48.4], [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1943-11-10', // Kiev Liberated — Red Army Dnieper bridgeheads & Crimea cut off at Perekop!
        ring: [
          [30.2, 59.8], [30.6, 57.6], [30.8, 55.2], [30.9, 53.0], [29.7, 51.3],
          [29.6, 50.3], [31.4, 49.3], [33.4, 48.2], [34.2, 46.8], [33.6, 46.1],
          [32.6, 46.5], [29.2, 45.4], [24.0, 48.4], [18.8, 49.4], [17.8, 50.8],
          [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1944-05-15', // Leningrad & Crimea liberated — exposed Belarusian Balcony before Bagration!
        ring: [
          [28.1, 59.4], [28.3, 57.8], [29.5, 55.8], [30.9, 54.5], [30.2, 52.9],
          [27.2, 51.8], [25.1, 50.5], [24.9, 48.9], [27.0, 47.4], [29.4, 46.2],
          [27.8, 45.5], [23.8, 48.4], [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1944-08-22', // Post-Bagration Vistula River line at Warsaw & collapse of Romania!
        ring: [
          [26.8, 59.3], [26.3, 57.2], [23.6, 55.5], [22.8, 54.0], [21.3, 52.3],
          [21.5, 50.9], [22.4, 49.8], [25.2, 48.2], [27.2, 46.8], [23.2, 48.8],
          [18.8, 49.4], [17.8, 50.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1945-01-12', // Vistula-Oder jump-off line
        ring: [
          [22.0, 57.4], [22.2, 55.5], [22.0, 54.3], [21.1, 52.2],
          [20.8, 50.3], [19.8, 48.4], [19.0, 47.5], [18.8, 49.4],
          [18.0, 50.5], [17.4, 51.8], [16.4, 52.8], [18.4, 54.6],
        ],
      },
      {
        date: '1945-02-05', // East Prussia, Pomerania & Bohemia holdout while Red Army reaches Oder
        ring: [
          [21.6, 56.8], [21.0, 55.0], [19.4, 54.3], [18.4, 52.8],
          [17.2, 50.8], [17.8, 49.2], [16.4, 48.8], [15.0, 50.2],
          [15.4, 51.6], [15.2, 52.8], [16.4, 53.8], [18.4, 54.8],
        ],
      },
      {
        date: '1945-04-14', // Shrinking Courland / Bohemia / Pomerania enclaves
        ring: [
          [21.6, 56.8], [21.0, 56.0], [19.2, 54.5], [17.8, 53.2],
          [16.2, 50.8], [16.6, 49.6], [15.4, 49.2], [14.4, 50.2],
          [14.6, 51.4], [14.8, 52.4], [16.0, 53.4], [18.6, 55.0],
        ],
      },
      {
        date: '1945-05-08', // Final V-E Day collapse (Courland & Bohemia pockets surrender)
        ring: [
          [16.4, 50.4], [16.2, 50.0], [15.6, 49.6], [14.8, 49.5],
          [14.2, 49.8], [14.0, 50.2], [14.4, 50.5], [15.2, 50.6],
          [15.6, 50.5], [15.9, 50.5], [16.2, 50.4], [16.4, 50.4],
        ],
      },
    ],
  },

  // =========================================================================
  // 6. RED ARMY FINAL OFFENSIVE INTO CENTRAL EUROPE & BERLIN (Aug 20, 1944 - May 8, 1945)
  // Clears German occupation cleanly as it advances westward to Berlin & the Elbe!
  // =========================================================================
  {
    id: 'red-army-final-1945',
    label: 'Red Army Advance to Berlin & the Elbe',
    controller: 'ussr',
    startDate: '1944-08-20',
    endDate: '1945-05-08',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1944-08-20',
        ring: [
          [26.0, 59.0], [23.8, 55.0], [21.4, 52.4], [22.2, 50.2],
          [25.5, 47.5], [28.0, 45.2], [30.5, 45.2], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1944-11-15',
        ring: [
          [24.0, 59.2], [22.5, 55.0], [21.1, 52.2], [20.6, 50.2],
          [19.4, 47.8], [19.2, 44.8], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1945-01-12', // Vistula River winter hold immediately before Vistula-Oder Offensive!
        ring: [
          [23.5, 59.2], [22.2, 55.0], [21.1, 52.2], [20.6, 50.2],
          [19.0, 47.5], [19.0, 44.8], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1945-02-05', // Vistula-Oder lightning sweep — Red Army on the Oder 40 miles from Berlin!
        ring: [
          [19.2, 54.6], [15.4, 53.4], [14.5, 52.5], [16.5, 51.0],
          [18.4, 48.2], [18.2, 46.2], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1945-04-14', // Vienna liberated, ready to storm Seelow Heights & Berlin!
        ring: [
          [15.0, 54.2], [14.4, 53.2], [14.3, 52.4], [14.7, 51.2],
          [15.8, 48.2], [16.5, 46.5], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1945-04-28', // Berlin encircled & Elbe linkup at Torgau!
        ring: [
          [13.4, 54.4], [12.5, 53.2], [12.7, 52.1], [13.2, 51.3],
          [15.1, 48.3], [15.8, 46.7], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
      {
        date: '1945-05-08', // V-E Day Line of Contact (Lübeck - Elbe - Prague - Linz - Graz)
        ring: [
          [11.4, 54.2], [11.2, 53.0], [11.5, 51.4], [13.4, 50.1],
          [14.5, 48.2], [15.2, 46.8], [28.5, 42.5], [31.5, 52.0], [31.0, 59.0],
        ],
      },
    ],
  },

  // =========================================================================
  // 7. WESTERN ALLIES — NORMANDY, PARIS, MARKET GARDEN, BATTLE OF THE BULGE & RHINE (June 6, 1944 - May 8, 1945)
  // Clears German crimson occupation cleanly underneath as Allies liberate Western Europe!
  // =========================================================================
  {
    id: 'western-allies-1944-45',
    label: 'Western Allied Liberation Front (Normandy to the Elbe)',
    controller: 'western_allies',
    startDate: '1944-06-06',
    endDate: '1945-05-08',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1944-06-06',
        ring: [
          [-1.30, 49.45], [-0.85, 49.42], [-0.20, 49.36], [-0.12, 49.25],
          [-0.45, 49.24], [-0.95, 49.28], [-1.35, 49.30], [-1.45, 49.38],
          [-1.38, 49.44], [-1.34, 49.45],
        ],
      },
      {
        date: '1944-06-27',
        ring: [
          [-1.85, 49.72], [-0.80, 49.45], [-0.15, 49.35], [-0.10, 49.15],
          [-0.60, 49.02], [-1.15, 49.05], [-1.65, 49.15], [-1.92, 49.50],
          [-1.92, 49.65], [-1.88, 49.70],
        ],
      },
      {
        date: '1944-07-26',
        ring: [
          [-1.85, 49.72], [-0.65, 49.45], [0.05, 49.32], [0.05, 49.05],
          [-0.45, 48.85], [-1.25, 48.78], [-1.68, 48.95], [-1.95, 49.40],
          [-1.95, 49.65], [-1.88, 49.70],
        ],
      },
      {
        date: '1944-08-19',
        ring: [
          [-1.85, 49.75], [0.25, 49.45], [1.45, 49.05], [1.85, 48.45],
          [1.90, 47.90], [-1.20, 47.30], [-4.40, 48.10], [-4.80, 48.65],
          [-2.80, 48.90], [-1.95, 49.65],
        ],
      },
      {
        date: '1944-08-26', // PARIS LIBERATED!
        ring: [
          [-1.85, 49.75], [0.80, 49.75], [2.45, 49.25], [3.35, 48.60],
          [3.10, 47.40], [-1.50, 46.20], [-4.60, 48.00], [-4.80, 48.65],
          [-2.80, 48.90], [-1.95, 49.65],
        ],
      },
      {
        date: '1944-09-12', // Lightning pursuit: Brussels, Antwerp, Luxembourg freed!
        ring: [
          [1.60, 51.10], [4.55, 51.35], [5.80, 50.85], [6.15, 50.00],
          [6.35, 48.60], [6.40, 47.40], [5.80, 43.20], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1944-09-22', // MARKET GARDEN CORRIDOR — narrow Allied finger punching straight north to Nijmegen & Arnhem!
        ring: [
          [1.60, 51.10], [3.60, 51.30], [4.55, 51.35], [5.40, 51.38], [5.72, 51.78],
          [5.90, 51.98], [6.08, 51.72], [5.85, 51.25], [6.10, 50.78], [6.22, 50.00],
          [6.70, 48.60], [6.95, 47.50], [6.80, 43.40], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1944-12-15', // Eve of Battle of the Bulge (Scheldt cleared, Alsace Colmar pocket visible!)
        ring: [
          [3.60, 51.65], [5.10, 51.75], [5.90, 51.85], [6.22, 50.80], [6.35, 50.15],
          [6.45, 49.65], [7.55, 48.95], [7.72, 48.55], [7.12, 48.18], [7.52, 47.65],
          [7.20, 43.70], [-1.80, 43.20], [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1944-12-25', // PEAK OF THE BATTLE OF THE BULGE — dramatic 60-mile Panzer wedge to Celles near Meuse + Colmar Pocket!
        ring: [
          [3.60, 51.65], [5.10, 51.75], [5.90, 51.85], [6.18, 50.70], [5.65, 50.45],
          [4.92, 50.22], [5.40, 50.00], [5.85, 49.82], [6.40, 49.60], [7.55, 48.95],
          [7.72, 48.55], [7.12, 48.18], [7.52, 47.65], [7.20, 43.70], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1945-01-25', // Bulge eliminated (Colmar Pocket still held briefly until Feb 9!)
        ring: [
          [3.60, 51.65], [5.10, 51.75], [5.90, 51.85], [6.25, 50.75], [6.40, 50.05],
          [6.60, 49.55], [7.55, 48.95], [7.72, 48.55], [7.22, 48.15], [7.55, 47.65],
          [7.20, 43.70], [-1.80, 43.20], [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1945-03-10', // REMAGEN BRIDGEHEAD salient east across the Rhine!
        ring: [
          [3.60, 51.65], [5.40, 51.80], [6.25, 51.85], [6.95, 50.95], [7.20, 50.70],
          [7.55, 50.56], [7.35, 50.35], [7.60, 50.00], [8.15, 49.10], [7.70, 47.60],
          [7.20, 43.70], [-1.80, 43.20], [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1945-04-01', // Operation Plunder & Varsity Rhine crossings — Ruhr encircled!
        ring: [
          [5.00, 52.00], [7.80, 52.10], [9.20, 51.20], [9.60, 50.10],
          [9.40, 49.10], [8.50, 47.70], [7.20, 43.70], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1945-04-22', // Racing across Germany to the Elbe, Bavaria & Leipzig!
        ring: [
          [6.50, 53.40], [10.40, 53.30], [11.90, 52.00], [12.30, 50.80],
          [11.40, 49.20], [10.50, 47.60], [7.20, 43.70], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
      {
        date: '1945-05-08', // V-E Day Western Allied Line
        ring: [
          [8.40, 55.60], [11.20, 54.00], [11.60, 52.20], [12.80, 50.30],
          [14.20, 48.20], [13.50, 46.80], [7.20, 43.70], [-1.80, 43.20],
          [-4.90, 48.40], [-1.60, 49.70],
        ],
      },
    ],
  },

  // OPERATION DRAGOON (Southern France Landing Aug 15 - Sept 12, 1944)
  {
    id: 'operation-dragoon-1944',
    label: 'Operation Dragoon (Southern France Liberation)',
    controller: 'western_allies',
    startDate: '1944-08-15',
    endDate: '1944-09-12',
    clearsOpposing: true,
    keyframes: [
      { date: '1944-08-15', ring: [[6.0, 43.1], [6.9, 43.4], [6.7, 43.6], [5.9, 43.4]] },
      { date: '1944-08-28', ring: [[4.4, 43.3], [6.9, 43.6], [6.1, 45.2], [4.5, 44.8]] },
      { date: '1944-09-12', ring: [[3.2, 43.2], [7.1, 43.7], [6.4, 47.4], [3.6, 47.4]] },
    ],
  },

  // =========================================================================
  // 8. ITALIAN CAMPAIGN (July 10, 1943 - May 2, 1945)
  // =========================================================================
  {
    id: 'italian-front-1943-45',
    label: 'Allied Italian Campaign (Sicily -> Cassino -> Rome -> Po Valley)',
    controller: 'western_allies',
    startDate: '1943-07-10',
    endDate: '1945-05-02',
    clearsOpposing: true,
    keyframes: [
      { date: '1943-07-10', ring: [[13.8, 37.1], [15.3, 37.1], [15.4, 36.6], [13.7, 36.7]] },
      { date: '1943-08-17', ring: [[12.3, 38.2], [15.7, 38.3], [15.7, 36.6], [12.3, 36.7]] },
      { date: '1943-09-18', ring: [[14.2, 40.7], [17.8, 41.2], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1943-11-15', ring: [[13.7, 41.3], [14.6, 42.2], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1944-02-15', ring: [[12.55, 41.52], [12.88, 41.48], [13.55, 41.28], [14.0, 41.62], [14.55, 42.25], [18.5, 36.6], [12.3, 36.7]] }, // Anzio Beachhead + Gustav/Cassino Line!
      { date: '1944-05-15', ring: [[12.55, 41.65], [13.10, 41.55], [13.65, 41.45], [14.5, 42.3], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1944-06-05', ring: [[12.1, 42.0], [14.0, 42.8], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1944-09-10', ring: [[10.1, 43.9], [12.6, 44.0], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1945-04-08', ring: [[10.1, 44.0], [12.5, 44.3], [18.5, 36.6], [12.3, 36.7]] },
      { date: '1945-05-02', ring: [[6.8, 46.2], [13.8, 46.6], [18.5, 36.6], [12.3, 36.7]] },
    ],
  },

  // =========================================================================
  // 9. CHINA & MANCHURIA: MUKDEN (1931) -> MARCO POLO (1937) -> WUHAN (1938) -> ICHI-GO (1944)
  // =========================================================================
  {
    id: 'china-japan-1931-45',
    label: 'Imperial Japanese Conquest in Manchuria & China (1931–1945)',
    controller: 'japan',
    startDate: '1931-09-18',
    endDate: '1945-09-02',
    keyframes: [
      {
        date: '1931-09-18', // Mukden Incident (Shenyang rail corridor!)
        ring: [
          [121.5, 40.5], [124.2, 40.0], [125.0, 42.2], [123.5, 42.5],
          [122.0, 41.8], [121.5, 41.2], [121.3, 40.8], [121.5, 40.5],
        ],
      },
      {
        date: '1932-02-20', // All of Manchuria conquered -> Puppet state Manchukuo!
        ring: [
          [119.0, 41.0], [124.5, 39.8], [131.5, 43.0], [134.5, 48.5],
          [123.0, 53.3], [116.5, 49.0], [117.5, 43.0], [119.0, 41.0],
        ],
      },
      {
        date: '1937-07-06', // Pre-Marco Polo Bridge (Manchukuo + Jehol + East Hebei)
        ring: [
          [116.5, 40.2], [124.5, 39.8], [131.5, 43.0], [134.5, 48.5],
          [123.0, 53.3], [116.5, 49.0], [115.0, 42.5], [116.5, 40.2],
        ],
      },
      {
        date: '1937-12-15', // Beijing, Tianjin, Shanghai & Nanjing fall!
        ring: [
          [113.5, 38.0], [118.8, 32.0], [122.2, 31.0], [134.5, 48.5],
          [123.0, 53.3], [116.5, 49.0], [112.0, 41.0], [113.5, 38.0],
        ],
      },
      {
        date: '1938-11-01', // Authentic coastal + North China + Yangtze Wuhan finger + Canton/Pearl River (Free China holds interior!)
        ring: [
          [116.5, 49.0], [123.0, 53.3], [134.5, 48.5], [131.0, 42.5], [124.2, 39.8],
          [122.0, 37.5], [122.2, 31.2], [121.0, 29.0], [118.2, 24.4], [114.2, 22.2],
          [113.0, 22.8], [114.2, 24.2], [117.5, 28.0], [114.2, 30.2], [113.2, 31.2],
          [115.6, 32.0], [113.5, 34.8], [111.4, 36.6], [110.8, 40.8], [115.5, 44.0],
        ],
      },
      {
        date: '1944-04-15', // Rail & Yangtze stalemate before Ichi-Go (Hainan & Hong Kong held; Changsha/Hunan still Free China!)
        ring: [
          [116.5, 49.0], [123.0, 53.3], [134.5, 48.5], [131.0, 42.5], [124.2, 39.8],
          [122.0, 37.5], [122.2, 31.2], [121.0, 28.5], [118.2, 24.4], [114.2, 22.1],
          [110.0, 19.2], [112.8, 23.0], [114.4, 24.6], [117.4, 28.2], [113.8, 29.8],
          [112.4, 30.8], [114.6, 32.2], [113.4, 34.8], [111.2, 36.8], [110.8, 40.8], [115.5, 44.0],
        ],
      },
      {
        date: '1944-11-25', // OPERATION ICHI-GO — Japanese rail corridor slices south through Changsha & Guilin to Indochina!
        ring: [
          [116.5, 49.0], [123.0, 53.3], [134.5, 48.5], [131.0, 42.5], [124.2, 39.8],
          [122.0, 37.5], [122.2, 31.2], [120.8, 27.5], [118.2, 24.4], [114.2, 22.1],
          [109.8, 19.0], [107.8, 22.5], [109.6, 25.4], [111.6, 28.2], [111.8, 30.8],
          [112.0, 34.4], [111.2, 36.8], [110.8, 40.8], [115.5, 44.0],
        ],
      },
      {
        date: '1945-09-02', // Held until V-J Day surrender!
        ring: [
          [116.5, 49.0], [123.0, 53.3], [134.5, 48.5], [131.0, 42.5], [124.2, 39.8],
          [122.0, 37.5], [122.2, 31.2], [120.8, 27.5], [118.2, 24.4], [114.2, 22.1],
          [109.8, 19.0], [107.8, 22.5], [109.6, 25.4], [111.6, 28.2], [111.8, 30.8],
          [112.0, 34.4], [111.2, 36.8], [110.8, 40.8], [115.5, 44.0],
        ],
      },
    ],
  },

  // SOVIET INVASION OF MANCHURIA ("OPERATION AUGUST STORM", Aug 9, 1945 - May 3, 1946 withdrawal!)
  {
    id: 'manchuria-soviet-1945',
    label: 'Operation August Storm (Soviet Invasion & Occupation of Manchuria)',
    controller: 'ussr',
    startDate: '1945-08-09',
    endDate: '1946-05-03',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1945-08-09',
        ring: [[117.0, 49.5], [124.0, 53.0], [134.0, 48.2], [131.5, 43.0], [128.0, 49.5], [118.5, 47.0]],
      },
      {
        date: '1945-08-22', // Red Army smashes Kwantung Army — captures Harbin, Mukden, Port Arthur & North Korea!
        ring: [[116.5, 49.0], [124.0, 53.2], [134.5, 48.5], [131.0, 38.2], [121.0, 38.8], [117.5, 42.5]],
      },
      {
        date: '1946-05-03', // Soviet Red Army completes formal withdrawal from Manchuria
        ring: [[116.5, 49.0], [124.0, 53.2], [134.5, 48.5], [131.0, 38.2], [121.0, 38.8], [117.5, 42.5]],
      },
    ],
  },

  // =========================================================================
  // 10. SOUTHEAST ASIA: MALAYA, SINGAPORE, BURMA & INDIAN FRONTIER (1941-1945)
  // =========================================================================
  {
    id: 'se-asia-burma-singapore-1941-45',
    label: 'Japanese Conquest of Malaya, Singapore & Burma -> Imphal',
    controller: 'japan',
    startDate: '1941-12-08',
    endDate: '1945-09-02',
    keyframes: [
      {
        date: '1941-12-08', // Kota Bharu & Thailand landings
        ring: [[99.5, 14.0], [105.0, 14.0], [103.5, 6.2], [100.0, 6.5], [99.2, 10.0]],
      },
      {
        date: '1942-02-15', // SINGAPORE FALLS! Burma invasion crossing Salween River!
        ring: [[97.5, 17.5], [106.0, 17.5], [104.5, 1.0], [100.5, 1.2], [97.0, 12.0]],
      },
      {
        date: '1942-05-20', // All of Burma overrun — Burma Road cut, halted at Indian border!
        ring: [[93.5, 24.5], [102.0, 24.5], [105.5, 1.0], [100.5, 1.2], [92.5, 20.0]],
      },
      {
        date: '1944-04-20', // IMPHAL & KOHIMA — Japanese thrust crosses into Northeast India!
        ring: [[93.6, 25.8], [102.0, 24.5], [105.5, 1.0], [100.5, 1.2], [92.5, 20.0]],
      },
      {
        date: '1944-08-01', // Driven back out of India into central Burma!
        ring: [[94.8, 23.5], [102.0, 24.0], [105.5, 1.0], [100.5, 1.2], [93.2, 19.5]],
      },
      {
        date: '1945-05-03', // Slim's 14th Army liberates Mandalay & Rangoon!
        ring: [[98.0, 18.0], [105.5, 18.0], [105.5, 1.0], [100.5, 1.2], [98.2, 10.0]],
      },
      {
        date: '1945-09-02',
        ring: [[98.0, 18.0], [105.5, 18.0], [105.5, 1.0], [100.5, 1.2], [98.2, 10.0]],
      },
    ],
  },

  // =========================================================================
  // 11. NORTH AFRICAN DESERT CAMPAIGN (Sept 1940 - May 13, 1943)
  // Clipped cleanly to exact Libya + Egypt + Tunisia 50m national borders!
  // =========================================================================
  {
    id: 'north-africa-italy-1940-41',
    label: 'Italian North African Offensive (Graziani into Egypt -> Operation Compass)',
    controller: 'italy',
    startDate: '1940-09-13',
    endDate: '1941-02-11',
    keyframes: [
      { date: '1940-09-13', ring: [[24.8, 32.0], [26.3, 31.6], [26.0, 29.8], [24.8, 28.8], [24.2, 29.6]] },
      { date: '1940-12-08', ring: [[24.8, 32.0], [26.3, 31.6], [26.0, 29.8], [24.8, 28.8], [24.2, 29.6]] }, // Holds Sidi Barrani before Operation Compass
      { date: '1941-02-06', ring: [[17.8, 31.2], [19.6, 30.8], [19.4, 28.6], [18.0, 27.6], [16.5, 29.2]] }, // Compass throws Italy back to El Agheila!
      { date: '1941-02-11', ring: [[17.8, 31.2], [19.6, 30.8], [19.4, 28.6], [18.0, 27.6], [16.5, 29.2]] },
    ],
  },
  {
    id: 'north-africa-axis-1940-43',
    label: 'North African Axis Advance (Rommel Afrika Korps -> El Alamein -> Tunisia)',
    controller: 'germany',
    startDate: '1941-02-12',
    endDate: '1943-05-13',
    keyframes: [
      { date: '1941-02-12', ring: [[17.8, 31.2], [19.6, 30.8], [19.4, 28.6], [18.0, 27.6], [16.5, 29.2]] }, // Afrika Korps arrives at Tripoli / El Agheila!
      { date: '1941-04-15', ring: [[17.8, 31.8], [25.2, 31.8], [25.0, 29.0], [22.0, 27.2], [17.8, 27.6]] }, // Rommel surges back to Egyptian border!
      { date: '1941-11-18', ring: [[17.8, 31.8], [25.2, 31.8], [25.0, 29.0], [22.0, 27.2], [17.8, 27.6]] }, // Eve of Operation Crusader (Tobruk besieged)
      { date: '1942-01-20', ring: [[17.8, 31.2], [19.6, 30.8], [19.4, 28.6], [18.0, 27.6], [16.5, 29.2]] }, // Operation Crusader pushes Rommel back to El Agheila!
      { date: '1942-05-25', ring: [[17.8, 32.0], [23.3, 32.1], [23.1, 29.4], [20.5, 27.4], [17.8, 27.6]] }, // Gazala Line (Eve of Battle of Gazala)
      { date: '1942-07-02', ring: [[17.8, 31.8], [29.0, 31.0], [28.7, 29.2], [24.5, 27.0], [17.8, 27.4]] }, // PEAK! Tobruk falls — Rommel reaches EL ALAMEIN!
      { date: '1942-10-23', ring: [[17.8, 31.8], [29.0, 31.0], [28.7, 29.2], [24.5, 27.0], [17.8, 27.4]] }, // Eve of Second El Alamein
      { date: '1942-11-20', ring: [[10.5, 33.4], [20.1, 32.1], [19.8, 28.6], [15.5, 27.2], [10.5, 28.0]] }, // Retreating past Benghazi after El Alamein!
      { date: '1943-01-25', ring: [[8.5, 37.3], [11.5, 37.0], [11.4, 33.2], [9.8, 32.0], [8.4, 33.4]] },   // Tripoli falls — compressed into Tunisia bridgehead!
      { date: '1943-05-13', ring: [[9.7, 37.3], [11.1, 37.0], [10.9, 36.1], [10.1, 36.0], [9.6, 36.4]] },  // 250,000 Axis surrender in Tunisia!
    ],
  },
  {
    id: 'north-africa-allies-1940-43',
    label: 'British Eighth Army & Operation Torch (Libya -> Tunisia)',
    controller: 'western_allies',
    startDate: '1940-12-09',
    endDate: '1943-05-13',
    clearsOpposing: true,
    keyframes: [
      { date: '1940-12-09', ring: [[25.5, 31.8], [28.2, 31.4], [28.2, 28.8], [26.8, 28.2], [25.3, 28.8]] },
      { date: '1941-02-06', ring: [[19.3, 31.6], [26.2, 31.8], [26.2, 28.6], [22.8, 27.2], [19.2, 28.0]] }, // Operation Compass sweeps Cyrenaica!
      { date: '1941-04-15', ring: [[25.2, 31.8], [27.5, 31.4], [27.5, 28.8], [26.2, 28.2], [25.0, 28.8]] }, // Pushed back by Rommel
      { date: '1941-11-18', ring: [[25.2, 31.8], [27.5, 31.4], [27.5, 28.8], [26.2, 28.2], [25.0, 28.8]] }, // Operation Crusader launches!
      { date: '1942-01-20', ring: [[19.4, 31.6], [26.5, 31.8], [26.5, 28.6], [22.8, 27.2], [19.2, 28.0]] }, // Crusader relieves Tobruk & retakes Cyrenaica!
      { date: '1942-05-25', ring: [[23.4, 32.1], [27.8, 31.5], [27.8, 28.8], [25.5, 27.8], [23.2, 29.0]] }, // Gazala defense line
      { date: '1942-07-02', ring: [[29.0, 31.2], [30.6, 31.4], [30.5, 28.8], [29.7, 28.4], [28.8, 28.8]] }, // Holding El Alamein line!
      { date: '1942-10-23', ring: [[29.0, 31.2], [30.6, 31.4], [30.5, 28.8], [29.7, 28.4], [28.8, 28.8]] },
      { date: '1942-11-20', ring: [[20.0, 33.0], [29.6, 31.5], [29.5, 28.6], [24.8, 27.0], [19.9, 27.6]] }, // Montgomery breaks through El Alamein!
      { date: '1943-01-25', ring: [[11.4, 33.4], [26.0, 32.6], [26.0, 26.5], [18.5, 26.0], [11.4, 27.0]] }, // Tripoli captured!
      { date: '1943-05-13', ring: [[7.5, 37.5], [26.0, 32.6], [26.0, 26.5], [16.5, 25.5], [7.5, 31.8]] },  // Total Allied Victory in North Africa!
    ],
  },

  // =========================================================================
  // 12. IMPERIAL JAPANESE PACIFIC DEFENSIVE PERIMETER (Dec 1941 -> Aug 1945)
  // Unwrapped >180° longitudes keep the ENTIRE Pacific Ocean perimeter unbroken across the Date Line!
  // Western edge follows East China Sea / South China Sea / Java Sea cleanly offshore!
  // =========================================================================
  {
    id: 'pacific-japan-perimeter-1941-45',
    label: 'Japanese Pacific Defensive Perimeter (Expansion -> Island Hopping Shrinkage)',
    controller: 'japan',
    startDate: '1941-12-07',
    endDate: '1945-09-02',
    oceanPerimeter: true,
    keyframes: [
      {
        date: '1941-12-07', // Pre-war Japanese Mandated Islands + Home Islands
        ring: [
          [131.5, 44.5], [156.0, 46.5], [170.5, 13.0], [161.0, 2.0],
          [134.0, 4.5], [123.0, 21.0], [123.5, 27.5], [126.0, 34.0], [129.0, 39.5],
        ],
      },
      {
        date: '1942-07-15', // MAXIMUM PACIFIC EMPIRE: Aleutians -> Wake -> Tarawa -> Guadalcanal -> Java Sea!
        ring: [
          [133.5, 45.5], [182.0, 52.0], [176.5, 18.0], [175.0, 0.0],
          [161.0, -10.5], [105.5, -9.8], [107.5, 8.5], [118.5, 21.5], [128.5, 34.5],
        ],
      },
      {
        date: '1943-03-01', // Guadalcanal & Papua lost!
        ring: [
          [133.5, 45.5], [180.0, 51.0], [175.0, 18.0], [174.0, 1.0],
          [154.0, -6.5], [106.0, -9.5], [108.0, 9.0], [118.5, 21.5], [128.5, 34.5],
        ],
      },
      {
        date: '1944-02-25', // Gilberts (Tarawa) & Marshalls (Kwajalein) & Aleutians taken!
        ring: [
          [133.5, 45.5], [160.0, 44.0], [162.0, 16.0], [154.0, 5.0],
          [143.0, -3.5], [106.5, -9.5], [108.5, 9.5], [118.8, 21.8], [128.5, 34.5],
        ],
      },
      {
        date: '1944-08-15', // MARIANAS (Saipan/Guam/Tinian) captured — B-29s now reach Tokyo!
        ring: [
          [133.5, 45.5], [152.0, 42.0], [142.0, 24.0], [134.0, 8.0],
          [130.0, -5.0], [107.0, -9.0], [109.0, 9.5], [119.0, 22.0], [128.5, 34.5],
        ],
      },
      {
        date: '1945-03-26', // Philippines & IWO JIMA captured! Perimeter shrinking fast!
        ring: [
          [132.5, 45.5], [147.0, 42.0], [139.0, 29.0], [128.5, 25.0],
          [122.0, 21.0], [111.5, 11.0], [114.5, 18.0], [121.0, 25.0], [128.5, 34.5],
        ],
      },
      {
        date: '1945-07-01', // OKINAWA captured! Japan isolated to Home Islands!
        ring: [
          [131.5, 45.5], [146.5, 43.0], [142.0, 32.0], [131.5, 30.0],
          [128.0, 32.5], [127.8, 35.0], [129.0, 37.5], [130.0, 40.5], [131.0, 43.0],
        ],
      },
      {
        date: '1945-09-02', // V-J Day unconditional surrender!
        ring: [
          [135.0, 38.0], [141.0, 38.0], [141.0, 34.0], [135.0, 34.0],
          [135.0, 35.0], [135.0, 35.5], [135.0, 36.0], [135.0, 36.5], [135.0, 37.5],
        ],
      },
    ],
  },

  // =========================================================================
  // 13. WINTER WAR (Nov 30, 1939 - Mar 13, 1940) & CONTINUATION WAR (1941 - 1944)
  // =========================================================================
  {
    id: 'winter-war-ussr-1939-40',
    label: 'Soviet Winter War Advance in Karelia (Nov 1939 – Mar 1940)',
    controller: 'ussr',
    startDate: '1939-11-30',
    endDate: '1941-06-24',
    keyframes: [
      {
        date: '1939-11-30',
        ring: [[29.8, 60.2], [31.2, 61.2], [32.0, 62.5], [32.5, 61.0], [31.5, 60.0]],
      },
      {
        date: '1940-02-15', // Breaching Mannerheim Line
        ring: [[28.8, 60.6], [30.2, 61.6], [31.4, 62.4], [32.5, 61.0], [30.8, 60.0]],
      },
      {
        date: '1940-03-13', // Moscow Peace Treaty — Karelia & Viipuri ceded to USSR
        ring: [[27.9, 60.6], [29.4, 61.8], [30.8, 62.5], [32.8, 61.0], [30.5, 60.0]],
      },
      {
        date: '1941-06-24',
        ring: [[27.9, 60.6], [29.4, 61.8], [30.8, 62.5], [32.8, 61.0], [30.5, 60.0]],
      },
    ],
  },
  {
    id: 'continuation-war-finland-1941-44',
    label: 'Finnish Continuation War Advance into East Karelia (1941–1944)',
    controller: 'germany',
    startDate: '1941-06-25',
    endDate: '1944-09-19',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1941-06-25',
        ring: [[28.2, 60.8], [30.2, 62.0], [30.6, 62.2], [29.0, 61.0]],
      },
      {
        date: '1941-12-06', // Peak Finnish advance: Viipuri, Petrozavodsk & Svir River
        ring: [[29.4, 60.3], [33.5, 60.9], [35.0, 62.9], [31.0, 63.8], [28.0, 61.0]],
      },
      {
        date: '1944-06-08',
        ring: [[29.4, 60.3], [33.5, 60.9], [35.0, 62.9], [31.0, 63.8], [28.0, 61.0]],
      },
      {
        date: '1944-09-19', // Vyborg-Petrozavodsk offensive forces Moscow Armistice
        ring: [[28.0, 60.7], [28.4, 61.0], [28.5, 61.3], [28.1, 61.1]],
      },
    ],
  },

  // =========================================================================
  // 14. EAST AFRICAN CAMPAIGN: ITALIAN ETHIOPIA (1935-41) -> COMMONWEALTH LIBERATION (1941)
  // =========================================================================
  {
    id: 'east-africa-italy-1935-41',
    label: 'Italian Invasion & Occupation of Ethiopia (1935–1941)',
    controller: 'italy',
    startDate: '1935-10-03',
    endDate: '1941-11-27',
    keyframes: [
      {
        date: '1935-10-03', // Invasion from Eritrea & Italian Somaliland
        ring: [[37.5, 14.8], [41.5, 14.2], [41.0, 12.8], [37.5, 13.0]],
      },
      {
        date: '1936-05-05', // Addis Ababa falls — Italian East Africa proclaimed
        ring: [[33.0, 15.0], [48.5, 12.0], [45.0, 3.0], [34.0, 4.5]],
      },
      {
        date: '1941-01-19',
        ring: [[33.0, 15.0], [48.5, 12.0], [45.0, 3.0], [34.0, 4.5]],
      },
      {
        date: '1941-05-05', // Haile Selassie returns to Addis Ababa!
        ring: [[36.5, 13.2], [38.8, 13.0], [38.5, 11.4], [36.5, 11.6]],
      },
      {
        date: '1941-11-27', // Last Italian bastion at Gondar surrenders
        ring: [[37.2, 12.8], [37.7, 12.8], [37.7, 12.4], [37.2, 12.4]],
      },
    ],
  },
  {
    id: 'east-africa-allies-1941',
    label: 'Commonwealth & Ethiopian Liberation of East Africa (1941)',
    controller: 'western_allies',
    startDate: '1941-01-19',
    endDate: '1941-11-27',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1941-01-19', // British, Indian, South African & Free French pincers from Sudan & Kenya
        ring: [[34.0, 13.5], [36.5, 13.5], [36.5, 4.0], [34.0, 4.0]],
      },
      {
        date: '1941-04-06', // Addis Ababa liberated!
        ring: [[33.0, 15.0], [46.0, 10.5], [45.5, 2.5], [33.5, 3.5]],
      },
      {
        date: '1941-11-27', // All of Italian East Africa liberated!
        ring: [[32.8, 15.5], [49.0, 12.0], [45.5, 2.0], [33.0, 3.5]],
      },
    ],
  },

  // =========================================================================
  // 15. YUGOSLAV PARTISAN LIBERATED TERRITORY (Tito — 1942–1945)
  // =========================================================================
  {
    id: 'yugoslav-partisans-1942-45',
    label: 'Tito’s Yugoslav Partisan Liberated Territory (1942–1945)',
    controller: 'western_allies',
    startDate: '1942-11-01',
    endDate: '1945-05-08',
    clearsOpposing: true,
    keyframes: [
      {
        date: '1942-11-01', // Bihac Republic in western Bosnia
        ring: [[15.8, 44.9], [17.4, 44.8], [17.6, 43.9], [16.0, 43.9]],
      },
      {
        date: '1943-10-15', // Expands across Bosnia, Dalmatia & Montenegro after Italy’s surrender!
        ring: [[15.2, 45.2], [19.4, 44.6], [19.8, 42.5], [16.2, 43.2]],
      },
      {
        date: '1944-10-20', // Belgrade liberated with Red Army!
        ring: [[15.5, 45.2], [22.2, 44.8], [22.5, 41.4], [17.5, 42.2]],
      },
      {
        date: '1945-05-08', // All of Yugoslavia & Trieste liberated!
        ring: [[13.5, 46.5], [22.8, 45.8], [22.8, 41.0], [15.0, 42.2]],
      },
    ],
  },
];

// Active encirclement pockets rendered as dramatic pulsing containment rings!
export interface EncirclementPocket {
  id: string;
  label: string;
  trappedFaction: 'allies' | 'germany' | 'ussr';
  startDate: string;
  endDate: string;
  lon: number;
  lat: number;
  radiusDeg: number;
  note: string;
}

export const ENCIRCLEMENT_POCKETS: EncirclementPocket[] = [
  { id: 'dunkirk-pocket', label: 'Dunkirk Pocket', trappedFaction: 'allies', startDate: '1940-05-24', endDate: '1940-06-04', lon: 2.38, lat: 51.03, radiusDeg: 0.55, note: '338,226 British, French & Belgian troops rescued by sea (Operation Dynamo)!' },
  { id: 'kiev-pocket', label: 'Kiev Encirclement', trappedFaction: 'ussr', startDate: '1941-09-14', endDate: '1941-09-26', lon: 31.8, lat: 50.2, radiusDeg: 1.35, note: 'Largest encirclement in military history — over 600,000 Soviet troops trapped.' },
  { id: 'leningrad-siege', label: 'Siege of Leningrad', trappedFaction: 'ussr', startDate: '1941-09-08', endDate: '1944-01-27', lon: 30.31, lat: 59.93, radiusDeg: 0.72, note: '872-day siege; over 1 million civilians perished while refusing to surrender.' },
  { id: 'stalingrad-kessel', label: 'Stalingrad Kessel (6th Army Trapped)', trappedFaction: 'germany', startDate: '1942-11-23', endDate: '1943-02-02', lon: 44.35, lat: 48.72, radiusDeg: 0.85, note: 'Operation Uranus traps 250,000+ Axis soldiers; Field Marshal Paulus surrenders Feb 2, 1943.' },
  { id: 'warsaw-uprising-1944', label: 'Warsaw Uprising (Polish Home Army)', trappedFaction: 'allies', startDate: '1944-08-01', endDate: '1944-10-02', lon: 21.01, lat: 52.23, radiusDeg: 0.42, note: '63-day heroic Polish Home Army (AK) uprising against Nazi occupiers while Red Army halted across the Vistula.' },
  { id: 'falaise-pocket', label: 'Falaise Pocket', trappedFaction: 'germany', startDate: '1944-08-14', endDate: '1944-08-22', lon: -0.15, lat: 48.85, radiusDeg: 0.55, note: 'Allied pincers crush German Army Group B in Normandy, ending the Battle of Normandy.' },
  { id: 'courland-pocket', label: 'Courland Pocket', trappedFaction: 'germany', startDate: '1944-10-10', endDate: '1945-05-08', lon: 21.8, lat: 56.8, radiusDeg: 0.85, note: '200,000 German troops cut off in western Latvia until V-E Day.' },
  { id: 'bastogne-siege', label: 'Bastogne Besieged (101st Airborne)', trappedFaction: 'allies', startDate: '1944-12-20', endDate: '1944-12-26', lon: 5.72, lat: 50.00, radiusDeg: 0.36, note: 'Surrounded in freezing fog, Gen. McAuliffe replies "NUTS!" until Patton’s 4th Armored breaks through Dec 26.' },
  { id: 'ruhr-pocket', label: 'Ruhr Pocket', trappedFaction: 'germany', startDate: '1945-04-01', endDate: '1945-04-21', lon: 7.45, lat: 51.45, radiusDeg: 0.72, note: 'Over 317,000 German troops of Army Group B encircled and captured in Germany’s industrial heartland.' },
  { id: 'berlin-encirclement', label: 'Battle of Berlin', trappedFaction: 'germany', startDate: '1945-04-25', endDate: '1945-05-02', lon: 13.40, lat: 52.52, radiusDeg: 0.52, note: 'Red Army encircles Berlin; Hitler commits suicide April 30; city surrenders May 2.' },
  { id: 'tobruk-siege', label: 'Siege of Tobruk ("Rats of Tobruk")', trappedFaction: 'allies', startDate: '1941-04-10', endDate: '1941-12-07', lon: 23.96, lat: 32.08, radiusDeg: 0.42, note: 'Australian, British, Polish & Indian garrison holds the Libyan port 241 days against Rommel’s Afrika Korps.' },
  { id: 'bataan-siege', label: 'Siege of Bataan & Corregidor', trappedFaction: 'allies', startDate: '1942-01-07', endDate: '1942-05-06', lon: 120.49, lat: 14.55, radiusDeg: 0.40, note: 'Cut off without naval relief, Filipino and U.S. defenders hold Bataan (until Apr 9) and Corregidor (until May 6), delaying Japan’s timetable for 4 months.' },
  { id: 'imphal-siege', label: 'Siege of Imphal & Kohima', trappedFaction: 'allies', startDate: '1944-03-29', endDate: '1944-06-22', lon: 93.94, lat: 24.82, radiusDeg: 0.48, note: 'Resupplied entirely by RAF/USAAF C-47 airlift, British-Indian 14th Army breaks Japan’s invasion of India.' },
];

export const SUDETENLAND_POLYGON: [number, number][] = [
  [12.10, 50.25], [13.00, 50.45], [14.35, 50.90], [15.50, 50.75],
  [16.50, 50.35], [17.75, 50.28], [18.10, 49.95], [17.30, 49.65],
  [16.20, 49.95], [15.20, 50.55], [14.00, 50.52], [12.90, 50.15],
  [12.50, 49.70], [13.50, 49.00], [14.60, 48.75], [16.50, 48.78],
  [16.60, 48.95], [14.40, 48.92], [13.20, 49.30], [12.10, 50.25],
];

// Japanese South Sakhalin (Karafuto, south of 50°N) & Kuril Islands (1905 – Aug 1945)
export const KARAFUTO_KURILS_POLYGON: [number, number][] = [
  [141.2, 50.0], [144.8, 50.0], [156.8, 51.2], [157.5, 49.5],
  [146.5, 43.3], [141.5, 45.8], [141.2, 50.0],
];

// Northern Transylvania ceded by Romania to Hungary (Second Vienna Award, Aug 30, 1940 – Oct 1944)
export const NORTHERN_TRANSYLVANIA_POLYGON: [number, number][] = [
  [22.1, 47.9], [24.8, 47.9], [26.2, 46.5], [25.6, 45.8],
  [24.2, 46.4], [22.9, 46.8], [21.8, 47.1], [22.1, 47.9],
];

// Post-War Allied Occupation Zones (May 9, 1945 - Dec 31, 1946)
// Clipped strictly to exact 50m Germany (276) and Austria (040) borders during render!
export const POSTWAR_ZONES: PostWarZone[] = [
  {
    id: 'zone-british-germany',
    name: 'British Occupation Zone (Germany)',
    country: 'germany',
    power: 'uk',
    labelCoords: [8.4, 52.8],
    coordinates: [
      [5.5, 52.0], [5.5, 50.7], [7.2, 50.7], [8.4, 50.95], [9.8, 51.45],
      [10.75, 51.9], [10.85, 53.4], [10.85, 54.4], [9.5, 55.2], [7.5, 55.2],
      [6.2, 53.8], [5.5, 52.0],
    ],
    description: 'Administered by the United Kingdom; encompassed northwestern Germany including Hamburg, Hanover, Schleswig-Holstein, and the vital industrial Ruhr Valley.',
  },
  {
    id: 'zone-us-germany',
    name: 'U.S. Occupation Zone (Germany)',
    country: 'germany',
    power: 'usa',
    labelCoords: [10.8, 49.6],
    coordinates: [
      [8.0, 50.9], [9.8, 51.45], [10.1, 50.5], [11.4, 50.3], [12.8, 50.2],
      [14.5, 48.5], [13.5, 47.0], [9.6, 47.0], [9.7, 48.4],
      [8.4, 49.1], [8.1, 49.9], [7.8, 50.3], [8.0, 50.9],
    ],
    description: 'Administered by the United States; covered Bavaria, Hesse, northern Württemberg-Baden, plus the northern port enclave of Bremen. Site of the Nuremberg Trials.',
  },
  {
    id: 'zone-french-germany',
    name: 'French Occupation Zone (Germany)',
    country: 'germany',
    power: 'france',
    labelCoords: [7.6, 48.9],
    coordinates: [
      [5.5, 50.7], [7.2, 50.7], [8.0, 50.9], [7.8, 50.3], [8.4, 49.1],
      [9.7, 48.4], [9.6, 47.0], [7.0, 47.2], [7.2, 48.6], [6.0, 49.2],
      [5.5, 50.7],
    ],
    description: 'Carved from the initial American and British zones at Churchill’s urging so France shared in governing defeated Germany; covered the Saarland, Rhineland-Palatinate, and Baden.',
  },
  {
    id: 'zone-soviet-germany',
    name: 'Soviet Occupation Zone (East Germany)',
    country: 'germany',
    power: 'ussr',
    labelCoords: [12.5, 52.0],
    coordinates: [
      [10.85, 54.8], [10.85, 53.4], [10.75, 51.9], [9.8, 51.45], [10.1, 50.5],
      [12.3, 50.0], [15.4, 50.7], [15.2, 52.5], [14.8, 54.6],
      [10.85, 54.8],
    ],
    description: 'Administered by the USSR (Brandenburg, Saxony, Thuringia, Mecklenburg). Surrounded the 4-sector enclave of Berlin and became Communist East Germany (GDR) in 1949.',
  },
  {
    id: 'zone-soviet-austria',
    name: 'Soviet Zone (Eastern Austria)',
    country: 'austria',
    power: 'ussr',
    labelCoords: [16.1, 48.2],
    coordinates: [
      [14.3, 49.2], [17.4, 49.2], [17.4, 46.8], [16.0, 46.8], [15.3, 47.55], [14.3, 48.1], [14.3, 49.2],
    ],
    description: 'Eastern Austria surrounding 4-sector Vienna, administered by Soviet forces until the 1955 Austrian State Treaty.',
  },
  {
    id: 'zone-us-austria',
    name: 'U.S. Zone (Austria)',
    country: 'austria',
    power: 'usa',
    labelCoords: [13.5, 47.8],
    coordinates: [
      [12.4, 47.1], [14.3, 47.3], [14.3, 49.1], [12.5, 49.0], [12.4, 47.1],
    ],
    description: 'Upper Austria and Salzburg administered by the United States.',
  },
  {
    id: 'zone-british-austria',
    name: 'British Zone (Southern Austria)',
    country: 'austria',
    power: 'uk',
    labelCoords: [14.6, 46.9],
    coordinates: [
      [12.4, 47.1], [14.3, 47.3], [15.3, 47.55], [16.2, 46.8], [15.2, 46.2], [12.1, 46.3], [12.4, 47.1],
    ],
    description: 'Styria, Carinthia, and East Tyrol administered by British forces.',
  },
  {
    id: 'zone-french-austria',
    name: 'French Zone (Western Austria)',
    country: 'austria',
    power: 'france',
    labelCoords: [10.8, 47.2],
    coordinates: [
      [9.3, 47.8], [12.5, 47.8], [12.4, 46.6], [9.3, 46.6], [9.3, 47.8],
    ],
    description: 'Tyrol and Vorarlberg in western Austria administered by France.',
  },
];

export const IRON_CURTAIN_LINE: [number, number][] = [
  [10.85, 54.00], [10.90, 53.10], [10.80, 51.80], [10.00, 50.80],
  [12.15, 50.25], [13.80, 48.80], [16.20, 48.10], [16.10, 46.90], [13.78, 45.65],
];

// 38th Parallel dividing Soviet North Korea & U.S. South Korea (Aug 15, 1945+)
export const KOREA_38TH_PARALLEL: [number, number][] = [
  [124.8, 38.0], [129.2, 38.0],
];
