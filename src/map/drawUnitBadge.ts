import { SampledUnitState } from '../data/units';
import { CartographicPalette, getFactionColors } from '../utils/colors';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';

export interface UnitBadgeTypography {
  echelonPx: number;
  codePx: number;
  plateHeight: number;
  echelonFont: string;
  codeFont: string;
}

export interface UnitPlateStyle {
  bg: string;
  text: string;
  border: string | null;
}

/**
 * Resolves theme-synchronized fill, text, and optional Projector border colors
 * for the NATO unit shortCode plate rendered underneath each counter.
 */
export function resolveUnitPlateStyle(
  mapTheme: MapThemeId = 'obsidian',
  isDeception = false
): UnitPlateStyle {
  const theme = getMapTheme(mapTheme);
  return {
    bg: theme.pillBg,
    text: isDeception ? '#ffe082' : theme.pillText,
    border: theme.id === 'projector' ? theme.pillBorder : null,
  };
}

/**
 * Returns legible NATO counter echelon and short-code typography scaled up
 * for High-Contrast Projector classroom displays while preserving crisp obsidian/parchment sizing.
 */
export function resolveUnitBadgeTypography(mapTheme: MapThemeId = 'obsidian'): UnitBadgeTypography {
  if (mapTheme === 'projector') {
    return {
      echelonPx: 10,
      codePx: 10,
      plateHeight: 13.5,
      echelonFont: '700 10px "IBM Plex Mono", monospace',
      codeFont: '700 10px "IBM Plex Mono", monospace',
    };
  }
  return {
    echelonPx: 8.5,
    codePx: 8.5,
    plateHeight: 12,
    echelonFont: '700 8.5px "IBM Plex Mono", monospace',
    codeFont: '600 8.5px "IBM Plex Mono", monospace',
  };
}

export interface DrawUnitBadgeParams {
  ctx: CanvasRenderingContext2D;
  su: SampledUnitState;
  x: number;
  y: number;
  isSelected: boolean;
  isDeception: boolean;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
}

function rayExitDistanceAABB(
  ux: number,
  uy: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): number {
  let txMin: number;
  let txMax: number;
  if (Math.abs(ux) > 1e-6) {
    const t1 = minX / ux;
    const t2 = maxX / ux;
    txMin = Math.min(t1, t2);
    txMax = Math.max(t1, t2);
  } else {
    if (0 < minX || 0 > maxX) return 0;
    txMin = -Infinity;
    txMax = Infinity;
  }

  let tyMin: number;
  let tyMax: number;
  if (Math.abs(uy) > 1e-6) {
    const t1 = minY / uy;
    const t2 = maxY / uy;
    tyMin = Math.min(t1, t2);
    tyMax = Math.max(t1, t2);
  } else {
    if (0 < minY || 0 > maxY) return 0;
    tyMin = -Infinity;
    tyMax = Infinity;
  }

  const tEnter = Math.max(txMin, tyMin);
  const tExit = Math.min(txMax, tyMax);
  return tExit > 0 && tEnter <= tExit ? tExit : 0;
}

/**
 * Computes directional heading chevron angle (canvas radians) and radial clearance
 * outside the NATO counter body, echelon marker (north), and wide shortCode plate (south).
 */
