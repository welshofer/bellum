import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { MAP_THEME_LIST, MapThemeId, getMapTheme, isValidMapTheme } from '../src/utils/mapThemes';
import {
  buildPriorityReservedLabelBoxes,
  computePriorityBattleLabelBox,
  computePriorityPinLabelBox,
  pickVisibleFortificationLabelAnchor,
  placeTerrainZoneLabelBox,
} from '../src/map/drawOverlays';
import {
  ScreenLabelBox,
  computeBeachCalloutPositions,
  tryPlaceScreenLabelBox,
} from '../src/map/geometry';
import { DDAY_BEACHES } from '../src/map/constants';
import { computePinCullMargin } from '../src/map/drawAnnotations';
import { projectGlobal } from '../src/map/projection';
import { BATTLE_EVENTS } from '../src/data/operations';
import { getBattleSpotlightAlpha } from '../src/utils/factionFilter';
import { parseDateToDay } from '../src/utils/time';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild') as {
  transformSync: (input: string, opts: { loader: string; format: string }) => { code: string };
};

describe('cartographic map surface themes', () => {
  it('provides 3 distinct validated cartographic themes (Obsidian, Archival, Projector)', () => {
    assert.equal(MAP_THEME_LIST.length, 3);
    assert.equal(isValidMapTheme('obsidian'), true);
    assert.equal(isValidMapTheme('parchment'), true);
    assert.equal(isValidMapTheme('projector'), true);
    assert.equal(isValidMapTheme('neon-invalid'), false);

    const obs = getMapTheme('obsidian');
    const parch = getMapTheme('parchment');
    const proj = getMapTheme('projector');
    assert.notEqual(obs.oceanStops[0], parch.oceanStops[0]);
    assert.notEqual(obs.oceanStops[0], proj.oceanStops[0]);
    assert.notEqual(parch.shelfInner, proj.shelfInner);
  });

  it('allows dossier text selection, styles Firefox range sliders, wires CSS reduced-motion, and supports @media print (USE-11)', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const bodyMatch = html.match(/<body[^>]*>/);
    assert.ok(bodyMatch, 'Expected <body> tag in index.html');
    assert.doesNotMatch(bodyMatch[0], /\bselect-none\b/, 'Global body must allow selecting dossier quotes and text');

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(css, /timeline-slider::-moz-range-track/);
    assert.match(css, /timeline-slider::-moz-range-thumb/);
    assert.match(css, /textarea:focus-visible/);
    assert.match(css, /summary:focus-visible/);
    assert.match(css, /\[data-reduced-motion="true"\]/);
    assert.match(css, /@media print/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /data-reduced-motion=\{reducedMotion \? 'true' : undefined\}/);
  });

  it('pre-reserves battle & classroom pin boxes ahead of city labels, adds terrain label halos, and applies theme strokeBoost in drawWorldMilitaryOverlays (Loop 257)', () => {
    const obs = getMapTheme('obsidian');
    const proj = getMapTheme('projector');
    assert.equal(obs.strokeBoost, 1.0, 'Obsidian default strokeBoost must stay 1.0');
    assert.equal(obs.labelFontScale, 1.0, 'Obsidian default labelFontScale must stay 1.0');
    assert.ok(proj.strokeBoost > 1.0 && proj.labelFontScale > 1.0);

    // Priority reservation reserves active importance>=2/selected battles + pins, skipping unselected importance=1 battles
    const res = buildPriorityReservedLabelBoxes(
      [
        { x: 400, y: 300, importance: 3, textWidth: 62 },
        { x: 520, y: 300, importance: 1, textWidth: 44, selected: false },
        { x: 640, y: 300, importance: 1, textWidth: 48, selected: true },
      ],
      [{ x: 250, y: 200, textWidth: 70 }],
      proj.labelFontScale
    );
    assert.equal(res.pinCount, 1);
    assert.equal(res.battleCount, 2, 'Should reserve Tier-3 + selected battle, skipping unselected Tier-1');
    assert.equal(res.boxes.length, 3);

    // Lower-priority city label colliding with reserved Tier-3 battle pill is cleanly rejected
    const battleBox = res.boxes[1];
    const overlappingCity = { x: battleBox.x + 2, y: battleBox.y + 1, w: 40, h: 11 };
    assert.equal(
      tryPlaceScreenLabelBox(overlappingCity, [...res.boxes], 2),
      false,
      'City label overlapping a reserved Tier-3 battle pill must yield'
    );

    // Source wiring verification across drawOverlays.ts and EuropeMap.tsx
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(overlaysSrc, /mapTheme\?: MapThemeId;/);
    assert.match(overlaysSrc, /const strokeBoost = theme\.strokeBoost;/);
    assert.ok((overlaysSrc.match(/\* strokeBoost/g) || []).length >= 10, 'strokeBoost must scale fortifications, naval, arrows, air, ghost & pockets');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /mapTheme:\s*activeTheme,/);
    assert.match(mapSrc, /buildPriorityReservedLabelBoxes\(/);
    assert.match(mapSrc, /placedLabels\.splice\(reservedPriority\.pinCount, reservedPriority\.battleCount\)/);
    assert.match(mapSrc, /placedLabels\.splice\(0, reservedPriority\.pinCount\)/);
    assert.match(mapSrc, /ctx\.strokeText\(item\.tz\.name, placedPt\.x, placedPt\.y\)/);
    assert.match(mapSrc, /ctx\.strokeStyle = themeSpec\.cityHalo;/);
  });

  it('deconflicts italic terrain labels against cities like Bastogne via placeTerrainZoneLabelBox with 3-lane fallback (Loop 259)', () => {
    // 1. Open space places cleanly at exact anchor (x, y)
    const openPlaced: ScreenLabelBox[] = [];
    const exact = placeTerrainZoneLabelBox(400, 300, 56, 9.5, openPlaced);
    assert.deepEqual(exact, { x: 400, y: 300 });
    assert.equal(openPlaced.length, 1);

    // 2. When Bastogne city label sits on the primary anchor, ARDENNES shifts cleanly to staggered vertical lane
    const withBastogne: ScreenLabelBox[] = [{ x: 372, y: 295, w: 48, h: 10 }];
    const shifted = placeTerrainZoneLabelBox(400, 300, 56, 9.5, withBastogne);
    assert.ok(shifted !== null, 'ARDENNES should shift cleanly below Bastogne instead of overlapping or vanishing');
    assert.equal(shifted.x, 400);
    assert.notEqual(shifted.y, 300, 'Shifted lane must move off occupied primary y');
    assert.equal(withBastogne.length, 2);

    // 3. Negative control: when all 3 vertical candidate lanes are occupied, returns null cleanly
    const crowded: ScreenLabelBox[] = [
      { x: 365, y: 294, w: 70, h: 12 },
      { x: 365, y: 313, w: 70, h: 12 },
      { x: 365, y: 275, w: 70, h: 12 },
    ];
    assert.equal(placeTerrainZoneLabelBox(400, 300, 56, 9.5, crowded), null);

    // 4. EuropeMap draws TERRAIN_ZONES after Cities using placeTerrainZoneLabelBox
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const citiesIdx = mapSrc.indexOf('// Cities & Four-Power Pies');
    const terrainIdx = mapSrc.indexOf('placeTerrainZoneLabelBox(sp[0], sp[1]');
    assert.ok(citiesIdx > 0 && terrainIdx > citiesIdx, 'TERRAIN_ZONES must deconflict after Cities are placed');
  });

  it('matches priority reserved pin and battle label boxes bit-for-bit with rendered primary slots across themes (Loop 266)', () => {
    for (const scale of [1.0, 1.15]) {
      const reserved = buildPriorityReservedLabelBoxes(
        [{ x: 400, y: 300, importance: 3, textWidth: 62 }],
        [{ x: 250, y: 200, textWidth: 70 }],
        scale
      );
      const pinReserved = reserved.boxes[0];
      const battleReserved = reserved.boxes[1];
      assert.deepEqual(pinReserved, computePriorityPinLabelBox(250, 200, 70, scale));
      assert.deepEqual(battleReserved, computePriorityBattleLabelBox(400, 300, 3, 62, scale));
      assert.equal(pinReserved.y + pinReserved.h, 200 - 31, 'Pin pill bottom must clear pin head uniformly');
      assert.equal(battleReserved.h, Math.round(15 * scale), 'Battle reservation height must match drawBattleMarkers pillH');
    }

    // At 1.0x, a city label encroaching into the top strip [sy - 51, sy - 46] is now blocked by reservation
    const obsReserved = buildPriorityReservedLabelBoxes([], [{ x: 250, y: 200, textWidth: 70 }], 1.0);
    assert.equal(obsReserved.boxes[0].y, 200 - 49);
    assert.equal(
      tryPlaceScreenLabelBox({ x: 230, y: 200 - 52, w: 40, h: 6 }, [...obsReserved.boxes], 2),
      false,
      'City touching upper strip of primary pin pill must yield'
    );
    // Negative control: city cleanly above pin primary slot is accepted
    assert.equal(
      tryPlaceScreenLabelBox({ x: 230, y: 200 - 70, w: 40, h: 10 }, [...obsReserved.boxes], 2),
      true
    );

    const annSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    const entSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.match(annSrc, /computePriorityPinLabelBox\(sx, sy, tw, theme\.labelFontScale\)/);
    assert.match(entSrc, /computePriorityBattleLabelBox\(/);
  });

  it('deconflicts D-Day beach callout clusters against reserved battle pills and placedLabels while keeping all 5 beaches legible (Loop 276)', () => {
    const beaches = [
      { x: 400, y: 300, width: 42 }, // Utah
      { x: 416, y: 302, width: 48 }, // Omaha
      { x: 432, y: 301, width: 42 }, // Gold
      { x: 446, y: 302, width: 42 }, // Juno
      { x: 460, y: 301, width: 46 }, // Sword
    ];
    const pillH = 12;

    // 1. Negative control: unobstructed shoreline preserves exact (-15px / -30px) default offsets
    const unobstructed = computeBeachCalloutPositions(beaches, 4, [], pillH);
    assert.equal(unobstructed.length, 5);
    assert.equal(unobstructed[0].labelY, 300 - 15);
    assert.equal(unobstructed[1].labelY, 302 - 30);
    assert.deepEqual(unobstructed, computeBeachCalloutPositions(beaches, 4));

    // 2. When a reserved D-Day battle pill occupies the band above Normandy, the 5-beach cluster flips cleanly clear
    const ddayBattleBox: ScreenLabelBox = { x: 392, y: 266, w: 74, h: 15 };
    const shifted = computeBeachCalloutPositions(beaches, 4, [ddayBattleBox], pillH);
    assert.equal(shifted.length, 5);
    for (let i = 0; i < shifted.length; i++) {
      const box: ScreenLabelBox = {
        x: shifted[i].labelX - shifted[i].width / 2,
        y: shifted[i].labelY - pillH / 2,
        w: shifted[i].width,
        h: pillH,
      };
      // Zero collision against the D-Day battle pill
      assert.equal(
        tryPlaceScreenLabelBox(box, [ddayBattleBox], 2),
        true,
        `Beach #${i} must not overlap D-Day battle pill`
      );
      // Shifted below shoreline
      assert.ok(shifted[i].labelY > beaches[i].y, `Beach #${i} should flip below shoreline when above is blocked`);
    }

    // All 5 beaches remain mutually non-overlapping in the shifted cluster
    const mutualPlaced: ScreenLabelBox[] = [];
    for (let i = 0; i < shifted.length; i++) {
      const ok = tryPlaceScreenLabelBox(
        {
          x: shifted[i].labelX - shifted[i].width / 2,
          y: shifted[i].labelY - pillH / 2,
          w: shifted[i].width,
          h: pillH,
        },
        mutualPlaced,
        0
      );
      assert.equal(ok, true, `Beach #${i} must not overlap sibling beach callouts`);
    }

    // 3. When BOTH immediate above and below bands are blocked, shifts cleanly to outer clearance lane
    const bothBlocked: ScreenLabelBox[] = [
      ddayBattleBox,
      { x: 395, y: 310, w: 70, h: 16 },
    ];
    const outer = computeBeachCalloutPositions(beaches, 4, bothBlocked, pillH);
    for (let i = 0; i < outer.length; i++) {
      const box: ScreenLabelBox = {
        x: outer[i].labelX - outer[i].width / 2,
        y: outer[i].labelY - pillH / 2,
        w: outer[i].width,
        h: pillH,
      };
      assert.equal(
        tryPlaceScreenLabelBox(box, [...bothBlocked], 2),
        true,
        `Beach #${i} must clear dual obstacles`
      );
    }

    // 4. Real projected DDAY_BEACHES sloped coastline at high zoom (k=8..16) in Obsidian (12px) & Projector (14px)
    for (const k of [8, 12, 16]) {
      for (const themePillH of [12, 14]) {
        const projBeaches = DDAY_BEACHES.map((b) => {
          const [wx, wy] = projectGlobal(b.lon, b.lat);
          return { x: wx * k, y: wy * k, width: themePillH === 14 ? 50 : 44 };
        });
        const [bx, by] = projectGlobal(-0.88, 49.37); // Operation Overlord battle marker
        const battleBox = computePriorityBattleLabelBox(bx * k, by * k, 3, 66, themePillH === 14 ? 1.15 : 1.0);
        const resolved = computeBeachCalloutPositions(projBeaches, 4, [battleBox], themePillH);
        const seen: ScreenLabelBox[] = [];
        for (let i = 0; i < resolved.length; i++) {
          const box: ScreenLabelBox = {
            x: resolved[i].labelX - resolved[i].width / 2,
            y: resolved[i].labelY - themePillH / 2,
            w: resolved[i].width,
            h: themePillH,
          };
          assert.equal(
            tryPlaceScreenLabelBox(box, [battleBox], 2),
            true,
            `k=${k} pillH=${themePillH}: beach ${DDAY_BEACHES[i].name} must clear battle pill`
          );
          assert.equal(
            tryPlaceScreenLabelBox(box, seen, 0),
            true,
            `k=${k} pillH=${themePillH}: beach ${DDAY_BEACHES[i].name} must not overlap sloped cross-row sibling`
          );
        }
      }
    }

    // 5. EuropeMap wiring: passes placedLabels + beachPillH and anchors leader line to nearest pill edge
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /computeBeachCalloutPositions\(visibleBeaches, 4, placedLabels, beachPillH\)/);
    assert.match(mapSrc, /const isAbove = c\.labelY < b\.y;/);
    assert.match(mapSrc, /isAbove \? c\.labelY \+ beachPillH \* 0\.5 : c\.labelY - beachPillH \* 0\.5/);
  });

  it('skips dimmed out-of-spotlight battles during priority label reservation and unifies pin cull margins (Loop 282)', () => {
    // 1. Wide pin labels expand cull margin past 120px while short/invalid labels keep 120px floor
    assert.equal(computePinCullMargin(80), 120);
    assert.equal(computePinCullMargin(0), 120);
    assert.equal(computePinCullMargin(Number.NaN), 120);
    assert.equal(computePinCullMargin(300), Math.ceil((300 + 12) / 2) + 20);
    assert.ok(computePinCullMargin(300) > 120);

    // 2. Spotlight alpha gate: D-Day is dimmed (<0.5) under Japan spotlight unless selected, and >=0.5 under Allies
    const dday = BATTLE_EVENTS.find((b) => b.id === 'ev-dday');
    assert.ok(dday);
    const ddayDay = parseDateToDay(dday.date);
    assert.ok(getBattleSpotlightAlpha(dday, 'japan', false, ddayDay) < 0.5);
    assert.equal(getBattleSpotlightAlpha(dday, 'japan', true, ddayDay), 1);
    assert.ok(getBattleSpotlightAlpha(dday, 'allies', false, ddayDay) >= 0.5);

    // 3. Source wiring parity across EuropeMap.tsx and drawAnnotations.ts
    const annSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(annSrc, /const cullMargin = computePinCullMargin\(tw\);/);
    assert.match(mapSrc, /const cullMargin = computePinCullMargin\(tw\);/);
    assert.match(mapSrc, /if \(!onScreen\(sp\[0\], sp\[1\], cullMargin\)\) continue;/);
    assert.match(
      mapSrc,
      /const spotAlpha = getBattleSpotlightAlpha\(item\.battle, activeSpotlight, isBattleSel, day\);\s*const shouldReservePill = isBattleSel \|\| \(ly\.labels && item\.battle\.importance >= 2 && spotAlpha >= 0\.5\);/
    );
  });

  it('falls back to visible fortification polyline vertices when midPt is off-screen or null (Loop 283)', () => {
    const toScreen = (pt: [number, number], shift: number): [number, number] => [pt[0] + shift, pt[1]];
    const onScreen = (sx: number, sy: number, pad = 0) =>
      sx >= -pad && sx <= 800 + pad && sy >= -pad && sy <= 600 + pad;

    const longWall: [number, number][] = [
      [100, 300],
      [250, 300],
      [400, 300],
      [1200, 300], // midPt off-screen to the right
      [1600, 300],
    ];

    // 1. When midPt is off-screen, falls back to median strictly visible vertex (250, 300)
    assert.deepEqual(
      pickVisibleFortificationLabelAnchor(longWall, longWall[3], 0, toScreen, onScreen, 44),
      [250, 300]
    );

    // 2. Handles null midPt safely without throwing
    assert.deepEqual(
      pickVisibleFortificationLabelAnchor(longWall, null, 0, toScreen, onScreen, 44),
      [250, 300]
    );

    // 3. Negative control: when midPt IS on-screen, midPt is returned unchanged
    const inViewMid: [number, number] = [500, 280];
    assert.deepEqual(
      pickVisibleFortificationLabelAnchor(longWall, inViewMid, 0, toScreen, onScreen, 44),
      [500, 280]
    );

    // 4. Negative control: when every vertex lies outside the viewport, returns null
    assert.equal(
      pickVisibleFortificationLabelAnchor(
        [
          [1200, 300],
          [1600, 300],
        ],
        [1400, 300],
        0,
        toScreen,
        onScreen,
        44
      ),
      null
    );

    // 5. Wiring check in drawOverlays.ts
    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(ovSrc, /pickVisibleFortificationLabelAnchor\(\s*item\.pts,\s*item\.midPt,/);
  });

  it('theme-syncs and font-scales the Northern Winter atmospheric indicator pill across all 3 map themes (Loop 296)', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const fnMatch = mapSrc.match(/export function resolveWinterPillStyle\([\s\S]*?\n\}/);
    assert.ok(fnMatch, 'Expected exported resolveWinterPillStyle in src/components/EuropeMap.tsx');
    const js = esbuild.transformSync(fnMatch[0].replace(/^export\s+/, ''), {
      loader: 'ts',
      format: 'esm',
    }).code;
    const resolveWinterPillStyle = new Function('getMapTheme', `${js}\nreturn resolveWinterPillStyle;`)(
      getMapTheme
    ) as (mapTheme?: MapThemeId) => {
      bg: string;
      border: string;
      text: string;
      fontPx: number;
      pillH: number;
      strokeWidth: number;
    };

    const obs = resolveWinterPillStyle('obsidian');
    const parch = resolveWinterPillStyle('parchment');
    const proj = resolveWinterPillStyle('projector');

    assert.equal(obs.fontPx, 10);
    assert.equal(obs.pillH, 20);
    assert.equal(parch.bg, getMapTheme('parchment').pillBg);
    assert.equal(parch.border, getMapTheme('parchment').pillBorder);
    assert.equal(parch.text, getMapTheme('parchment').pillText);
    assert.notEqual(parch.bg, obs.bg);

    assert.equal(proj.bg, getMapTheme('projector').pillBg);
    assert.equal(proj.text, '#ffffff');
    assert.ok(proj.fontPx > obs.fontPx, 'Projector Winter pill must scale font with labelFontScale');
    assert.ok(proj.pillH > obs.pillH, 'Projector Winter pill height must scale with labelFontScale');
    assert.equal(proj.strokeWidth, getMapTheme('projector').strokeBoost);

    assert.match(mapSrc, /const wStyle = resolveWinterPillStyle\(activeTheme\);/);
    assert.match(mapSrc, /ctx\.roundRect\(px, py, tw, wStyle\.pillH, wStyle\.pillH \/ 2\);/);
  });
});
