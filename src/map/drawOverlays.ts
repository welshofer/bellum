import { LayerVisibility, SelectedEntity } from '../types/ww2';
import {
  CartographicPalette,
  getFactionColors,
  getGhostOutlineColor,
  getOverlayAccentColors,
} from '../utils/colors';
import { FactionSpotlight, getSpotlightAlpha } from '../utils/factionFilter';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { clamp, lerp } from '../utils/time';
import type { BakedGlobalAtlas } from './bakedAtlas';
import {
  BOB_END,
  BOB_START,
  GhostBenchmarkId,
  WorldEraFlags,
  isDayInInclusiveRange,
  resolveWorldEraFlags,
} from './constants';
import {
  ScreenLabelBox,
  WorldBBox,
  bboxesIntersect,
  isPointInBBox,
  samplePolylineAtFraction,
  traceSmoothClosedSpline,
  tryPlaceScreenLabelBox,
} from './geometry';

export type HistoricalHighlightKind =
  | 'ger1938'
  | 'pol1938'
  | 'rom1938'
  | 'fin1938'
  | 'modern+karafuto'
  | 'modern+transylvania'
  | 'modern';

/**
 * Maps a country ISO ID and era flags to the exact historical border path(s)
 * matching drawWorldBase.ts so hover and selection outlines never cut across
 * Bessarabia, Finnish Karelia, Japanese Karafuto/Kurils, or Northern Transylvania.
 */
export function resolveHistoricalHighlightKind(
  countryId: string,
  era: Pick<
    WorldEraFlags,
    'isPostWarEurope' | 'prePolPartition' | 'preBessarabia' | 'preWinterWarEnd' | 'hasKarafutoJapan' | 'hasViennaTransylvania'
  >
): HistoricalHighlightKind {
  if (countryId === '392' && era.hasKarafutoJapan) return 'modern+karafuto';
  if (!era.isPostWarEurope) {
    if (countryId === '276') return 'ger1938';
    if (countryId === '616' && era.prePolPartition) return 'pol1938';
    if (countryId === '642' && era.preBessarabia) return 'rom1938';
    if (countryId === '246' && era.preWinterWarEnd) return 'fin1938';
    if (countryId === '348' && era.hasViennaTransylvania) return 'modern+transylvania';
  }
  return 'modern';
}

export function isPolylineInViewBox(
  pts: readonly [number, number][],
  viewBox: WorldBBox,
  pad = 0
): boolean {
  if (pts.length === 0) return false;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0];
    const y = pts[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return (
    minX - pad <= viewBox[2] &&
    maxX + pad >= viewBox[0] &&
    minY - pad <= viewBox[3] &&
    maxY + pad >= viewBox[1]
  );
}

/**
 * Tests whether the convex-hull bounding box of a quadratic Bezier air corridor
 * `(origin, control, target)` intersects the active tile viewport so zoomed-in visible
 * mid-arcs remain hoverable/clickable even when all three control points lie off-screen.
 */
export function isQuadraticArcInViewBox(
  origin: readonly [number, number],
  control: readonly [number, number],
  target: readonly [number, number],
  viewBox: WorldBBox,
  pad = 0
): boolean {
  const minX = Math.min(origin[0], control[0], target[0]) - pad;
  const minY = Math.min(origin[1], control[1], target[1]) - pad;
  const maxX = Math.max(origin[0], control[0], target[0]) + pad;
  const maxY = Math.max(origin[1], control[1], target[1]) + pad;
  return minX <= viewBox[2] && maxX >= viewBox[0] && minY <= viewBox[3] && maxY >= viewBox[1];
}

export interface IndexableCountryFeature {
  profile: { id: string } | null | undefined;
}

export type ProfiledCountryFeature<T extends IndexableCountryFeature> = Omit<T, 'profile'> & {
  profile: NonNullable<T['profile']>;
};

/**
 * Pre-indexes profiled country polygons into a compact array (skipping unprofiled shapes)
 * and an O(1) lookup map keyed by profile.id (preserving multi-polygon blocs like USSR/Yugoslavia).
 */
export function indexBakedCountries<T extends IndexableCountryFeature>(
  countries: readonly T[]
): {
  profiledCountries: ProfiledCountryFeature<T>[];
  countriesByProfileId: Map<string, ProfiledCountryFeature<T>[]>;
} {
  const profiledCountries: ProfiledCountryFeature<T>[] = [];
  const countriesByProfileId = new Map<string, ProfiledCountryFeature<T>[]>();
  for (const c of countries) {
    if (!c.profile) continue;
    const profiled = c as ProfiledCountryFeature<T>;
    profiledCountries.push(profiled);
    const bucket = countriesByProfileId.get(profiled.profile.id);
    if (bucket) {
      bucket.push(profiled);
    } else {
      countriesByProfileId.set(profiled.profile.id, [profiled]);
    }
  }
  return { profiledCountries, countriesByProfileId };
}

/**
 * Computes zoom-invariant world-space quadratic Bezier lift for strategic air arcs.
 */
export function computeAirArcLift(distWorld: number, targetIndex: number): number {
  const safeDist = Number.isFinite(distWorld) && distWorld > 0 ? distWorld : 0;
  return (targetIndex % 2 === 0 ? -1 : 1) * Math.min(safeDist * 0.16, 36);
}

