import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampTooltipPosition,
  consumePointerClick,
  createPointerTapState,
  findClippedPostWarZone,
  minDistToScreenPolyline,
  pickBestHitTarget,
  recordPointerDown,
  recordPointerUp,
  resetPointerTapState,
  resolveHistoricalPickPriority,
  shouldRefreshHoveredTooltip,
} from '../src/map/hitTest';
import {
  HitTarget,
  computeAirArcControlPoint,
  isPolylineInViewBox,
  isQuadraticArcInViewBox,
} from '../src/map/drawOverlays';
import { PACIFIC_ISLAND_HIT_MIN_ZOOM } from '../src/map/drawEntities';
import { sampleQuadraticArc } from '../src/map/geometry';
import { VE_DAY } from '../src/map/constants';
import { parseDateToDay } from '../src/utils/time';

function makeTarget(kind: HitTarget['kind'], x: number, y: number, r = 16): HitTarget {
  return {
    kind,
    x,
    y,
    r,
    label: `${kind}-${x}-${y}`,
    sub: 'test',
    entity: null,
  };
}

describe('priority spatial hit testing & tooltip clamping', () => {
  it('prefers higher-specificity tactical targets over broad naval lines at the same point', () => {
    const targets: HitTarget[] = [
      makeTarget('battle', 100, 100, 16),
      makeTarget('naval', 100, 100, 16),
      makeTarget('air', 100, 100, 16),
    ];
    const hit = pickBestHitTarget(targets, 100, 100);
    assert.equal(hit?.kind, 'battle');
  });

  it('picks the unit when cursor aims directly on the unit center near an overlapping battle edge', () => {
    const targets: HitTarget[] = [
      makeTarget('battle', 100, 100, 16),
      makeTarget('unit', 112, 100, 18),
    ];
    const hit = pickBestHitTarget(targets, 112, 100);
    assert.equal(hit?.kind, 'unit');
  });

  it('returns null when cursor is outside all target radii', () => {
    const targets: HitTarget[] = [makeTarget('unit', 50, 50, 18)];
    assert.equal(pickBestHitTarget(targets, 90, 90), null);
  });

  it('clamps hover tooltip cleanly inside viewport edges', () => {
    const nearRight = clampTooltipPosition(1250, 400, 1280, 800);
    assert.ok(nearRight.tx + 276 <= 1280 - 12);

    const nearTop = clampTooltipPosition(300, 10, 1280, 800);
    assert.ok(nearTop.ty >= 60);

    const nearBottom = clampTooltipPosition(300, 790, 1280, 800);
    assert.ok(nearBottom.ty + 104 <= 800 - 16);
  });

  it('clips post-war occupation zone hits strictly to Germany/Austria paths and respects layers.political (FUNC-7)', () => {
    const postwarDay = parseDateToDay('1945-06-05');

    // Neighboring countries inside raw bounding hulls must NOT be hijacked when outside Germany/Austria clips
    assert.equal(
      findClippedPostWarZone([6.13, 49.61], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: true,
        inGermany: false,
        inAustria: false,
      }),
      null,
      'Luxembourg must not match French/US Germany zone'
    );
    assert.equal(
      findClippedPostWarZone([7.75, 48.58], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: true,
        inGermany: false,
        inAustria: false,
      }),
      null,
      'Strasbourg (France) must not match German zone'
    );
    assert.equal(
      findClippedPostWarZone([17.11, 48.14], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: true,
        inGermany: false,
        inAustria: false,
      }),
      null,
      'Bratislava (Czechoslovakia) must not match Soviet Austria zone'
    );

    // Munich (inside Germany clip) -> U.S. Germany; Salzburg (inside Austria clip) -> U.S. Austria
    assert.equal(
      findClippedPostWarZone([11.58, 48.14], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: true,
        inGermany: true,
        inAustria: false,
      })?.id,
      'zone-us-germany'
    );
    assert.equal(
      findClippedPostWarZone([13.05, 47.80], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: true,
        inGermany: false,
        inAustria: true,
      })?.id,
      'zone-us-austria'
    );

    // Turning off political borders disables post-war zone selection
    assert.equal(
      findClippedPostWarZone([11.58, 48.14], {
        day: postwarDay,
        veDay: VE_DAY,
        politicalEnabled: false,
        inGermany: true,
        inAustria: false,
      }),
      null
    );
  });

  it('hit-tests full fortification/naval polylines, uboat_zone interiors, and all multi-target air raids (USE-4)', () => {
    const fortLine: HitTarget = {
      ...makeTarget('fortification', 200, 100, 12),
      polyline: [
        [100, 100],
        [300, 100],
        [300, 260],
      ],
    };
    // Far from midpoint (200, 100) yet right on the second segment (300, 220)
    assert.equal(minDistToScreenPolyline(304, 220, fortLine.polyline!), 4);
    assert.equal(pickBestHitTarget([fortLine], 304, 220)?.kind, 'fortification');
    assert.equal(pickBestHitTarget([fortLine], 200, 220), null);

    // Closed U-Boat Black Pit polygon hits anywhere inside, while an overlapping battle still wins
    const blackPit: HitTarget = {
      ...makeTarget('naval', 150, 150, 14),
      polygon: [
        [100, 100],
        [220, 100],
        [220, 220],
        [100, 220],
      ],
    };
    assert.equal(pickBestHitTarget([blackPit], 125, 190)?.kind, 'naval');
    assert.equal(pickBestHitTarget([blackPit], 260, 260), null);
    const battleInside = makeTarget('battle', 125, 190, 16);
    assert.equal(pickBestHitTarget([blackPit, battleInside], 125, 190)?.kind, 'battle');

    // drawOverlays no longer restricts air hits to idx === 0
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.doesNotMatch(overlaysSrc, /if \(idx === 0\)/);
  });

  it('respects HUD insets & live dimensions in clampTooltipPosition, clears stale hover, and gates country picking on layers.political (USE-5)', () => {
    // Cursor near an open 364px right sidebar: tooltip flips left so tx + tipW <= 1280 - 364
    const res = clampTooltipPosition(860, 740, 1280, 800, 300, 150, {
      top: 60,
      left: 324,
      right: 364,
      bottom: 124,
    });
    assert.ok(res.tx + 300 <= 1280 - 364, `Tooltip right edge ${res.tx + 300} must clear open InspectorPanel (${1280 - 364})`);
    assert.ok(res.tx >= 324, `Tooltip left edge ${res.tx} must clear open ClassroomSidebar (324)`);
    assert.ok(res.ty + 150 <= 800 - 124, `Tooltip bottom ${res.ty + 150} must clear TimelineBar (${800 - 124})`);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /if \(!stateRef\.current\.layers\.political\) return null;/);
    assert.match(mapSrc, /el\.offsetWidth > 0 \? el\.offsetWidth : 276/);
    assert.match(mapSrc, /ref=\{tooltipRef\}[\s\S]{0,160}z-40/);
    assert.match(mapSrc, /if \(rulerActive \|\| annotateActive\)/);
  });

  it('removes unclipped post-war zone circles and hit-tests quadratic Bezier air-operation arcs (FUNC-20)', () => {
    const arc = sampleQuadraticArc([0, 0], [100, -60], [200, 0], 10);
    assert.equal(arc.length, 11);
    assert.deepEqual(arc[0], [0, 0]);
    assert.deepEqual(arc[5], [100, -30]);
    assert.deepEqual(arc[10], [200, 0]);

    const airArc: HitTarget = {
      ...makeTarget('air', 200, 0, 12),
      polyline: arc,
    };
    const coLocatedBattle = makeTarget('battle', 200, 0, 16);

    // Clicking/hovering the flight arc midpoint hits the AirOperation cleanly instead of being shadowed
    assert.equal(pickBestHitTarget([airArc, coLocatedBattle], 100, -30)?.kind, 'air');
    // Hovering directly on the target city still prefers the higher-priority BattleEvent
    assert.equal(pickBestHitTarget([airArc, coLocatedBattle], 200, 0)?.kind, 'battle');
    // Negative control: hovering off the curve returns null
    assert.equal(pickBestHitTarget([airArc, coLocatedBattle], 100, 30), null);

    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.doesNotMatch(overlaysSrc, /kind: 'postwar_zone'/);
    assert.match(overlaysSrc, /worldPolyline: tgt\.arcPts/);
    assert.match(overlaysSrc, /worldTransform: tileTransform/);
  });

  it('rejects multi-touch pinch gestures and non-primary clicks and suppresses drag-pan hover tooltips (STAB-11)', () => {
    const tap = createPointerTapState();

    // Two-finger pinch gesture: even if final lift is 1px from start, must reject click
    recordPointerDown(tap, { pointerId: 1, clientX: 200, clientY: 200, button: 0, pointerType: 'touch' });
    recordPointerDown(tap, { pointerId: 2, clientX: 280, clientY: 200, button: 0, pointerType: 'touch' });
    recordPointerUp(tap, 2);
    recordPointerUp(tap, 1);
    assert.equal(consumePointerClick(tap, 201, 200), false, 'Pinch-zoom release must never trigger a map click');

    // Subsequent clean single-finger tap succeeds
    recordPointerDown(tap, { pointerId: 3, clientX: 300, clientY: 300, button: 0, pointerType: 'touch' });
    recordPointerUp(tap, 3);
    assert.equal(consumePointerClick(tap, 302, 301), true);

    // Non-primary mouse button (right-click button=2) is rejected
    recordPointerDown(tap, { pointerId: 4, clientX: 400, clientY: 400, button: 2, pointerType: 'mouse' });
    recordPointerUp(tap, 4);
    assert.equal(consumePointerClick(tap, 400, 400), false);

    // Single-pointer drag > 5px is rejected
    recordPointerDown(tap, { pointerId: 5, clientX: 100, clientY: 100, button: 0, pointerType: 'mouse' });
    recordPointerUp(tap, 5);
    assert.equal(consumePointerClick(tap, 112, 100), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /if \(e\.buttons !== 0\)/);
    assert.match(mapSrc, /onPointerUp=\{handlePointerUpOrCancel\}/);
    assert.match(mapSrc, /onPointerCancel=\{handlePointerUpOrCancel\}/);
    assert.match(mapSrc, /consumePointerClick\(pointerTapRef\.current/);
  });

  it('gives faded recent battles lower hit priority than active units while keeping active battles highest (ATTR-10)', () => {
    const recentBattle: HitTarget = {
      ...makeTarget('battle', 100, 100, 10),
      priorityBias: 0.16,
      label: 'recent-battle',
    };
    const activeUnit = makeTarget('unit', 100, 100, 18);
    assert.equal(
      pickBestHitTarget([recentBattle, activeUnit], 100, 100)?.kind,
      'unit',
      'Active unit at same pixel must beat faded recent battle'
    );

    // Negative control: active battle (default bias 0.0) still beats co-located unit
    const activeBattle = makeTarget('battle', 100, 100, 16);
    assert.equal(
      pickBestHitTarget([activeBattle, activeUnit], 100, 100)?.kind,
      'battle',
      'Active battle must retain highest click priority over co-located unit'
    );
  });

  it('registers Pacific island click targets at standard Pacific Theater zoom k >= 0.72 (ATTR-11)', () => {
    assert.equal(PACIFIC_ISLAND_HIT_MIN_ZOOM, 0.72);
    assert.ok(0.8 >= PACIFIC_ISLAND_HIT_MIN_ZOOM, 'Standard Pacific Theater zoom (k=0.8) must allow clicking atolls');
    assert.ok(0.5 < PACIFIC_ISLAND_HIT_MIN_ZOOM, 'Negative control: global zoomed-out view (k=0.5) suppresses crowded island hits');
  });

  it('picks 1938 Germany/Poland polygons pre-V-E Day and falls back to post-1945 borders after V-E Day (FUNC-22)', () => {
    // Pre-V-E Day: East Prussia / Silesia picks Germany ('276'), pre-partition Kresy picks Poland ('616')
    assert.equal(resolveHistoricalPickPriority(false, true, true, false), '276');
    assert.equal(resolveHistoricalPickPriority(false, true, true, true), '276', 'Germany takes priority where 1938 polygons meet');
    assert.equal(resolveHistoricalPickPriority(false, true, false, true), '616');
    // Austria ('040') is painted on top of ger1938Path and must never be hijacked to Germany pre-V-E Day
    assert.equal(
      resolveHistoricalPickPriority(false, true, true, false, true),
      null,
      'Clicks inside Austria pre-V-E Day must yield null so Austria (040) is picked'
    );
    assert.equal(
      resolveHistoricalPickPriority(false, false, true, false, true),
      null,
      'Clicks inside Austria during 1940-1945 must yield null so Austria (040) is picked'
    );
    // After Poland partition (Oct 1939..May 1945): ger1938 still applies, pol1938 does not
    assert.equal(resolveHistoricalPickPriority(false, false, true, false), '276');
    assert.equal(resolveHistoricalPickPriority(false, false, false, true), null);
    // Negative control: Post-war Europe (May 9 1945+) defers to modern Oder-Neisse polygons
    assert.equal(resolveHistoricalPickPriority(true, false, true, true), null);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(mapSrc, /resolveHistoricalPickPriority\(/);
    assert.match(mapSrc, /baked\.austriaPath/);
    assert.match(mapSrc, /inAustria/);
    assert.match(overlaysSrc, /if \(!isPostWarEurope && countryId === '276' && bk\.ger1938Path\)/);
    assert.match(overlaysSrc, /if \(!isPostWarEurope && prePolPartition && countryId === '616' && bk\.pol1938Path\)/);
  });

  it('refreshes stationary hovered tooltips once per integer day during playback and suppresses during tools/flying (Loop 168)', () => {
    assert.equal(
      shouldRefreshHoveredTooltip({
        pointerInside: true,
        hasHoverPos: true,
        isToolMode: false,
        isFlying: false,
        lastTooltipDay: 3200,
        currentIntDay: 3201,
      }),
      true
    );
    // Negative controls: same day, outside canvas, tool mode, or active flyTo must skip refresh
    assert.equal(
      shouldRefreshHoveredTooltip({
        pointerInside: true,
        hasHoverPos: true,
        isToolMode: false,
        isFlying: false,
        lastTooltipDay: 3201,
        currentIntDay: 3201,
      }),
      false
    );
    assert.equal(
      shouldRefreshHoveredTooltip({
        pointerInside: false,
        hasHoverPos: true,
        isToolMode: false,
        isFlying: false,
        lastTooltipDay: 3200,
        currentIntDay: 3201,
      }),
      false
    );
    assert.equal(
      shouldRefreshHoveredTooltip({
        pointerInside: true,
        hasHoverPos: true,
        isToolMode: true,
        isFlying: false,
        lastTooltipDay: 3200,
        currentIntDay: 3201,
      }),
      false
    );
    assert.equal(
      shouldRefreshHoveredTooltip({
        pointerInside: true,
        hasHoverPos: true,
        isToolMode: false,
        isFlying: true,
        lastTooltipDay: 3200,
        currentIntDay: 3201,
      }),
      false
    );

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /shouldRefreshHoveredTooltip\(/);
    assert.match(mapSrc, /evaluateHoverAtRef\.current\?\.\(/);
  });

  it('registers hover hit targets for encirclement pockets, UK staging sites, and force arrows behind battles/units (Loop 169)', () => {
    const pocket: HitTarget = {
      kind: 'pocket',
      x: 200,
      y: 200,
      r: 22,
      label: 'Stalingrad Kessel',
      sub: '250,000+ Axis soldiers trapped',
      entity: null,
    };
    const arrow: HitTarget = {
      kind: 'arrow',
      x: 260,
      y: 200,
      r: 10,
      label: 'Operation Uranus',
      sub: 'Soviet double envelopment',
      entity: null,
      polyline: [
        [150, 200],
        [260, 200],
      ],
    };
    const ukSite: HitTarget = {
      kind: 'uk_site',
      x: 100,
      y: 100,
      r: 14,
      label: 'FORTITUDE DECOY',
      sub: 'Patton ghost army',
      entity: null,
    };

    // Standalone hover selects each operational overlay accurately
    assert.equal(pickBestHitTarget([pocket], 210, 200)?.kind, 'pocket');
    assert.equal(pickBestHitTarget([arrow], 190, 203)?.kind, 'arrow');
    assert.equal(pickBestHitTarget([ukSite], 105, 100)?.kind, 'uk_site');

    // Negative control: co-located battle and unit always outrank pocket/arrow/uk_site
    const battle = makeTarget('battle', 200, 200, 16);
    const unit = makeTarget('unit', 200, 200, 18);
    assert.equal(pickBestHitTarget([pocket, arrow, battle], 200, 200)?.kind, 'battle');
    assert.equal(pickBestHitTarget([pocket, arrow, unit], 200, 200)?.kind, 'unit');

    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(overlaysSrc, /kind: 'uk_site'/);
    assert.match(overlaysSrc, /kind: 'arrow'/);
    assert.match(overlaysSrc, /kind: 'pocket'/);
  });

  it('evaluates worldPolyline and worldPolygon lazily without per-frame screen array allocations (Loop 176)', () => {
    const worldTransform = { tx: 100, ty: 50, k: 2, shift: 10 };
    // World point (20, 30) maps to screen ((20+10)*2+100, 30*2+50) = (160, 110)
    // World point (50, 30) maps to screen ((50+10)*2+100, 30*2+50) = (220, 110)
    const fort: HitTarget = {
      kind: 'fortification',
      x: 190,
      y: 110,
      r: 12,
      label: 'Atlantic Wall',
      sub: 'Coastal fortress',
      entity: null,
      worldPolyline: [
        [20, 30],
        [50, 30],
      ],
      worldTransform,
    };
    assert.equal(pickBestHitTarget([fort], 190, 116)?.kind, 'fortification');
    // Negative control: 20px away exceeds r=12
    assert.equal(pickBestHitTarget([fort], 190, 132), null);

    // World polygon box [10..30, 10..30] maps to screen [140..180, 70..110]
    const uboat: HitTarget = {
      kind: 'naval',
      x: 160,
      y: 90,
      r: 14,
      label: 'Black Pit',
      sub: 'U-Boat Zone',
      entity: null,
      worldPolygon: [
        [10, 10],
        [30, 10],
        [30, 30],
        [10, 30],
      ],
      worldTransform,
    };
    assert.equal(pickBestHitTarget([uboat], 160, 90)?.kind, 'naval');
    assert.equal(pickBestHitTarget([uboat], 260, 90), null);
  });

  it('recovers cleanly from off-canvas drags via window pointerup/cancel cleanup and blur resetPointerTapState (Loop 252)', () => {
    const tap = createPointerTapState();

    // Simulate dragging off <canvas> (pointerdown on canvas, pointerup caught on window -> activeIds cleared)
    recordPointerDown(tap, { pointerId: 10, clientX: 500, clientY: 300, button: 0, pointerType: 'touch' });
    recordPointerUp(tap, 10);
    // Subsequent single-finger tap with new touch pointerId succeeds (not falsely treated as multi-touch!)
    recordPointerDown(tap, { pointerId: 11, clientX: 220, clientY: 180, button: 0, pointerType: 'touch' });
    recordPointerUp(tap, 11);
    assert.equal(consumePointerClick(tap, 221, 180), true, 'Touch tap after off-canvas drag must succeed');

    // Simulate window blur mid-pinch: resetPointerTapState clears activeIds and multi-touch latch
    recordPointerDown(tap, { pointerId: 20, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' });
    recordPointerDown(tap, { pointerId: 21, clientX: 150, clientY: 100, button: 0, pointerType: 'touch' });
    assert.equal(tap.wasMultiTouch, true);
    resetPointerTapState(tap);
    assert.equal(tap.activeIds.size, 0);
    assert.equal(tap.wasMultiTouch, false);
    assert.equal(tap.downPos, null);
    recordPointerDown(tap, { pointerId: 22, clientX: 300, clientY: 300, button: 0, pointerType: 'mouse' });
    recordPointerUp(tap, 22);
    assert.equal(consumePointerClick(tap, 300, 300), true);

    // Negative control: genuine active two-finger pinch without reset still rejects click
    recordPointerDown(tap, { pointerId: 30, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' });
    recordPointerDown(tap, { pointerId: 31, clientX: 180, clientY: 100, button: 0, pointerType: 'touch' });
    recordPointerUp(tap, 31);
    recordPointerUp(tap, 30);
    assert.equal(consumePointerClick(tap, 100, 100), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /window\.addEventListener\('pointerup', onWindowPointerEnd, true\)/);
    assert.match(mapSrc, /window\.addEventListener\('pointercancel', onWindowPointerEnd, true\)/);
    assert.match(mapSrc, /window\.addEventListener\('blur', onWindowBlur\)/);
    assert.match(mapSrc, /resetPointerTapState\(pointerTapRef\.current\)/);
  });

  it('pre-bakes excludeAustriaClipPath and clips pre-V-E Germany highlight with evenodd rule so independent Austria is never painted over (Loop 254)', () => {
    const atlasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');

    // bakedAtlas constructs evenodd hole clip with outer world rect + austriaPath
    assert.match(atlasSrc, /excludeAustriaClipPath:\s*Path2D\s*\|\s*null\s*=\s*null/);
    assert.match(atlasSrc, /clip\.rect\(0, 0, WORLD_W, WORLD_H\);\s*clip\.addPath\(austriaPath\);/);
    assert.match(atlasSrc, /austriaPath,\s*excludeAustriaClipPath,/);

    // drawOverlays applies evenodd clip around ger1938Path fill & stroke inside save/restore
    assert.match(
      overlaysSrc,
      /if \(!isPostWarEurope && countryId === '276' && bk\.ger1938Path\) \{\s*if \(bk\.excludeAustriaClipPath\) \{\s*ctx\.save\(\);\s*ctx\.clip\(bk\.excludeAustriaClipPath, 'evenodd'\);\s*ctx\.fill\(bk\.ger1938Path\);\s*ctx\.stroke\(bk\.ger1938Path\);\s*ctx\.restore\(\);/
    );
  });

  it('picks Karafuto/Kurils, Bessarabia, Finnish Karelia, and Northern Transylvania in reverse painter order gated on landPath (Loop 262)', () => {
    // Active historical windows resolve to their painted sovereigns
    assert.equal(
      resolveHistoricalPickPriority(false, true, false, false, false, {
        hasViennaTransylvania: true,
        inTransylvania: true,
        preBessarabia: true,
        inRom1938: true,
      }),
      '348',
      'Northern Transylvania (painted above Romania) must pick Hungary (348)'
    );
    assert.equal(
      resolveHistoricalPickPriority(false, true, false, false, false, {
        preWinterWarEnd: true,
        inFin1938: true,
      }),
      '246',
      'Pre-Winter-War Karelia must pick Finland (246)'
    );
    assert.equal(
      resolveHistoricalPickPriority(false, true, false, false, false, {
        preBessarabia: true,
        inRom1938: true,
      }),
      '642',
      'Pre-June-1940 Bessarabia must pick Romania (642)'
    );
    // Karafuto/Kurils stays Japanese ('392') even after V-E Day (isPostWarEurope=true) until Aug 25, 1945
    assert.equal(
      resolveHistoricalPickPriority(true, false, false, false, false, {
        hasKarafutoJapan: true,
        inKarafuto: true,
      }),
      '392',
      'Post-V-E summer 1945 South Sakhalin/Kurils must pick Japan (392)'
    );

    // Negative controls: expired era flags or outside land/path yield null so modern polygons apply
    assert.equal(
      resolveHistoricalPickPriority(true, false, false, false, false, {
        hasViennaTransylvania: true,
        inTransylvania: true,
        preWinterWarEnd: true,
        inFin1938: true,
        preBessarabia: true,
        inRom1938: true,
        hasKarafutoJapan: false,
        inKarafuto: true,
      }),
      null,
      'Post-war Europe and post-Aug-25 Karafuto must defer to modern polygons'
    );
    assert.equal(
      resolveHistoricalPickPriority(false, true, false, false, false, {
        hasKarafutoJapan: true,
        inKarafuto: false,
      }),
      null,
      'Ocean clicks outside landPath (inKarafuto=false) must not select Japan'
    );

    const atlasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(atlasSrc, /rom1938BBox/);
    assert.match(atlasSrc, /fin1938BBox/);
    assert.match(atlasSrc, /karafutoBBox/);
    assert.match(atlasSrc, /transylvaniaBBox/);
    assert.match(mapSrc, /hctx\.isPointInPath\(baked\.landPath, wx, wy\)/);
    assert.match(mapSrc, /baked\.karafutoPath/);
    assert.match(mapSrc, /baked\.transylvaniaPath/);
    assert.match(mapSrc, /baked\.fin1938Path/);
    assert.match(mapSrc, /baked\.rom1938Path/);
  });

  it('registers force-arrow and air-op mid-shaft hit targets via viewBox intersection when endpoints lie off-screen (Loop 272)', () => {
    // Zoomed viewport covering world [200..300, 100..200]
    const viewBox: [number, number, number, number] = [200, 100, 300, 200];

    // 1. Long operational force arrow from (50, 150) to (450, 150): both start and tip are off-screen
    const longArrow: [number, number][] = [
      [50, 150],
      [450, 150],
    ];
    assert.equal(isPolylineInViewBox(longArrow, viewBox, 2), true);

    // Mid-shaft pick succeeds at world (250, 150) -> screen (500, 300) with k=2, tx=0, ty=0
    const worldTransform = { tx: 0, ty: 0, k: 2, shift: 0 };
    const arrowHit: HitTarget = {
      kind: 'arrow',
      x: 900, // off-screen tip
      y: 300,
      r: 10,
      label: 'Operation Barbarossa',
      sub: 'Army Group Center thrust',
      entity: null,
      worldPolyline: longArrow,
      worldTransform,
    };
    assert.equal(pickBestHitTarget([arrowHit], 500, 304)?.kind, 'arrow');

    // Negative control: arrow completely north of viewBox is culled
    assert.equal(
      isPolylineInViewBox(
        [
          [50, 20],
          [450, 40],
        ],
        viewBox,
        2
      ),
      false
    );
    assert.equal(isPolylineInViewBox([], viewBox, 2), false);

    // 2. Long quadratic air corridor whose origin (50, 250), control (250, 50), and target (450, 250)
    // all sit outside [200..300, 100..200], yet the curve apex at t=0.5 passes directly through (250, 150)!
    const origin: [number, number] = [50, 250];
    const control: [number, number] = [250, 50];
    const target: [number, number] = [450, 250];
    assert.equal(isQuadraticArcInViewBox(origin, control, target, viewBox, 2), true);

    const airHit: HitTarget = {
      kind: 'air',
      x: target[0] * 2,
      y: target[1] * 2,
      r: 12,
      label: 'B-29 Superfortress Raids',
      sub: 'B-29 → Tokyo',
      entity: null,
      polyline: sampleQuadraticArc([100, 500], [500, 100], [900, 500], 10),
    };
    assert.equal(pickBestHitTarget([airHit], 500, 300)?.kind, 'air');

    // Negative control: off-screen sibling air target outside viewBox stays culled
    assert.equal(
      isQuadraticArcInViewBox([50, 250], [100, 240], [150, 250], viewBox, 2),
      false
    );
    // Negative control: co-located battle still outranks arrow and air corridor
    const battle = makeTarget('battle', 500, 300, 16);
    assert.equal(pickBestHitTarget([arrowHit, airHit, battle], 500, 300)?.kind, 'battle');

    // 3. drawOverlays.ts wiring verification (no redundant endpoint-only onScreen gates)
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(overlaysSrc, /if \(isPolylineInViewBox\(drawn, tileViewBox, 12 \/ k\)\)/);
    assert.match(overlaysSrc, /if \(isQuadraticArcInViewBox\(oPt, tgt\.controlPt, tPt, tileViewBox, 12 \/ k\)\)/);
    assert.doesNotMatch(overlaysSrc, /if \(onScreen\(tipScreen\[0\], tipScreen\[1\], 120\)\)/);
  });

  it('prebakes world-space air-operation quadratic arcs once in bakedAtlas and avoids per-frame allocations (Loop 297)', () => {
    const oPt: [number, number] = [100, 200];
    const tPt: [number, number] = [200, 200];
    // Horizontal 100px segment: even idx lifts upward (y = 200 - 16 = 184), odd idx bows downward (y = 216)
    const cpEven = computeAirArcControlPoint(oPt, tPt, 0);
    const cpOdd = computeAirArcControlPoint(oPt, tPt, 1);
    assert.deepEqual(cpEven, [150, 184]);
    assert.deepEqual(cpOdd, [150, 216]);

    // Prebaked worldPolyline matches transformed screen hit-testing across zoom, pan, and antimeridian tile shift
    const worldArc = sampleQuadraticArc(oPt, cpEven, tPt, 10);
    assert.equal(worldArc.length, 11);
    const worldTransform = { tx: 40, ty: -20, k: 2, shift: 1000 };
    // At t=0.5, Bezier world point is (150, 192) -> screen = ((150+1000)*2+40, 192*2-20) = (2340, 364)
    const airWorldHit: HitTarget = {
      kind: 'air',
      x: (tPt[0] + worldTransform.shift) * worldTransform.k + worldTransform.tx,
      y: tPt[1] * worldTransform.k + worldTransform.ty,
      r: 12,
      label: 'Battle of Britain',
      sub: 'He 111 → London',
      entity: null,
      worldPolyline: worldArc,
      worldTransform,
    };
    assert.equal(pickBestHitTarget([airWorldHit], 2340, 364)?.kind, 'air');
    // Negative control: points off the shifted screen arc return null
    assert.equal(pickBestHitTarget([airWorldHit], 2340, 410), null);
    assert.equal(pickBestHitTarget([airWorldHit], 340, 364), null);

    // Source verification: bakedAtlas precomputes arcPts; drawOverlays has zero per-frame sampleQuadraticArc calls
    const bakedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    assert.match(bakedSrc, /const controlPt = computeAirArcControlPoint\(originPt, pt, idx\);/);
    assert.match(bakedSrc, /const arcPts = sampleQuadraticArc\(originPt, controlPt, pt, 10\);/);
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.doesNotMatch(overlaysSrc, /sampleQuadraticArc\(/);
    assert.match(overlaysSrc, /worldPolyline: tgt\.arcPts,\s*worldTransform: tileTransform/);
  });
});
