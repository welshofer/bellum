import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getAlignmentFill,
  getBattleVictorColors,
  getCountryBaseFill,
  getFactionColors,
  getGhostOutlineColor,
  getIslandNodeColors,
  getOverlayAccentColors,
  getPostWarZoneColors,
  getPowerShading,
  getStatusMeterColors,
  getTelemetryPaletteColors,
} from '../src/utils/colors';
import { getAnnotationColors } from '../src/utils/annotations';
import { resolveBattleMarkerStyle, traceBattleMarkerShape } from '../src/map/drawEntities';
import { computeOceanGradientRadii } from '../src/map/drawWorldBase';
import { formatGraticuleDegree, getMapTheme } from '../src/utils/mapThemes';
import { chooseScaleBar, kmPerWorldPxAtLat } from '../src/map/projection';
import { BATTLE_EVENTS } from '../src/data/operations';
import { getCountryById } from '../src/data/countries';
import { resolveDispatchAccentColor } from '../src/components/DispatchToast';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';

describe('cartographic palettes, scale bar, and expanded dataset coverage', () => {
  it('provides distinct high-contrast Okabe-Ito colorblind-safe fills and power shadings', () => {
    const classicGer = getCountryBaseFill('276', 'classic');
    const cbGer = getCountryBaseFill('276', 'colorblind');
    const cbUssr = getCountryBaseFill('643', 'colorblind');
    const cbUsa = getCountryBaseFill('840', 'colorblind');

    assert.notEqual(classicGer, cbGer);
    assert.notEqual(cbGer, cbUssr);
    assert.notEqual(cbUssr, cbUsa);

    const classicPow = getPowerShading('classic');
    const cbPow = getPowerShading('colorblind');
    assert.notEqual(classicPow.germany.stroke, cbPow.germany.stroke);
    assert.notEqual(cbPow.germany.stroke, cbPow.ussr.stroke);
  });

  it('computes accurate latitude-adjusted scale bars across zoom levels', () => {
    const eqKmPerPx = kmPerWorldPxAtLat(0);
    const highLatKmPerPx = kmPerWorldPxAtLat(60);
    assert.ok(highLatKmPerPx < eqKmPerPx * 0.65, 'High latitude scale should compress significantly vs equator');

    const globalScale = chooseScaleBar(eqKmPerPx / 1.0, 90);
    const zoomedScale = chooseScaleBar(eqKmPerPx / 8.0, 90);
    assert.ok(globalScale.km > zoomedScale.km, 'Zooming in should decrease scale bar km');
    assert.ok(globalScale.widthPx >= 28 && globalScale.widthPx <= 90);
    assert.ok(zoomedScale.widthPx >= 28 && zoomedScale.widthPx <= 90);
  });

  it('includes full pre-war (1931-1939), wartime, post-war (1945-1946), landmark, and Pacific coverage', () => {
    const preWar = BATTLE_EVENTS.filter((b) => b.date < '1939-09-01');
    const postWar = BATTLE_EVENTS.filter((b) => b.date >= '1945-06-01');
    assert.ok(preWar.length >= 12, `Expected >=12 pre-war events, got ${preWar.length}`);
    assert.ok(postWar.length >= 10, `Expected >=10 post-war/endgame events, got ${postWar.length}`);
    assert.ok(TACTICAL_LANDMARKS.length >= 30, `Expected >=30 tactical landmarks, got ${TACTICAL_LANDMARKS.length}`);
    assert.ok(PACIFIC_ISLAND_NODES.length >= 20, `Expected >=20 Pacific island nodes, got ${PACIFIC_ISLAND_NODES.length}`);
  });

  it('synchronizes status meter colors, sidebar base legend, map containerBg, and timeline aria-valuetext (ATTR-2)', () => {
    const classicMeter = getStatusMeterColors('classic');
    const cbMeter = getStatusMeterColors('colorblind');
    assert.notEqual(classicMeter.axisBar, cbMeter.axisBar);
    assert.notEqual(classicMeter.sovietBar, cbMeter.sovietBar);
    assert.notEqual(cbMeter.axisBar, cbMeter.sovietBar);
    assert.notEqual(cbMeter.alliedBar, cbMeter.sovietBar);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    const mapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
      'utf8'
    );
    const timelineSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
      'utf8'
    );

    assert.match(sidebarSrc, /getCountryBaseFill\('276', palette\)/);
    assert.match(inspectorSrc, /getStatusMeterColors\(palette\)/);
    assert.doesNotMatch(inspectorSrc, /bg-\[#c93b3e\]/);
    assert.match(mapSrc, /getMapTheme\(mapTheme\)\.containerBg/);
    assert.doesNotMatch(mapSrc, /bg-\[#08121d\]/);
    assert.match(timelineSrc, /aria-valuetext=\{formatDayLong\(currentDay\)\}/);
  });

  it('wires Okabe-Ito colorblind-safe colors across Canvas badges, battles, arrows, ghost outlines, and post-war zones (USE-2)', () => {
    const classicF = getFactionColors('classic');
    const cbF = getFactionColors('colorblind');
    assert.notEqual(classicF.germany.bg, cbF.germany.bg);
    assert.notEqual(classicF.ussr.bg, cbF.ussr.bg);
    assert.notEqual(cbF.germany.arrow, cbF.ussr.arrow);

    const cbZones = getPostWarZoneColors('colorblind');
    assert.equal(cbZones.ussr.fill, getPowerShading('colorblind').ussr.fill);
    assert.notEqual(cbZones.ussr.fill, getPostWarZoneColors('classic').ussr.fill);

    const classicB = getBattleVictorColors('classic');
    const cbB = getBattleVictorColors('colorblind');
    assert.notEqual(classicB.axisFill, cbB.axisFill);
    assert.notEqual(classicB.ussrFill, cbB.ussrFill);
    assert.notEqual(cbB.axisFill, cbB.ussrFill);

    assert.notEqual(getGhostOutlineColor('germany', 'classic'), getGhostOutlineColor('germany', 'colorblind'));
    assert.notEqual(getGhostOutlineColor('ussr', 'classic'), getGhostOutlineColor('ussr', 'colorblind'));
  });

  it('wires colorblind parity into TelemetryBar/InspectorPanel/Sidebar and theme tokens into TacticalMinimap and borders (USE-3)', () => {
    assert.notEqual(getAlignmentFill('axis', 'classic'), getAlignmentFill('axis', 'colorblind'));
    assert.notEqual(getAlignmentFill('soviet', 'classic'), getAlignmentFill('soviet', 'colorblind'));
    assert.notEqual(getAlignmentFill('axis', 'colorblind'), getAlignmentFill('soviet', 'colorblind'));

    const classicTm = getTelemetryPaletteColors('classic');
    const cbTm = getTelemetryPaletteColors('colorblind');
    assert.notEqual(classicTm.atlanticBuilt, cbTm.atlanticBuilt);
    assert.notEqual(classicTm.atlanticSunk, cbTm.atlanticSunk);
    assert.equal(cbTm.atlanticSunkDash, '3 2', 'Colorblind Atlantic Sunk curve should include redundant dashed line encoding');
    assert.equal(classicTm.atlanticSunkDash, undefined);

    const obs = getMapTheme('obsidian');
    const parch = getMapTheme('parchment');
    const proj = getMapTheme('projector');
    assert.ok(proj.borderLineWidth > obs.borderLineWidth, 'Projector theme should use thicker high-contrast political borders');
    assert.notEqual(obs.borderStroke, proj.borderStroke);
    assert.notEqual(obs.minimapOcean, parch.minimapOcean);
    assert.notEqual(obs.minimapOcean, proj.minimapOcean);

    const telemetrySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'), 'utf8');
    const inspectorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'), 'utf8');
    const minimapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    assert.match(telemetrySrc, /getTelemetryPaletteColors\(palette\)/);
    assert.match(telemetrySrc, /strokeDasharray=\{secondaryDash\}/);
    assert.match(appSrc, /<TelemetryBar[\s\S]*palette=\{palette\}/);
    assert.match(inspectorSrc, /getAlignmentFill\(/);
    assert.match(inspectorSrc, /getFactionColors\(palette\)/);
    assert.match(inspectorSrc, /getPostWarZoneColors\(palette\)/);
    assert.doesNotMatch(inspectorSrc, /\bALIGNMENT_FILL\[/);
    assert.match(sidebarSrc, /getPowerShading\(palette\)\.vichy/);
    assert.match(minimapSrc, /getMapTheme\(mapTheme\)/);
    assert.match(mapSrc, /themeSpec\.borderStroke/);
    assert.match(mapSrc, /<TacticalMinimap[\s\S]*mapTheme=\{mapTheme\}/);
  });

  it('syncs Pacific perimeter and island nodes to colorblind palette & spotlight and highlights selected overlays/units (ATTR-11)', () => {
    const classicIsl = getIslandNodeColors('classic');
    const cbIsl = getIslandNodeColors('colorblind');
    assert.notEqual(classicIsl.japan, cbIsl.japan);
    assert.notEqual(classicIsl.contested, cbIsl.contested);
    assert.notEqual(cbIsl.japan, cbIsl.allies);
    assert.notEqual(cbIsl.contested, cbIsl.japan);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const entitiesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');

    assert.match(mapSrc, /ctx\.strokeStyle = powerShading\.japan\.stroke;/);
    assert.match(mapSrc, /const isZoneSel = sel\?\.kind === 'postwar_zone'/);
    assert.match(mapSrc, /drawPacificIslandNodes\(\{[\s\S]*palette:\s*activePalette[\s\S]*factionSpotlight:/);
    assert.match(mapSrc, /positioned\.splice\(selIdx, 1\);\s*positioned\.push\(selItem\);/);
    assert.match(entitiesSrc, /getIslandNodeColors\(palette\)/);
    assert.match(entitiesSrc, /getSpotlightAlpha\(/);
    assert.match(overlaysSrc, /const isNavalSel = sel\?\.kind === 'naval'/);
    assert.match(overlaysSrc, /const isAirSel = sel\?\.kind === 'air'/);
  });

  it('dissolves 2011 South Sudan into Anglo-Egyptian Sudan and scales cleanly down to 1-5 km tactical zooms (FUNC-22)', () => {
    // South Sudan ('728') matches Anglo-Egyptian Sudan ('729') base fill and aliases cleanly to Egypt/Sudan profile ('818')
    assert.equal(getCountryBaseFill('728', 'classic'), getCountryBaseFill('729', 'classic'));
    assert.equal(getCountryById('728')?.id, '818');

    // Tactical scale bar steps down to 1, 2, 5 km at high zoom
    assert.equal(chooseScaleBar(0.06, 108).km, 5);
    assert.equal(chooseScaleBar(0.025, 108).km, 2);
    assert.equal(chooseScaleBar(0.012, 108).km, 1);

    const atlasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(atlasSrc, /SUDAN_BLOC = new Set\(\['729', '728'\]\)/);
    assert.match(atlasSrc, /ROMANIA_PRE1940_BLOC = new Set\(\['642', '498'\]\)/);
    assert.match(mapSrc, /if \(!pointerInsideRef\.current && coordReadoutRef\.current\)/);
  });

  it('syncs DispatchToast accent colors to Okabe-Ito colorblind palette while keeping atomic & political highlights distinct (USE-17)', () => {
    const classicAxis = resolveDispatchAccentColor({ type: 'battle', victor: 'axis' }, 'classic');
    const cbAxis = resolveDispatchAccentColor({ type: 'battle', victor: 'axis' }, 'colorblind');
    const classicUssr = resolveDispatchAccentColor({ type: 'battle', victor: 'ussr' }, 'classic');
    const cbUssr = resolveDispatchAccentColor({ type: 'battle', victor: 'ussr' }, 'colorblind');
    const cbAllies = resolveDispatchAccentColor({ type: 'battle', victor: 'allies' }, 'colorblind');

    assert.notEqual(classicAxis, cbAxis);
    assert.notEqual(classicUssr, cbUssr);
    assert.notEqual(cbAxis, cbUssr);
    assert.notEqual(cbAxis, cbAllies);
    assert.notEqual(cbUssr, cbAllies);

    // Negative controls: atomic and political retain distinct highlight tones across both palettes
    assert.equal(resolveDispatchAccentColor({ type: 'atomic', victor: 'allies' }, 'classic'), '#fff099');
    assert.equal(resolveDispatchAccentColor({ type: 'atomic', victor: 'allies' }, 'colorblind'), '#fff099');
    assert.equal(resolveDispatchAccentColor({ type: 'political', victor: 'political' }, 'classic'), '#f0c771');
    assert.equal(resolveDispatchAccentColor({ type: 'political', victor: 'political' }, 'colorblind'), '#f0c771');

    const toastSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/DispatchToast.tsx'), 'utf8');
    assert.match(toastSrc, /onMouseEnter=\{\(\) => \{\s*hoveredRef\.current = true;\s*emitPauseState\(\);\s*\}\}/);
    assert.match(toastSrc, /onMouseLeave=\{\(\) => \{\s*hoveredRef\.current = false;\s*emitPauseState\(\);\s*\}\}/);
    assert.match(toastSrc, /onFocus=\{\(\) => \{\s*focusedRef\.current = true;\s*emitPauseState\(\);\s*\}\}/);
    assert.match(toastSrc, /onBlur=/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /<DispatchToast[\s\S]*?palette=\{palette\}[\s\S]*?onPauseChange=\{handleDispatchPauseChange\}/);
  });

  it('meets WCAG 2.1 AA contrast (>= 5.5:1) for --text-muted and eliminates sub-AA muted grays across HUD components (Loop 199)', () => {
    const relativeLuminance = (hex: string): number => {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
      assert.ok(m, `Expected 6-digit hex, got ${hex}`);
      const toLin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return (
        0.2126 * toLin(parseInt(m[1], 16)) +
        0.7152 * toLin(parseInt(m[2], 16)) +
        0.0722 * toLin(parseInt(m[3], 16))
      );
    };
    const contrastRatio = (fg: string, bg: string): number => {
      const l1 = relativeLuminance(fg);
      const l2 = relativeLuminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const mutedMatch = css.match(/--text-muted:\s*(#[0-9a-f]{6})/i);
    assert.ok(mutedMatch, 'Expected --text-muted token in src/index.css');
    const mutedHex = mutedMatch[1];

    // Meets WCAG AA (>= 4.5:1) with comfortable margin (>= 5.5:1) on both obsidian panel & elevated cards
    assert.ok(
      contrastRatio(mutedHex, '#0e151f') >= 6.0,
      `Expected --text-muted (${mutedHex}) >= 6.0:1 on #0e151f, got ${contrastRatio(mutedHex, '#0e151f').toFixed(2)}`
    );
    assert.ok(
      contrastRatio(mutedHex, '#16202e') >= 5.5,
      `Expected --text-muted (${mutedHex}) >= 5.5:1 on #16202e, got ${contrastRatio(mutedHex, '#16202e').toFixed(2)}`
    );

    // Negative control: legacy hexes genuinely failed WCAG AA (< 4.5:1) on elevated surface #16202e
    assert.ok(contrastRatio('#697788', '#16202e') < 4.5);
    assert.ok(contrastRatio('#6f7a89', '#16202e') < 4.5);

    const auditedFiles = [
      'src/index.css',
      'src/components/TelemetryBar.tsx',
      'src/components/ClassroomSidebar.tsx',
      'src/components/InspectorPanel.tsx',
      'src/components/EuropeMap.tsx',
      'src/components/SearchModal.tsx',
      'src/components/QuizModal.tsx',
      'src/components/BookmarkDeckModal.tsx',
    ];
    for (const rel of auditedFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      assert.doesNotMatch(
        src,
        /#(697788|6f7a89|748294|788596|7c8999|7c8a9b|7f8c9b|7f8e9f|7f8f9f)\b/i,
        `Found legacy low-contrast muted gray in ${rel}`
      );
    }
  });

  it('completes Okabe-Ito colorblind parity across remaining canvas overlays, battle pulses, annotation pins, post-war hatches, and Ghost Compare banner (Loop 200)', () => {
    // 1. Battle pulse RGBs distinguish Axis, USSR, and Allies and switch cleanly under colorblind palette
    const classicB = getBattleVictorColors('classic');
    const cbB = getBattleVictorColors('colorblind');
    assert.notEqual(classicB.axisPulseRgb, cbB.axisPulseRgb);
    assert.notEqual(classicB.ussrPulseRgb, cbB.ussrPulseRgb);
    assert.notEqual(cbB.axisPulseRgb, cbB.ussrPulseRgb);
    assert.notEqual(cbB.axisPulseRgb, cbB.alliesPulseRgb);
    assert.equal(
      resolveBattleMarkerStyle({ type: 'land_battle', victor: 'axis' }, cbB).pulseRgb,
      cbB.axisPulseRgb
    );
    assert.equal(
      resolveBattleMarkerStyle({ type: 'land_battle', victor: 'ussr' }, cbB).pulseRgb,
      cbB.ussrPulseRgb
    );
    assert.equal(
      resolveBattleMarkerStyle({ type: 'land_battle', victor: 'allies' }, cbB).pulseRgb,
      cbB.alliesPulseRgb
    );
    // Negative control: atomic and political highlights remain distinct gold/yellow
    assert.equal(
      resolveBattleMarkerStyle({ type: 'atomic', victor: 'allies' }, cbB).fill,
      '#fff29e'
    );
    assert.equal(
      resolveBattleMarkerStyle({ type: 'political', victor: 'political' }, cbB).fill,
      '#d4a857'
    );

    // 2. Overlay accent palette switches every red/green channel to Okabe-Ito vermilion/amber/sky/teal
    const classicOv = getOverlayAccentColors('classic');
    const cbOv = getOverlayAccentColors('colorblind');
    for (const key of [
      'uboatFillRgb',
      'uboatStroke',
      'blackPitHatch',
      'blackPitLabel',
      'blackPitSubLabel',
      'raiderStroke',
      'radarRgb',
      'airAxis',
      'atlanticWallStroke',
      'ironCurtainStroke',
      'korea38Stroke',
      'korea38Label',
      'unitAttackPulseRgb',
    ] as const) {
      assert.notEqual(classicOv[key], cbOv[key], `Expected colorblind token for overlayAccents.${key}`);
    }

    // 3. Annotation pin colors shift crimson/emerald to vermilion/teal in colorblind mode
    const classicAnn = getAnnotationColors('classic');
    const cbAnn = getAnnotationColors('colorblind');
    assert.notEqual(classicAnn.crimson.fill, cbAnn.crimson.fill);
    assert.notEqual(classicAnn.emerald.fill, cbAnn.emerald.fill);
    assert.notEqual(cbAnn.crimson.fill, cbAnn.emerald.fill);

    // 4. Source wiring across EuropeMap, drawOverlays, drawAnnotations, and App Ghost Compare banner
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.doesNotMatch(mapSrc, /\bPOSTWAR_ZONE_COLORS\./, 'EuropeMap must use getPostWarZoneColors(activePal)');
    assert.match(mapSrc, /getPostWarZoneColors\(activePal\)/);
    assert.match(mapSrc, /getOverlayAccentColors\(activePal\)/);
    assert.match(mapSrc, /lastStaticSigRef\.current = '';/);
    assert.match(mapSrc, /patternsPaletteRef\.current !== activePalette/);
    assert.match(mapSrc, /activeOverlayAccents\.ironCurtainStroke/);
    assert.match(mapSrc, /activeOverlayAccents\.korea38Stroke/);
    assert.match(mapSrc, /labelOverlayAccents\.blackPitSubLabel/);
    assert.match(mapSrc, /drawMapAnnotations\(\{[\s\S]*?palette:\s*activePalette/);
    assert.match(mapSrc, /getAnnotationColors\(palette\)/);

    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(ovSrc, /getOverlayAccentColors\(palette\)/);
    assert.match(ovSrc, /overlayAccents\.uboatFillRgb/);
    assert.match(ovSrc, /overlayAccents\.raiderStroke/);
    assert.match(ovSrc, /overlayAccents\.radarRgb/);
    assert.match(ovSrc, /overlayAccents\.airAxis/);

    const annSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    assert.match(annSrc, /getAnnotationColors\(palette\)/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /bg-\[#b84f00\] text-white/);
    assert.match(appSrc, /text-\[#56ebd8\]/);
    // Verify active colorblind Ghost Compare pill meets WCAG 2.1 AA (>= 4.5:1) against white text
    const toLin = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lumBg = 0.2126 * toLin(0xb8) + 0.7152 * toLin(0x4f) + 0.0722 * toLin(0x00);
    const pillContrast = (1.0 + 0.05) / (lumBg + 0.05);
    assert.ok(pillContrast >= 4.5, `Expected colorblind Ghost pill contrast >= 4.5:1, got ${pillContrast.toFixed(2)}`);
  });

  it('renders political summits as 45-degree diplomatic diamonds with inner trim and battle elevation shadows (Loop 211)', () => {
    const capturePoints = (type: 'political' | 'land', r: number) => {
      const pts: [number, number][] = [];
      let closed = false;
      const mockCtx = {
        beginPath: () => {},
        moveTo: (x: number, y: number) => pts.push([x, y]),
        lineTo: (x: number, y: number) => pts.push([x, y]),
        closePath: () => {
          closed = true;
        },
      };
      traceBattleMarkerShape(mockCtx, type, r);
      return { pts, closed };
    };

    const diamond = capturePoints('political', 10);
    assert.equal(diamond.closed, true);
    assert.equal(diamond.pts.length, 4, 'Political diamond must have 4 rotated vertices');
    const d = 10 * 1.18;
    assert.deepEqual(diamond.pts, [
      [0, -d],
      [d, 0],
      [0, d],
      [-d, 0],
    ]);

    // Negative control: combat battles trace a 16-vertex starburst
    const starburst = capturePoints('land', 10);
    assert.equal(starburst.closed, true);
    assert.equal(starburst.pts.length, 16);

    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.doesNotMatch(src, /ctx\.rect\(-r \* 0\.85/, 'Political summits must not fall back to axis-aligned squares');
    assert.match(src, /rgba\(5, 9, 15, 0\.55\)/);
    assert.match(src, /const innerD = r \* 0\.52;/);
  });

  it('delivers full Archival Parchment and High-Contrast Projector canvas theme parity with Projector font/stroke boost (Loop 213)', () => {
    const obsidian = getMapTheme('obsidian');
    const parchment = getMapTheme('parchment');
    const projector = getMapTheme('projector');

    // Distinct river, relief, pill, and city tokens across themes
    assert.notEqual(parchment.riverStroke, obsidian.riverStroke);
    assert.notEqual(projector.riverStroke, obsidian.riverStroke);
    assert.notEqual(parchment.pillBg, obsidian.pillBg);
    assert.notEqual(projector.pillBg, obsidian.pillBg);
    assert.notEqual(parchment.relief.mountainPeak, obsidian.relief.mountainPeak);
    assert.notEqual(projector.relief.mountainPeak, obsidian.relief.mountainPeak);

    // Negative control: Obsidian and Parchment stay at 1.0 scale; Projector boosts fonts, strokes, and rivers
    assert.equal(obsidian.labelFontScale, 1.0);
    assert.equal(parchment.labelFontScale, 1.0);
    assert.equal(obsidian.strokeBoost, 1.0);
    assert.equal(parchment.strokeBoost, 1.0);
    assert.ok(projector.labelFontScale > 1.0);
    assert.ok(projector.strokeBoost > 1.0);
    assert.ok(projector.riverLineWidth > obsidian.riverLineWidth);

    const worldSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawWorldBase.ts'), 'utf8');
    assert.match(worldSrc, /const rel = theme\.relief;/);
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /ctx\.strokeStyle = themeSpec\.riverStroke;/);
    assert.match(mapSrc, /themeSpec\.labelFontScale/);
    assert.match(mapSrc, /drawBattleMarkers\(\{[\s\S]*?mapTheme:\s*activeTheme/);
    assert.match(mapSrc, /drawRulerOverlay\(\{[\s\S]*?mapTheme:\s*activeTheme/);
    assert.match(mapSrc, /drawMapAnnotations\(\{[\s\S]*?mapTheme:\s*activeTheme/);

    for (const file of ['src/map/drawEntities.ts', 'src/map/drawAnnotations.ts', 'src/map/drawRuler.ts']) {
      const s = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
      assert.match(s, /getMapTheme\(mapTheme\)/, `${file} must consume getMapTheme(mapTheme)`);
    }
  });

  it('adds Equator, Prime Meridian, dashed 180° International Date Line hierarchy and viewport-edge degree ticks (Loop 214)', () => {
    assert.equal(formatGraticuleDegree(0, 'lat'), 'EQ');
    assert.equal(formatGraticuleDegree(40, 'lat'), '40°N');
    assert.equal(formatGraticuleDegree(-20, 'lat'), '20°S');
    assert.equal(formatGraticuleDegree(0, 'lon'), '0°');
    assert.equal(formatGraticuleDegree(180, 'lon'), '180°');
    assert.equal(formatGraticuleDegree(-180, 'lon'), '180°');
    assert.equal(formatGraticuleDegree(120, 'lon'), '120°E');
    assert.equal(formatGraticuleDegree(-120, 'lon'), '120°W');

    for (const id of ['obsidian', 'parchment', 'projector'] as const) {
      const th = getMapTheme(id);
      assert.ok(th.graticuleMajor && th.graticuleDateLine && th.graticuleTickText);
      assert.notEqual(th.graticuleMajor, th.graticule);
    }

    const atlasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    assert.match(atlasSrc, /const equatorPath = new Path2D\(\);/);
    assert.match(atlasSrc, /const primeMeridianPath = new Path2D\(\);/);
    assert.match(atlasSrc, /const dateLinePath = new Path2D\(\);/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /ctx\.stroke\(bk\.equatorPath\);/);
    assert.match(mapSrc, /ctx\.stroke\(bk\.primeMeridianPath\);/);
    assert.match(mapSrc, /ctx\.stroke\(bk\.dateLinePath\);/);
    assert.match(mapSrc, /formatGraticuleDegree\(latDeg, 'lat'\)/);
    assert.match(mapSrc, /formatGraticuleDegree\(lonDeg, 'lon'\)/);
  });

  it('computes diagonal-safe ocean gradient radii across portrait phone, tablet, and widescreen viewports (Loop 215)', () => {
    const viewports: [number, number][] = [
      [390, 844],
      [768, 1024],
      [1440, 900],
      [1920, 1080],
    ];
    for (const [w, h] of viewports) {
      const r = computeOceanGradientRadii(w, h);
      const farthest = Math.hypot(w * 0.5, h * 0.56);
      assert.ok(r.outerR > farthest, `${w}x${h}: outerR (${r.outerR}) must exceed farthest corner (${farthest})`);
      assert.ok(r.vigOuterR > Math.hypot(w * 0.5, h * 0.5), `${w}x${h}: vigOuterR must reach corners`);
      assert.ok(r.innerR > 0 && r.innerR < r.outerR);
      assert.ok(r.vigInnerR > 0 && r.vigInnerR < r.vigOuterR);
    }

    // Negative control: non-finite / zero sizes safely clamp to positive finite values
    const safeZero = computeOceanGradientRadii(0, Number.NaN);
    assert.ok(Number.isFinite(safeZero.outerR) && safeZero.outerR > 0);
  });

  it('applies Vichy diagonal hatching pattern to Vichy North Africa (Algeria, Morocco, Tunisia) for parity (Loop 299)', () => {
    // Both Classic and Colorblind-Safe palettes provide a non-empty Vichy hatch token
    const classicVichy = getPowerShading('classic').vichy;
    const cbVichy = getPowerShading('colorblind').vichy;
    assert.ok(classicVichy.hatch.length > 0 && cbVichy.hatch.length > 0);
    assert.notEqual(classicVichy.hatch, cbVichy.hatch);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /vichy:\s*createHatchPattern\(ps\.vichy\.hatch/);
    assert.match(
      mapSrc,
      /\(c\.profile\.id === '012' \|\| c\.profile\.id === '504' \|\| c\.profile\.id === '788'\) &&\s*occDay >= VICHY_START &&\s*occDay <= VICHY_NAFRICA_END\s*\)\s*\{\s*entries\.push\(\{\s*path2D:\s*c\.path2D,\s*styleKey:\s*'vichy',\s*patternKey:\s*'vichy'\s*\}\);/
    );
  });
});