/**
 * Computes the world-space quadratic Bezier control point for a strategic air arc
 * so baked atlas precomputation and canvas rendering share identical curve geometry.
 */
export function computeAirArcControlPoint(
  originPt: readonly [number, number],
  targetPt: readonly [number, number],
  targetIndex: number
): [number, number] {
  const mx = (originPt[0] + targetPt[0]) / 2;
  const my = (originPt[1] + targetPt[1]) / 2;
  const dx = targetPt[0] - originPt[0];
  const dy = targetPt[1] - originPt[1];
  const dist = Math.hypot(dx, dy) || 1;
  const curveLift = computeAirArcLift(dist, targetIndex);
  return [mx - (dy / dist) * curveLift, my + (dx / dist) * curveLift];
}

export interface WorldHitTransform {
  tx: number;
  ty: number;
  k: number;
  shift: number;
}

export interface HitTarget {
  kind:
    | 'annotation'
    | 'unit'
    | 'battle'
    | 'fortification'
    | 'air'
    | 'naval'
    | 'postwar_zone'
    | 'island'
    | 'landmark'
    | 'uk_site'
    | 'pocket'
    | 'arrow';
  x: number;
  y: number;
  r: number;
  label: string;
  sub: string;
  entity: SelectedEntity;
  polyline?: [number, number][];
  polygon?: [number, number][];
  worldPolyline?: readonly [number, number][];
  worldPolygon?: [number, number][];
  worldTransform?: WorldHitTransform;
  priorityBias?: number;
}

export interface PriorityBattlePillSpec {
  x: number;
  y: number;
  importance: 1 | 2 | 3;
  textWidth: number;
  selected?: boolean;
}

export interface PriorityPinLabelSpec {
  x: number;
  y: number;
  textWidth: number;
}

/**
 * Computes the canonical primary screen-space pill box for a classroom map pin,
 * keeping a consistent gap above the numbered pin head across all theme font scales.
 */
export function computePriorityPinLabelBox(
  x: number,
  y: number,
  textWidth: number,
  labelFontScale = 1.0
): ScreenLabelBox {
  const scale = Number.isFinite(labelFontScale) && labelFontScale > 0 ? labelFontScale : 1.0;
  const pw = textWidth + 12;
  const ph = Math.round(18 * scale);
  return {
    x: x - pw * 0.5,
    y: y - 31 - ph,
    w: pw,
    h: ph,
  };
}

/**
 * Computes the canonical primary screen-space pill box for an active battle marker,
 * matching drawBattleMarkers pill height and vertical clearance across all theme scales.
 */
export function computePriorityBattleLabelBox(
  x: number,
  y: number,
  importance: 1 | 2 | 3,
  textWidth: number,
  labelFontScale = 1.0
): ScreenLabelBox {
  const scale = Number.isFinite(labelFontScale) && labelFontScale > 0 ? labelFontScale : 1.0;
  const r = importance === 3 ? 8.5 : 6.8;
  const pillH = Math.round(15 * scale);
  const tw = textWidth + 10;
  return {
    x: x - tw * 0.5,
    y: y - r - (pillH + 3),
    w: tw,
    h: pillH,
  };
}

/**
 * Pre-computes screen-space bounding boxes for high-priority active turning-point battle pills
 * (importance >= 2 or selected) and teacher classroom map pins so lower-priority city/zone/fort
 * labels yield cleanly without suppressing battle or pin callouts.
 * Returns pin boxes first followed by battle boxes (`pinCount`, `battleCount`) so callers can
 * release each tier's temporary placeholders right before its dedicated render pass.
 */
export function buildPriorityReservedLabelBoxes(
  battles: readonly PriorityBattlePillSpec[],
  pins: readonly PriorityPinLabelSpec[],
  labelFontScale = 1.0
): { boxes: ScreenLabelBox[]; pinCount: number; battleCount: number } {
  const boxes: ScreenLabelBox[] = [];
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    boxes.push(computePriorityPinLabelBox(p.x, p.y, p.textWidth, labelFontScale));
  }
  const pinCount = boxes.length;

  for (let i = 0; i < battles.length; i++) {
    const b = battles[i];
    if (!b.selected && b.importance < 2) continue;
    boxes.push(
      computePriorityBattleLabelBox(b.x, b.y, b.importance, b.textWidth, labelFontScale)
    );
  }
  const battleCount = boxes.length - pinCount;
  return { boxes, pinCount, battleCount };
}

/**
 * Places an italic TERRAIN_ZONES canvas label (e.g. ARDENNES, THE ALPS, PYRENEES) against the
 * shared placedLabels registry so it never touches nearby cities (like Bastogne) or battle pills.
 * Tries centered (x, y) first, then shifts below (+1.4*fontPx) and above (-1.4*fontPx).
 */
