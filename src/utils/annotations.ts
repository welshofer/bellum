import { clampProjectedLat } from '../map/projection';
import type { CartographicPalette } from './colors';
import { readStorage, writeStorage } from './storage';
import { clamp, formatDayISO, MAX_DAY, MIN_DAY, parseDateToDay, parseStrictISODateToDay } from './time';

export type AnnotationColor = 'gold' | 'crimson' | 'cyan' | 'emerald';

export interface MapAnnotation {
  id: string;
  lon: number;
  lat: number;
  label: string;
  color: AnnotationColor;
  dateISO: string;
  createdAt: number;
}

export const ANNOTATION_COLORS: Record<
  AnnotationColor,
  { fill: string; stroke: string; text: string; name: string }
> = {
  gold: { fill: '#d4a857', stroke: '#fff3cf', text: '#fff5d6', name: 'Brass Gold' },
  crimson: { fill: '#d94848', stroke: '#ffd1d1', text: '#ffe4e4', name: 'Axis Red' },
  cyan: { fill: '#3b9be0', stroke: '#d4f0ff', text: '#e3f6ff', name: 'Allied Blue' },
  emerald: { fill: '#2fa876', stroke: '#ccffe8', text: '#dcffef', name: 'Emerald' },
};

const COLORBLIND_ANNOTATION_COLORS: Record<
  AnnotationColor,
  { fill: string; stroke: string; text: string; name: string }
> = {
  gold: { fill: '#f0c445', stroke: '#fff7d6', text: '#fff7db', name: 'Amber Gold' },
  crimson: { fill: '#e66100', stroke: '#ffd8b8', text: '#ffe8d6', name: 'Axis Vermilion' },
  cyan: { fill: '#56b4e9', stroke: '#dff4ff', text: '#ebf8ff', name: 'Allied Sky' },
  emerald: { fill: '#009e8a', stroke: '#c7fff6', text: '#dcfffa', name: 'Soviet Teal' },
};

/**
 * Returns palette-synchronized classroom map pin colors (Classic vs Okabe-Ito Colorblind-Safe).
 */
export function getAnnotationColors(
  palette: CartographicPalette = 'classic'
): typeof ANNOTATION_COLORS {
  return palette === 'colorblind' ? COLORBLIND_ANNOTATION_COLORS : ANNOTATION_COLORS;
}

const STORAGE_KEY = 'map_annotations_v1';
export const MAX_ANNOTATIONS = 30;
const VALID_COLORS = new Set<string>(['gold', 'crimson', 'cyan', 'emerald']);
const DANGEROUS_IDS = new Set<string>(['__proto__', 'constructor', 'prototype']);

function sanitizeAnnotationId(rawId: unknown, seen: Set<string>, nextIndex: number): string {
  if (typeof rawId === 'string') {
    const cleaned = rawId.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48);
    if (cleaned.length > 0 && !DANGEROUS_IDS.has(cleaned) && !seen.has(cleaned)) {
      return cleaned;
    }
  }
  let n = nextIndex;
  let candidate = `pin-${n}`;
  while (seen.has(candidate)) {
    n += 1;
    candidate = `pin-${n}`;
  }
  return candidate;
}

function sanitizeLabel(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60);
  return cleaned || fallback;
}

export function sanitizeAnnotations(raw: unknown): MapAnnotation[] {
  if (!Array.isArray(raw)) return [];
  const out: MapAnnotation[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_ANNOTATIONS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.lon !== 'number' || !Number.isFinite(rec.lon)) continue;
    if (typeof rec.lat !== 'number' || !Number.isFinite(rec.lat)) continue;
    const explicitId =
      typeof rec.id === 'string'
        ? rec.id.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48)
        : '';
    if (explicitId.length > 0 && !DANGEROUS_IDS.has(explicitId) && seen.has(explicitId)) {
      continue;
    }
    const id = sanitizeAnnotationId(rec.id, seen, out.length + 1);
    seen.add(id);

    const lon = Number(clamp(rec.lon, -180, 360).toFixed(3));
    const lat = Number(clampProjectedLat(rec.lat).toFixed(3));
    const color: AnnotationColor =
      typeof rec.color === 'string' && VALID_COLORS.has(rec.color)
        ? (rec.color as AnnotationColor)
        : 'gold';
    const rawDate = typeof rec.dateISO === 'string' ? rec.dateISO : '';
    const parsedDay = parseStrictISODateToDay(rawDate);
    const safeDay = clamp(
      parsedDay !== null ? parsedDay : parseDateToDay('1942-11-01'),
      MIN_DAY,
      MAX_DAY
    );
    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : Date.now();

    out.push({
      id,
      lon,
      lat,
      label: sanitizeLabel(rec.label, `Pin #${out.length + 1}`),
      color,
      dateISO: formatDayISO(safeDay),
      createdAt,
    });
  }
  return out;
}

let annotationIdSeq = 0;

export function createAnnotation(input: {
  lon: number;
  lat: number;
  label?: string;
  color?: AnnotationColor;
  dateISO: string;
  index?: number;
}): MapAnnotation {
  const num = input.index ?? 1;
  const parsedDay = parseStrictISODateToDay(input.dateISO);
  const safeDay = parsedDay !== null ? clamp(parsedDay, MIN_DAY, MAX_DAY) : MIN_DAY;
  const safeLon = Number.isFinite(input.lon) ? clamp(input.lon, -180, 360) : 0;
  const safeLat = Number.isFinite(input.lat) ? clampProjectedLat(input.lat) : 0;
  annotationIdSeq = (annotationIdSeq + 1) % 1_000_000;
  return {
    id: `pin-${Date.now().toString(36)}-${annotationIdSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    lon: Number(safeLon.toFixed(3)),
    lat: Number(safeLat.toFixed(3)),
    label: sanitizeLabel(input.label, `Pin #${num}`),
    color: input.color && VALID_COLORS.has(input.color) ? input.color : 'gold',
    dateISO: formatDayISO(safeDay),
    createdAt: Date.now(),
  };
}

export function loadAnnotations(): MapAnnotation[] {
  const raw = readStorage<unknown>(STORAGE_KEY, []);
  return sanitizeAnnotations(raw);
}

export function saveAnnotations(items: MapAnnotation[]): boolean {
  return writeStorage(STORAGE_KEY, sanitizeAnnotations(items));
}

/**
 * Updates an existing map pin's label and/or color in place while preserving
 * its coordinates, saved dateISO, and id, and stripping control/HTML characters.
 */
export function updateAnnotationDetails(
  items: MapAnnotation[],
  id: string,
  patch: { label?: string; color?: AnnotationColor }
): MapAnnotation[] {
  return items.map((pin) => {
    if (pin.id !== id) return pin;
    const nextLabel =
      patch.label !== undefined ? sanitizeLabel(patch.label, pin.label) : pin.label;
    const nextColor =
      patch.color && VALID_COLORS.has(patch.color) ? patch.color : pin.color;
    return { ...pin, label: nextLabel, color: nextColor };
  });
}
