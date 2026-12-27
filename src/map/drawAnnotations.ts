import { projectGlobal } from './projection';
import { ScreenLabelBox, tryPlaceScreenLabelBox } from './geometry';
import { ANNOTATION_COLORS, MapAnnotation } from '../utils/annotations';
import type { HitTarget } from './drawOverlays';

export interface DrawAnnotationsParams {
  ctx: CanvasRenderingContext2D;
  annotations: MapAnnotation[];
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
 * Draws teacher-placed numbered map pins directly onto the main cartographic canvas
 * so they remain crisp at any zoom and automatically export in PNG classroom slides.
 */
export function drawMapAnnotations({
  ctx,
  annotations,
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
  hits,
  placedLabels,
}: DrawAnnotationsParams): void {
  if (annotations.length === 0) return;

  const labelFont = '600 10.5px "IBM Plex Mono", monospace';
  const numFont = '700 9.5px "IBM Plex Mono", monospace';
  const placedPills: ScreenLabelBox[] = placedLabels ?? [];
  const worldPts = getCachedAnnotationWorldPts(annotations);

  for (let i = 0; i < annotations.length; i++) {
    const pin = annotations[i];
    const worldPt = worldPts[i];
    const col = ANNOTATION_COLORS[pin.color] || ANNOTATION_COLORS.gold;
    const text = pin.label;
    ctx.font = labelFont;
    const tw = measureCached(ctx, text);
    const pw = tw + 12;
    const ph = 18;
    const cullMargin = Math.max(120, Math.ceil(pw / 2) + 20);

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

      // Deconflicted label tag pill above (or staggered cleanly around) pin
      const px = sx - pw / 2;
      const candidateYs = [sy - 49, sy - 70, sy + 10];
      let py: number | null = null;
      for (const cy of candidateYs) {
        if (tryPlaceScreenLabelBox({ x: px, y: cy, w: pw, h: ph }, placedPills, 2)) {
          py = cy;
          break;
        }
      }
      if (py !== null) {
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 5);
        ctx.fillStyle = 'rgba(10, 16, 24, 0.90)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = col.fill;
        ctx.stroke();

        ctx.font = labelFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col.text;
        ctx.fillText(text, sx, py + ph / 2 + 0.5);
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