export function placeTerrainZoneLabelBox(
  x: number,
  y: number,
  textWidth: number,
  fontPx: number,
  placedLabels: ScreenLabelBox[],
  padding = 3
): { x: number; y: number } | null {
  const safeFont = Number.isFinite(fontPx) && fontPx > 0 ? fontPx : 9.5;
  const h = Math.ceil(safeFont * 1.15);
  const w = Math.max(8, textWidth + 4);
  const shiftY = Math.ceil(h + padding * 2 + 2);
  const offsets = [0, shiftY, -shiftY];
  for (let i = 0; i < offsets.length; i++) {
    const cy = y + offsets[i];
    const box: ScreenLabelBox = { x: x - w * 0.5, y: cy - h * 0.5, w, h };
    if (tryPlaceScreenLabelBox(box, placedLabels, padding)) {
      return { x, y: cy };
    }
  }
  return null;
}

export interface DrawWorldOverlaysParams {
  ctx: CanvasRenderingContext2D;
  baked: BakedGlobalAtlas;
  layers: LayerVisibility;
  selected: SelectedEntity;
  hoverCountryId: string | null;
  day: number;
  animSec: number;
  dpr: number;
  tx: number;
  ty: number;
  k: number;
  viewportWidth: number;
  viewportHeight: number;
  overlayTileShifts: number[];
  isPostWarEurope: boolean;
  showAxisPeak: boolean;
  ghostBenchmark: GhostBenchmarkId;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  factionSpotlight?: FactionSpotlight;
  blackPitPattern: CanvasPattern | null;
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, pad?: number) => boolean;
  hits: HitTarget[];
}

/**
 * Renders world-space animated military & strategic overlays across visible wrapped tiles:
 * hovered/selected country highlight, fortifications, global naval convoys/U-boat zones,
 * Battle of Britain radar, UK staging sites, operational force arrows, strategic air war,
 * multi-date ghost outlines, and encirclement pockets.
 */
