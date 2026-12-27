import { GHOST_BENCHMARKS, GhostBenchmarkId } from '../map/constants';
import { LayerVisibility } from '../types/ww2';
import { CartographicPalette } from './colors';
import { FACTION_SPOTLIGHTS, FactionSpotlight } from './factionFilter';
import { MapThemeId, isValidMapTheme } from './mapThemes';
import { readStorage, safeParseJSON, writeStorage } from './storage';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseStrictISODateToDay } from './time';

export const BOOKMARK_TITLE_MAX_LEN = 120;
export const BOOKMARK_NOTE_MAX_LEN = 400;

export interface LessonBookmark {
  id: string;
  title: string;
  note: string;
  date: string; // YYYY-MM-DD
  center: [number, number]; // [lon, lat]
  zoom: number;
  showAxisPeak: boolean;
  ghostBenchmark: GhostBenchmarkId;
  showTelemetry: boolean;
  layers?: LayerVisibility;
  factionSpotlight?: FactionSpotlight;
  mapTheme?: MapThemeId;
  palette?: CartographicPalette;
  createdAt: number;
}

const BOOKMARKS_KEY = 'lesson_bookmarks';
export const MAX_BOOKMARKS = 60;
export type BookmarkSaveOutcome = 'saved' | 'limit_reached' | 'storage_error';
const VALID_GHOST_IDS = new Set<string>(GHOST_BENCHMARKS.map((g) => g.id));
const VALID_SPOTLIGHT_IDS = new Set<string>(FACTION_SPOTLIGHTS.map((f) => f.id));
const BOOKMARK_LAYER_KEYS: readonly (keyof LayerVisibility)[] = [
  'political',
  'occupationShading',
  'frontlines',
  'units',
  'arrows',
  'fortifications',
  'airWar',
  'navalWar',
  'battles',
  'ukBuildup',
  'geography',
  'seasons',
  'labels',
];
const DEFAULT_BOOKMARK_LAYERS: LayerVisibility = {
  political: true,
  occupationShading: true,
  frontlines: true,
  units: true,
  arrows: true,
  fortifications: true,
  airWar: true,
  navalWar: true,
  battles: true,
  ukBuildup: true,
  geography: true,
  seasons: true,
  labels: true,
};
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const CTRL_CHAR_RE = /[\u0000-\u001f\u007f]+/g;

function cleanBookmarkText(raw: string, maxLen: number): string {
  return raw.replace(CTRL_CHAR_RE, ' ').trim().slice(0, maxLen);
}

/**
 * Validates slide title input in BookmarkDeckModal.
 * - Inline edits (`allowEmptyFallback = false`) reject empty, whitespace-only, or control-char-only titles.
 * - New slide capture (`allowEmptyFallback = true`) allows truly empty input (falls back to chapter default),
 *   while rejecting explicit whitespace/control-char-only input with clear feedback.
 */
export function validateBookmarkTitleInput(
  raw: string,
  allowEmptyFallback = false
): { valid: boolean; trimmed: string; error: string | null } {
  const cleaned = cleanBookmarkText(raw, BOOKMARK_TITLE_MAX_LEN);
  if (cleaned.length > 0) {
    return { valid: true, trimmed: cleaned, error: null };
  }
  if (allowEmptyFallback && raw.length === 0) {
    return { valid: true, trimmed: '', error: null };
  }
  return {
    valid: false,
    trimmed: '',
    error: allowEmptyFallback
      ? 'Enter a slide title or clear blank spaces to use the chapter default.'
      : 'Slide title cannot be empty.',
  };
}

function sanitizeBookmarkLayers(raw: unknown): LayerVisibility | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  let validCount = 0;
  const out: LayerVisibility = { ...DEFAULT_BOOKMARK_LAYERS };
  for (const key of BOOKMARK_LAYER_KEYS) {
    if (Object.prototype.hasOwnProperty.call(r, key) && typeof r[key] === 'boolean') {
      out[key] = r[key] as boolean;
      validCount += 1;
    }
  }
  return validCount > 0 ? out : undefined;
}

