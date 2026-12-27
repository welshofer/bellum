export type MapThemeId = 'obsidian' | 'parchment' | 'projector';

export interface MapThemeReliefTokens {
  mountainFill: string;
  mountainStroke: string;
  mountainPeak: string;
  marshFill: string;
  marshStroke: string;
  forestFill: string;
  forestStroke: string;
  desertFill: string;
}

export interface MapThemeSpec {
  id: MapThemeId;
  label: string;
  shortLabel: string;
  description: string;
  oceanStops: [string, string, string, string];
  vignetteOuter: string;
  shelfOuter: string;
  shelfMid: string;
  shelfInner: string;
  landBase: string;
  nonPoliticalLand: string;
  graticule: string;
  graticuleMajor: string;
  graticuleDateLine: string;
  graticuleTickText: string;
  oceanLabel: string;
  containerBg: string;
  borderStroke: string;
  borderLineWidth: number;
  riverStroke: string;
  riverLineWidth: number;
  relief: MapThemeReliefTokens;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  cityPrimary: string;
  citySecondary: string;
  cityHalo: string;
  labelFontScale: number;
  strokeBoost: number;
  minimapOcean: string;
  minimapLand: string;
  minimapCoast: string;
  minimapFrameFill: string;
  minimapFrameStroke: string;
}

export const MAP_THEMES: Record<MapThemeId, MapThemeSpec> = {
  obsidian: {
    id: 'obsidian',
    label: 'War Room Obsidian',
    shortLabel: 'Obsidian',
    description: 'Deep nocturnal navy ocean & glowing continental shelves',
    oceanStops: ['#142c44', '#0c1d30', '#081422', '#050c15'],
    vignetteOuter: 'rgba(3, 7, 13, 0.36)',
    shelfOuter: 'rgba(62, 136, 198, 0.08)',
    shelfMid: 'rgba(76, 158, 220, 0.16)',
    shelfInner: 'rgba(116, 194, 248, 0.32)',
    landBase: '#182430',
    nonPoliticalLand: '#252f3a',
    graticule: 'rgba(150, 185, 220, 0.075)',
    graticuleMajor: 'rgba(182, 212, 242, 0.19)',
    graticuleDateLine: 'rgba(218, 184, 114, 0.28)',
    graticuleTickText: 'rgba(165, 194, 222, 0.44)',
    oceanLabel: 'rgba(130, 175, 215, 0.28)',
    containerBg: '#08121d',
    borderStroke: 'rgba(232, 224, 206, 0.30)',
    borderLineWidth: 0.65,
    riverStroke: 'rgba(108, 178, 224, 0.36)',
    riverLineWidth: 1.1,
    relief: {
      mountainFill: 'rgba(14, 12, 10, 0.24)',
      mountainStroke: 'rgba(235, 222, 195, 0.14)',
      mountainPeak: 'rgba(238, 228, 205, 0.34)',
      marshFill: 'rgba(22, 72, 82, 0.36)',
      marshStroke: 'rgba(110, 190, 200, 0.28)',
      forestFill: 'rgba(16, 56, 26, 0.36)',
      forestStroke: 'rgba(92, 168, 102, 0.28)',
      desertFill: 'rgba(204, 164, 98, 0.14)',
    },
    pillBg: 'rgba(11, 16, 24, 0.92)',
    pillBorder: 'rgba(212, 168, 87, 0.55)',
    pillText: '#f8e6bd',
    cityPrimary: '#f4efe4',
    citySecondary: '#d2dae4',
    cityHalo: 'rgba(8, 12, 18, 0.88)',
    labelFontScale: 1.0,
    strokeBoost: 1.0,
    minimapOcean: '#08131f',
    minimapLand: '#2b3d52',
    minimapCoast: 'rgba(212, 168, 87, 0.35)',
    minimapFrameFill: 'rgba(212, 168, 87, 0.16)',
    minimapFrameStroke: '#ffd666',
  },
  parchment: {
    id: 'parchment',
    label: 'Archival Parchment',
    shortLabel: 'Archival',
    description: 'Warm museum-atlas sepia oceans & antique brass coastline ink',
    oceanStops: ['#2b261d', '#1f1b14', '#16130e', '#0f0d09'],
    vignetteOuter: 'rgba(12, 8, 4, 0.44)',
    shelfOuter: 'rgba(212, 178, 114, 0.08)',
    shelfMid: 'rgba(222, 186, 122, 0.16)',
    shelfInner: 'rgba(236, 206, 146, 0.34)',
    landBase: '#2a241b',
    nonPoliticalLand: '#383126',
    graticule: 'rgba(228, 198, 142, 0.09)',
    graticuleMajor: 'rgba(238, 208, 148, 0.22)',
    graticuleDateLine: 'rgba(238, 188, 116, 0.34)',
    graticuleTickText: 'rgba(226, 198, 146, 0.48)',
    oceanLabel: 'rgba(226, 200, 150, 0.30)',
    containerBg: '#14100b',
    borderStroke: 'rgba(238, 214, 164, 0.34)',
    borderLineWidth: 0.72,
    riverStroke: 'rgba(148, 184, 174, 0.42)',
    riverLineWidth: 1.15,
    relief: {
      mountainFill: 'rgba(34, 24, 14, 0.28)',
      mountainStroke: 'rgba(232, 204, 150, 0.20)',
      mountainPeak: 'rgba(244, 222, 176, 0.44)',
      marshFill: 'rgba(46, 82, 74, 0.34)',
      marshStroke: 'rgba(154, 198, 180, 0.32)',
      forestFill: 'rgba(42, 68, 34, 0.36)',
      forestStroke: 'rgba(142, 178, 116, 0.30)',
      desertFill: 'rgba(224, 188, 116, 0.19)',
    },
    pillBg: 'rgba(26, 20, 13, 0.94)',
    pillBorder: 'rgba(230, 194, 124, 0.65)',
    pillText: '#fae9c3',
    cityPrimary: '#f7edd8',
    citySecondary: '#dfd0b4',
    cityHalo: 'rgba(18, 13, 8, 0.90)',
    labelFontScale: 1.0,
    strokeBoost: 1.0,
    minimapOcean: '#16130e',
    minimapLand: '#3e3528',
    minimapCoast: 'rgba(232, 198, 134, 0.44)',
    minimapFrameFill: 'rgba(232, 198, 134, 0.20)',
    minimapFrameStroke: '#f5d487',
  },
  projector: {
    id: 'projector',
    label: 'High-Contrast Projector',
    shortLabel: 'Projector',
    description: 'Bright classroom-projector cobalt waters & crisp high-luminance borders',
    oceanStops: ['#1c3f63', '#132d48', '#0d2036', '#091727'],
    vignetteOuter: 'rgba(4, 10, 18, 0.18)',
    shelfOuter: 'rgba(110, 194, 255, 0.13)',
    shelfMid: 'rgba(145, 212, 255, 0.24)',
    shelfInner: 'rgba(195, 234, 255, 0.50)',
    landBase: '#203142',
    nonPoliticalLand: '#314254',
    graticule: 'rgba(190, 224, 255, 0.12)',
    graticuleMajor: 'rgba(216, 238, 255, 0.28)',
    graticuleDateLine: 'rgba(255, 222, 128, 0.42)',
    graticuleTickText: 'rgba(208, 232, 255, 0.58)',
    oceanLabel: 'rgba(195, 228, 255, 0.38)',
    containerBg: '#0d2036',
    borderStroke: 'rgba(235, 246, 255, 0.56)',
    borderLineWidth: 0.95,
    riverStroke: 'rgba(148, 218, 255, 0.56)',
    riverLineWidth: 1.55,
    relief: {
      mountainFill: 'rgba(10, 16, 24, 0.30)',
      mountainStroke: 'rgba(235, 244, 255, 0.26)',
      mountainPeak: 'rgba(246, 250, 255, 0.52)',
      marshFill: 'rgba(26, 98, 114, 0.44)',
      marshStroke: 'rgba(140, 226, 240, 0.42)',
      forestFill: 'rgba(22, 84, 40, 0.42)',
      forestStroke: 'rgba(126, 214, 140, 0.42)',
      desertFill: 'rgba(235, 194, 120, 0.22)',
    },
    pillBg: 'rgba(8, 18, 34, 0.96)',
    pillBorder: 'rgba(255, 224, 118, 0.85)',
    pillText: '#ffffff',
    cityPrimary: '#ffffff',
    citySecondary: '#e6eff8',
    cityHalo: 'rgba(4, 10, 18, 0.96)',
    labelFontScale: 1.15,
    strokeBoost: 1.25,
    minimapOcean: '#0d2036',
    minimapLand: '#364f69',
    minimapCoast: 'rgba(185, 226, 255, 0.52)',
    minimapFrameFill: 'rgba(255, 224, 102, 0.22)',
    minimapFrameStroke: '#ffe680',
  },
};