export function drawWorldMilitaryOverlays({
  ctx,
  baked: bk,
  layers: ly,
  selected: sel,
  hoverCountryId,
  day,
  animSec,
  dpr,
  tx,
  ty,
  k,
  viewportWidth,
  viewportHeight,
  overlayTileShifts,
  isPostWarEurope,
  showAxisPeak,
  ghostBenchmark,
  palette = 'classic',
  mapTheme = 'obsidian',
  factionSpotlight = 'all',
  blackPitPattern,
  toScreenShift,
  onScreen,
  hits,
}: DrawWorldOverlaysParams): boolean {
  let drewAnimated = false;
  const theme = getMapTheme(mapTheme);
  const strokeBoost = theme.strokeBoost;
  const factionColors = getFactionColors(palette);
  const overlayAccents = getOverlayAccentColors(palette);
  const intDay = Math.floor(day);
  const padWorld = 32 / Math.max(0.45, k) + 18;
  const viewMinY = -ty / k - padWorld;
  const viewMaxY = (viewportHeight - ty) / k + padWorld;

  for (const shift of overlayTileShifts) {
    const tileTransform: WorldHitTransform = { tx, ty, k, shift };
    const tileViewBox: WorldBBox = [
      -tx / k - shift - padWorld,
      viewMinY,
      (viewportWidth - tx) / k - shift + padWorld,
      viewMaxY,
    ];
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(tx + shift * k, ty);
    ctx.scale(k, k);

    // Hovered / Selected Country Gold Highlight (mirrors drawWorldBase historical borders pre-V-E / pre-transfer!)
    if (ly.political) {
      const eraFlags = resolveWorldEraFlags(day);
      const { prePolPartition } = eraFlags;
      const drawCountryHighlight = (countryId: string) => {
        if (!isPostWarEurope && countryId === '276' && bk.ger1938Path) {
          if (bk.excludeAustriaClipPath) {
            ctx.save();
            ctx.clip(bk.excludeAustriaClipPath, 'evenodd');
            ctx.fill(bk.ger1938Path);
            ctx.stroke(bk.ger1938Path);
            ctx.restore();
          } else {
            ctx.fill(bk.ger1938Path);
            ctx.stroke(bk.ger1938Path);
          }
          return;
        }
        if (!isPostWarEurope && prePolPartition && countryId === '616' && bk.pol1938Path) {
          ctx.fill(bk.pol1938Path);
          ctx.stroke(bk.pol1938Path);
          return;
        }
        const kind = resolveHistoricalHighlightKind(countryId, {
          ...eraFlags,
          isPostWarEurope,
        });
        if (kind === 'rom1938' && bk.rom1938Path) {
          ctx.fill(bk.rom1938Path);
          ctx.stroke(bk.rom1938Path);
          return;
        }
        if (kind === 'fin1938' && bk.fin1938Path) {
          ctx.fill(bk.fin1938Path);
          ctx.stroke(bk.fin1938Path);
          return;
        }
        const polys = bk.countriesByProfileId.get(countryId);
        if (polys) {
          for (const c of polys) {
            ctx.fill(c.path2D);
            ctx.stroke(c.path2D);
          }
        }
        if (kind === 'modern+karafuto' && bk.karafutoPath) {
          ctx.save();
          ctx.clip(bk.landPath);
          ctx.fill(bk.karafutoPath);
          ctx.stroke(bk.karafutoPath);
          ctx.restore();
        } else if (kind === 'modern+transylvania' && bk.transylvaniaPath) {
          ctx.save();
          ctx.clip(bk.landPath);
          ctx.fill(bk.transylvaniaPath);
          ctx.stroke(bk.transylvaniaPath);
          ctx.restore();
        }
      };

      const selectedCountryId = sel?.kind === 'country' ? sel.data.id : null;
      if (hoverCountryId && hoverCountryId !== selectedCountryId) {
        ctx.fillStyle = 'rgba(245, 215, 145, 0.06)';
        ctx.strokeStyle = 'rgba(245, 215, 145, 0.85)';
        ctx.lineWidth = (1.4 * strokeBoost) / k;
        drawCountryHighlight(hoverCountryId);
      }
      if (selectedCountryId) {
        ctx.fillStyle = 'rgba(245, 204, 116, 0.13)';
        ctx.strokeStyle = '#f5cc74';
        ctx.lineWidth = (2.2 * strokeBoost) / k;
        drawCountryHighlight(selectedCountryId);
      }
    }

    // Fortifications
    if (ly.fortifications) {
      for (const item of bk.fortifications) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
        if (!bboxesIntersect(item.bbox, tileViewBox)) continue;
        const { fort, pts, linePath, midPt } = item;
        const breached = intDay >= item.breachedDay;
        const isSel = sel?.kind === 'fortification' && sel.data.id === fort.id;

        ctx.save();
        if (fort.style === 'maginot') {
          ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(130, 190, 255, 0.45)' : '#63b7ff';
          ctx.lineWidth = ((isSel ? 4.0 : 2.8) * strokeBoost) / k;
          if (breached) ctx.setLineDash([4 / k, 4 / k]);
          ctx.stroke(linePath);
          ctx.setLineDash([]);
          ctx.fillStyle = isSel ? '#ffe082' : '#96d0ff';
          const r = 3.0 / k;
          for (let i = 0; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
            ctx.save();
            ctx.translate(mx, my);
            ctx.rotate(ang);
            ctx.fillRect(-r * 0.7, -r * 1.4, r * 1.4, r * 1.4);
            ctx.restore();
          }
        } else if (fort.style === 'siegfried') {
          ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(255, 160, 120, 0.45)' : '#f59f45';
          ctx.lineWidth = ((isSel ? 3.8 : 2.6) * strokeBoost) / k;
          if (breached) ctx.setLineDash([4 / k, 4 / k]);
          ctx.stroke(linePath);
          ctx.setLineDash([]);
          ctx.fillStyle = isSel ? '#ffe082' : '#ffb866';
          const r = 3.2 / k;
          for (let i = 0; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
            ctx.save();
            ctx.translate(mx, my);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.moveTo(-r, 0);
            ctx.lineTo(0, -r * 1.6);
            ctx.lineTo(r, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (fort.style === 'atlantic_wall') {
          ctx.strokeStyle = isSel ? '#ffe082' : overlayAccents.atlanticWallStroke;
          ctx.lineWidth = ((isSel ? 3.2 : 2.0) * strokeBoost) / k;
          ctx.setLineDash([5 / k, 3 / k]);
          ctx.stroke(linePath);
        } else {
          ctx.strokeStyle = isSel ? '#ffe082' : breached ? 'rgba(220, 210, 180, 0.35)' : '#e6cf8b';
          ctx.lineWidth = ((isSel ? 3.2 : 2.2) * strokeBoost) / k;
          ctx.setLineDash([5 / k, 3 / k]);
          ctx.stroke(linePath);
        }
        ctx.restore();

        if (pts.length >= 2) {
          const mp = toScreenShift(midPt || pts[Math.floor(pts.length / 2)], shift);
          hits.push({
            kind: 'fortification',
            x: mp[0],
            y: mp[1],
            r: 12,
            label: fort.name,
            sub: fort.subtitle,
            entity: { kind: 'fortification', data: fort },
            worldPolyline: pts,
            worldTransform: tileTransform,
          });
        }
      }
    }

    // Global Naval Routes (Atlantic, Pacific, US Sources, Arctic, Persian Corridor, Kido Butai, Bismarck)
    if (ly.navalWar) {
      for (const item of bk.navalRoutes) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
        if (!bboxesIntersect(item.bbox, tileViewBox)) continue;
        drewAnimated = true;
        const { route, pts, path2D, midPt } = item;
        const isNavalSel = sel?.kind === 'naval' && sel.data.id === route.id;
        const spotAlpha = isNavalSel
          ? 1
          : getSpotlightAlpha(route.faction, factionSpotlight, {
              theater:
                route.type === 'convoy_pacific'
                  ? 'pacific'
                  : route.type === 'convoy_atlantic' || route.type === 'convoy_arctic' || route.type === 'uboat_zone'
                  ? 'atlantic'
                  : undefined,
              lon: route.coordinates[0]?.[0],
              day,
            });
        ctx.save();
        ctx.globalAlpha = spotAlpha;
        if (route.type === 'uboat_zone') {
          const pulse = 0.22 + 0.08 * Math.sin(animSec * 2.2);
          ctx.fillStyle = `rgba(${overlayAccents.uboatFillRgb}, ${pulse})`;
          ctx.fill(path2D);
          if (blackPitPattern) {
            ctx.fillStyle = blackPitPattern;
            ctx.fill(path2D);
          }
          ctx.strokeStyle = isNavalSel ? '#ffe082' : overlayAccents.uboatStroke;
          ctx.lineWidth = ((isNavalSel ? 2.8 : 1.6) * strokeBoost) / k;
          ctx.setLineDash(isNavalSel ? [] : [6 / k, 4 / k]);
          ctx.stroke(path2D);
        } else {
          const isRaider = route.type === 'raider_track';
          const isTroopship = route.type === 'troopship';
          const isAmphib = route.type === 'amphibious';
          const isPacific = route.type === 'convoy_pacific';
          ctx.strokeStyle = isNavalSel
            ? '#ffe082'
            : isRaider
            ? overlayAccents.raiderStroke
            : isTroopship
            ? 'rgba(100, 215, 255, 0.80)'
            : isAmphib
            ? 'rgba(130, 228, 255, 0.92)'
            : isPacific
            ? 'rgba(98, 202, 255, 0.70)'
            : 'rgba(110, 185, 235, 0.56)';
          const baseWidth = isAmphib ? 2.4 : isTroopship || isPacific ? 2.0 : 1.6;
          ctx.lineWidth = ((isNavalSel ? baseWidth + 1.4 : baseWidth) * strokeBoost) / k;
          ctx.setLineDash([7 / k, 5 / k]);
          ctx.lineDashOffset = -(animSec * 22) / k;
          ctx.stroke(path2D);

          if (!isRaider && pts.length >= 2) {
            const numShips = isAmphib || isPacific ? 5 : 3;
            ctx.setLineDash([]);
            ctx.fillStyle = isTroopship || isPacific ? '#8ae6ff' : '#d2eeff';
            for (let n = 0; n < numShips; n++) {
              const prog = (animSec * (isTroopship ? 0.14 : 0.08) + n / numShips) % 1;
              const [sx, sy] = samplePolylineAtFraction(pts, item.cumLengths, prog);
              ctx.beginPath();
              ctx.arc(sx, sy, (isTroopship || isPacific ? 2.8 : 2.2) / k, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();

        if (pts.length >= 2) {
          if (route.type === 'uboat_zone' && pts.length >= 3) {
            let cx = 0;
            let cy = 0;
            for (let pi = 0; pi < pts.length; pi++) {
              cx += pts[pi][0];
              cy += pts[pi][1];
            }
            const centerScreen = toScreenShift([cx / pts.length, cy / pts.length], shift);
            hits.push({
              kind: 'naval',
              x: centerScreen[0],
              y: centerScreen[1],
              r: 14,
              label: route.name,
              sub: 'U-Boat Kill Zone (Closed May 1943)',
              entity: { kind: 'naval', data: route },
              worldPolygon: pts,
              worldTransform: tileTransform,
            });
          } else {
            const mp = toScreenShift(midPt || pts[Math.floor(pts.length / 2)], shift);
            hits.push({
              kind: 'naval',
              x: mp[0],
              y: mp[1],
              r: 12,
              label: route.name,
              sub: 'Global Maritime Lifeline',
              entity: { kind: 'naval', data: route },
              worldPolyline: pts,
              worldTransform: tileTransform,
            });
          }
        }
      }
    }

    // Battle of Britain Chain Home Radar Waves
    if (
      ly.airWar &&
      isDayInInclusiveRange(day, BOB_START, BOB_END) &&
      isPointInBBox(bk.radarPt, tileViewBox, 60 / k)
    ) {
      drewAnimated = true;
      ctx.save();
      for (let w = 0; w < 3; w++) {
        const phase = (animSec * 0.65 + w / 3) % 1;
        const radius = (10 + phase * 48) / k;
        ctx.beginPath();
        ctx.arc(bk.radarPt[0], bk.radarPt[1], radius, 0.15 * Math.PI, 0.88 * Math.PI);
        ctx.strokeStyle = `rgba(${overlayAccents.radarRgb}, ${(1 - phase) * 0.65})`;
        ctx.lineWidth = 1.6 / k;
        ctx.stroke();
      }
      ctx.restore();
    }

    // UK Build-Up Staging Circles
    if (ly.ukBuildup) {
      const pulse = 0.65 + 0.35 * Math.sin(animSec * 2.8);
      for (const item of bk.ukSites) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
        const rad = (item.site.kind === 'airfield_cluster' ? 13 : 10) / k;
        if (!isPointInBBox(item.pt, tileViewBox, rad + 4)) continue;
        drewAnimated = true;
        ctx.save();
        ctx.beginPath();
        ctx.arc(item.pt[0], item.pt[1], rad, 0, Math.PI * 2);
        if (item.site.kind === 'deception') {
          ctx.fillStyle = `rgba(242, 198, 72, ${0.18 * pulse})`;
          ctx.fill();
          ctx.setLineDash([3 / k, 2.5 / k]);
          ctx.strokeStyle = '#f5cb5c';
          ctx.lineWidth = 1.5 / k;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(92, 176, 250, ${0.22 * pulse})`;
          ctx.fill();
          ctx.strokeStyle = 'rgba(130, 208, 255, 0.8)';
          ctx.lineWidth = 1.2 / k;
          ctx.stroke();
        }
        ctx.restore();

        const sp = toScreenShift(item.pt, shift);
        if (onScreen(sp[0], sp[1], 24)) {
          hits.push({
            kind: 'uk_site',
            x: sp[0],
            y: sp[1],
            r: Math.max(12, rad * k + 3),
            label: item.site.label,
            sub: item.site.detail,
            entity: null,
          });
        }
      }
    }

    // Operational Force Arrows (including Pacific Island-Hopping Chains)
    if (ly.arrows) {
      for (const item of bk.forceArrows) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay) || item.pts.length < 2) continue;
        if (!bboxesIntersect(item.bbox, tileViewBox)) continue;
        const { arrow, pts } = item;
        const progress = clamp((day - item.startDay) / Math.max(1, (item.endDay - item.startDay) * 0.75), 0.12, 1);

        const drawn: [number, number][] = [pts[0]];
        const totalSegs = pts.length - 1;
        const targetFloat = progress * totalSegs;
        for (let i = 0; i < totalSegs; i++) {
          if (i + 1 <= targetFloat) drawn.push(pts[i + 1]);
          else {
            const frac = clamp(targetFloat - i, 0, 1);
            if (frac > 0.01) {
              drawn.push([lerp(pts[i][0], pts[i + 1][0], frac), lerp(pts[i][1], pts[i + 1][1], frac)]);
            }
            break;
          }
        }
        if (drawn.length < 2) continue;

        const fCol = factionColors[arrow.faction]?.arrow || factionColors.germany.arrow;
        ctx.save();
        ctx.globalAlpha = getSpotlightAlpha(arrow.faction, factionSpotlight, {
          theater: arrow.theater,
          lon: arrow.points[0]?.[0],
          day,
        });
        ctx.beginPath();
        ctx.moveTo(drawn[0][0], drawn[0][1]);
        for (let i = 1; i < drawn.length - 1; i++) {
          const xc = (drawn[i][0] + drawn[i + 1][0]) / 2;
          const yc = (drawn[i][1] + drawn[i + 1][1]) / 2;
          ctx.quadraticCurveTo(drawn[i][0], drawn[i][1], xc, yc);
        }
        const tip = drawn[drawn.length - 1];
        const prev = drawn[drawn.length - 2];
        ctx.lineTo(tip[0], tip[1]);

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.lineWidth = (5.6 * strokeBoost) / k;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = fCol;
        ctx.lineWidth = (3.3 * strokeBoost) / k;
        if (arrow.kind === 'airborne' || arrow.kind === 'amphibious' || arrow.kind === 'island_hop') {
          drewAnimated = true;
          ctx.setLineDash([7 / k, 4 / k]);
          ctx.lineDashOffset = -(animSec * 24) / k;
        }
        ctx.stroke();

        const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
        const headLen = 10.0 / k;
        ctx.setLineDash([]);
        ctx.fillStyle = fCol;
        ctx.beginPath();
        ctx.moveTo(tip[0] + Math.cos(ang) * (headLen * 0.4), tip[1] + Math.sin(ang) * (headLen * 0.4));
        ctx.lineTo(tip[0] - headLen * Math.cos(ang - 0.55), tip[1] - headLen * Math.sin(ang - 0.55));
        ctx.lineTo(tip[0] - headLen * Math.cos(ang + 0.55), tip[1] - headLen * Math.sin(ang + 0.55));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#0c1118';
        ctx.lineWidth = 0.8 / k;
        ctx.stroke();
        ctx.restore();

        if (isPolylineInViewBox(drawn, tileViewBox, 12 / k)) {
          const tipScreen = toScreenShift(tip, shift);
          hits.push({
            kind: 'arrow',
            x: tipScreen[0],
            y: tipScreen[1],
            r: 10,
            label: arrow.label,
            sub: arrow.description,
            entity: null,
            worldPolyline: drawn,
            worldTransform: tileTransform,
          });
        }
      }
    }

    // Global Strategic Air War, The Hump Airlift, B-29s, V-Rockets & Atomic Missions
    if (ly.airWar) {
      for (const item of bk.airOps) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
        if (!bboxesIntersect(item.bbox, tileViewBox)) continue;
        drewAnimated = true;
        const { op, originPt: oPt, targets } = item;
        const isAirSel = sel?.kind === 'air' && sel.data.id === op.id;
        const airSpotAlpha = isAirSel
          ? 1
          : getSpotlightAlpha(op.faction, factionSpotlight, {
              lon: op.origin[0],
              day,
            });
        const isVWeapon = op.type === 'v1_v2';
        const isAtomic = op.type === 'atomic';
        const isAirlift = op.type === 'airlift';
        const isAxis = op.faction === 'germany' || op.faction === 'japan';
        const isRAF = op.faction === 'uk';
        const strokeCol = isAirSel
          ? '#ffe082'
          : isAtomic
          ? '#fff099'
          : isVWeapon
          ? overlayAccents.airVWeapon
          : isAirlift
          ? overlayAccents.airAirlift
          : isAxis
          ? overlayAccents.airAxis
          : isRAF
          ? overlayAccents.airRaf
          : overlayAccents.airAllied;

        targets.forEach((tgt, idx) => {
          const tPt = tgt.pt;
          const [cx, cy] = tgt.controlPt;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(oPt[0], oPt[1]);
          ctx.quadraticCurveTo(cx, cy, tPt[0], tPt[1]);
          ctx.strokeStyle = strokeCol;
          ctx.globalAlpha = (isAirSel ? 0.96 : isAtomic ? 0.8 : 0.52) * airSpotAlpha;
          ctx.lineWidth = (((isAtomic ? 2.3 : isVWeapon ? 1.8 : 1.45) + (isAirSel ? 1.1 : 0)) * strokeBoost) / k;
          ctx.setLineDash([4 / k, 4 / k]);
          ctx.lineDashOffset = -(animSec * (isVWeapon ? 42 : 20)) / k;
          ctx.stroke();
          ctx.restore();

          const flightU = (animSec * (isVWeapon ? 0.52 : 0.22) + idx * 0.27) % 1;
          const inv = 1 - flightU;
          const bx = inv * inv * oPt[0] + 2 * inv * flightU * cx + flightU * flightU * tPt[0];
          const by = inv * inv * oPt[1] + 2 * inv * flightU * cy + flightU * flightU * tPt[1];
          const tangentX = 2 * inv * (cx - oPt[0]) + 2 * flightU * (tPt[0] - cx);
          const tangentY = 2 * inv * (cy - oPt[1]) + 2 * flightU * (tPt[1] - cy);
          const bAng = Math.atan2(tangentY, tangentX);

          ctx.save();
          ctx.globalAlpha = airSpotAlpha;
          ctx.translate(bx, by);
          ctx.rotate(bAng);
          ctx.fillStyle = strokeCol;
          const sPlane = (isVWeapon ? 4.4 : 5.2) / k;
          ctx.beginPath();
          if (isVWeapon) {
            ctx.moveTo(sPlane * 1.3, 0);
            ctx.lineTo(-sPlane, -sPlane * 0.55);
            ctx.lineTo(-sPlane * 0.5, 0);
            ctx.lineTo(-sPlane, sPlane * 0.55);
          } else {
            ctx.moveTo(sPlane, 0);
            ctx.lineTo(0, -sPlane * 0.25);
            ctx.lineTo(-sPlane * 0.2, -sPlane * 1.25);
            ctx.lineTo(-sPlane * 0.55, -sPlane * 1.25);
            ctx.lineTo(-sPlane * 0.4, -sPlane * 0.2);
            ctx.lineTo(-sPlane * 1.1, -sPlane * 0.45);
            ctx.lineTo(-sPlane * 1.1, sPlane * 0.45);
            ctx.lineTo(-sPlane * 0.4, sPlane * 0.2);
            ctx.lineTo(-sPlane * 0.55, sPlane * 1.25);
            ctx.lineTo(-sPlane * 0.2, sPlane * 1.25);
            ctx.lineTo(0, sPlane * 0.25);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          const burst = (animSec * (isAtomic ? 0.85 : 1.1) + idx * 0.37) % 1;
          ctx.save();
          ctx.beginPath();
          ctx.arc(tPt[0], tPt[1], (2.5 + burst * (isAtomic ? 18 : 9)) / k, 0, Math.PI * 2);
          ctx.strokeStyle = strokeCol;
          ctx.globalAlpha = (1 - burst) * (isAtomic ? 0.95 : 0.72) * airSpotAlpha;
          ctx.lineWidth = (isAtomic ? 2.5 : 1.4) / k;
          ctx.stroke();
          ctx.restore();

          if (isQuadraticArcInViewBox(oPt, tgt.controlPt, tPt, tileViewBox, 12 / k)) {
            const tp = toScreenShift(tPt, shift);
            hits.push({
              kind: 'air',
              x: tp[0],
              y: tp[1],
              r: 12,
              label: op.name,
              sub: `${op.aircraft} → ${tgt.name}`,
              entity: { kind: 'air', data: op },
              worldPolyline: tgt.arcPts,
              worldTransform: tileTransform,
            });
          }
        });
      }
    }

    // Multi-Date Ghost Frontline Comparison Overlay
    if (showAxisPeak) {
      const outlines = bk.ghostOutlinesByBenchmark[ghostBenchmark] || bk.axisPeakOutlines;
      ctx.save();
      for (const pk of outlines) {
        if (!bboxesIntersect(pk.bbox, tileViewBox)) continue;
        traceSmoothClosedSpline(ctx, pk.pts, 0.42);
        ctx.strokeStyle = 'rgba(8, 12, 18, 0.65)';
        ctx.lineWidth = (4.0 * strokeBoost) / k;
        ctx.setLineDash([9 / k, 5 / k]);
        ctx.stroke();

        ctx.strokeStyle = getGhostOutlineColor(pk.controller, palette);
        ctx.lineWidth = (2.0 * strokeBoost) / k;
        ctx.setLineDash([9 / k, 5 / k]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Encirclement Pockets
    if (ly.frontlines) {
      const pulse = 0.7 + 0.3 * Math.sin(animSec * 4.0);
      for (const item of bk.pockets) {
        if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
        const rad = Math.max(8 / k, item.pocket.radiusDeg * 5.2);
        if (!isPointInBBox(item.pt, tileViewBox, rad + 4)) continue;
        drewAnimated = true;
        ctx.save();
        ctx.beginPath();
        ctx.arc(item.pt[0], item.pt[1], rad, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 196, 61, ${0.14 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 185, 55, ${0.85 * pulse})`;
        ctx.lineWidth = (2.0 * strokeBoost) / k;
        ctx.setLineDash([4 / k, 3 / k]);
        ctx.stroke();
        ctx.restore();

        const sp = toScreenShift(item.pt, shift);
        if (onScreen(sp[0], sp[1], 36)) {
          hits.push({
            kind: 'pocket',
            x: sp[0],
            y: sp[1],
            r: Math.max(14, Math.min(34, rad * k + 2)),
            label: item.pocket.label,
            sub: item.pocket.note,
            entity: null,
          });
        }
      }
    }

    ctx.restore();
  }
  return drewAnimated;
}

export const FORTIFICATION_LABEL_MIN_ZOOM = 2.6;

/**
 * Determines whether a fortification line should render an on-map label at zoom `k`.
 */
export function shouldLabelFortification(k: number, isSelected: boolean): boolean {
  if (isSelected) return true;
  return Number.isFinite(k) && k >= FORTIFICATION_LABEL_MIN_ZOOM;
}

export interface DrawFortificationLabelsParams {
  ctx: CanvasRenderingContext2D;
  baked: BakedGlobalAtlas;
  selected: SelectedEntity;
  day: number;
  k: number;
  mapTheme?: MapThemeId;
  overlayTileShifts: number[];
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, pad?: number) => boolean;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
  placedLabels: ScreenLabelBox[];
}

/**
 * Picks the screen-space label anchor for a fortification line on tile `shift`.
 * Prefers `midPt` when non-null and on-screen; otherwise selects the median
 * strictly on-screen vertex from `pts` (or padded fallback) so long lines such as
 * the Atlantic Wall remain labeled when zoomed onto one end (e.g. Normandy or Norway).
 */
export function pickVisibleFortificationLabelAnchor(
  pts: readonly [number, number][],
  midPt: [number, number] | null | undefined,
  shift: number,
  toScreenShift: (pt: [number, number], shift: number) => [number, number],
  onScreen: (sx: number, sy: number, pad?: number) => boolean,
  pad = 44
): [number, number] | null {
  if (midPt) {
    const midScreen = toScreenShift(midPt, shift);
    if (onScreen(midScreen[0], midScreen[1], pad)) {
      return midScreen;
    }
  }
  const strictVisible: [number, number][] = [];
  const paddedVisible: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const sp = toScreenShift(pts[i], shift);
    if (onScreen(sp[0], sp[1], 0)) {
      strictVisible.push(sp);
    } else if (onScreen(sp[0], sp[1], pad)) {
      paddedVisible.push(sp);
    }
  }
  if (strictVisible.length > 0) {
    return strictVisible[Math.floor(strictVisible.length / 2)];
  }
  if (paddedVisible.length > 0) {
    return paddedVisible[Math.floor(paddedVisible.length / 2)];
  }
  return null;
}

/**
 * Draws crisp zoom-gated, deconflicted screen-space labels for active fortification lines
 * (Maginot, Siegfried, Atlantic Wall, Gustav, El Alamein, Burma Road) sharing placedLabels.
 */
export function drawFortificationLabels({
  ctx,
  baked: bk,
  selected: sel,
  day,
  k,
  mapTheme = 'obsidian',
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  placedLabels,
}: DrawFortificationLabelsParams): void {
  const hasSelectedFort = sel?.kind === 'fortification';
  if (!hasSelectedFort && (!Number.isFinite(k) || k < FORTIFICATION_LABEL_MIN_ZOOM)) {
    return;
  }
  const theme = getMapTheme(mapTheme);
  const fontPx = Number((8.5 * theme.labelFontScale).toFixed(1));
  const font = `600 ${fontPx}px "IBM Plex Mono", monospace`;
  const pillH = Math.round(13 * theme.labelFontScale);

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const item of bk.fortifications) {
    if (!isDayInInclusiveRange(day, item.startDay, item.endDay)) continue;
    const isSel = sel?.kind === 'fortification' && sel.data.id === item.fort.id;
    if (!shouldLabelFortification(k, isSel)) continue;

    const label = item.fort.name.toUpperCase();
    const tw = measureCached(ctx, label) + 10;

    for (const shift of overlayTileShifts) {
      const sp = pickVisibleFortificationLabelAnchor(
        item.pts,
        item.midPt,
        shift,
        toScreenShift,
        onScreen,
        44
      );
      if (!sp) continue;
      const px = sp[0] - tw * 0.5;
      const py = sp[1] - pillH - 6;
      const box: ScreenLabelBox = { x: px, y: py, w: tw, h: pillH };
      const placed = tryPlaceScreenLabelBox(box, placedLabels, 2);
      if (!placed && !isSel) continue;
      if (!placed && isSel) placedLabels.push(box);

      ctx.fillStyle = theme.pillBg;
      ctx.beginPath();
      ctx.roundRect(px, py, tw, pillH, 3);
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe082' : theme.pillBorder;
      ctx.lineWidth = (isSel ? 1.1 : 0.8) * theme.strokeBoost;
      ctx.stroke();
      ctx.fillStyle = isSel ? '#ffe082' : theme.pillText;
      ctx.fillText(label, sp[0], py + pillH * 0.5 + 0.5);
    }
  }
  ctx.restore();
}