export function computeUnitChevronOffset(
  headingDeg: number,
  cw: number,
  ch: number,
  plateWidth = 0,
  plateHeight = 12,
  echelonHeight = 11
): { rad: number; distR: number } {
  const rad = (-headingDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const bodyHalfW = cw * 0.5 + 3;
  const bodyHalfH = ch * 0.5 + 2;
  const plateHalfW = Math.max(cw, plateWidth) * 0.5 + 3;

  const dBody = rayExitDistanceAABB(ux, uy, -bodyHalfW, bodyHalfW, -bodyHalfH, bodyHalfH);
  const dEchelon = rayExitDistanceAABB(ux, uy, -cw * 0.5, cw * 0.5, -ch * 0.5 - echelonHeight, -ch * 0.5);
  const dPlate = rayExitDistanceAABB(ux, uy, -plateHalfW, plateHalfW, ch * 0.5 + 1, ch * 0.5 + 2.5 + plateHeight);
  return { rad, distR: Math.max(dBody, dEchelon, dPlate) + 2 };
}

/**
 * Draws a crisp NATO/WWII military unit badge (ground, panzer, airborne, mountain,
 * carrier flat-top, battleship, U-boat, convoy, or bomber/fighter) with heading chevron & code plate.
 */
export function drawMilitaryUnitBadge({
  ctx,
  su,
  x,
  y,
  isSelected,
  isDeception,
  palette = 'classic',
  mapTheme = 'obsidian',
  measureCached,
}: DrawUnitBadgeParams): void {
  const factionColors = getFactionColors(palette);
  const theme = getMapTheme(mapTheme);
  const typo = resolveUnitBadgeTypography(mapTheme);
  const plateStyle = resolveUnitPlateStyle(mapTheme, isDeception);
  const fCol = factionColors[su.unit.faction] || factionColors.allies;
  const cw = isSelected ? 32 : 28;
  const ch = isSelected ? 21 : 18;

  ctx.save();
  ctx.translate(x, y);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(-cw / 2 + 1.5, -ch / 2 + 2, cw, ch, 3);
  ctx.fill();

  // Counter body
  ctx.fillStyle = isDeception ? 'rgba(32, 46, 66, 0.82)' : fCol.bg;
  ctx.strokeStyle = isSelected ? '#ffe082' : isDeception ? '#f5cb5c' : fCol.border;
  ctx.lineWidth = isSelected ? 2.3 : 1.4;
  if (isDeception) ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 3);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Echelon marker above counter (stroked with theme halo for legibility over desert/bright terrain)
  ctx.font = typo.echelonFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.strokeStyle = theme.cityHalo;
  ctx.lineWidth = 2.2 * theme.strokeBoost;
  ctx.lineJoin = 'round';
  ctx.strokeText(su.unit.echelon, 0, -ch / 2 - 1);
  ctx.lineJoin = 'miter';
  ctx.fillStyle = isSelected ? '#ffe082' : fCol.border;
  ctx.fillText(su.unit.echelon, 0, -ch / 2 - 1);

  // Branch symbol inside counter
  ctx.strokeStyle = fCol.text;
  ctx.fillStyle = fCol.text;
  ctx.lineWidth = 1.3;
  const br = su.unit.branch;
  if (br === 'panzer' || br === 'mechanized') {
    ctx.beginPath();
    ctx.roundRect(-8, -4.2, 16, 8.4, 4.2);
    ctx.stroke();
    if (br === 'mechanized') {
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.lineTo(10, 6);
      ctx.moveTo(10, -6);
      ctx.lineTo(-10, 6);
      ctx.stroke();
    }
  } else if (br === 'infantry' || br === 'fortress') {
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(10, 6);
    ctx.moveTo(10, -6);
    ctx.lineTo(-10, 6);
    ctx.stroke();
    if (br === 'fortress') ctx.fillRect(-3.5, -3.5, 7, 7);
  } else if (br === 'airborne') {
    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.quadraticCurveTo(-4.5, -5, 0, 1);
    ctx.quadraticCurveTo(4.5, -5, 9, 2);
    ctx.stroke();
  } else if (br === 'mountain') {
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(0, -5);
    ctx.lineTo(7, 5);
    ctx.closePath();
    ctx.fill();
  } else if (br === 'uboat' || br === 'submarine') {
    ctx.beginPath();
    ctx.ellipse(0, 2, 9.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, -4.5, 4, 4);
    ctx.fillRect(0, -7, 1.2, 3);
  } else if (br === 'carrier') {
    ctx.fillRect(-10.5, 0, 21, 3);
    ctx.beginPath();
    ctx.moveTo(-9, 3);
    ctx.lineTo(9, 3);
    ctx.lineTo(7, 6);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(3, -4.5, 3.5, 4.5);
    ctx.fillRect(-7, -2.5, 6, 1.5);
  } else if (br === 'battleship' || br === 'naval_fleet') {
    ctx.beginPath();
    ctx.moveTo(-10, 1.5);
    ctx.lineTo(10, 1.5);
    ctx.lineTo(7.5, 5);
    ctx.lineTo(-8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-5, -3.5, 9, 5);
    ctx.fillRect(-1.5, -6.5, 3, 3);
  } else if (br === 'convoy' || br === 'troopship') {
    ctx.beginPath();
    ctx.moveTo(-9.5, 1.5);
    ctx.lineTo(9.5, 1.5);
    ctx.lineTo(7.5, 5);
    ctx.lineTo(-7.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-5, -4, 3, 5);
    ctx.fillRect(1, -4, 3, 5);
  } else if (br === 'bomber' || br === 'fighter') {
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(2, -1);
    ctx.lineTo(9, 1);
    ctx.lineTo(2, 2.5);
    ctx.lineTo(0, 6);
    ctx.lineTo(-2, 2.5);
    ctx.lineTo(-9, 1);
    ctx.lineTo(-2, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 0.5);
  }

  // Short code tag underneath counter
  ctx.font = typo.codeFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tag = su.unit.shortCode;
  const tw = measureCached(ctx, tag) + 7;
  ctx.fillStyle = plateStyle.bg;
  ctx.fillRect(-tw / 2, ch / 2 + 2, tw, typo.plateHeight);
  if (plateStyle.border) {
    ctx.strokeStyle = plateStyle.border;
    ctx.lineWidth = 0.85 * theme.strokeBoost;
    ctx.strokeRect(-tw / 2, ch / 2 + 2, tw, typo.plateHeight);
  }
  ctx.fillStyle = plateStyle.text;
  ctx.fillText(tag, 0, ch / 2 + 3.5);

  // Crisp directional heading chevron drawn AFTER counter & code plate so southward/northward arrows stay unoccluded
  if (su.isMoving) {
    const { rad, distR } = computeUnitChevronOffset(
      su.headingDeg,
      cw,
      ch,
      tw,
      typo.plateHeight,
      typo.echelonPx + 2.5
    );
    ctx.save();
    ctx.rotate(rad);
    ctx.fillStyle = isSelected ? '#ffe082' : fCol.border;
    ctx.strokeStyle = 'rgba(8, 12, 18, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(distR + 5.5, 0);
    ctx.lineTo(distR - 0.5, -3.6);
    ctx.lineTo(distR - 0.5, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
