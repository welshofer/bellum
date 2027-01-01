import { projectGlobal } from './projection';
import { ScreenLabelBox, placeStaggeredPillBox, tryPlaceScreenLabelBox } from './geometry';
import { MapAnnotation, getAnnotationColors } from '../utils/annotations';
import type { CartographicPalette } from '../utils/colors';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { computePriorityPinLabelBox, type HitTarget } from './drawOverlays';

export interface DrawAnnotationsParams {
  ctx: CanvasRenderingContext2D;
  annotations: MapAnnotation[];
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  overlayTileShifts: number[];
  toScreenShift: (pt: [number, number], shift: number) => [number, number];
  onScreen: (sx: number, sy: number, margin?: number) => boolean;
  measureCached: (c: CanvasRenderingContext2D, text: string) => number;
  hits?: HitTarget[];
  placedLabels?: ScreenLabelBox[];
}

let cachedAnnotationRef: MapAnnotation[] | null = null;
let cachedAnnotationWorldPts: [number, number][] = [];

/**
 * Memoizes world-space projected coordinates for the current annotations array
 * so 60fps canvas frames avoid redundant per-pin projectGlobal math and tuple GC.
 */
export function getCachedAnnotationWorldPts(annotations: MapAnnotation[]): readonly [number, number][] {
  if (cachedAnnotationRef === annotations) {
    return cachedAnnotationWorldPts;
  }
  cachedAnnotationRef = annotations;
  cachedAnnotationWorldPts = annotations.map((pin) => projectGlobal(pin.lon, pin.lat));
  return cachedAnnotationWorldPts;
}

/**
 * Computes the horizontal screen-edge cull margin for a classroom pin pill of measured
 * text width `textWidth` so priority reservation and pin drawing stay 1:1 aligned.
 */
export function computePinCullMargin(textWidth: number): number {
  const safeW = Number.isFinite(textWidth) && textWidth > 0 ? textWidth : 0;
  const pw = safeW + 12;
  return Math.max(120, Math.ceil(pw / 2) + 20);
}

/**
 * Draws teacher-placed numbered map pins directly onto the main cartographic canvas
 * so they remain crisp at any zoom and automatically export in PNG classroom slides.
 */
export function drawMapAnnotations({
  ctx,
  annotations,
  palette = 'classic',
  mapTheme = 'obsidian',
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  hits,
  placedLabels,
}: DrawAnnotationsParams): void {
  if (annotations.length === 0) return;

  const theme = getMapTheme(mapTheme);
  const labelFontPx = Number((10.5 * theme.labelFontScale).toFixed(1));
  const labelFont = `600 ${labelFontPx}px "IBM Plex Mono", monospace`;
  const numFont = '700 9.5px "IBM Plex Mono", monospace';
  const placedPills: ScreenLabelBox[] = placedLabels ?? [];
  const worldPts = getCachedAnnotationWorldPts(annotations);
  const annColors = getAnnotationColors(palette);

  for (let i = 0; i < annotations.length; i++) {
    const pin = annotations[i];
    const worldPt = worldPts[i];
    const col = annColors[pin.color] || annColors.gold;
    const text = pin.label;
    ctx.font = labelFont;
    const tw = measureCached(ctx, text);
    const pw = tw + 12;
    const ph = Math.round(18 * theme.labelFontScale);
    const cullMargin = computePinCullMargin(tw);

    for (const shift of overlayTileShifts) {
      const [sx, sy] = toScreenShift(worldPt, shift);
      if (!onScreen(sx, sy, cullMargin)) continue;

      ctx.save();

      // Subtle anchor ground ring
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col.fill;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Pin stem
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 16);
      ctx.strokeStyle = 'rgba(7, 11, 17, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = col.stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Numbered tactical pin head
      ctx.beginPath();
      ctx.arc(sx, sy - 20, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = col.fill;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#0a1018';
      ctx.stroke();

      ctx.font = numFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#090f17';
      ctx.fillText(String(i + 1), sx, sy - 19.5);

      // Deconflicted label tag pill above (fast-path primary slot, then staggered/radial with leader line)
      const primaryBox = computePriorityPinLabelBox(sx, sy, tw, theme.labelFontScale);
      const placedPill = tryPlaceScreenLabelBox(primaryBox, placedPills, 2)
        ? { x: primaryBox.x, y: primaryBox.y, needsLeader: false }
        : placeStaggeredPillBox(
            sx,
            sy,
            primaryBox.w,
            primaryBox.h,
            [primaryBox.y - primaryBox.h - 5, sy + 10],
            placedPills,
            2
          );
      if (placedPill) {
        const { x: px, y: py, needsLeader } = placedPill;
        if (needsLeader) {
          const ax = sx;
          const ay = sy - 20;
          const lx = Math.max(px, Math.min(ax, px + pw));
          const ly = Math.max(py, Math.min(ay, py + ph));
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(lx, ly);
          ctx.strokeStyle = col.stroke;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 5);
        ctx.fillStyle = theme.pillBg;
        ctx.fill();
        ctx.lineWidth = 1 * theme.strokeBoost;
        ctx.strokeStyle = col.fill;
        ctx.stroke();

        ctx.font = labelFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col.text;
        ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
      }

      ctx.restore();

      if (hits) {
        hits.push({
          kind: 'annotation',
          x: sx,
          y: sy - 20,
          r: 13,
          label: `#${i + 1} · ${text}`,
          sub: `Classroom Pin · ${pin.dateISO}`,
          entity: null,
        });
      }
    }
  }
}
