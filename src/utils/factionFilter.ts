import { Faction } from '../types/ww2';
import { parseDateToDay } from './time';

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

export interface SpotlightContext {
  theater?: string;
  lon?: number;
  day?: number;
}

const FINLAND_CONTINUATION_START = parseDateToDay('1941-06-25');
const FINLAND_CONTINUATION_END = parseDateToDay('1944-09-18');

export const FACTION_SPOTLIGHTS: FactionSpotlightOption[] = [
  { id: 'all', label: 'All Belligerents', shortLabel: 'All', accent: '#d4a857' },
  { id: 'western_allies', label: 'Western Allies', shortLabel: 'Allies', accent: '#5db8ff' },
  { id: 'ussr', label: 'Soviet Union', shortLabel: 'USSR', accent: '#5ee8a7' },
  { id: 'axis_europe', label: 'Germany & Italy', shortLabel: 'Euro Axis', accent: '#ff7075' },
  { id: 'japan', label: 'Imperial Japan', shortLabel: 'Japan', accent: '#ff9c59' },
  { id: 'china', label: 'China & Allies Asia', shortLabel: 'China', accent: '#ebd07a' },
];

function isAsiaPacificSpotlightContext(ctx: SpotlightContext): boolean {
  if (typeof ctx.lon === 'number' && Number.isFinite(ctx.lon)) {
    const wrapped = ((((ctx.lon + 180) % 360) + 360) % 360) - 180;
    return wrapped >= 68 || wrapped <= -140;
  }
  if (ctx.theater) {
    const t = ctx.theater.toLowerCase();
    if (
      t.includes('china') ||
      t.includes('asia') ||
      t.includes('pacific') ||
      t.includes('burma') ||
      t.includes('india') ||
      t.includes('malaya') ||
      t.includes('japan') ||
      t.includes('manchuria')
    ) {
      return true;
    }
    if (
      t.includes('europe') ||
      t.includes('west') ||
      t.includes('east') ||
      t.includes('africa') ||
      t.includes('med') ||
      t.includes('atlantic') ||
      t.includes('normandy') ||
      t.includes('italy') ||
      t.includes('balkan')
    ) {
      return false;
    }
  }
  return true;
}

export function matchesFactionSpotlight(
  faction: Faction,
  spotlight: FactionSpotlight,
  ctx?: SpotlightContext
): boolean {
  if (spotlight === 'all') return true;
  if (spotlight === 'axis_europe') {
    if (faction === 'germany' || faction === 'italy') return true;
    if (faction === 'finland') {
      if (ctx?.day !== undefined && Number.isFinite(ctx.day)) {
        return ctx.day >= FINLAND_CONTINUATION_START && ctx.day <= FINLAND_CONTINUATION_END;
      }
      return true;
    }
    return false;
  }
  if (spotlight === 'western_allies') {
    if (
      faction === 'finland' &&
      ctx?.day !== undefined &&
      Number.isFinite(ctx.day) &&
      ctx.day > FINLAND_CONTINUATION_END
    ) {
      return true;
    }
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
  if (spotlight === 'china') {
    if (faction === 'china') return true;
    if (
      faction === 'usa' ||
      faction === 'uk' ||
      faction === 'canada' ||
      faction === 'australia' ||
      faction === 'allies'
    ) {
      return ctx ? isAsiaPacificSpotlightContext(ctx) : true;
    }
    return false;
  }
  return true;
}

/**
 * Returns opacity multiplier (1.0 when matching spotlight, 0.16 dimmed silhouette otherwise).
 */
export function getSpotlightAlpha(
  faction: Faction,
  spotlight: FactionSpotlight,
  ctx?: SpotlightContext
): number {
  return matchesFactionSpotlight(faction, spotlight, ctx) ? 1.0 : 0.16;
}
