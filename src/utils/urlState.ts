import { CameraView } from '../types/ww2';
import { CAMERA_VIEWS } from '../data/operations';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseDateToDay } from './time';

export interface ParsedAtlasUrlState {
  day: number;
  cam: CameraView | null;
  peak: boolean;
  stats: boolean;
}

export interface SerializeAtlasUrlInput {
  day: number;
  activeCameraId?: string;
  showAxisPeak: boolean;
  showTelemetry: boolean;
}

const STRICT_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ID_RE = /^[a-z0-9_-]{1,48}$/i;

export function parseAtlasUrlParams(search: string): ParsedAtlasUrlState {
  let day = MIN_DAY;
  let cam: CameraView | null = null;
  let peak = false;
  let stats = false;

  try {
    const sp = new URLSearchParams(search);
    const dateParam = sp.get('date');
    if (dateParam && STRICT_ISO_DATE_RE.test(dateParam)) {
      const [y, m, d] = dateParam.split('-').map(Number);
      if (y >= 1931 && y <= 1946 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const parsed = parseDateToDay(dateParam);
        if (Number.isFinite(parsed)) {
          day = clamp(parsed, MIN_DAY, MAX_DAY);
        }
      }
    }

    const camParam = sp.get('cam');
    if (camParam && SAFE_ID_RE.test(camParam)) {
      cam = CAMERA_VIEWS.find((c) => c.id === camParam) || null;
    }

    peak = sp.get('peak') === '1';
    stats = sp.get('stats') === '1';
  } catch {
    // Fallback safely to defaults on malformed search strings
  }

  return { day, cam, peak, stats };
}

export function buildAtlasShareUrl(baseHref: string, input: SerializeAtlasUrlInput): string {
  const url = new URL(baseHref);
  url.searchParams.set('date', formatDayISO(clamp(input.day, MIN_DAY, MAX_DAY)));

  if (input.activeCameraId && SAFE_ID_RE.test(input.activeCameraId) && CAMERA_VIEWS.some((c) => c.id === input.activeCameraId)) {
    url.searchParams.set('cam', input.activeCameraId);
  } else {
    url.searchParams.delete('cam');
  }

  if (input.showAxisPeak) url.searchParams.set('peak', '1');
  else url.searchParams.delete('peak');

  if (input.showTelemetry) url.searchParams.set('stats', '1');
  else url.searchParams.delete('stats');

  return url.toString();
}
