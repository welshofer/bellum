import { computeRouteMetrics } from '../utils/ruler';
import { interpolateGreatCircle, projectGlobal } from './projection';

export interface DrawRulerParams {
  ctx: CanvasRenderingContext2D;
  points: [number, number][];
  overlayTileShifts: number[];
  toScreenShift: (worldPt: [number, number], shift: number) => [number, number];
  onScreen: (x: number, y: number, pad?: number) => boolean;
  measureCached: (ctx: CanvasRenderingContext2D, text: string) => number;
}

/**
 * Draws geodesic great-circle distance legs, km/mi segment tags, and numbered pins
 * for the interactive WWII operational range ruler.
 */
export function drawRulerOverlay({
  ctx,
  points,
  overlayTileShifts,
  toScreenShift,
  onScreen,
  measureCached,
}: DrawRulerParams): void {
  if (points.length === 0) return;

  const metrics = computeRouteMetrics(points);
  ctx.save();
  for (const shift of overlayTileShifts) {
    for (let i = 0; i < points.length - 1; i++) {
      const arc = interpolateGreatCircle(points[i], points[i + 1], 28);
      const screenArc = arc.map(([lo, la]) => toScreenShift(projectGlobal(lo, la), shift));
      if (!screenArc.some((p) => onScreen(p[0], p[1], 80))) continue;

      ctx.beginPath();
      for (let j = 0; j < screenArc.length; j++) {
        if (j === 0) ctx.moveTo(screenArc[j][0], screenArc[j][1]);
        else ctx.lineTo(screenArc[j][0], screenArc[j][1]);
      }
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.78)';
      ctx.lineWidth = 5;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.strokeStyle = '#ffd666';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const mid = screenArc[Math.floor(screenArc.length / 2)];
      const segKm = Math.round(metrics.segmentKm[i]);
      const segLabel = `${segKm.toLocaleString()} km (${Math.round(segKm * 0.621371).toLocaleString()} mi)`;
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      const tw = measureCached(ctx, segLabel) + 12;
      ctx.fillStyle = 'rgba(10, 16, 24, 0.92)';
      ctx.beginPath();
      ctx.roundRect(mid[0] - tw / 2, mid[1] - 10, tw, 18, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 214, 102, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff0b3';
      ctx.fillText(segLabel, mid[0], mid[1] - 1);
    }

    for (let i = 0; i < points.length; i++) {
      const sp = toScreenShift(projectGlobal(points[i][0], points[i][1]), shift);
      if (!onScreen(sp[0], sp[1], 24)) continue;
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0c131d';
      ctx.fill();
      ctx.strokeStyle = '#ffd666';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.font = '700 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff2c2';
      ctx.fillText(String(i + 1), sp[0], sp[1] + 0.5);
    }
  }
  ctx.restore();
}
