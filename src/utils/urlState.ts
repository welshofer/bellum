import { CameraView, LayerVisibility, SelectedEntity } from '../types/ww2';
import { AIR_OPERATIONS, BATTLE_EVENTS, CAMERA_VIEWS, NAVAL_ROUTES } from '../data/operations';
import { COUNTRIES } from '../data/countries';
import { FORTIFICATIONS } from '../data/fortifications';
import { POSTWAR_ZONES } from '../data/frontlines';
import { MILITARY_UNITS, sampleUnitAtDay } from '../data/units';
import { PACIFIC_ISLAND_NODES } from '../data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../data/terrainAndTactical';
import { GHOST_BENCHMARKS, GhostBenchmarkId } from '../map/constants';
import { CartographicPalette } from './colors';
import { FACTION_SPOTLIGHTS, FactionSpotlight } from './factionFilter';
import { MapThemeId, isValidMapTheme } from './mapThemes';
import { getPolylineFocusCoords } from './relations';
import { MAX_DAY, MIN_DAY, clamp, formatDayISO, parseStrictISODateToDay } from './time';

export interface CustomViewport {
  center: [number, number];
  zoom: number;
}

export interface ParsedAtlasUrlState {
  day: number;
  cam: CameraView | null;
  viewport: CustomViewport | null;
  peak: boolean;
  ghostBenchmark: GhostBenchmarkId;
  stats: boolean;
  palette: CartographicPalette | null;
  theme: MapThemeId | null;
  spotlight: FactionSpotlight | null;
  entity: SelectedEntity;
  layers: LayerVisibility | null;
  trackUnitId: string | null;
}

export interface SerializeAtlasUrlInput {
  day: number;
  activeCameraId?: string;
  viewport?: CustomViewport | null;
  showAxisPeak: boolean;
  ghostBenchmark?: GhostBenchmarkId;
  showTelemetry: boolean;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  factionSpotlight?: FactionSpotlight;
  selected?: SelectedEntity;
  layers?: LayerVisibility;
  trackedUnitId?: string | null;
}