function sanitizeOptionalVisualFields(
  r: Record<string, unknown>
): Pick<LessonBookmark, 'layers' | 'factionSpotlight' | 'mapTheme' | 'palette'> {
  const out: Pick<LessonBookmark, 'layers' | 'factionSpotlight' | 'mapTheme' | 'palette'> = {};
  const layers = sanitizeBookmarkLayers(r.layers);
  if (layers) out.layers = layers;
  if (typeof r.factionSpotlight === 'string' && VALID_SPOTLIGHT_IDS.has(r.factionSpotlight)) {
    out.factionSpotlight = r.factionSpotlight as FactionSpotlight;
  }
  if (isValidMapTheme(r.mapTheme)) {
    out.mapTheme = r.mapTheme;
  }
  if (r.palette === 'classic' || r.palette === 'colorblind') {
    out.palette = r.palette;
  }
  return out;
}

export const STARTER_LECTURE_DECK: LessonBookmark[] = [
  {
    id: 'starter-1-sickle-cut',
    title: '1. Blitzkrieg Sickle Cut (Ardennes → Channel)',
    note: 'Point out how German Panzers bypassed the Maginot Line completely through the Ardennes Forest.',
    date: '1940-05-20',
    center: [3.2, 49.8],
    zoom: 4.8,
    showAxisPeak: false,
    ghostBenchmark: 'peak-1942',
    showTelemetry: false,
    createdAt: 1700000001000,
  },
  {
    id: 'starter-2-pearl-harbor',
    title: '2. Global War Ignites: Pearl Harbor & Malaya',
    note: 'Show Kido Butai crossing the unbroken North Pacific while Soviet troops counterattack outside Moscow.',
    date: '1941-12-07',
    center: [165.0, 20.0],
    zoom: 1.5,
    showAxisPeak: false,
    ghostBenchmark: 'peak-1942',
    showTelemetry: true,
    createdAt: 1700000002000,
  },
  {
    id: 'starter-3-hinge-1942',
    title: '3. The Hinge of Fate: Axis Peak vs. Stalingrad',
    note: 'Highlight the Telemetry chart: US Liberty ships overtake U-boat sinkings this exact month!',
    date: '1942-11-19',
    center: [22.0, 42.0],
    zoom: 2.1,
    showAxisPeak: false,
    ghostBenchmark: 'peak-1942',
    showTelemetry: true,
    createdAt: 1700000003000,
  },
  {
    id: 'starter-4-dday-1944',
    title: '4. D-Day & Two-Front Collapse (Ghost Peak ’42)',
    note: 'Compare the dashed Peak ’42 Axis outline against June 1944 Allied landings in Normandy & Saipan.',
    date: '1944-06-06',
    center: [2.0, 49.8],
    zoom: 4.2,
    showAxisPeak: true,
    ghostBenchmark: 'peak-1942',
    showTelemetry: false,
    createdAt: 1700000004000,
  },
  {
    id: 'starter-5-coldwar-1946',
    title: '5. Divided Germany, Korea 38th Parallel & Iron Curtain',
    note: 'Scrub back to 1938 to compare how WWII redrew Europe and launched the Cold War.',
    date: '1946-03-05',
    center: [14.0, 50.8],
    zoom: 4.3,
    showAxisPeak: true,
    ghostBenchmark: 'peak-1942',
    showTelemetry: false,
    createdAt: 1700000005000,
  },
];

