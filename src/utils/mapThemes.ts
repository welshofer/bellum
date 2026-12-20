export type MapThemeId = 'obsidian' | 'parchment' | 'projector';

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
  oceanLabel: string;
  containerBg: string;
  borderStroke: string;
  borderLineWidth: number;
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
    oceanLabel: 'rgba(130, 175, 215, 0.28)',
    containerBg: '#08121d',
    borderStroke: 'rgba(232, 224, 206, 0.30)',
    borderLineWidth: 0.65,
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
    oceanLabel: 'rgba(226, 200, 150, 0.30)',
    containerBg: '#14100b',
    borderStroke: 'rgba(238, 214, 164, 0.34)',
    borderLineWidth: 0.72,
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
    oceanLabel: 'rgba(195, 228, 255, 0.38)',
    containerBg: '#0d2036',
    borderStroke: 'rgba(235, 246, 255, 0.56)',
    borderLineWidth: 0.95,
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
