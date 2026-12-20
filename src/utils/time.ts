export const MIN_DATE_STR = '1931-09-01';
export const MAX_DATE_STR = '1946-12-31';

const DAY_MS = 86_400_000;

const STRICT_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateToDay(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

/**
 * Strictly parses a YYYY-MM-DD string and verifies calendar validity via UTC round-trip.
 * Rejects malformed strings and overflowing dates like 1944-02-31, 1943-02-29, or 1944-13-01.
 */
export function parseStrictISODateToDay(dateStr: string): number | null {
  if (typeof dateStr !== 'string') return null;
  const match = STRICT_ISO_RE.exec(dateStr.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, m - 1, d);
  if (!Number.isFinite(ms)) return null;
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return Math.floor(ms / DAY_MS);
}

export const MIN_DAY = parseDateToDay(MIN_DATE_STR);
export const MAX_DAY = parseDateToDay(MAX_DATE_STR);
export const TOTAL_DAYS = MAX_DAY - MIN_DAY;

export function dayToDate(day: number): Date {
  const safeDay = Number.isFinite(day) ? Math.floor(day) : MIN_DAY;
  return new Date(safeDay * DAY_MS);
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatDayLong(day: number): string {
  const dt = dayToDate(day);
  return `${MONTHS_LONG[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

export function formatDayShort(day: number): string {
  const dt = dayToDate(day);
  return `${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

export function formatDayISO(day: number): string {
  const dt = dayToDate(day);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function clamp(v: number, min: number, max: number): number {
  if (Number.isNaN(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

const PHASE_CHINA_WAR_DAY = parseDateToDay('1937-07-07');
const PHASE_EUROPE_WAR_DAY = parseDateToDay('1939-09-01');
const PHASE_GLOBAL_WAR_DAY = parseDateToDay('1941-12-07');
const PHASE_TIDE_TURNS_DAY = parseDateToDay('1943-02-02');
const PHASE_ALLIED_VICTORY_DAY = parseDateToDay('1944-06-06');
const PHASE_POST_WAR_DAY = parseDateToDay('1945-09-03');

export function getWarPhase(day: number): { label: string; color: string; sub: string } {
  const safeDay = Number.isFinite(day) ? day : MIN_DAY;
  if (safeDay < PHASE_CHINA_WAR_DAY) {
    return { label: 'MANCHURIA & RISE OF AXIS', color: '#c98842', sub: 'Japan in Manchuria, Ethiopia & Rearmament (1931–1937)' };
  }
  if (safeDay < PHASE_EUROPE_WAR_DAY) {
    return { label: 'WAR IN CHINA & APPEASEMENT', color: '#d4a353', sub: 'Sino-Japanese War, Anschluss & Munich (1937–1939)' };
  }
  if (safeDay < PHASE_GLOBAL_WAR_DAY) {
    return { label: 'EUROPE & AFRICA AFLAME', color: '#c84b4b', sub: 'Poland, Blitzkrieg, North Africa & Barbarossa (1939–1941)' };
  }
  if (safeDay < PHASE_TIDE_TURNS_DAY) {
    return { label: 'GLOBAL TOTAL WAR', color: '#b93838', sub: 'Pearl Harbor, Singapore, Midway, El Alamein & Stalingrad' };
  }
  if (safeDay < PHASE_ALLIED_VICTORY_DAY) {
    return { label: 'THE TIDE TURNS', color: '#5c93c4', sub: 'Atlantic Victory, Italy, Kursk, Island Hopping & Imphal' };
  }
  if (safeDay < PHASE_POST_WAR_DAY) {
    return { label: 'ALLIED VICTORY (V-E & V-J)', color: '#3b82c4', sub: 'Normandy, Leyte, Berlin, Iwo Jima, Okinawa & Japan Surrender' };
  }
  return { label: 'POST-WAR WORLD', color: '#8f7dc8', sub: 'Occupation Zones, Divided Korea & Dawn of the Cold War' };
}
