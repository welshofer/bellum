import { BattleEvent, MilitaryUnit, SelectedEntity } from '../types/ww2';
import { getIslandStateAtDay } from '../data/pacificIslands';
import {
  CartographicPalette,
  getBattleVictorColors,
  getFactionColors,
  getIslandNodeColors,
} from '../utils/colors';
import { FactionSpotlight, getBattleSpotlightAlpha, getSpotlightAlpha } from '../utils/factionFilter';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { BakedGlobalAtlas } from './bakedAtlas';
import { computePriorityBattleLabelBox, HitTarget } from './drawOverlays';
import { ScreenLabelBox, tryPlaceScreenLabelBox } from './geometry';
import { isWorldWrapSeam } from './projection';

export interface OdysseyLabelCandidate {
  x: number;
  y: number;
  width: number;
  isEndpoint: boolean;
  isCurrent: boolean;
}

export interface OdysseyPillStyle {
  fontPx: number;
  pillH: number;
  pillYOffset: number;
  pillBg: string;
  reachedStroke: string;
  futureStroke: string;
  reachedText: string;
  futureText: string;
  strokeWidth: number;
  trailStrokeBoost: number;
}

/**
 * Resolves theme-synchronized typography, pill geometry, and colors for selected unit
 * odyssey YYYY-MM milestone labels across Obsidian, Archival Parchment, and Projector themes.
 */
export function resolveOdysseyPillStyle(mapTheme: MapThemeId = 'obsidian'): OdysseyPillStyle {
  const theme = getMapTheme(mapTheme);
  const fontPx = Number((8.5 * theme.labelFontScale).toFixed(1));
  const pillH = Math.round(13 * theme.labelFontScale);
  const pillYOffset = pillH + 6;
  return {
    fontPx,
    pillH,
    pillYOffset,
    pillBg: theme.pillBg,
    reachedStroke: theme.pillBorder,
    futureStroke: mapTheme === 'parchment' ? 'rgba(186, 174, 150, 0.52)' : 'rgba(140, 185, 235, 0.52)',
    reachedText: theme.pillText,
    futureText: theme.citySecondary,
    strokeWidth: Number((0.8 * theme.strokeBoost).toFixed(2)),
    trailStrokeBoost: theme.strokeBoost,
  };
}

/**
 * Selects non-overlapping YYYY-MM milestone date pills along a selected unit's odyssey path,
 * giving highest priority to the currently reached milestone and route endpoints.
 * When `externalPlaced` is provided, also deconflicts against and records into shared map `placedLabels`.
 */
export function selectVisibleOdysseyLabels(
  candidates: readonly OdysseyLabelCandidate[],
  pad = 2,
  externalPlaced?: ScreenLabelBox[],
  pillH = 12,
  pillYOffset = 18
): boolean[] {
  const visible = new Array<boolean>(candidates.length).fill(false);
  const placed: ScreenLabelBox[] = externalPlaced ?? [];
  const order: number[] = [];
  for (let i = 0; i < candidates.length; i++) {
    if (candidates[i].isCurrent) order.push(i);
  }
  for (let i = 0; i < candidates.length; i++) {
    if (!candidates[i].isCurrent && candidates[i].isEndpoint) order.push(i);
  }
  for (let i = 0; i < candidates.length; i++) {
    if (!candidates[i].isCurrent && !candidates[i].isEndpoint) order.push(i);
  }

  for (let k = 0; k < order.length; k++) {
    const idx = order[k];
    const c = candidates[idx];
    const box: ScreenLabelBox = {
      x: c.x - c.width * 0.5,
      y: c.y - pillYOffset,
      w: c.width,
      h: pillH,
    };
    if (tryPlaceScreenLabelBox(box, placed, pad)) {
      visible[idx] = true;
    }
  }
  return visible;
}

export interface DrawOdysseyParams {
  ctx: CanvasRenderingContext2D;
  unit: MilitaryUnit;
  cachedWps: { day: number; worldPt: [number, number] }[];
  day: number;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  placedLabels?: ScreenLabelBox[];
  overlayTileShifts: number[];
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, pad?: number) => boolean;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
}

/**
 * Draws the complete multi-year campaign journey trail & dated milestone pins for the selected unit.
 */
