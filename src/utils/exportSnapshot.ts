import { CartographicPalette, getPowerShading } from './colors';
import { formatDayISO, formatDayLong, getWarPhase } from './time';

export interface SnapshotExportOptions {
  sourceCanvas: HTMLCanvasElement;
  day: number;
  chapterTitle: string;
  chapterNumber: number;
  ghostLabel?: string | null;
  palette?: CartographicPalette;
  spotlightLabel?: string | null;
}

export interface SnapshotLegendItem {
  color: string;
  label: string;
}

/**
 * Returns faction legend swatches synchronized with the active CartographicPalette
 * (Classic vs Okabe-Ito Colorblind-Safe).
 */
export function buildSnapshotLegendItems(
  palette: CartographicPalette = 'classic'
): SnapshotLegendItem[] {
  const ps = getPowerShading(palette);
  return [
    { color: ps.germany.stroke, label: 'Germany' },
    { color: ps.japan.stroke, label: 'Japan' },
    { color: ps.ussr.stroke, label: 'USSR' },
    { color: ps.western_allies.stroke, label: 'Western Allies' },
    { color: ps.vichy.stroke, label: 'Vichy' },
  ];
}

export function buildSnapshotCartoucheMeta(opts: {
  day: number;
  chapterTitle: string;
  chapterNumber: number;
  ghostLabel?: string | null;
  palette?: CartographicPalette;
  spotlightLabel?: string | null;
}): {
  kicker: string;
  dateLine: string;
  chapterLine: string;
  badges: { text: string; color: string }[];
} {
  const phase = getWarPhase(opts.day);
  const clippedChapter =
    opts.chapterTitle.length > 52 ? `${opts.chapterTitle.slice(0, 50)}…` : opts.chapterTitle;
  const paletteTag = opts.palette === 'colorblind' ? ' · COLORBLIND-SAFE' : '';
  const badges: { text: string; color: string }[] = [];
  if (opts.ghostLabel) {
    badges.push({ text: `--- GHOST COMPARISON: ${opts.ghostLabel}`, color: '#ff9ea2' });
  }
  if (opts.spotlightLabel) {
    badges.push({ text: `SPOTLIGHT: ${opts.spotlightLabel.toUpperCase()}`, color: '#f8db93' });
  }
  return {
    kicker: `BELLUM · GLOBAL WWII ATLAS · CH. ${opts.chapterNumber}${paletteTag}`,
    dateLine: formatDayLong(opts.day),
    chapterLine: `${phase.label} — ${clippedChapter}`,
    badges,
  };
}

/**
 * Composites the live BELLUM canvas with a gilded cartographic title cartouche,
 * exact historical date stamp, chapter caption, and palette-synced faction legend,
 * then downloads a high-resolution PNG slide ready for PowerPoint / Google Slides.
 */
export function exportAnnotatedMapPng(opts: SnapshotExportOptions): boolean {
  const {
    sourceCanvas,
    day,
    chapterTitle,
    chapterNumber,
    ghostLabel,
    palette = 'classic',
    spotlightLabel,
  } = opts;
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
  const meta = buildSnapshotCartoucheMeta({
    day,
    chapterTitle,
    chapterNumber,
    ghostLabel,
    palette,
    spotlightLabel,
  });
  const boxW = Math.min(w - pad * 2, Math.round(470 * scale));
  const boxH = Math.round((92 + meta.badges.length * 20) * scale);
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
  ctx.fillText(meta.kicker, tx, pad + Math.round(12 * scale));

  ctx.font = `700 ${Math.round(22 * scale)}px "Cinzel", Georgia, serif`;
  ctx.fillStyle = '#f7f2e7';
  ctx.fillText(meta.dateLine, tx, pad + Math.round(29 * scale));

  ctx.font = `500 ${Math.round(12 * scale)}px "Inter", sans-serif`;
  ctx.fillStyle = '#cfd8e3';
  ctx.fillText(meta.chapterLine, tx, pad + Math.round(62 * scale));

  meta.badges.forEach((b, i) => {
    ctx.font = `600 ${Math.round(10.5 * scale)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, tx, pad + Math.round((84 + i * 19) * scale));
  });
  ctx.restore();

  // Bottom-left Compact Palette-Synced Faction Legend Strip (dynamically measured width)
  const legendItems = buildSnapshotLegendItems(palette);
  const legH = Math.round(32 * scale);
  const swatchSize = Math.round(10 * scale);
  const swatchGap = Math.round(14 * scale);
  const itemGap = Math.round(14 * scale);
  const legPadX = Math.round(12 * scale);
  ctx.save();
  ctx.font = `600 ${Math.round(10.5 * scale)}px "Inter", sans-serif`;
  let measuredLegW = legPadX * 2;
  for (let i = 0; i < legendItems.length; i++) {
    measuredLegW += swatchGap + ctx.measureText(legendItems[i].label).width;
    if (i < legendItems.length - 1) measuredLegW += itemGap;
  }
  const legW = Math.min(w - pad * 2, Math.ceil(measuredLegW));
  const legY = h - pad - legH;
  ctx.fillStyle = 'rgba(10, 16, 24, 0.86)';
  ctx.beginPath();
  ctx.roundRect(pad, legY, legW, legH, Math.round(8 * scale));
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 168, 87, 0.35)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  let cx = pad + legPadX;
  const cy = legY + legH / 2;
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.fillRect(cx, cy - Math.round(5 * scale), swatchSize, swatchSize);
    cx += swatchGap;
    ctx.fillStyle = '#ebe5d8';
    ctx.fillText(item.label, cx, cy);
    cx += ctx.measureText(item.label).width + itemGap;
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
    window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }, 'image/png');

  return true;
}
