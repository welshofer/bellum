import { CartographicPalette, getCountryBaseFill, resolveCountryBaseFill } from '../utils/colors';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { BakedGlobalAtlas } from './bakedAtlas';
import { WORLD_CACHE_SCALE, WORLD_H, WORLD_W } from './projection';

export interface WorldBaseDrawParams {
  baked: BakedGlobalAtlas;
  palette: CartographicPalette;
  mapTheme?: MapThemeId;
  showPolitical: boolean;
  showGeography: boolean;
  isPostWarEurope: boolean;
  prePolPartition: boolean;
  preBessarabia: boolean;
  preWinterWarEnd: boolean;
  hasKarafutoJapan: boolean;
  hasViennaTransylvania: boolean;
}

export interface OceanGradientRadii {
  innerR: number;
  outerR: number;
  vigInnerR: number;
  vigOuterR: number;
}

/**
 * Computes radial gradient and vignette radii guaranteed to cover every viewport
 * corner on portrait mobile (e.g. 390×844), tablet, and widescreen desktop aspect ratios.
 */
export function computeOceanGradientRadii(width: number, height: number): OceanGradientRadii {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1280;
  const safeH = Number.isFinite(height) && height > 0 ? height : 720;
  const minSide = Math.min(safeW, safeH);
  const maxSide = Math.max(safeW, safeH);
  const cornerFromCenter = Math.hypot(safeW * 0.5, safeH * 0.5);
  const cornerFromOceanFocus = Math.hypot(safeW * 0.5, safeH * 0.56);
  return {
    innerR: minSide * 0.08,
    outerR: Math.max(safeW * 0.88, cornerFromOceanFocus * 1.06),
    vigInnerR: minSide * 0.36,
    vigOuterR: Math.max(maxSide * 0.78, cornerFromCenter * 1.08),
  };
}

/**
 * Renders the cached ocean radial depth gradient & subtle nautical vignette.
 * Rebuilt only when the canvas viewport resizes.
 */
export function renderOceanCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
  mapTheme: MapThemeId = 'obsidian'
): void {
  const octx = canvas.getContext('2d');
  if (!octx) return;

  const theme = getMapTheme(mapTheme);
  const radii = computeOceanGradientRadii(width, height);
  const sx = canvas.width > 0 && width > 0 ? canvas.width / width : dpr;
  const sy = canvas.height > 0 && height > 0 ? canvas.height / height : dpr;
  octx.save();
  octx.setTransform(sx, 0, 0, sy, 0, 0);
  const oceanGrad = octx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    radii.innerR,
    width * 0.5,
    height * 0.5,
    radii.outerR
  );
  oceanGrad.addColorStop(0, theme.oceanStops[0]);
  oceanGrad.addColorStop(0.52, theme.oceanStops[1]);
  oceanGrad.addColorStop(0.84, theme.oceanStops[2]);
  oceanGrad.addColorStop(1, theme.oceanStops[3]);
  octx.fillStyle = oceanGrad;
  octx.fillRect(0, 0, width, height);

  // Subtle vintage nautical depth-ring vignette
  const vigGrad = octx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    radii.vigInnerR,
    width * 0.5,
    height * 0.5,
    radii.vigOuterR
  );
  vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vigGrad.addColorStop(1, theme.vignetteOuter);
  octx.fillStyle = vigGrad;
  octx.fillRect(0, 0, width, height);
  octx.restore();
}

/**
 * Renders the 4096×2520 cached world-space political & topographic relief base layer.
 * Rebuilt only across major pre-war / post-war border transitions or palette/layer toggles.
 */