export function drawSelectedUnitOdyssey({
  ctx,
  unit,
  cachedWps,
  day,
  palette = 'classic',
  mapTheme = 'obsidian',
  placedLabels,
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
}: DrawOdysseyParams): void {
  if (cachedWps.length < 2) return;
  const factionColors = getFactionColors(palette);
  const fCol = factionColors[unit.faction] || factionColors.allies;
  const pillStyle = resolveOdysseyPillStyle(mapTheme);

  for (const shift of overlayTileShifts) {
    let anyVisible = false;
    for (let i = 0; i < cachedWps.length; i++) {
      const sp = toScreenShift(cachedWps[i].worldPt, shift);
      if (onScreen(sp[0], sp[1], 80)) {
        anyVisible = true;
        break;
      }
    }
    if (!anyVisible) continue;

    ctx.save();
    let prevSp = toScreenShift(cachedWps[0].worldPt, shift);
    for (let i = 0; i < cachedWps.length - 1; i++) {
      const a = cachedWps[i];
      const b = cachedWps[i + 1];
      const nextSp = toScreenShift(b.worldPt, shift);
      if (!isWorldWrapSeam(a.worldPt[0], b.worldPt[0])) {
        const isPast = b.day <= day;
        ctx.beginPath();
        ctx.moveTo(prevSp[0], prevSp[1]);
        ctx.lineTo(nextSp[0], nextSp[1]);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(8, 12, 18, 0.72)';
        ctx.lineWidth = (isPast ? 5.2 : 3.4) * pillStyle.trailStrokeBoost;
        ctx.setLineDash(isPast ? [] : [6, 5]);
        ctx.stroke();

        ctx.strokeStyle = isPast ? '#ffe082' : fCol.border;
        ctx.globalAlpha = isPast ? 0.92 : 0.65;
        ctx.lineWidth = (isPast ? 2.6 : 1.7) * pillStyle.trailStrokeBoost;
        ctx.stroke();
      }
      prevSp = nextSp;
    }

    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    let currentIdx = -1;
    for (let i = 0; i < cachedWps.length; i++) {
      if (cachedWps[i].day <= day) currentIdx = i;
    }

    ctx.font = `700 ${pillStyle.fontPx}px "IBM Plex Mono", monospace`;
    const labelCandidates: OdysseyLabelCandidate[] = [];
    const pinDrawData: {
      sp: [number, number];
      isReached: boolean;
      yrMo: string;
      tw: number;
      candIdx: number;
    }[] = [];

    for (let i = 0; i < cachedWps.length; i++) {
      const wp = cachedWps[i];
      const sp = toScreenShift(wp.worldPt, shift);
      if (!onScreen(sp[0], sp[1], 24)) continue;
      const isReached = wp.day <= day;
      const yrMo = unit.waypoints[i]?.date.slice(0, 7) || '';
      const tw = yrMo ? measureCached(ctx, yrMo) + 8 : 0;
      let candIdx = -1;
      if (yrMo) {
        candIdx = labelCandidates.length;
        labelCandidates.push({
          x: sp[0],
          y: sp[1],
          width: tw,
          isEndpoint: i === 0 || i === cachedWps.length - 1,
          isCurrent: i === currentIdx,
        });
      }
      pinDrawData.push({ sp, isReached, yrMo, tw, candIdx });
    }

    const visibleLabels = selectVisibleOdysseyLabels(
      labelCandidates,
      2,
      placedLabels,
      pillStyle.pillH,
      pillStyle.pillYOffset
    );
    for (let i = 0; i < pinDrawData.length; i++) {
      const { sp, isReached, yrMo, tw, candIdx } = pinDrawData[i];
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], isReached ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isReached ? '#ffe082' : '#0f1722';
      ctx.fill();
      ctx.strokeStyle = isReached ? '#0b1017' : fCol.border;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (yrMo && candIdx >= 0 && visibleLabels[candIdx]) {
        const pillTop = sp[1] - pillStyle.pillYOffset;
        ctx.fillStyle = pillStyle.pillBg;
        ctx.beginPath();
        ctx.roundRect(sp[0] - tw / 2, pillTop, tw, pillStyle.pillH, 3);
        ctx.fill();
        ctx.strokeStyle = isReached ? pillStyle.reachedStroke : pillStyle.futureStroke;
        ctx.lineWidth = pillStyle.strokeWidth;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isReached ? pillStyle.reachedText : pillStyle.futureText;
        ctx.fillText(yrMo, sp[0], pillTop + pillStyle.pillH * 0.5);
      }
    }
    ctx.restore();
  }
}