export const MAP_THEME_LIST: MapThemeSpec[] = [
  MAP_THEMES.obsidian,
  MAP_THEMES.parchment,
  MAP_THEMES.projector,
];

export function isValidMapTheme(value: unknown): value is MapThemeId {
  return value === 'obsidian' || value === 'parchment' || value === 'projector';
}

export function getMapTheme(id?: MapThemeId): MapThemeSpec {
  return isValidMapTheme(id) ? MAP_THEMES[id] : MAP_THEMES.obsidian;
}

export const GRATICULE_LAT_TICKS = [-40, -20, 0, 20, 40, 60] as const;
export const GRATICULE_LON_TICKS = [-160, -120, -80, -40, 0, 40, 80, 120, 160, 180] as const;

/**
 * Formats a geographic graticule parallel or meridian degree for crisp viewport-edge ticks.
 */
export function formatGraticuleDegree(deg: number, axis: 'lat' | 'lon'): string {
  const rounded = Math.round(deg);
  if (axis === 'lat') {
    if (rounded === 0) return 'EQ';
    return `${Math.abs(rounded)}°${rounded > 0 ? 'N' : 'S'}`;
  }
  if (rounded === 0) return '0°';
  if (Math.abs(rounded) === 180) return '180°';
  return `${Math.abs(rounded)}°${rounded > 0 ? 'E' : 'W'}`;
}