export function renderWorldBaseCanvas(
  canvas: HTMLCanvasElement,
  params: WorldBaseDrawParams
): void {
  const wb = canvas.getContext('2d');
  if (!wb) return;

  const {
    baked: bk,
    palette,
    mapTheme = 'obsidian',
    showPolitical,
    showGeography,
    isPostWarEurope,
    prePolPartition,
    preBessarabia,
    preWinterWarEnd,
    hasKarafutoJapan,
    hasViennaTransylvania,
  } = params;
  const theme = getMapTheme(mapTheme);

  wb.save();
  wb.setTransform(1, 0, 0, 1, 0, 0);
  wb.clearRect(0, 0, WORLD_W * WORLD_CACHE_SCALE, WORLD_H * WORLD_CACHE_SCALE);
  wb.scale(WORLD_CACHE_SCALE, WORLD_CACHE_SCALE);

  // 3-tier Continental Shelf Bathymetry Halo & Crisp Coastal Ink Edge
  wb.strokeStyle = theme.shelfOuter;
  wb.lineWidth = 15.0;
  wb.lineJoin = 'round';
  wb.stroke(bk.landPath);
  wb.strokeStyle = theme.shelfMid;
  wb.lineWidth = 6.5;
  wb.stroke(bk.landPath);
  wb.strokeStyle = theme.shelfInner;
  wb.lineWidth = 2.0;
  wb.stroke(bk.landPath);
  wb.fillStyle = showPolitical ? theme.landBase : theme.nonPoliticalLand;
  wb.fill(bk.landPath);

  if (showPolitical) {
    for (const c of bk.countries) {
      wb.fillStyle =
        palette === 'classic'
          ? c.baseFill
          : resolveCountryBaseFill(c.id, c.profile?.id, palette);
      wb.fill(c.path2D);
    }

    wb.save();
    wb.clip(bk.landPath);

    // Japanese South Sakhalin (Karafuto) & Kuril Islands (1931 -> Aug 25, 1945)
    if (hasKarafutoJapan) {
      wb.fillStyle = getCountryBaseFill('392', palette);
      wb.fill(bk.karafutoPath);
    }

    // Pre-May 1945 Authentic 1938 European Borders (East Prussia, Silesia, 1938 Poland Kresy, Finnish Karelia)
    if (!isPostWarEurope) {
      if (bk.pol1938Path && prePolPartition) {
        wb.fillStyle = getCountryBaseFill('616', palette);
        wb.fill(bk.pol1938Path);
        wb.strokeStyle = theme.borderStroke;
        wb.lineWidth = Math.max(0.7, theme.borderLineWidth);
        wb.stroke(bk.pol1938Path);
      }

      if (bk.ger1938Path) {
        wb.fillStyle = getCountryBaseFill('276', palette);
        wb.fill(bk.ger1938Path);
        wb.strokeStyle = theme.borderStroke;
        wb.lineWidth = Math.max(0.75, theme.borderLineWidth);
        wb.stroke(bk.ger1938Path);
      }

      if (bk.austriaPath) {
        wb.fillStyle = getCountryBaseFill('040', palette);
        wb.fill(bk.austriaPath);
      }

      if (bk.rom1938Path && preBessarabia) {
        wb.fillStyle = getCountryBaseFill('642', palette);
        wb.fill(bk.rom1938Path);
      }

      if (bk.fin1938Path && preWinterWarEnd) {
        wb.fillStyle = getCountryBaseFill('246', palette);
        wb.fill(bk.fin1938Path);
      }

      if (hasViennaTransylvania) {
        wb.fillStyle = getCountryBaseFill('348', palette);
        wb.fill(bk.transylvaniaPath);
      }
    }
    wb.restore();
  }

  // Baked Shaded Topographic Relief (Mountains, Pripyat Marshes, Ardennes Forest, Qattara, Sahara)
  if (showGeography) {
    wb.save();
    wb.clip(bk.landPath);
    const rel = theme.relief;
    for (const item of bk.reliefFeatures) {
      const kind = item.rf.kind;
      if (kind === 'mountain') {
        wb.fillStyle = rel.mountainFill;
        wb.fill(item.path2D);
        wb.strokeStyle = rel.mountainStroke;
        wb.lineWidth = 0.85 * theme.strokeBoost;
        wb.stroke(item.path2D);
        wb.strokeStyle = rel.mountainPeak;
        wb.lineWidth = 0.7 * theme.strokeBoost;
        for (const pk of item.peaks) {
          wb.beginPath();
          wb.moveTo(pk[0] - 2.8, pk[1] + 2.0);
          wb.lineTo(pk[0], pk[1] - 2.2);
          wb.lineTo(pk[0] + 2.8, pk[1] + 2.0);
          wb.stroke();
        }
      } else if (kind === 'marsh') {
        wb.fillStyle = rel.marshFill;
        wb.fill(item.path2D);
        wb.strokeStyle = rel.marshStroke;
        wb.lineWidth = 0.7 * theme.strokeBoost;
        wb.setLineDash([2.5, 2.5]);
        wb.stroke(item.path2D);
        wb.setLineDash([]);
      } else if (kind === 'forest') {
        wb.fillStyle = rel.forestFill;
        wb.fill(item.path2D);
        wb.strokeStyle = rel.forestStroke;
        wb.lineWidth = 0.7 * theme.strokeBoost;
        wb.stroke(item.path2D);
      } else if (kind === 'desert') {
        wb.fillStyle = rel.desertFill;
        wb.fill(item.path2D);
      }
    }
    wb.restore();
  }
  wb.restore();
}