const STRICT_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ID_RE = /^[a-z0-9_-]{1,64}$/i;
const HEX_LAYER_MASK_RE = /^[0-9a-f]{1,4}$/i;
const VALID_GHOST_IDS = new Set<string>(GHOST_BENCHMARKS.map((g) => g.id));
const VALID_SPOTLIGHT_IDS = new Set<string>(FACTION_SPOTLIGHTS.map((f) => f.id));
export const LAYER_URL_KEYS: readonly (keyof LayerVisibility)[] = [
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
const FULL_LAYER_MASK = (1 << LAYER_URL_KEYS.length) - 1;
const ATLAS_QUERY_KEYS = [
  'date',
  'cam',
  'lon',
  'lat',
  'z',
  'peak',
  'ghost',
  'stats',
  'palette',
  'theme',
  'spotlight',
  'entity',
  'layers',
  'track',
] as const;

/**
 * Encodes non-default LayerVisibility flags into a compact 13-bit hex mask.
 * Returns null when all 13 layers are enabled (the default) to keep share URLs short.
 */
export function encodeLayersBitmask(layers: LayerVisibility): string | null {
  let mask = 0;
  for (let i = 0; i < LAYER_URL_KEYS.length; i++) {
    if (layers[LAYER_URL_KEYS[i]]) {
      mask |= 1 << i;
    }
  }
  return mask === FULL_LAYER_MASK ? null : mask.toString(16);
}

/**
 * Decodes a validated 13-bit hex layer bitmask from a share URL back into LayerVisibility.
 * Rejects malformed, non-hex, negative, or out-of-range masks safely as null.
 */
export function decodeLayersBitmask(raw: string | null): LayerVisibility | null {
  if (!raw || !HEX_LAYER_MASK_RE.test(raw)) return null;
  const mask = Number.parseInt(raw, 16);
  if (!Number.isInteger(mask) || mask < 0 || mask > FULL_LAYER_MASK) return null;
  const out = {} as LayerVisibility;
  for (let i = 0; i < LAYER_URL_KEYS.length; i++) {
    out[LAYER_URL_KEYS[i]] = Boolean(mask & (1 << i));
  }
  return out;
}

function parseFiniteNum(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 16) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/**
 * Returns true only when the query string includes at least one recognized BELLUM
 * atlas deep-link parameter, ignoring external tracking params like utm_source or fbclid.
 */
export function hasAtlasParams(search: string): boolean {
  if (!search || search.length <= 1) return false;
  try {
    const sp = new URLSearchParams(search);
    return ATLAS_QUERY_KEYS.some((key) => sp.has(key));
  } catch {
    return false;
  }
}

export function encodeEntityParam(entity: SelectedEntity): string | null {
  if (!entity) return null;
  switch (entity.kind) {
    case 'battle':
      return `battle:${entity.data.id}`;
    case 'unit':
      return `unit:${entity.data.id}`;
    case 'country':
      return `country:${entity.data.id}`;
    case 'island':
      return `island:${entity.data.id}`;
    case 'landmark':
      return `landmark:${entity.data.id}`;
    case 'fortification':
      return `fortification:${entity.data.id}`;
    case 'air':
      return `air:${entity.data.id}`;
    case 'naval':
      return `naval:${entity.data.id}`;
    case 'postwar_zone':
      return `postwar_zone:${entity.data.id}`;
    default:
      return null;
  }
}

export function resolveEntityParam(raw: string | null): SelectedEntity {
  if (!raw || raw.length > 80) return null;
  const sep = raw.indexOf(':');
  if (sep <= 0) return null;
  const kind = raw.slice(0, sep);
  const id = raw.slice(sep + 1);
  if (!SAFE_ID_RE.test(id)) return null;

  switch (kind) {
    case 'battle': {
      const found = BATTLE_EVENTS.find((b) => b.id === id);
      return found ? { kind: 'battle', data: found } : null;
    }
    case 'unit': {
      const found = MILITARY_UNITS.find((u) => u.id === id);
      return found ? { kind: 'unit', data: found } : null;
    }
    case 'country': {
      const found = COUNTRIES.find((c) => c.id === id);
      return found ? { kind: 'country', data: found } : null;
    }
    case 'island': {
      const found = PACIFIC_ISLAND_NODES.find((i) => i.id === id);
      return found ? { kind: 'island', data: found } : null;
    }
    case 'landmark': {
      const found = TACTICAL_LANDMARKS.find((l) => l.id === id);
      return found ? { kind: 'landmark', data: found } : null;
    }
    case 'fortification': {
      const found = FORTIFICATIONS.find((f) => f.id === id);
      return found ? { kind: 'fortification', data: found } : null;
    }
    case 'air': {
      const found = AIR_OPERATIONS.find((a) => a.id === id);
      return found ? { kind: 'air', data: found } : null;
    }
    case 'naval': {
      const found = NAVAL_ROUTES.find((n) => n.id === id);
      return found ? { kind: 'naval', data: found } : null;
    }
    case 'postwar_zone': {
      const found = POSTWAR_ZONES.find((z) => z.id === id);
      return found ? { kind: 'postwar_zone', data: found } : null;
    }
    default:
      return null;
  }
}

/**
 * Resolves a default framing camera viewport for any deep-linked entity when the URL
 * omits explicit `cam` or `lon`/`lat`/`z` parameters.
 */
export function resolveEntityDefaultCamera(
  entity: SelectedEntity,
  day: number
): CustomViewport | null {
  if (!entity) return null;
  switch (entity.kind) {
    case 'battle':
      return { center: [entity.data.lon, entity.data.lat], zoom: 3.3 };
    case 'unit': {
      const live = sampleUnitAtDay(entity.data, day);
      if (live) {
        return { center: [live.lon, live.lat], zoom: 3.1 };
      }
      if (entity.data.waypoints.length > 0) {
        const wp0 = entity.data.waypoints[0];
        return { center: [wp0.lon, wp0.lat], zoom: 3.1 };
      }
      return null;
    }
    case 'country':
      return { center: [...entity.data.labelCoords], zoom: 2.6 };
    case 'island':
      return { center: [entity.data.lon, entity.data.lat], zoom: 4.0 };
    case 'landmark':
      return {
        center: [entity.data.lon, entity.data.lat],
        zoom: Math.max(5.5, entity.data.minZoom + 0.6),
      };
    case 'fortification': {
      const pt = getPolylineFocusCoords(entity.data.coordinates);
      return pt ? { center: pt, zoom: 3.6 } : null;
    }
    case 'air': {
      const target = entity.data.targets[0]?.coords ?? entity.data.origin;
      return { center: [...target], zoom: 3.4 };
    }
    case 'naval': {
      const pt = getPolylineFocusCoords(entity.data.coordinates);
      return pt ? { center: pt, zoom: 2.4 } : null;
    }
    case 'postwar_zone':
      return {
        center: [...entity.data.labelCoords],
        zoom: entity.data.country === 'austria' ? 4.4 : 3.6,
      };
    default:
      return null;
  }
}

export function parseAtlasUrlParams(search: string): ParsedAtlasUrlState {
  let day = MIN_DAY;
  let cam: CameraView | null = null;
  let viewport: CustomViewport | null = null;
  let peak = false;
  let ghostBenchmark: GhostBenchmarkId = 'peak-1942';
  let stats = false;
  let palette: CartographicPalette | null = null;
  let theme: MapThemeId | null = null;
  let spotlight: FactionSpotlight | null = null;
  let entity: SelectedEntity = null;
  let layers: LayerVisibility | null = null;
  let trackUnitId: string | null = null;

  try {
    const sp = new URLSearchParams(search);
    const dateParam = sp.get('date');
    if (dateParam && STRICT_ISO_DATE_RE.test(dateParam)) {
      const parsed = parseStrictISODateToDay(dateParam);
      if (parsed !== null) {
        day = clamp(parsed, MIN_DAY, MAX_DAY);
      }
    }

    const camParam = sp.get('cam');
    if (camParam && SAFE_ID_RE.test(camParam)) {
      cam = CAMERA_VIEWS.find((c) => c.id === camParam) || null;
    }

    const lon = parseFiniteNum(sp.get('lon'));
    const lat = parseFiniteNum(sp.get('lat'));
    const z = parseFiniteNum(sp.get('z'));
    if (lon !== null && lat !== null && z !== null) {
      if (lon >= -180 && lon <= 360 && lat >= -65 && lat <= 80 && z >= 0.4 && z <= 24) {
        viewport = { center: [lon, lat], zoom: z };
      }
    }

    const ghostParam = sp.get('ghost');
    if (ghostParam && VALID_GHOST_IDS.has(ghostParam)) {
      ghostBenchmark = ghostParam as GhostBenchmarkId;
      peak = true;
    } else {
      peak = sp.get('peak') === '1';
    }
    stats = sp.get('stats') === '1';

    const palParam = sp.get('palette');
    if (palParam === 'colorblind' || palParam === 'classic') {
      palette = palParam;
    }

    const themeParam = sp.get('theme');
    if (isValidMapTheme(themeParam)) {
      theme = themeParam;
    }

    const spotlightParam = sp.get('spotlight');
    if (spotlightParam && VALID_SPOTLIGHT_IDS.has(spotlightParam)) {
      spotlight = spotlightParam as FactionSpotlight;
    }

    entity = resolveEntityParam(sp.get('entity'));
    layers = decodeLayersBitmask(sp.get('layers'));
    const trackParam = sp.get('track');
    if (trackParam && SAFE_ID_RE.test(trackParam) && MILITARY_UNITS.some((u) => u.id === trackParam)) {
      trackUnitId = trackParam;
    }
  } catch {
    // Fallback safely to defaults on malformed search strings
  }

  return {
    day,
    cam,
    viewport,
    peak,
    ghostBenchmark,
    stats,
    palette,
    theme,
    spotlight,
    entity,
    layers,
    trackUnitId,
  };
}

export function buildAtlasShareUrl(baseHref: string, input: SerializeAtlasUrlInput): string {
  let url: URL;
  try {
    url = new URL(baseHref);
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return '';
  }
  url.searchParams.set('date', formatDayISO(clamp(input.day, MIN_DAY, MAX_DAY)));

  const hasValidTrackedUnit =
    Boolean(input.trackedUnitId) &&
    SAFE_ID_RE.test(input.trackedUnitId || '') &&
    MILITARY_UNITS.some((u) => u.id === input.trackedUnitId);

  const hasPresetCam =
    !hasValidTrackedUnit &&
    Boolean(input.activeCameraId) &&
    SAFE_ID_RE.test(input.activeCameraId || '') &&
    CAMERA_VIEWS.some((c) => c.id === input.activeCameraId);

  if (hasPresetCam && input.activeCameraId) {
    url.searchParams.set('cam', input.activeCameraId);
    url.searchParams.delete('lon');
    url.searchParams.delete('lat');
    url.searchParams.delete('z');
  } else {
    url.searchParams.delete('cam');
    if (
      input.viewport &&
      Number.isFinite(input.viewport.center[0]) &&
      Number.isFinite(input.viewport.center[1]) &&
      Number.isFinite(input.viewport.zoom)
    ) {
      url.searchParams.set('lon', clamp(input.viewport.center[0], -180, 360).toFixed(2));
      url.searchParams.set('lat', clamp(input.viewport.center[1], -65, 80).toFixed(2));
      url.searchParams.set('z', clamp(input.viewport.zoom, 0.4, 24).toFixed(2));
    } else {
      url.searchParams.delete('lon');
      url.searchParams.delete('lat');
      url.searchParams.delete('z');
    }
  }

  if (input.showAxisPeak) {
    url.searchParams.set('peak', '1');
    if (input.ghostBenchmark && input.ghostBenchmark !== 'peak-1942') {
      url.searchParams.set('ghost', input.ghostBenchmark);
    } else {
      url.searchParams.delete('ghost');
    }
  } else {
    url.searchParams.delete('peak');
    url.searchParams.delete('ghost');
  }

  if (input.showTelemetry) url.searchParams.set('stats', '1');
  else url.searchParams.delete('stats');

  if (input.palette === 'colorblind') url.searchParams.set('palette', 'colorblind');
  else url.searchParams.delete('palette');

  if (input.mapTheme && input.mapTheme !== 'obsidian' && isValidMapTheme(input.mapTheme)) {
    url.searchParams.set('theme', input.mapTheme);
  } else {
    url.searchParams.delete('theme');
  }

  if (
    input.factionSpotlight &&
    input.factionSpotlight !== 'all' &&
    VALID_SPOTLIGHT_IDS.has(input.factionSpotlight)
  ) {
    url.searchParams.set('spotlight', input.factionSpotlight);
  } else {
    url.searchParams.delete('spotlight');
  }

  const entityCode = encodeEntityParam(input.selected ?? null);
  if (entityCode) url.searchParams.set('entity', entityCode);
  else url.searchParams.delete('entity');

  const layerMask = input.layers ? encodeLayersBitmask(input.layers) : null;
  if (layerMask !== null) url.searchParams.set('layers', layerMask);
  else url.searchParams.delete('layers');

  if (hasValidTrackedUnit && input.trackedUnitId) {
    url.searchParams.set('track', input.trackedUnitId);
  } else {
    url.searchParams.delete('track');
  }

  return url.toString();
}
