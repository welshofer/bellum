import { Faction } from '../types/ww2';

export type FactionSpotlight =
  | 'all'
  | 'axis_europe'
  | 'western_allies'
  | 'ussr'
  | 'japan'
  | 'china';

export interface FactionSpotlightOption {
  id: FactionSpotlight;
  label: string;
  shortLabel: string;
  accent: string;
}

export const FACTION_SPOTLIGHTS: FactionSpotlightOption[] = [
  { id: 'all', label: 'All Belligerents', shortLabel: 'All', accent: '#d4a857' },
  { id: 'western_allies', label: 'Western Allies', shortLabel: 'Allies', accent: '#5db8ff' },
  { id: 'ussr', label: 'Soviet Union', shortLabel: 'USSR', accent: '#5ee8a7' },
  { id: 'axis_europe', label: 'Germany & Italy', shortLabel: 'Euro Axis', accent: '#ff7075' },
  { id: 'japan', label: 'Imperial Japan', shortLabel: 'Japan', accent: '#ff9c59' },
  { id: 'china', label: 'China & Allies Asia', shortLabel: 'China', accent: '#ebd07a' },
];

export function matchesFactionSpotlight(
  faction: Faction,
  spotlight: FactionSpotlight
): boolean {
  if (spotlight === 'all') return true;
  if (spotlight === 'axis_europe') {
    return faction === 'germany' || faction === 'italy' || faction === 'finland';
  }
  if (spotlight === 'western_allies') {
    return (
      faction === 'usa' ||
      faction === 'uk' ||
      faction === 'canada' ||
      faction === 'australia' ||
      faction === 'france' ||
      faction === 'free_france' ||
      faction === 'poland' ||
      faction === 'allies'
    );
  }
  if (spotlight === 'ussr') return faction === 'ussr';
  if (spotlight === 'japan') return faction === 'japan';
  if (spotlight === 'china') return faction === 'china' || faction === 'usa' || faction === 'uk';
  return true;
}

/**
 * Returns opacity multiplier (1.0 when matching spotlight, 0.16 dimmed silhouette otherwise).
 */
export function getSpotlightAlpha(
  faction: Faction,
  spotlight: FactionSpotlight
): number {
  return matchesFactionSpotlight(faction, spotlight) ? 1.0 : 0.16;
}