export const PACIFIC_ISLAND_HIT_MIN_ZOOM = 0.72;
export const PACIFIC_ISLAND_LABEL_MIN_ZOOM = 1.5;
export const PACIFIC_ISLAND_CONTESTED_LABEL_MIN_ZOOM = 1.1;

/**
 * Determines whether a Pacific island node should draw its on-map text label at zoom `k`.
 */
export function shouldLabelPacificIsland(
  k: number,
  isContested: boolean,
  isSelected: boolean
): boolean {
  if (isSelected) return true;
  if (!Number.isFinite(k)) return false;
  return isContested
    ? k >= PACIFIC_ISLAND_CONTESTED_LABEL_MIN_ZOOM
    : k >= PACIFIC_ISLAND_LABEL_MIN_ZOOM;
}

export interface DrawIslandsParams {
  ctx: CanvasRenderingContext2D;
  baked: BakedGlobalAtlas;
  selected: SelectedEntity;
  day: number;
  animSec: number;
  k: number;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  factionSpotlight?: FactionSpotlight;
  labelsEnabled?: boolean;
  overlayTileShifts: number[];
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, pad?: number) => boolean;
  measureCached?: (ctx: CanvasRenderingContext2D, text: string) => number;
  hits: HitTarget[];
  placedLabels?: ScreenLabelBox[];
}

/**
 * Draws Pacific island-by-island control nodes with colorblind palette sync,
 * faction spotlight attenuation, contested battle pulses, zoom-gated deconflicted
 * labels, and Pacific-zoom click targets.
 */
