import { formatDayISO, formatDayLong, getWarPhase } from './time';

export interface SnapshotExportOptions {
  sourceCanvas: HTMLCanvasElement;
  day: number;
  chapterTitle: string;
  chapterNumber: number;
  ghostLabel?: string | null;
}

/**
 * Composites the live BELLUM canvas with a gilded cartographic title cartouche,
 * exact historical date stamp, chapter caption, and compact faction legend,
 * then downloads a high-resolution PNG slide ready for PowerPoint / Google Slides.
 */
export function exportAnnotatedMapPng(opts: SnapshotExportOptions): boolean {
  const { sourceCanvas, day, chapterTitle, chapterNumber, ghostLabel } = opts;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w < 100 || h < 100) return false;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return false;

  ctx.drawImage(sourceCanvas, 0, 0);

  const scale = Math.max(1, w / 1400);
  const pad = Math.round(22 * scale);

  // Subtle brass cartographic border frame
  ctx.strokeStyle = 'rgba(212, 168, 87, 0.52)';
  ctx.lineWidth = Math.max(2, 2.2 * scale);
  ctx.strokeRect(pad * 0.5, pad * 0.5, w - pad, h - pad);

  // Top-left War-Room Title Cartouche
  const phase = getWarPhase(day);
  const boxW = Math.min(w - pad * 2, Math.round(450 * scale));
  const boxH = Math.round((ghostLabel ? 112 : 92) * scale);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(pad, pad, boxW, boxH, Math.round(12 * scale));
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 168, 87, 0.58)';
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.stroke();

  const tx = pad + Math.round(16 * scale);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = `700 ${Math.round(11 * scale)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = '#d4a857';
  ctx.fillText(`BELLUM · GLOBAL WWII ATLAS · CH. ${chapterNumber}`, tx, pad + Math.round(12 * scale));

  ctx.font = `700 ${Math.round(22 * scale)}px "Cinzel", Georgia, serif`;
  ctx.fillStyle = '#f7f2e7';
  ctx.fillText(formatDayLong(day), tx, pad + Math.round(29 * scale));

  ctx.font = `500 ${Math.round(12 * scale)}px "Inter", sans-serif`;
  ctx.fillStyle = '#cfd8e3';
  const clippedChapter = chapterTitle.length > 52 ? `${chapterTitle.slice(0, 50)}…` : chapterTitle;
  ctx.fillText(`${phase.label} — ${clippedChapter}`, tx, pad + Math.round(62 * scale));

  if (ghostLabel) {
    ctx.font = `600 ${Math.round(10.5 * scale)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = '#ff9ea2';
    ctx.fillText(`--- GHOST COMPARISON: ${ghostLabel}`, tx, pad + Math.round(84 * scale));
  }
  ctx.restore();

  // Bottom-left Compact Faction Legend Strip
  const legendItems = [
    { color: '#c4262c', label: 'Germany' },
    { color: '#d45222', label: 'Japan' },
    { color: '#269460', label: 'USSR' },
    { color: '#2e80d2', label: 'Western Allies' },
    { color: '#82488a', label: 'Vichy' },
  ];
  const legH = Math.round(32 * scale);
  const legW = Math.round(455 * scale);
  const legY = h - pad - legH;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 24, 0.86)';
  ctx.beginPath();
  ctx.roundRect(pad, legY, legW, legH, Math.round(8 * scale));
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 168, 87, 0.35)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.stroke();

  ctx.font = `600 ${Math.round(10.5 * scale)}px "Inter", sans-serif`;
  ctx.textBaseline = 'middle';
  let cx = pad + Math.round(12 * scale);
  const cy = legY + legH / 2;
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.fillRect(cx, cy - Math.round(5 * scale), Math.round(10 * scale), Math.round(10 * scale));
    cx += Math.round(14 * scale);
    ctx.fillStyle = '#ebe5d8';
    ctx.fillText(item.label, cx, cy);
    cx += ctx.measureText(item.label).width + Math.round(14 * scale);
  }
  ctx.restore();

  const filename = `bellum-ww2-${formatDayISO(day)}.png`;
  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');

  return true;
}