function sanitizeBookmark(raw: unknown): LessonBookmark | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.title !== 'string') return null;
  const cleanTitle = cleanBookmarkText(r.title, 120);
  if (!cleanTitle) return null;
  if (typeof r.date !== 'string' || !ISO_RE.test(r.date)) return null;
  const parsedDay = parseStrictISODateToDay(r.date);
  if (parsedDay === null) return null;

  if (!Array.isArray(r.center) || r.center.length !== 2) return null;
  if (typeof r.center[0] !== 'number' || typeof r.center[1] !== 'number') return null;
  const lon = r.center[0];
  const lat = r.center[1];
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;

  const zoomNum =
    typeof r.zoom === 'number'
      ? r.zoom
      : typeof r.zoom === 'string' && r.zoom.trim().length > 0
      ? Number(r.zoom.trim())
      : NaN;
  const safeZoom = Number.isFinite(zoomNum) ? clamp(zoomNum, 0.5, 12) : 2.2;
  const ghostId =
    typeof r.ghostBenchmark === 'string' && VALID_GHOST_IDS.has(r.ghostBenchmark)
      ? (r.ghostBenchmark as GhostBenchmarkId)
      : 'peak-1942';

  const rawId =
    typeof r.id === 'string' ? r.id.replace(CTRL_CHAR_RE, '').trim().slice(0, 64) : '';
  const safeId =
    rawId.length > 0 && rawId !== '__proto__' && rawId !== 'constructor' && rawId !== 'prototype'
      ? rawId
      : createBookmarkId();

  return {
    id: safeId,
    title: cleanTitle,
    note: typeof r.note === 'string' ? cleanBookmarkText(r.note, BOOKMARK_NOTE_MAX_LEN) : '',
    date: formatDayISO(clamp(parsedDay, MIN_DAY, MAX_DAY)),
    center: [clamp(lon, -180, 360), clamp(lat, -62, 78)],
    zoom: Number(safeZoom.toFixed(2)),
    showAxisPeak: Boolean(r.showAxisPeak),
    ghostBenchmark: ghostId,
    showTelemetry: Boolean(r.showTelemetry),
    ...sanitizeOptionalVisualFields(r),
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
  };
}

export interface BookmarkImportReport {
  items: LessonBookmark[];
  skipped: number;
  truncated: number;
}

/**
 * Parses a lesson deck JSON string (stripping any leading UTF-8 BOM), returning
 * sanitized slides plus skipped-invalid/duplicate and truncated-over-limit counts.
 */