export function drawPacificIslandNodes({
  ctx,
  baked,
  selected,
  day,
  animSec,
  k,
  palette = 'classic',
  mapTheme = 'obsidian',
  factionSpotlight = 'all',
  labelsEnabled = false,
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  hits,
  placedLabels,
}: DrawIslandsParams): boolean {
  let drewAnimated = false;
  const islandCols = getIslandNodeColors(palette);
  const theme = getMapTheme(mapTheme);
  const labelFontPx = Number((8.5 * theme.labelFontScale).toFixed(1));
  const labelH = Math.round(11 * theme.labelFontScale);
  for (const item of baked.pacificIslands) {
    const ist = getIslandStateAtDay(item.node, day);
    const isIslandSel = selected?.kind === 'island' && selected.data.id === item.node.id;
    const isContested = ist.owner === 'contested';
    const fillCol =
      ist.owner === 'japan'
        ? islandCols.japan
        : isContested
        ? islandCols.contested
        : islandCols.allies;
    const nodeSpotAlpha = isIslandSel
      ? 1
      : isContested
      ? Math.max(
          getSpotlightAlpha('japan', factionSpotlight, { theater: 'pacific', lon: item.node.lon, day }),
          getSpotlightAlpha('usa', factionSpotlight, { theater: 'pacific', lon: item.node.lon, day })
        )
      : getSpotlightAlpha(ist.owner === 'japan' ? 'japan' : 'usa', factionSpotlight, {
          theater: 'pacific',
          lon: item.node.lon,
          day,
        });

    for (const shift of overlayTileShifts) {
      const sp = toScreenShift(item.pt, shift);
      if (!onScreen(sp[0], sp[1], 24)) continue;

      ctx.save();
      ctx.globalAlpha = nodeSpotAlpha;
      ctx.translate(sp[0], sp[1]);
      if (isIslandSel) {
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      if (isContested) {
        drewAnimated = true;
        const pulse = (animSec * 1.9) % 1;
        ctx.beginPath();
        ctx.arc(0, 0, 6 + pulse * 12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${islandCols.contestedPulseRgb}, ${(1 - pulse) * 0.92})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, isContested ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(9, 15, 24, 0.85)';
      ctx.fill();
      ctx.strokeStyle = isIslandSel ? '#ffffff' : fillCol;
      ctx.lineWidth = isContested || isIslandSel ? 2.2 : 1.7;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, isContested ? 2.4 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.restore();

      if (
        labelsEnabled &&
        measureCached &&
        placedLabels &&
        (isIslandSel || nodeSpotAlpha >= 0.5) &&
        shouldLabelPacificIsland(k, isContested, isIslandSel)
      ) {
        const font = `${isContested || isIslandSel ? 700 : 600} ${labelFontPx}px "Inter", sans-serif`;
        ctx.font = font;
        const tw = measureCached(ctx, item.node.name);
        const lx = sp[0] + (isContested || isIslandSel ? 9 : 7);
        const ly = sp[1];
        const box: ScreenLabelBox = {
          x: lx,
          y: ly - labelH * 0.5,
          w: tw + 2,
          h: labelH,
        };
        const placed = tryPlaceScreenLabelBox(box, placedLabels, 2);
        if (placed || isIslandSel) {
          if (!placed && isIslandSel) placedLabels.push(box);
          ctx.save();
          ctx.font = font;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme.cityHalo;
          ctx.fillText(item.node.name, lx + 1, ly + 1);
          ctx.fillStyle = isIslandSel
            ? '#ffe082'
            : isContested
            ? '#fff0bd'
            : theme.citySecondary;
          ctx.fillText(item.node.name, lx, ly);
          ctx.restore();
        }
      }

      if (k >= PACIFIC_ISLAND_HIT_MIN_ZOOM) {
        hits.push({
          kind: 'island',
          x: sp[0],
          y: sp[1],
          r: 12,
          label: `${item.node.name} — ${
            ist.owner === 'japan'
              ? 'IMPERIAL JAPAN'
              : ist.owner === 'contested'
              ? 'CONTESTED BATTLE!'
              : 'ALLIED CONTROL'
          }`,
          sub: ist.note,
          entity: {
            kind: 'island',
            data: item.node,
          },
        });
      }
    }
  }
  return drewAnimated;
}

export interface DrawBattlesParams {
  ctx: CanvasRenderingContext2D;
  baked: BakedGlobalAtlas;
  selected: SelectedEntity;
  day: number;
  animSec: number;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  factionSpotlight?: FactionSpotlight;
  labelsEnabled?: boolean;
  overlayTileShifts: number[];
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, pad?: number) => boolean;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
  hits: HitTarget[];
  placedLabels?: ScreenLabelBox[];
}

const BATTLE_AURA_SPRITE_CACHE = new Map<string, HTMLCanvasElement>();

function getBattleAuraSprite(colorStop0: string, auraR: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${colorStop0}|${auraR}`;
  const cached = BATTLE_AURA_SPRITE_CACHE.get(key);
  if (cached) return cached;
  const size = auraR * 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(auraR, auraR, 2, auraR, auraR, auraR);
  grad.addColorStop(0, colorStop0);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(auraR, auraR, auraR, 0, Math.PI * 2);
  g.fill();
  BATTLE_AURA_SPRITE_CACHE.set(key, canvas);
  return canvas;
}

export type BattleVictorPalette = ReturnType<typeof getBattleVictorColors>;

/**
 * Resolves marker fill, aura sprite stop, and pulse ring RGB for a battle or summit event,
 * ensuring political summits and contested battles get warm gold/amber styling instead of Allied blue.
 */
export function resolveBattleMarkerStyle(
  ev: Pick<BattleEvent, 'type' | 'victor'>,
  victorCols: BattleVictorPalette
): { fill: string; aura: string; pulseRgb: string } {
  if (ev.type === 'atomic') {
    return {
      fill: '#fff29e',
      aura: 'rgba(255, 245, 160, 0.55)',
      pulseRgb: '255, 240, 140',
    };
  }
  if (ev.type === 'political' || ev.victor === 'political') {
    return {
      fill: '#d4a857',
      aura: 'rgba(235, 195, 92, 0.48)',
      pulseRgb: '235, 195, 92',
    };
  }
  if (ev.victor === 'contested') {
    return {
      fill: '#f5b84c',
      aura: 'rgba(245, 184, 76, 0.48)',
      pulseRgb: '245, 184, 76',
    };
  }
  if (ev.victor === 'axis') {
    return {
      fill: victorCols.axisFill,
      aura: victorCols.axisAura,
      pulseRgb: victorCols.axisPulseRgb,
    };
  }
  if (ev.victor === 'ussr') {
    return {
      fill: victorCols.ussrFill,
      aura: victorCols.ussrAura,
      pulseRgb: victorCols.ussrPulseRgb,
    };
  }
  return {
    fill: victorCols.alliesFill,
    aura: victorCols.alliesAura,
    pulseRgb: victorCols.alliesPulseRgb,
  };
}

/**
 * Traces either a 45°-rotated diplomatic diamond for political summits/treaties
 * or a 16-vertex starburst for military, naval, air, and atomic battles.
 */
export function traceBattleMarkerShape(
  ctx: Pick<CanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath'>,
  type: BattleEvent['type'],
  r: number
): void {
  ctx.beginPath();
  if (type === 'political') {
    const d = r * 1.18;
    ctx.moveTo(0, -d);
    ctx.lineTo(d, 0);
    ctx.lineTo(0, d);
    ctx.lineTo(-d, 0);
    ctx.closePath();
    return;
  }
  for (let i = 0; i < 16; i++) {
    const rad = i % 2 === 0 ? r * 1.25 : r * 0.58;
    const a = (i * Math.PI) / 8;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
}

/**
 * Determines whether a battle marker may render a screen-space name pill.
 * The currently selected battle stays labeled while active; non-selected active
 * battles respect both faction spotlight and the Map Labels layer toggle.
 */
export function shouldShowBattleLabelPill(
  active: boolean,
  isSelected: boolean,
  spotAlpha: number,
  labelsEnabled = true
): boolean {
  if (!active) return false;
  if (isSelected) return true;
  return labelsEnabled && spotAlpha >= 0.5;
}

/**
 * Draws global battle & turning-point starbursts, 45°-rotated diplomatic diamonds, atomic glows,
 * elevation drop shadows, and deconflicted labels in 3-tier z-order: faded recent -> active -> selected.
 */
export function drawBattleMarkers({
  ctx,
  baked,
  selected,
  day,
  animSec,
  palette = 'classic',
  mapTheme = 'obsidian',
  factionSpotlight = 'all',
  labelsEnabled = true,
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  hits,
  placedLabels,
}: DrawBattlesParams): boolean {
  let drewAnimated = false;
  const victorCols = getBattleVictorColors(palette);
  const theme = getMapTheme(mapTheme);
  const pillFontPx = Number((9.5 * theme.labelFontScale).toFixed(1));
  const pillFont = `700 ${pillFontPx}px "Inter", sans-serif`;
  const pillH = Math.round(15 * theme.labelFontScale);
  const drawList: {
    ev: BattleEvent;
    sp: [number, number];
    active: boolean;
    isSelected: boolean;
    spotAlpha: number;
    zTier: 0 | 1 | 2;
  }[] = [];

  for (const item of baked.battles) {
    const active = day >= item.startDay - 4 && day <= item.endDay + 12;
    const recent = day > item.endDay + 12 && day <= item.endDay + 75;
    if (!active && !recent) continue;

    const ev = item.battle;
    const isSelected = selected?.kind === 'battle' && selected.data.id === ev.id;
    const spotAlpha = getBattleSpotlightAlpha(ev, factionSpotlight, isSelected, day);
    const zTier: 0 | 1 | 2 = isSelected ? 2 : active && spotAlpha >= 0.5 ? 1 : 0;

    for (const shift of overlayTileShifts) {
      const sp = toScreenShift(item.pt, shift);
      if (!onScreen(sp[0], sp[1], 30)) continue;
      drawList.push({ ev, sp, active, isSelected, spotAlpha, zTier });
    }
  }

  // Sort strictly by zTier (recent/dimmed -> active spotlight -> selected), then importance ascending so Tier-3 sits on top
  drawList.sort((a, b) => a.zTier - b.zTier || a.ev.importance - b.ev.importance);

  // Pre-select non-overlapping active battle label pills (selected first, then Tier-3 turning points matching spotlight)
  const placedBattlePills: ScreenLabelBox[] = placedLabels ?? [];
  const showPill = new Array<boolean>(drawList.length).fill(false);
  const pillOrder: number[] = [];
  for (let i = drawList.length - 1; i >= 0; i--) {
    if (shouldShowBattleLabelPill(drawList[i].active, drawList[i].isSelected, drawList[i].spotAlpha, labelsEnabled)) {
      pillOrder.push(i);
    }
  }
  ctx.font = pillFont;
  for (let pi = 0; pi < pillOrder.length; pi++) {
    const idx = pillOrder[pi];
    const entry = drawList[idx];
    const box = computePriorityBattleLabelBox(
      entry.sp[0],
      entry.sp[1],
      entry.ev.importance,
      measureCached(ctx, entry.ev.shortName),
      theme.labelFontScale
    );
    const placed = tryPlaceScreenLabelBox(box, placedBattlePills, 2);
    if (entry.isSelected || placed) {
      showPill[idx] = true;
      if (entry.isSelected && !placed) placedBattlePills.push(box);
    }
  }

  for (let idx = 0; idx < drawList.length; idx++) {
    const { ev, sp, active, isSelected, spotAlpha } = drawList[idx];
    const isAtomic = ev.type === 'atomic';
    const style = resolveBattleMarkerStyle(ev, victorCols);
    const inSpotlight = isSelected || spotAlpha >= 0.5;

    ctx.save();
    const baseAlpha = active || isSelected ? 1 : 0.42;
    ctx.globalAlpha = isSelected ? 1 : baseAlpha * spotAlpha;
    ctx.translate(sp[0], sp[1]);

    if (active && inSpotlight) {
      drewAnimated = true;
      const auraR = ev.importance === 3 ? 20 : 14;
      const auraSprite = getBattleAuraSprite(style.aura, auraR);
      if (auraSprite) {
        ctx.drawImage(auraSprite, -auraR, -auraR);
      }

      const p = (animSec * 1.4) % 1;
      ctx.beginPath();
      ctx.arc(0, 0, 8 + p * (isAtomic ? 24 : 16), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${style.pulseRgb}, ${(1 - p) * (isAtomic ? 0.98 : 0.92)})`;
      ctx.lineWidth = isAtomic ? 2.6 : 2;
      ctx.stroke();
    }

    const r = ev.importance === 3 ? 8.5 : 6.8;
    // Soft elevation drop shadow lifts markers cleanly off busy frontlines and terrain relief
    ctx.save();
    ctx.translate(1.2, 1.6);
    traceBattleMarkerShape(ctx, ev.type, r);
    ctx.fillStyle = 'rgba(5, 9, 15, 0.55)';
    ctx.fill();
    ctx.restore();

    traceBattleMarkerShape(ctx, ev.type, r);
    ctx.fillStyle = style.fill;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#ffffff' : '#0b1017';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.stroke();

    if (ev.type === 'political') {
      const innerD = r * 0.52;
      ctx.beginPath();
      ctx.moveTo(0, -innerD);
      ctx.lineTo(innerD, 0);
      ctx.lineTo(0, innerD);
      ctx.lineTo(-innerD, 0);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 246, 206, 0.85)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    if (active && showPill[idx]) {
      ctx.font = pillFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const txt = ev.shortName;
      const tw = measureCached(ctx, txt) + 10;
      ctx.fillStyle = theme.pillBg;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -r - (pillH + 3), tw, pillH, 3);
      ctx.fill();
      ctx.strokeStyle = isSelected
        ? '#ffe082'
        : isAtomic
        ? '#fff099'
        : theme.pillBorder;
      ctx.lineWidth = (isSelected ? 1.2 : 0.9) * theme.strokeBoost;
      ctx.stroke();
      ctx.fillStyle = isAtomic ? '#fff8cc' : theme.pillText;
      ctx.fillText(txt, 0, -r - 6);
    }
    ctx.restore();

    hits.push({
      kind: 'battle',
      x: sp[0],
      y: sp[1],
      r: active ? 16 : 10,
      priorityBias: active ? undefined : 0.16,
      label: ev.name,
      sub: `${ev.date} • ${ev.theater}`,
      entity: { kind: 'battle', data: ev },
    });
  }
  return drewAnimated;
}
