import { CartographicPalette, getFactionColors, getPowerShading } from './colors';
import { triggerBlobDownload } from './exportData';
import { MapThemeId, getMapTheme } from './mapThemes';
import { formatDayISO, formatDayLong, getWarPhase } from './time';

export interface SnapshotExportOptions {
  sourceCanvas: HTMLCanvasElement;
  day: number;
  chapterTitle: string;
  chapterNumber: number;
  ghostLabel?: string | null;
  palette?: CartographicPalette;
  mapTheme?: MapThemeId;
  spotlightLabel?: string | null;
}

export interface SnapshotThemeStyle {
  frameBorder: string;
  cartoucheFill: string;
  cartoucheBorder: string;
  legendFill: string;
  legendBorder: string;
  kickerColor: string;
  dateColor: string;
  chapterColor: string;
  legendTextColor: string;
  labelFontScale: number;
  strokeBoost: number;
}

/**
 * Resolves frame, cartouche, legend, typography, and stroke tokens for exported PNG slides
 * synchronized to the active MapThemeId (War Room Obsidian, Archival Parchment, or Projector).
 */
export function resolveSnapshotThemeStyle(mapTheme?: MapThemeId): SnapshotThemeStyle {
  const theme = getMapTheme(mapTheme);
  if (theme.id === 'parchment') {
    return {
      frameBorder: theme.pillBorder,
      cartoucheFill: theme.pillBg,
      cartoucheBorder: theme.pillBorder,
      legendFill: theme.pillBg,
      legendBorder: theme.minimapCoast,
      kickerColor: theme.minimapFrameStroke,
      dateColor: theme.cityPrimary,
      chapterColor: theme.citySecondary,
      legendTextColor: theme.pillText,
      labelFontScale: theme.labelFontScale,
      strokeBoost: theme.strokeBoost,
    };
  }
  if (theme.id === 'projector') {
    return {
      frameBorder: theme.pillBorder,
      cartoucheFill: theme.pillBg,
      cartoucheBorder: theme.pillBorder,
      legendFill: theme.pillBg,
      legendBorder: theme.pillBorder,
      kickerColor: theme.minimapFrameStroke,
      dateColor: theme.cityPrimary,
      chapterColor: theme.citySecondary,
      legendTextColor: theme.pillText,
      labelFontScale: theme.labelFontScale,
      strokeBoost: theme.strokeBoost,
    };
  }
  return {
    frameBorder: 'rgba(212, 168, 87, 0.52)',
    cartoucheFill: 'rgba(10, 16, 24, 0.88)',
    cartoucheBorder: 'rgba(212, 168, 87, 0.58)',
    legendFill: 'rgba(10, 16, 24, 0.86)',
    legendBorder: 'rgba(212, 168, 87, 0.35)',
    kickerColor: '#d4a857',
    dateColor: '#f7f2e7',
    chapterColor: '#cfd8e3',
    legendTextColor: '#ebe5d8',
    labelFontScale: theme.labelFontScale,
    strokeBoost: theme.strokeBoost,
  };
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
  const fc = getFactionColors(palette);
  return [
    { color: ps.germany.stroke, label: 'Germany' },
    { color: ps.italy.stroke, label: 'Italy' },
    { color: ps.axis_ally.stroke, label: 'Axis Ally' },
    { color: ps.japan.stroke, label: 'Japan' },
    { color: ps.ussr.stroke, label: 'USSR' },
    { color: ps.western_allies.stroke, label: 'Western Allies' },
    { color: fc.china.border, label: 'China' },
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
    badges.push({
      text: `--- GHOST COMPARISON: ${opts.ghostLabel}`,
      color: opts.palette === 'colorblind' ? '#ffb878' : '#ff9ea2',
    });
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

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function releaseCanvasBuffer(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Composites the live BELLUM canvas with a gilded cartographic title cartouche,
 * exact historical date stamp, chapter caption, and palette-synced faction legend,
 * then downloads a high-resolution PNG slide ready for PowerPoint / Google Slides.
 */
export function exportAnnotatedMapPng(opts: SnapshotExportOptions): Promise<boolean> {
  const {
    sourceCanvas,
    day,
    chapterTitle,
    chapterNumber,
    ghostLabel,
    palette = 'classic',
    mapTheme = 'obsidian',
    spotlightLabel,
  } = opts;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w < 100 || h < 100) return Promise.resolve(false);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) {
    releaseCanvasBuffer(out);
    return Promise.resolve(false);
  }

  try {
    ctx.drawImage(sourceCanvas, 0, 0);
  } catch {
    releaseCanvasBuffer(out);
    return Promise.resolve(false);
  }

  const themeStyle = resolveSnapshotThemeStyle(mapTheme);
  const scale = Math.max(1, w / 1400);
  const fontScale = scale * themeStyle.labelFontScale;
  const pad = Math.round(22 * scale);

  // Subtle theme-synced cartographic border frame
  ctx.strokeStyle = themeStyle.frameBorder;
  ctx.lineWidth = Math.max(2, 2.2 * scale) * themeStyle.strokeBoost;
  ctx.strokeRect(pad * 0.5, pad * 0.5, w - pad, h - pad);

  // Top-left War-Room Title Cartouche (dynamically measured width with clip + maxWidth)
  const meta = buildSnapshotCartoucheMeta({
    day,
    chapterTitle,
    chapterNumber,
    ghostLabel,
    palette,
    spotlightLabel,
  });
  const padX = Math.round(16 * scale);
  const kickerFont = `700 ${Math.round(11 * fontScale)}px "IBM Plex Mono", monospace`;
  const dateFont = `700 ${Math.round(22 * fontScale)}px "Cinzel", Georgia, serif`;
  const chapterFont = `500 ${Math.round(12 * fontScale)}px "Inter", sans-serif`;
  const badgeFont = `600 ${Math.round(10.5 * fontScale)}px "IBM Plex Mono", monospace`;

  ctx.save();
  ctx.font = kickerFont;
  let maxTextW = ctx.measureText(meta.kicker).width;
  ctx.font = dateFont;
  maxTextW = Math.max(maxTextW, ctx.measureText(meta.dateLine).width);
  ctx.font = chapterFont;
  maxTextW = Math.max(maxTextW, ctx.measureText(meta.chapterLine).width);
  ctx.font = badgeFont;
  for (const b of meta.badges) {
    maxTextW = Math.max(maxTextW, ctx.measureText(b.text).width);
  }
  ctx.restore();

  const desiredBoxW = Math.max(Math.round(470 * scale), Math.ceil(maxTextW + padX * 2));
  const boxW = Math.min(w - pad * 2, desiredBoxW);
  const boxH = Math.round((92 + meta.badges.length * 20) * fontScale);
  const maxTextDrawW = Math.max(1, boxW - padX * 2);

  ctx.save();
  ctx.fillStyle = themeStyle.cartoucheFill;
  traceRoundedRect(ctx, pad, pad, boxW, boxH, Math.round(12 * scale));
  ctx.fill();
  ctx.strokeStyle = themeStyle.cartoucheBorder;
  ctx.lineWidth = Math.max(1.2, 1.4 * scale) * themeStyle.strokeBoost;
  ctx.stroke();
  ctx.clip();

  const tx = pad + padX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = kickerFont;
  ctx.fillStyle = themeStyle.kickerColor;
  ctx.fillText(meta.kicker, tx, pad + Math.round(12 * fontScale), maxTextDrawW);

  ctx.font = dateFont;
  ctx.fillStyle = themeStyle.dateColor;
  ctx.fillText(meta.dateLine, tx, pad + Math.round(29 * fontScale), maxTextDrawW);

  ctx.font = chapterFont;
  ctx.fillStyle = themeStyle.chapterColor;
  ctx.fillText(meta.chapterLine, tx, pad + Math.round(62 * fontScale), maxTextDrawW);

  meta.badges.forEach((b, i) => {
    ctx.font = badgeFont;
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, tx, pad + Math.round((84 + i * 19) * fontScale), maxTextDrawW);
  });
  ctx.restore();

  // Bottom-left Compact Palette- & Theme-Synced Faction Legend Strip (dynamically measured + clipped)
  const legendItems = buildSnapshotLegendItems(palette);
  const legH = Math.round(32 * fontScale);
  const swatchSize = Math.round(10 * fontScale);
  const swatchGap = Math.round(14 * fontScale);
  const itemGap = Math.round(14 * scale);
  const legPadX = Math.round(12 * scale);
  ctx.save();
  ctx.font = `600 ${Math.round(10.5 * fontScale)}px "Inter", sans-serif`;
  const itemWidths = legendItems.map((item) => ctx.measureText(item.label).width);
  let measuredLegW = legPadX * 2;
  for (let i = 0; i < legendItems.length; i++) {
    measuredLegW += swatchGap + itemWidths[i];
    if (i < legendItems.length - 1) measuredLegW += itemGap;
  }
  const legW = Math.min(w - pad * 2, Math.ceil(measuredLegW));
  const legY = h - pad - legH;
  ctx.fillStyle = themeStyle.legendFill;
  traceRoundedRect(ctx, pad, legY, legW, legH, Math.round(8 * scale));
  ctx.fill();
  ctx.strokeStyle = themeStyle.legendBorder;
  ctx.lineWidth = Math.max(1, scale) * themeStyle.strokeBoost;
  ctx.stroke();
  ctx.clip();

  const innerAvailable = Math.max(1, legW - legPadX * 2);
  const innerMeasured = Math.max(1, measuredLegW - legPadX * 2);
  const fitRatio = measuredLegW > legW ? Math.min(1, innerAvailable / innerMeasured) : 1;
  const effSwatchSize = Math.max(6, Math.round(swatchSize * fitRatio));
  const effSwatchGap = Math.max(effSwatchSize + 2, Math.round(swatchGap * fitRatio));
  const effItemGap = Math.max(4, Math.round(itemGap * fitRatio));

  ctx.textBaseline = 'middle';
  let cx = pad + legPadX;
  const cy = legY + legH / 2;
  for (let i = 0; i < legendItems.length; i++) {
    const item = legendItems[i];
    ctx.fillStyle = item.color;
    ctx.fillRect(cx, cy - Math.round(effSwatchSize / 2), effSwatchSize, effSwatchSize);
    cx += effSwatchGap;
    ctx.fillStyle = themeStyle.legendTextColor;
    const labelDrawW = Math.max(12, Math.floor(itemWidths[i] * fitRatio));
    ctx.fillText(item.label, cx, cy, labelDrawW);
    cx += labelDrawW + effItemGap;
  }
  ctx.restore();

  const filename = `bellum-ww2-${formatDayISO(day)}.png`;
  return new Promise<boolean>((resolve) => {
    try {
      out.toBlob((blob) => {
        try {
          if (!blob) {
            resolve(false);
            return;
          }
          triggerBlobDownload(blob, filename, 5_000);
          resolve(true);
        } catch {
          resolve(false);
        } finally {
          releaseCanvasBuffer(out);
        }
      }, 'image/png');
    } catch {
      releaseCanvasBuffer(out);
      resolve(false);
    }
  });
}