export function parseBookmarksJsonWithReport(rawJson: string): BookmarkImportReport | null {
  const stripped = typeof rawJson === 'string' ? rawJson.replace(/^\uFEFF/, '') : '';
  const parsed = safeParseJSON<unknown>(stripped, null);
  if (!Array.isArray(parsed)) return null;
  const out: LessonBookmark[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let truncated = 0;
  for (let i = 0; i < parsed.length; i++) {
    const clean = sanitizeBookmark(parsed[i]);
    if (!clean || seen.has(clean.id)) {
      skipped += 1;
      continue;
    }
    if (out.length >= MAX_BOOKMARKS) {
      truncated += 1;
      continue;
    }
    seen.add(clean.id);
    out.push(clean);
  }
  return { items: out, skipped, truncated };
}

export function parseBookmarksJson(rawJson: string): LessonBookmark[] | null {
  const report = parseBookmarksJsonWithReport(rawJson);
  return report ? report.items : null;
}

/**
 * Appends imported slides onto an existing deck, regenerating any colliding IDs
 * and enforcing MAX_BOOKMARKS cleanly.
 */
export function mergeBookmarksAppend(
  current: LessonBookmark[],
  incoming: LessonBookmark[]
): { merged: LessonBookmark[]; added: number; truncated: number } {
  const seen = new Set(current.map((b) => b.id));
  const merged = current.slice(0, MAX_BOOKMARKS);
  let added = 0;
  let truncated = 0;
  for (let i = 0; i < incoming.length; i++) {
    if (merged.length >= MAX_BOOKMARKS) {
      truncated += 1;
      continue;
    }
    const item = incoming[i];
    const safeId = seen.has(item.id) ? createBookmarkId() : item.id;
    seen.add(safeId);
    merged.push({
      ...item,
      id: safeId,
      center: [item.center[0], item.center[1]],
      ...(item.layers ? { layers: { ...item.layers } } : {}),
    });
    added += 1;
  }
  return { merged, added, truncated };
}

/**
 * Re-inserts a single deleted bookmark back into the live deck at its prior index
 * without clobbering intermediate saves, edits, or imports. Regenerates its ID if
 * a collision exists and enforces MAX_BOOKMARKS cleanly.
 */
export function restoreDeletedBookmark(
  current: LessonBookmark[],
  deletedItem: LessonBookmark,
  originalIndex: number
): { next: LessonBookmark[]; restored: boolean } {
  if (current.length >= MAX_BOOKMARKS) {
    return { next: current, restored: false };
  }
  const safeId = current.some((b) => b.id === deletedItem.id)
    ? createBookmarkId()
    : deletedItem.id;
  const cloned: LessonBookmark = {
    ...deletedItem,
    id: safeId,
    center: [deletedItem.center[0], deletedItem.center[1]],
    ...(deletedItem.layers ? { layers: { ...deletedItem.layers } } : {}),
  };
  const insertAt = Math.min(Math.max(0, Math.floor(originalIndex)), current.length);
  const next = current.slice();
  next.splice(insertAt, 0, cloned);
  return { next, restored: true };
}

let bookmarkIdSeq = 0;

/**
 * Generates a collision-free bookmark identifier even across rapid back-to-back saves
 * within the same millisecond.
 */
export function createBookmarkId(): string {
  bookmarkIdSeq = (bookmarkIdSeq + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 6);
  return `bm-${Date.now()}-${bookmarkIdSeq}-${rand}`;
}

export function loadBookmarks(): LessonBookmark[] {
  const raw = readStorage<unknown>(BOOKMARKS_KEY, []);
  if (!Array.isArray(raw)) return [];
  const out: LessonBookmark[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length && out.length < MAX_BOOKMARKS; i++) {
    const clean = sanitizeBookmark(raw[i]);
    if (clean && !seen.has(clean.id)) {
      seen.add(clean.id);
      out.push(clean);
    }
  }
  return out;
}

export function saveBookmarks(items: LessonBookmark[]): boolean {
  return writeStorage(BOOKMARKS_KEY, items.slice(0, MAX_BOOKMARKS));
}

function cloneAndSanitizeBookmark(bookmark: LessonBookmark): LessonBookmark {
  const cleanTitle = cleanBookmarkText(bookmark.title || '', BOOKMARK_TITLE_MAX_LEN) || 'Untitled Slide';
  const cleanNote = cleanBookmarkText(bookmark.note || '', BOOKMARK_NOTE_MAX_LEN);
  const parsedDay = ISO_RE.test(bookmark.date) ? parseStrictISODateToDay(bookmark.date) : null;
  const safeDate =
    parsedDay !== null
      ? formatDayISO(clamp(parsedDay, MIN_DAY, MAX_DAY))
      : formatDayISO(MIN_DAY);
  const rawLon = Array.isArray(bookmark.center) ? bookmark.center[0] : 0;
  const rawLat = Array.isArray(bookmark.center) ? bookmark.center[1] : 0;
  const safeLon = Number.isFinite(rawLon) ? clamp(rawLon, -180, 360) : 0;
  const safeLat = Number.isFinite(rawLat) ? clamp(rawLat, -62, 78) : 0;
  const safeZoom = Number.isFinite(bookmark.zoom) ? clamp(bookmark.zoom, 0.5, 12) : 2.2;
  const ghostId = VALID_GHOST_IDS.has(bookmark.ghostBenchmark)
    ? bookmark.ghostBenchmark
    : 'peak-1942';
  const rawId =
    typeof bookmark.id === 'string'
      ? bookmark.id.replace(CTRL_CHAR_RE, '').trim().slice(0, 64)
      : '';
  const safeId =
    rawId.length > 0 && rawId !== '__proto__' && rawId !== 'constructor' && rawId !== 'prototype'
      ? rawId
      : createBookmarkId();

  return {
    id: safeId,
    title: cleanTitle,
    note: cleanNote,
    date: safeDate,
    center: [safeLon, safeLat],
    zoom: Number(safeZoom.toFixed(2)),
    showAxisPeak: Boolean(bookmark.showAxisPeak),
    ghostBenchmark: ghostId,
    showTelemetry: Boolean(bookmark.showTelemetry),
    ...sanitizeOptionalVisualFields(bookmark as unknown as Record<string, unknown>),
    createdAt: Number.isFinite(bookmark.createdAt) ? bookmark.createdAt : Date.now(),
  };
}

export function appendBookmarkWithLimit(
  current: LessonBookmark[],
  bookmark: LessonBookmark,
  persistFn: (items: LessonBookmark[]) => boolean = saveBookmarks
): { next: LessonBookmark[]; outcome: BookmarkSaveOutcome } {
  if (current.length >= MAX_BOOKMARKS) {
    return { next: current, outcome: 'limit_reached' };
  }
  const safeBookmark = cloneAndSanitizeBookmark(bookmark);
  const next = [...current, safeBookmark];
  const persisted = persistFn(next);
  return { next, outcome: persisted ? 'saved' : 'storage_error' };
}

export function reconcileDeckReplacement(
  incoming: LessonBookmark[],
  currentActiveSlideId: string | null,
  presentingDeck: boolean,
  persistFn: (items: LessonBookmark[]) => boolean = saveBookmarks
): {
  next: LessonBookmark[];
  nextActiveSlideId: string | null;
  nextPresentingDeck: boolean;
  outcome: BookmarkSaveOutcome;
} {
  const bounded = incoming.slice(0, MAX_BOOKMARKS);
  const persisted = persistFn(bounded);
  const activeStillExists =
    currentActiveSlideId !== null && bounded.some((b) => b.id === currentActiveSlideId);
  return {
    next: bounded,
    nextActiveSlideId: activeStillExists ? currentActiveSlideId : null,
    nextPresentingDeck: bounded.length === 0 ? false : presentingDeck,
    outcome: persisted ? 'saved' : 'storage_error',
  };
}

export function deleteBookmarkWithReconcile(
  current: LessonBookmark[],
  deleteId: string,
  currentActiveSlideId: string | null,
  presentingDeck: boolean,
  persistFn: (items: LessonBookmark[]) => boolean = saveBookmarks,
  selectAdjacentWhenPresenting = false
): {
  next: LessonBookmark[];
  nextActiveSlideId: string | null;
  nextPresentingDeck: boolean;
  outcome: BookmarkSaveOutcome;
} {
  const deletedIdx = current.findIndex((b) => b.id === deleteId);
  const next = current.filter((b) => b.id !== deleteId);
  const persisted = persistFn(next);
  let nextActiveSlideId: string | null =
    currentActiveSlideId === deleteId ? null : currentActiveSlideId;
  if (
    selectAdjacentWhenPresenting &&
    presentingDeck &&
    currentActiveSlideId === deleteId &&
    next.length > 0
  ) {
    const safeIdx = deletedIdx >= 0 ? Math.min(deletedIdx, next.length - 1) : 0;
    nextActiveSlideId = next[safeIdx].id;
  }
  return {
    next,
    nextActiveSlideId,
    nextPresentingDeck: next.length === 0 ? false : presentingDeck,
    outcome: persisted ? 'saved' : 'storage_error',
  };
}

export function reorderBookmark(
  items: LessonBookmark[],
  fromIdx: number,
  toIdx: number
): LessonBookmark[] {
  if (
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= items.length ||
    toIdx >= items.length ||
    fromIdx === toIdx
  ) {
    return items;
  }
  const next = items.slice();
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function updateBookmarkNote(
  items: LessonBookmark[],
  id: string,
  note: string
): LessonBookmark[] {
  const cleanNote = cleanBookmarkText(note, BOOKMARK_NOTE_MAX_LEN);
  return items.map((item) => (item.id === id ? { ...item, note: cleanNote } : item));
}

export function updateBookmarkDetails(
  items: LessonBookmark[],
  id: string,
  patch: { title?: string; note?: string }
): LessonBookmark[] {
  return items.map((item) => {
    if (item.id !== id) return item;
    const nextTitle =
      patch.title !== undefined
        ? cleanBookmarkText(patch.title, BOOKMARK_TITLE_MAX_LEN) || item.title
        : item.title;
    const nextNote =
      patch.note !== undefined ? cleanBookmarkText(patch.note, BOOKMARK_NOTE_MAX_LEN) : item.note;
    return { ...item, title: nextTitle, note: nextNote };
  });
}
