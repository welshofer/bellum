import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WORLD_H,
  WORLD_W,
  adjustTransformOnResize,
  buildMinimapStrokeEdges,
  chooseScaleBar,
  clampCameraSnapshotLat,
  computeMinimapPollDelayMs,
  computeMinimapRects,
  computeShortestWrapWorldX,
  computeTileShifts,
  constrainVerticalPanY,
  haversineKm,
  interpolateGreatCircle,
  invertGlobal,
  isWorldWrapSeam,
  kmPerWorldPxAtLat,
  kmToMiles,
  kmToNauticalMiles,
  normalizeLon,
  pickClosestVisibleShift,
  projectGlobal,
  shouldApplyTargetCamera,
  shouldSnapTargetCamera,
} from '../src/map/projection';
import {
  ScreenLabelBox,
  applyPatternZoomScale,
  buildPolylineCumLengths,
  computeBeachCalloutPositions,
  computeStaggeredBeachYOffset,
  placeStaggeredPillBox,
  pointInRing,
  samplePolylineAtFraction,
  sampleProjectedKeyframes,
  solveUnitCollisions,
  tryPlaceScreenLabelBox,
} from '../src/map/geometry';
import {
  NORWAY_END,
  NORWAY_START,
  POLAND_END,
  VE_DAY,
  VICHY_END,
  VIENNA_AWARD_END,
  VIENNA_AWARD_START,
  isDayInInclusiveRange,
  isFrontCanvasBaseOccupation,
  isHandledByMorphTrack,
  resolveBorderEra,
  resolveCanonicalTopoId,
  resolveFrontlineClipKey,
  resolveWorldEraFlags,
  shouldSkipCountryBaseOccupation,
} from '../src/map/constants';
import { getBattleVictorColors, getCountryBaseFill, resolveCountryBaseFill } from '../src/utils/colors';
import {
  FORTIFICATION_LABEL_MIN_ZOOM,
  computeAirArcLift,
  drawFortificationLabels,
  resolveHistoricalHighlightKind,
  shouldLabelFortification,
} from '../src/map/drawOverlays';
import {
  drawBattleMarkers,
  drawPacificIslandNodes,
  shouldLabelPacificIsland,
} from '../src/map/drawEntities';
import { drawRulerOverlay } from '../src/map/drawRuler';
import { drawMapAnnotations } from '../src/map/drawAnnotations';
import type { BakedGlobalAtlas } from '../src/map/bakedAtlas';
import type { BattleEvent } from '../src/types/ww2';
import type { MapAnnotation } from '../src/utils/annotations';
import { resolveBattleMarkerStyle, selectVisibleOdysseyLabels } from '../src/map/drawEntities';
import { computeUnitChevronOffset } from '../src/map/drawUnitBadge';
import { computeProjectedHeadingDeg } from '../src/data/units';
import { projectWorldToMinimap } from '../src/components/TacticalMinimap';
import { parseDateToDay } from '../src/utils/time';

describe('global Miller projection & geodesics', () => {
  it('round-trips projectGlobal and invertGlobal accurately including >180 unwrapped Pacific', () => {
    const points: [number, number][] = [
      [-74.01, 40.71], // New York
      [2.35, 48.86],   // Paris
      [37.62, 55.76],  // Moscow
      [139.69, 35.69], // Tokyo
      [202.05, 21.35], // Unwrapped Pearl Harbor
      [151.21, -33.87],// Sydney
    ];
    for (const [lon, lat] of points) {
      const [wx, wy] = projectGlobal(lon, lat);
      const [rLon, rLat] = invertGlobal(wx, wy);
      assert.ok(Math.abs(rLon - lon) < 1e-6, `Lon roundtrip mismatch for ${lon}: ${rLon}`);
      assert.ok(Math.abs(rLat - lat) < 1e-6, `Lat roundtrip mismatch for ${lat}: ${rLat}`);
    }
    // Verify 360-degree wrap shifts x by exact WORLD_W
    const [x1] = projectGlobal(-157.95, 21.35);
    const [x2] = projectGlobal(202.05, 21.35);
    assert.ok(Math.abs((x2 - x1) - WORLD_W) < 1e-6);
  });

  it('clamps invertGlobal polar latitudes to [-85, 85] and cameraSnapshotRef latitude to [-65, 80] (FUNC-1)', () => {
    const [, northOverflow] = invertGlobal(1024, -500);
    const [, extremeNorth] = invertGlobal(1024, -5000);
    const [, southOverflow] = invertGlobal(1024, 2000);
    const [, extremeSouth] = invertGlobal(1024, 5000);

    assert.equal(northOverflow, 85);
    assert.equal(extremeNorth, 85);
    assert.equal(southOverflow, -85);
    assert.equal(extremeSouth, -85);

    // Extreme inhabited bounds [-62, 78] still round-trip accurately within 1e-6
    for (const lat of [-62, 0, 78]) {
      const [wx, wy] = projectGlobal(15, lat);
      const [, rLat] = invertGlobal(wx, wy);
      assert.ok(Math.abs(rLat - lat) < 1e-6, `Expected ${lat}, got ${rLat}`);
    }

    assert.equal(clampCameraSnapshotLat(85), 80);
    assert.equal(clampCameraSnapshotLat(-85), -65);
    assert.equal(clampCameraSnapshotLat(50.5), 50.5);

    const mapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
      'utf8'
    );
    assert.match(mapSrc, /clampCameraSnapshotLat\(centerLat\)/);
  });

  it('computes accurate great-circle Haversine distances and unit conversions', () => {
    // London (-0.13, 51.51) to New York (-74.01, 40.71) ≈ 5,570 km
    const lonNy = haversineKm([-0.13, 51.51], [-74.01, 40.71]);
    assert.ok(lonNy > 5520 && lonNy < 5620, `Expected ~5570km, got ${lonNy}`);

    // Paris to Berlin ≈ 878 km
    const parBer = haversineKm([2.35, 48.86], [13.4, 52.52]);
    assert.ok(parBer > 850 && parBer < 910, `Expected ~878km, got ${parBer}`);

    // Tokyo to unwrapped Pearl Harbor (202.05) ≈ 6,200 km
    const tokPh = haversineKm([139.69, 35.69], [202.05, 21.35]);
    assert.ok(tokPh > 6100 && tokPh < 6300, `Expected ~6200km, got ${tokPh}`);

    assert.ok(Math.abs(kmToMiles(100) - 62.1371) < 0.01);
    assert.ok(Math.abs(kmToNauticalMiles(100) - 53.9957) < 0.01);
    assert.ok(kmPerWorldPxAtLat(0) > kmPerWorldPxAtLat(60));
    assert.equal(normalizeLon(202), -158);

    const globalScale = chooseScaleBar(20, 112);
    assert.equal(globalScale.km, 2000);
    assert.ok(globalScale.widthPx <= 112 && globalScale.widthPx >= 28);

    const tacticalScale = chooseScaleBar(0.6, 112);
    assert.equal(tacticalScale.km, 50);

    const beachScale = chooseScaleBar(0.05, 108);
    assert.equal(beachScale.km, 5);
  });

  it('interpolates continuous great-circle arcs across the Pacific date line', () => {
    const arc = interpolateGreatCircle([139.69, 35.69], [202.05, 21.35], 16);
    assert.equal(arc.length, 17);
    for (let i = 1; i < arc.length; i++) {
      assert.ok(Math.abs(arc[i][0] - arc[i - 1][0]) < 20, 'Expected no 360° seam jump in arc');
    }
  });
});

describe('map geometry helpers & morph rules', () => {
  it('checks pointInRing accurately for convex polygons', () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    assert.equal(pointInRing([5, 5], sq), true);
    assert.equal(pointInRing([15, 5], sq), false);
  });

  it('interpolates projected keyframes smoothly with binary search', () => {
    const kfs = [
      { day: 100, pts: [[0, 0], [10, 0], [10, 10]] as [number, number][] },
      { day: 200, pts: [[10, 0], [20, 0], [20, 10]] as [number, number][] },
      { day: 300, pts: [[30, 0], [40, 0], [40, 10]] as [number, number][] },
    ];
    assert.deepEqual(sampleProjectedKeyframes(kfs, 50), kfs[0].pts);
    assert.deepEqual(sampleProjectedKeyframes(kfs, 350), kfs[2].pts);
    const mid = sampleProjectedKeyframes(kfs, 150, 0);
    assert.deepEqual(mid[0], [5, 0]);
    const mid2 = sampleProjectedKeyframes(kfs, 250, 0);
    assert.deepEqual(mid2[0], [20, 0]);
  });

  it('identifies morph-handled countries accurately by date', () => {
    assert.equal(isHandledByMorphTrack('250', parseDateToDay('1940-05-01')), false);
    assert.equal(isHandledByMorphTrack('250', parseDateToDay('1940-06-14')), true);
    assert.equal(isHandledByMorphTrack('250', parseDateToDay('1945-06-01')), false);
    assert.equal(isHandledByMorphTrack('156', parseDateToDay('1937-08-01')), true);
  });

  it('deduplicates targetCamera by seq and preserves current world center on viewport resize (STAB-2)', () => {
    assert.equal(shouldApplyTargetCamera(undefined, 0), false);
    assert.equal(shouldApplyTargetCamera(1, 0), true);
    assert.equal(shouldApplyTargetCamera(1, 1), false, 'Resize must not replay an already-applied seq');
    assert.equal(shouldApplyTargetCamera(2, 1), true);

    // REL-5: Initial deep-link mount (lastAppliedSeq=0, initializedView=false) snaps immediately
    assert.equal(shouldSnapTargetCamera(0, false, false), true);
    // Negative control: after view is initialized, subsequent camera changes animate smoothly unless reducedMotion=true
    assert.equal(shouldSnapTargetCamera(1, true, false), false);
    assert.equal(shouldSnapTargetCamera(0, true, false), false);
    assert.equal(shouldSnapTargetCamera(2, true, true), true);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const deferIdx = mapSrc.indexOf('if (targetCamera && shouldApplyTargetCamera(targetCamera.seq, lastAppliedSeqRef.current))');
    const initSetIdx = mapSrc.indexOf('initializedViewRef.current = true;', mapSrc.indexOf('if (!initializedViewRef.current)'));
    assert.ok(deferIdx > 0 && initSetIdx > deferIdx, 'Must defer before setting initializedViewRef.current = true on deep-link mount');

    const k = 2.5;
    const worldCenter: [number, number] = [1150, 420];
    const prevSize = { width: 1920, height: 1080 };
    const nextSize = { width: 1440, height: 900 };
    const t0 = {
      x: prevSize.width / 2 - worldCenter[0] * k,
      y: prevSize.height / 2 - worldCenter[1] * k,
      k,
    };
    const t1 = adjustTransformOnResize(t0, prevSize, nextSize);
    const centerAfterX = (nextSize.width / 2 - t1.x) / t1.k;
    const centerAfterY = (nextSize.height / 2 - t1.y) / t1.k;
    assert.ok(Math.abs(centerAfterX - worldCenter[0]) < 1e-6);
    assert.ok(Math.abs(centerAfterY - worldCenter[1]) < 1e-6);
    assert.equal(t1.k, k);
  });

  it('extends overlayTileShifts symmetrically across ±180° for westbound arcs, Battleship Row, and center-closest units (FUNC-8)', () => {
    // 1. Westbound Pearl Harbor (-157.95) -> Shanghai (121.47) unwraps westward to wx < 0, needing +WORLD_W shift
    const westArc = interpolateGreatCircle([-157.95, 21.35], [121.47, 31.23], 16);
    const shanghaiWx = projectGlobal(westArc[westArc.length - 1][0], westArc[westArc.length - 1][1])[0];
    assert.ok(shanghaiWx < 0, 'Westbound unwrapped endpoint should have negative world X');
    const viewW = 1440;
    const k = 1.0;
    const tx = -500; // viewport frames [500, 1940] in tile 0 (covering Asia at wx≈1715)
    const { tileShifts, overlayTileShifts } = computeTileShifts(tx, k, viewW);
    assert.equal(overlayTileShifts[0], tileShifts[0] - WORLD_W);
    assert.equal(overlayTileShifts[overlayTileShifts.length - 1], tileShifts[tileShifts.length - 1] + WORLD_W);
    assert.ok(
      overlayTileShifts.some((shift) => {
        const sx = (shanghaiWx + shift) * k + tx;
        return sx >= 0 && sx <= viewW;
      }),
      'Westbound unwrapped Shanghai endpoint must appear on screen via +WORLD_W overlay shift'
    );

    // 2. Battleship Row (lon 202.05) zoomed from Hawaii (-157.95) at k=8 must appear via overlayTileShifts
    const bshipWx = projectGlobal(202.05, 21.35)[0];
    const hawaiiNegWx = projectGlobal(-157.95, 21.35)[0];
    const hawaiiTx = viewW / 2 - hawaiiNegWx * 8;
    const { overlayTileShifts: hawaiiShifts } = computeTileShifts(hawaiiTx, 8, viewW);
    assert.ok(
      hawaiiShifts.some((shift) => {
        const sx = (bshipWx + shift) * 8 + hawaiiTx;
        return sx >= 0 && sx <= viewW;
      }),
      'Battleship Row (lon 202.05) must stay visible when zoomed onto Hawaii via -157.95'
    );

    // 3. Global View: pickClosestVisibleShift prefers viewport-center Pacific copy over left-edge wrap
    const initCenter = projectGlobal(22, 22);
    const globalK = (viewW / WORLD_W) * 0.84;
    const globalTx = viewW / 2 - initCenter[0] * globalK;
    const { overlayTileShifts: globalShifts } = computeTileShifts(globalTx, globalK, viewW);
    const pearlWx = projectGlobal(202.05, 21.35)[0];
    const chosen = pickClosestVisibleShift(pearlWx, globalShifts, globalTx, globalK, viewW);
    assert.ok(chosen);
    // Distance to center should be minimal across all visible shifts
    for (const shift of globalShifts) {
      const sx = (pearlWx + shift) * globalK + globalTx;
      if (sx >= -45 && sx <= viewW + 45) {
        assert.ok(Math.abs(chosen.sx - viewW / 2) <= Math.abs(sx - viewW / 2) + 1e-6);
      }
    }
  });

  it('evaluates odyssey and motion-wake wrap seams in zoom-invariant world space (ATTR-1)', () => {
    // 100° unwrapped Pacific hop (Pearl Harbor 202.05° -> Darwin 130.84° = 71.2°) must NOT be dropped
    const pearlW = projectGlobal(202.05, 21.35);
    const darwinW = projectGlobal(130.84, -12.46);
    assert.equal(isWorldWrapSeam(pearlW[0], darwinW[0]), false);

    // 100° hop (~569 world px < 1024) stays valid regardless of zoom k
    const aW = projectGlobal(100, 10);
    const bW = projectGlobal(200, 10);
    assert.equal(isWorldWrapSeam(aW[0], bW[0]), false);

    // True ~350° globe wrap jump (~1991 world px > 1024) IS detected as a wrap seam
    const westEdge = projectGlobal(-175, 20);
    const eastEdge = projectGlobal(175, 20);
    assert.equal(isWorldWrapSeam(westEdge[0], eastEdge[0]), true);
  });

  it('partitions Italy and Yugoslavia German occupation onto frontCanvas without May 2 bleed or double-painting (ATTR-2)', () => {
    // Italy: before armistice = false; during German occupation = true; on May 2 liberation = false
    assert.equal(isFrontCanvasBaseOccupation('380', parseDateToDay('1943-09-07')), false);
    assert.equal(isFrontCanvasBaseOccupation('380', parseDateToDay('1944-06-04')), true);
    assert.equal(isFrontCanvasBaseOccupation('380', parseDateToDay('1945-05-01')), true);
    assert.equal(isFrontCanvasBaseOccupation('380', parseDateToDay('1945-05-02')), false);

    // Yugoslavia: Partisan era routes onto frontCanvas so clearsOpposing erases German fill cleanly
    assert.equal(isFrontCanvasBaseOccupation('688', parseDateToDay('1942-10-31')), false);
    assert.equal(isFrontCanvasBaseOccupation('688', parseDateToDay('1944-06-06')), true);
    assert.equal(isFrontCanvasBaseOccupation('191', parseDateToDay('1945-05-08')), true);
    assert.equal(isFrontCanvasBaseOccupation('688', parseDateToDay('1945-05-09')), false);

    // Source check: duplicate main-ctx bk.italyPath fill in Layer A3 is gone
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.doesNotMatch(mapSrc, /if \(bk\.italyPath && day >= ITALY_ARM_DAY && day <= ITALY_END_DAY\)/);
  });

  it('constrains vertical pan within polar bounds and clips minimap boxes without Pacific seam (STAB-4)', () => {
    // Zoomed-in vertical pan cannot drag world off top or bottom of viewport
    assert.ok(constrainVerticalPanY(50_000, 2, 900) <= 140);
    assert.ok(constrainVerticalPanY(-50_000, 2, 900) >= 900 - WORLD_H * 2 - 140);
    // Zoomed-out global view keeps map vertically centered within padding
    assert.ok(constrainVerticalPanY(10_000, 0.5, 900) <= 900 - WORLD_H * 0.5 + 140);
    assert.ok(constrainVerticalPanY(-10_000, 0.5, 900) >= -140);

    // Minimap on default Global View (ww > WORLD_W) emits exactly 1 seamless full-width box (zero Pacific seam)
    const globalRects = computeMinimapRects(
      { wx: -180, wy: -100, ww: WORLD_W * 1.19, wh: WORLD_H * 0.85 },
      352,
      216
    );
    assert.equal(globalRects.length, 1);
    assert.equal(globalRects[0].x, 0);
    assert.equal(globalRects[0].w, 352);
    // Negative wy clips top edge cleanly to 0 while keeping true clipped bottom (not shifting box downward)
    assert.equal(globalRects[0].y, 0);
    const expectedBottom = ((-100 + WORLD_H * 0.85) / WORLD_H) * 216;
    assert.ok(Math.abs(globalRects[0].h - expectedBottom) < 1e-4);

    // Wrapping zoomed box near antimeridian splits cleanly into right and left clipped halves
    const wrapped = computeMinimapRects({ wx: WORLD_W * 0.85, wy: 200, ww: WORLD_W * 0.3, wh: 400 }, 352, 216);
    assert.equal(wrapped.length, 2);
    assert.ok(Math.abs(wrapped[0].x + wrapped[0].w - 352) < 1e-4);
    assert.equal(wrapped[1].x, 0);
  });

  it('resolves unnamed TopoJSON territories, delays Baltic dissolution to Aug 1940, frees Vichy Tunisia, and preserves Italian Eritrea/Somaliland fills (ATTR-4)', () => {
    assert.equal(resolveCanonicalTopoId(undefined, 'Kosovo'), '688');
    assert.equal(resolveCanonicalTopoId(undefined, 'N. Cyprus'), '196');
    assert.equal(resolveCanonicalTopoId(undefined, 'Somaliland'), '706');
    assert.equal(resolveCanonicalTopoId(undefined, 'Siachen Glacier'), '356');
    assert.equal(resolveCanonicalTopoId(40, 'Austria'), '040');

    // Bessarabia dissolves on Jun 28 1940 while Baltic borders stay independent until Aug 6 1940 annexation
    assert.equal(resolveBorderEra(parseDateToDay('1939-03-14')), 'pre1939');
    assert.equal(resolveBorderEra(parseDateToDay('1939-03-15')), 'splitCzech');
    assert.equal(resolveBorderEra(parseDateToDay('1940-06-27')), 'splitCzech');
    assert.equal(resolveBorderEra(parseDateToDay('1940-06-28')), 'postBessarabia');
    assert.equal(resolveBorderEra(parseDateToDay('1940-08-05')), 'postBessarabia');
    assert.equal(resolveBorderEra(parseDateToDay('1940-08-06')), 'wartime');
    assert.equal(resolveBorderEra(parseDateToDay('1945-08-15')), 'postwar');
    assert.equal(VICHY_END, parseDateToDay('1942-11-14'), 'VICHY_END must match vichy-zone-libre endDate');

    // Tunisia is NOT suppressed by Desert War morph track during 1940-42 Vichy rule
    assert.equal(isHandledByMorphTrack('788', parseDateToDay('1941-06-01')), false);
    assert.equal(isHandledByMorphTrack('788', parseDateToDay('1942-11-07')), false);
    assert.equal(isHandledByMorphTrack('788', parseDateToDay('1943-02-20')), true);
    assert.equal(isHandledByMorphTrack('434', parseDateToDay('1941-06-01')), true);

    // Italian Eritrea (232) and Somaliland (706) keep Italian fills even when aliased to Ethiopia (231)
    assert.equal(resolveCountryBaseFill('232', '231', 'classic'), getCountryBaseFill('380', 'classic'));
    assert.equal(resolveCountryBaseFill('706', '231', 'classic'), getCountryBaseFill('380', 'classic'));
    assert.equal(resolveCountryBaseFill('232', '231', 'colorblind'), getCountryBaseFill('380', 'colorblind'));
    assert.notEqual(resolveCountryBaseFill('232', '231', 'classic'), getCountryBaseFill('231', 'classic'));
    // Microstate without explicit COUNTRY_BASE_FILL entry falls back cleanly to aliased profileId
    assert.equal(resolveCountryBaseFill('234', '826', 'classic'), getCountryBaseFill('826', 'classic'));
  });

  it('scales hatch patterns inversely with zoom, deconflicts overlapping label boxes, and staggers D-Day beaches (ATTR-5)', () => {
    const applied: DOMMatrix2DInit[] = [];
    const mockPat = {
      setTransform(m?: DOMMatrix2DInit) {
        if (m) applied.push(m);
      },
    } as unknown as CanvasPattern;
    const inv = applyPatternZoomScale({ germany: mockPat, empty: null }, 4);
    assert.equal(inv, 0.25);
    assert.equal(applied.length, 1);
    assert.equal(applied[0].a, 0.25);
    assert.equal(applied[0].d, 0.25);

    // Greedy screen-space AABB collision rejection
    const placed: ScreenLabelBox[] = [];
    assert.equal(tryPlaceScreenLabelBox({ x: 100, y: 100, w: 60, h: 12 }, placed), true);
    assert.equal(tryPlaceScreenLabelBox({ x: 115, y: 102, w: 50, h: 12 }, placed), false, 'Overlapping city label must yield');
    assert.equal(tryPlaceScreenLabelBox({ x: 180, y: 100, w: 50, h: 12 }, placed), true, 'Non-overlapping city label should place');
    assert.equal(placed.length, 2);

    // Adjacent D-Day beaches receive distinct vertical stagger tiers
    assert.notEqual(computeStaggeredBeachYOffset(0), computeStaggeredBeachYOffset(1));
    assert.notEqual(computeStaggeredBeachYOffset(1), computeStaggeredBeachYOffset(2));

    // Austria post-war zone labels and Berlin/Vienna 9px pie offset wired in EuropeMap
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /'zone-soviet-austria'/);
    assert.match(mapSrc, /'zone-french-austria'/);
    assert.match(mapSrc, /isFourPowerPie \? 9 : 5/);
    assert.match(mapSrc, /applyPatternZoomScale\(patternsRef\.current, k\)/);
  });

  it('keeps air-war Bezier lift zoom-invariant and clears echelon/code plates on unit heading chevrons (ATTR-6)', () => {
    assert.equal(computeAirArcLift(100, 0), -16);
    assert.equal(computeAirArcLift(100, 1), 16);
    assert.equal(computeAirArcLift(400, 0), -36, 'Long air arcs cap at zoom-invariant 36 world px');
    assert.equal(computeAirArcLift(400, 1), 36);

    // Moving unit counter (28x18): south shortCode plate spans y=[11, 21.5], north echelon spans y=[-18, -10]
    const south = computeUnitChevronOffset(-90, 28, 18);
    assert.ok(south.distR > 22, `Southward chevron base (${south.distR}) must clear shortCode tag (21.5px)`);
    const north = computeUnitChevronOffset(90, 28, 18);
    assert.ok(north.distR > 19, `Northward chevron base (${north.distR}) must clear echelon plate (18px)`);
    const east = computeUnitChevronOffset(0, 28, 18);
    assert.ok(east.distR >= 18 && east.distR < south.distR);

    const badgeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawUnitBadge.ts'), 'utf8');
    const codeTagIdx = badgeSrc.indexOf('ctx.fillText(tag');
    const chevronIdx = badgeSrc.lastIndexOf('computeUnitChevronOffset(');
    assert.ok(chevronIdx > codeTagIdx, 'Heading chevron must be drawn AFTER shortCode plate');
  });

  it('restores country occupation shading when frontlines are OFF and prevents North Korea double-painting (FUNC-13)', () => {
    const jun1941 = parseDateToDay('1941-06-01');
    const jan1942 = parseDateToDay('1942-01-01');
    const jun1944 = parseDateToDay('1944-06-04');
    const aug14 = parseDateToDay('1945-08-14');
    const aug15 = parseDateToDay('1945-08-15');
    const oct1945 = parseDateToDay('1945-10-01');
    const dec31 = parseDateToDay('1945-12-31');
    const jan1946 = parseDateToDay('1946-01-01');

    // Frontlines OFF: morph-tracked and frontCanvas nations must NOT be skipped
    assert.equal(shouldSkipCountryBaseOccupation('250', jun1941, false, false), false);
    assert.equal(shouldSkipCountryBaseOccupation('156', jan1942, false, false), false);
    assert.equal(shouldSkipCountryBaseOccupation('380', jun1944, false, false), false);
    assert.equal(shouldSkipCountryBaseOccupation('408', oct1945, false, true), false);

    // Frontlines ON (negative control): those exact nations delegate to frontCanvas
    assert.equal(shouldSkipCountryBaseOccupation('250', jun1941, true, false), true);
    assert.equal(shouldSkipCountryBaseOccupation('156', jan1942, true, false), true);
    assert.equal(shouldSkipCountryBaseOccupation('380', jun1944, true, false), true);
    assert.equal(shouldSkipCountryBaseOccupation('408', oct1945, true, true), true);

    // Post-war Germany & Austria still defer to 4-power Allied zones even when frontlines are OFF
    assert.equal(shouldSkipCountryBaseOccupation('276', oct1945, false, true), true);
    assert.equal(shouldSkipCountryBaseOccupation('040', oct1945, false, true), true);
    assert.equal(shouldSkipCountryBaseOccupation('276', jun1944, false, false), false);

    // North Korea ('408') avoids double-paint strictly across Aug 15..Dec 31 1945
    assert.equal(isHandledByMorphTrack('408', aug14), false);
    assert.equal(isHandledByMorphTrack('408', aug15), true);
    assert.equal(isHandledByMorphTrack('408', dec31), true);
    assert.equal(isHandledByMorphTrack('408', jan1946), false);
    // Negative control: South Korea ('410') is never covered by manchuria-soviet-1945
    assert.equal(isHandledByMorphTrack('410', oct1945), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /shouldSkipCountryBaseOccupation\(c\.profile\.id, occDay, ly\.frontlines, isPostWarEurope\)/);
  });

  it('uses integer playback days for era flags and inclusive track/overlay handoffs (FUNC-14)', () => {
    // Fractional May 8 afternoon (VE_DAY + 0.5 / + 0.99) must remain wartime Europe (not post-war!)
    assert.equal(resolveWorldEraFlags(VE_DAY).isPostWarEurope, false);
    assert.equal(resolveWorldEraFlags(VE_DAY + 0.5).isPostWarEurope, false);
    assert.equal(resolveWorldEraFlags(VE_DAY + 0.99).isPostWarEurope, false);
    // Negative control: May 9 (VE_DAY + 1) flips cleanly to post-war Europe
    assert.equal(resolveWorldEraFlags(VE_DAY + 1).isPostWarEurope, true);
    assert.equal(resolveWorldEraFlags(VE_DAY + 1.25).isPostWarEurope, true);

    // Vienna Award and Poland Partition snap cleanly on integer boundaries
    assert.equal(resolveWorldEraFlags(VIENNA_AWARD_END + 0.75).hasViennaTransylvania, true);
    assert.equal(resolveWorldEraFlags(VIENNA_AWARD_END + 1).hasViennaTransylvania, false);
    assert.equal(resolveWorldEraFlags(VIENNA_AWARD_START - 0.1).hasViennaTransylvania, false);
    assert.equal(resolveWorldEraFlags(POLAND_END - 0.1).prePolPartition, true);
    assert.equal(resolveWorldEraFlags(POLAND_END + 0.2).prePolPartition, false);

    // Inclusive range stays true throughout the full final integer day (no 1-day blank morph flash)
    assert.equal(isDayInInclusiveRange(NORWAY_START, NORWAY_START, NORWAY_END), true);
    assert.equal(isDayInInclusiveRange(NORWAY_END + 0.65, NORWAY_START, NORWAY_END), true);
    assert.equal(isDayInInclusiveRange(NORWAY_END + 0.999, NORWAY_START, NORWAY_END), true);
    // Negative controls: before startDay, next day after endDay, and NaN return false
    assert.equal(isDayInInclusiveRange(NORWAY_START - 0.01, NORWAY_START, NORWAY_END), false);
    assert.equal(isDayInInclusiveRange(NORWAY_END + 1, NORWAY_START, NORWAY_END), false);
    assert.equal(isDayInInclusiveRange(Number.NaN, NORWAY_START, NORWAY_END), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /resolveWorldEraFlags\(day\)/);
    assert.match(mapSrc, /if \(!isDayInInclusiveRange\(day, item\.startDay, item\.endDay\)\) continue;/);
    assert.match(mapSrc, /sampleProjectedKeyframes\(\s*item\.keyframes,\s*Math\.min\(day, item\.endDay\)/);

    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.doesNotMatch(ovSrc, /if \(day < item\.startDay \|\| day > item\.endDay/);
  });

  it('uses shortest-path antimeridian wrapping and vertical pan clamping on programmatic camera moves (FUNC-21)', () => {
    const tokyoWx = projectGlobal(140, 35.7)[0];
    const pearlWx = projectGlobal(-157.95, 21.35)[0];
    const wrappedPearl = computeShortestWrapWorldX(pearlWx, tokyoWx);
    assert.ok(Math.abs(wrappedPearl - (pearlWx + WORLD_W)) < 1e-6);
    assert.ok(Math.abs(wrappedPearl - tokyoWx) < WORLD_W * 0.5, 'Tokyo -> Pearl Harbor must cross Pacific eastwards');

    // Multi-globe offset (+2 wraps) picks closest local copy
    const londonWx = projectGlobal(0, 51.5)[0];
    const twoWrapsEast = londonWx + 2 * WORLD_W + 120;
    assert.ok(Math.abs(computeShortestWrapWorldX(londonWx, twoWrapsEast) - (londonWx + 2 * WORLD_W)) < 1e-6);

    // Negative control: London -> New York stays in same tile (delta < WORLD_W/2)
    const nyWx = projectGlobal(-74.01, 40.71)[0];
    assert.equal(computeShortestWrapWorldX(nyWx, londonWx), nyWx);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.ok((mapSrc.match(/computeShortestWrapWorldX\(/g) || []).length >= 3);
    assert.ok((mapSrc.match(/constrainVerticalPanY\(/g) || []).length >= 5);
  });

  it('omits antimeridian minimap seam walls, insets outer strokes, backs off idle polling, and frees baseCanvas (PERF-9)', () => {
    // 1. Split antimeridian viewport produces 6 edges (omits x=352 wall on rect 0 and x=0 wall on rect 1)
    const wrapped = computeMinimapRects({ wx: WORLD_W * 0.85, wy: 200, ww: WORLD_W * 0.3, wh: 400 }, 352, 216);
    const splitEdges = buildMinimapStrokeEdges(wrapped, 352, 216, 1.2);
    assert.equal(splitEdges.length, 6, 'Split antimeridian minimap should emit 6 open-bracket edges (no seam walls)');
    const verticalSeamWalls = splitEdges.filter(
      ([x1, y1, x2, y2]) => x1 === x2 && y1 !== y2 && (x1 === 0 || x1 === 352)
    );
    assert.equal(verticalSeamWalls.length, 0, 'Interior antimeridian seam walls must be omitted');

    // 2. Negative control: non-split full-globe or regional viewport emits all 4 inset edges cleanly
    const single = computeMinimapRects({ wx: 0, wy: 0, ww: WORLD_W, wh: WORLD_H }, 352, 216);
    const singleEdges = buildMinimapStrokeEdges(single, 352, 216, 1.2);
    assert.equal(singleEdges.length, 4);
    for (const [x1, y1, x2, y2] of singleEdges) {
      assert.ok(x1 >= 1.2 && x1 <= 350.8 && x2 >= 1.2 && x2 <= 350.8);
      assert.ok(y1 >= 1.2 && y1 <= 214.8 && y2 >= 1.2 && y2 <= 214.8);
    }

    // 3. Adaptive polling backoff: 80ms active -> 250ms after 5 stationary ticks
    assert.equal(computeMinimapPollDelayMs(0), 80);
    assert.equal(computeMinimapPollDelayMs(4), 80);
    assert.equal(computeMinimapPollDelayMs(5), 250);
    assert.equal(computeMinimapPollDelayMs(10), 250);

    // 4. Source verification: immediate drag redraw + baseCanvas cleanup on unmount
    const miniSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    assert.match(miniSrc, /buildMinimapStrokeEdges\(rects/);
    assert.match(miniSrc, /computeMinimapPollDelayMs\(idleTicks\)/);
    assert.match(miniSrc, /triggerRedrawRef\.current\?\.\(\)/);
    assert.match(miniSrc, /c\.width = 0;\s*c\.height = 0;/);
  });

  it('fans all 5 D-Day beaches without overlap, clears wide shortCode plates, and aligns headings with Miller stretch (ATTR-8)', () => {
    // 1. All 5 closely spaced Normandy beaches at k=4.2 stay collision-free on both rows
    const k = 4.2;
    const beachCoords: [number, number][] = [
      [-1.18, 49.41], // UTAH
      [-0.89, 49.37], // OMAHA
      [-0.57, 49.34], // GOLD
      [-0.42, 49.33], // JUNO
      [-0.28, 49.29], // SWORD
    ];
    const inputs = beachCoords.map(([lo, la]) => {
      const [wx, wy] = projectGlobal(lo, la);
      return { x: wx * k, y: wy * k, width: 42 };
    });
    const callouts = computeBeachCalloutPositions(inputs, 4);
    assert.equal(callouts.length, 5);
    // Check zero horizontal overlap on row 0 (0,2,4) and row 1 (1,3)
    const row0 = [callouts[0], callouts[2], callouts[4]].sort((a, b) => a.labelX - b.labelX);
    for (let i = 1; i < row0.length; i++) {
      const gap = (row0[i].labelX - row0[i].width / 2) - (row0[i - 1].labelX + row0[i - 1].width / 2);
      assert.ok(gap >= 3.9, `Row 0 beach pills overlapped (gap=${gap.toFixed(2)}px)`);
    }
    const row1 = [callouts[1], callouts[3]].sort((a, b) => a.labelX - b.labelX);
    const row1Gap = (row1[1].labelX - row1[1].width / 2) - (row1[0].labelX + row1[0].width / 2);
    assert.ok(row1Gap >= 3.9, `Row 1 beach pills overlapped (gap=${row1Gap.toFixed(2)}px)`);

    // 2. Wide shortCode plate (e.g. BISMARCK = 60px) pushes southeast chevron past plate edge
    const seNarrow = computeUnitChevronOffset(-28, 28, 18, 28);
    const seWide = computeUnitChevronOffset(-28, 28, 18, 60);
    assert.ok(seWide.distR > seNarrow.distR + 10, `Wide plate chevron (${seWide.distR}) must clear beyond narrow (${seNarrow.distR})`);
    const tipX = Math.cos(seWide.rad) * seWide.distR;
    assert.ok(tipX > 33, `Southeast chevron base x=${tipX.toFixed(1)} must clear half-plate (33px)`);
    // Negative control: eastward chevron (0 deg) is unaffected by southern plate width
    assert.equal(
      computeUnitChevronOffset(0, 28, 18, 60).distR,
      computeUnitChevronOffset(0, 28, 18, 28).distR
    );

    // 3. Miller projection heading matches projectGlobal slope at 60°N and leaves equator (0°) at 45°
    const eqHeading = computeProjectedHeadingDeg(1, 1, 0);
    assert.ok(Math.abs(eqHeading - 45) < 1e-6);
    const northHeading = computeProjectedHeadingDeg(0.1, 0.1, 60);
    const pA = projectGlobal(20, 60);
    const pB = projectGlobal(20.1, 60.1);
    const screenSlopeDeg = (Math.atan2(-(pB[1] - pA[1]), pB[0] - pA[0]) * 180) / Math.PI;
    assert.ok(
      Math.abs(northHeading - screenSlopeDeg) < 0.2,
      `Expected 60°N heading (${northHeading.toFixed(2)}°) to match Miller screen slope (${screenSlopeDeg.toFixed(2)}°)`
    );
  });

  it('unifies multi-layer label deconfliction and prioritizes odyssey endpoint/current date pills (ATTR-9)', () => {
    // 1. Overlapping odyssey pills suppress crowded middle waypoints while keeping current + endpoints
    const crowded = selectVisibleOdysseyLabels([
      { x: 100, y: 100, width: 42, isEndpoint: true, isCurrent: false },
      { x: 106, y: 100, width: 42, isEndpoint: false, isCurrent: false },
      { x: 112, y: 100, width: 42, isEndpoint: false, isCurrent: true },
      { x: 220, y: 100, width: 42, isEndpoint: true, isCurrent: false },
    ]);
    assert.equal(crowded[2], true, 'Current milestone pill must win over overlapping neighbors');
    assert.equal(crowded[3], true, 'Unobstructed end milestone must stay visible');
    assert.equal(crowded[1], false, 'Crowded intermediate pill overlapping current milestone must yield');
    // Negative control: well-spaced waypoints all remain visible
    const spaced = selectVisibleOdysseyLabels([
      { x: 100, y: 100, width: 42, isEndpoint: true, isCurrent: false },
      { x: 180, y: 100, width: 42, isEndpoint: false, isCurrent: true },
      { x: 260, y: 100, width: 42, isEndpoint: true, isCurrent: false },
    ]);
    assert.deepEqual(spaced, [true, true, true]);

    // 2. Source verification: hoisted tierPass, unified placedLabels, and layer gating on 38th Parallel / Vichy
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /for \(const tierPass of \[1, 2\] as const\) \{\s*if \(tierPass === 2 && k < 1\.9\) continue;\s*for \(const shift of tileShifts\)/);
    assert.doesNotMatch(mapSrc, /placedLandmarkPills/);
    assert.match(mapSrc, /intDay >= KOREA_SPLIT_DAY && ly\.frontlines && k >= 1\.5/);
    assert.match(mapSrc, /ly\.political && isDayInInclusiveRange\(day, VICHY_START, VICHY_END\) && k >= 1\.8/);
    assert.match(mapSrc, /isPostWarEurope && ly\.political && k >= 2\.2/);
    assert.match(mapSrc, /placedLabels\.push\(\{\s*x:\s*c\.labelX - c\.width \/ 2/);
  });

  it('styles political/contested battles distinctively, enforces battle-clear unit collisions, and clears parachute/springs (ATTR-10)', () => {
    const vc = getBattleVictorColors('classic');
    const pol = resolveBattleMarkerStyle({ type: 'political', victor: 'political' }, vc);
    const con = resolveBattleMarkerStyle({ type: 'land', victor: 'contested' }, vc);
    const allied = resolveBattleMarkerStyle({ type: 'land', victor: 'allies' }, vc);
    assert.notEqual(pol.aura, vc.alliesAura, 'Political events must not inherit Allied blue aura');
    assert.notEqual(con.fill, vc.alliesFill, 'Contested battles must not inherit Allied blue fill');
    assert.notEqual(con.aura, vc.alliesAura, 'Contested battles must not inherit Allied blue aura');
    // Negative control: Allied victories retain Allied fill & aura
    assert.equal(allied.fill, vc.alliesFill);
    assert.equal(allied.aura, vc.alliesAura);

    // Clustered units pushed around a Priority-1 battle anchor must finish outside battle keepClear radius
    const anchor = { x: 200, y: 200, r: 34 };
    const units = [
      { x: 200, y: 200 },
      { x: 208, y: 196 },
      { x: 192, y: 196 },
      { x: 200, y: 190 },
    ];
    solveUnitCollisions(units, [anchor], 38, 6);
    for (const u of units) {
      const distToBattle = Math.hypot(u.x - anchor.x, u.y - (anchor.y - 6));
      assert.ok(
        distToBattle >= anchor.r + 15.9,
        `Unit finished inside battle keep-out radius (${distToBattle.toFixed(1)} < ${anchor.r + 16})`
      );
    }

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const entitiesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.match(mapSrc, /else if \(springOffsetsRef\.current\.size > 0\)\s*\{\s*springOffsetsRef\.current\.clear\(\);/);
    assert.match(mapSrc, /const cy = y - 29 \+ chuteBob;/);
    assert.match(entitiesSrc, /zTier:\s*0 \| 1 \| 2/);
    assert.match(entitiesSrc, /priorityBias:\s*active \? undefined : 0\.16/);
  });

  it('samples uneven convoy polylines at constant geometric arc length via buildPolylineCumLengths & samplePolylineAtFraction (SEC-4)', () => {
    // Uneven 3-vertex horizontal leg: [0,0] -> [10,0] -> [100,0] (total length 100)
    const pts: [number, number][] = [[0, 0], [10, 0], [100, 0]];
    const cum = buildPolylineCumLengths(pts);
    assert.deepEqual(cum, [0, 10, 100]);

    // Halfway by geometric arc length is x=50 (NOT vertex midpoint x=10!)
    const mid = samplePolylineAtFraction(pts, cum, 0.5);
    assert.ok(Math.abs(mid[0] - 50) < 1e-6, `Expected arc-length midpoint x=50, got ${mid[0]}`);
    assert.equal(mid[1], 0);
    assert.deepEqual(samplePolylineAtFraction(pts, cum, 0), [0, 0]);
    assert.deepEqual(samplePolylineAtFraction(pts, cum, 1), [100, 0]);

    // Non-finite fraction clamps safely without NaN
    assert.deepEqual(samplePolylineAtFraction(pts, cum, Number.NaN), [0, 0]);
    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(ovSrc, /samplePolylineAtFraction\(pts, item\.cumLengths, prog\)/);
  });

  it('clips norway-weserubung-1940 strictly to Norway (578) so neutral northern Sweden stays unshaded (Loop 162)', () => {
    assert.equal(resolveFrontlineClipKey('norway-weserubung-1940'), 'norway');
    assert.equal(resolveFrontlineClipKey('china-japan-1931-45'), 'china');
    assert.equal(resolveFrontlineClipKey('yugoslav-partisans-1942-45'), 'yugoslavia');
    // Negative control: unclipped tracks like Western Blitzkrieg return null
    assert.equal(resolveFrontlineClipKey('blitzkrieg-west-1940'), null);

    const bakedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(bakedSrc, /const norwayClipPath = combinePaths\(\['578'\]\);/);
    assert.match(mapSrc, /resolveFrontlineClipKey\(item\.track\.id\)/);
    assert.match(mapSrc, /clipKey === 'norway'\s*\?\s*bk\.norwayClipPath/);
  });

  it('composites Hungary (1944-08-20..1945-04-04) and North Korea (1945-08-09..1945-08-14) onto frontCanvas before clearsOpposing tracks (Loop 163)', () => {
    const budapestSiege = parseDateToDay('1945-02-05');
    const preRedArmyHungary = parseDateToDay('1944-05-01');
    const postBudapest = parseDateToDay('1945-04-05');
    const augustStormNk = parseDateToDay('1945-08-12');
    const preAugustStormNk = parseDateToDay('1945-08-08');
    const splitDayNk = parseDateToDay('1945-08-15');

    assert.equal(isFrontCanvasBaseOccupation('348', budapestSiege), true);
    assert.equal(shouldSkipCountryBaseOccupation('348', budapestSiege, true, false), true);
    assert.equal(shouldSkipCountryBaseOccupation('348', budapestSiege, false, false), false, 'Frontlines OFF preserves Hungary country shading');
    assert.equal(isFrontCanvasBaseOccupation('348', preRedArmyHungary), false);
    assert.equal(isFrontCanvasBaseOccupation('348', postBudapest), false);

    assert.equal(isFrontCanvasBaseOccupation('408', augustStormNk), true);
    assert.equal(shouldSkipCountryBaseOccupation('408', augustStormNk, true, true), true);
    assert.equal(shouldSkipCountryBaseOccupation('408', augustStormNk, false, true), false, 'Frontlines OFF preserves North Korea country shading');
    assert.equal(isFrontCanvasBaseOccupation('408', preAugustStormNk), false);
    assert.equal(isFrontCanvasBaseOccupation('408', splitDayNk), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /paintHungaryBaseOnFront/);
    assert.match(mapSrc, /paintNorthKoreaBaseOnFront/);
  });

  it('mirrors historical 1938/wartime borders in drawCountryHighlight for Romania, Finland, Japan, and Hungary (Loop 165)', () => {
    const nov1939 = resolveWorldEraFlags(parseDateToDay('1939-11-01'));
    const jun1942 = resolveWorldEraFlags(parseDateToDay('1942-06-01'));
    const jan1946 = resolveWorldEraFlags(parseDateToDay('1946-01-01'));

    assert.equal(resolveHistoricalHighlightKind('642', nov1939), 'rom1938');
    assert.equal(resolveHistoricalHighlightKind('246', nov1939), 'fin1938');
    assert.equal(resolveHistoricalHighlightKind('392', jun1942), 'modern+karafuto');
    assert.equal(resolveHistoricalHighlightKind('348', jun1942), 'modern+transylvania');
    assert.equal(resolveHistoricalHighlightKind('276', nov1939), 'ger1938');

    // Negative controls: post-transfer and post-war revert cleanly to modern outlines
    assert.equal(resolveHistoricalHighlightKind('642', jun1942), 'modern');
    assert.equal(resolveHistoricalHighlightKind('246', jun1942), 'modern');
    assert.equal(resolveHistoricalHighlightKind('348', nov1939), 'modern');
    assert.equal(resolveHistoricalHighlightKind('392', jan1946), 'modern');
    assert.equal(resolveHistoricalHighlightKind('348', jan1946), 'modern');

    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(ovSrc, /kind === 'rom1938' && bk\.rom1938Path/);
    assert.match(ovSrc, /kind === 'fin1938' && bk\.fin1938Path/);
    assert.match(ovSrc, /kind === 'modern\+karafuto' && bk\.karafutoPath/);
    assert.match(ovSrc, /kind === 'modern\+transylvania' && bk\.transylvaniaPath/);
  });

  it('shares one frame-level placedLabels registry across cities, Black Pit, battles, ruler, and annotations (Loop 178)', () => {
    const drawnTexts: { text: string; x: number; y: number }[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      translate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      rect() {},
      roundRect() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      drawImage() {},
      fillText(text: string, x: number, y: number) {
        drawnTexts.push({ text, x, y });
      },
    } as unknown as CanvasRenderingContext2D;

    const measureCached = (_c: CanvasRenderingContext2D, t: string) => t.length * 6;
    const identityScreen = (pt: [number, number]) => pt;
    const alwaysVisible = () => true;

    const fakeBattle: BattleEvent = {
      id: 'ev-test-normandy',
      name: 'Battle of Normandy',
      shortName: 'Normandy',
      date: '1944-06-06',
      endDate: '1944-08-25',
      lat: 49.3,
      lon: -0.6,
      theater: 'Western Europe',
      type: 'amphibious',
      victor: 'allies',
      importance: 3,
      commanders: 'Eisenhower vs Rommel',
      summary: 'Test battle',
      whyItMatters: 'Test importance',
    };
    const day = parseDateToDay('1944-06-10');
    const fakeBaked = {
      battles: [{ battle: fakeBattle, pt: [400, 300] as [number, number], startDay: day - 4, endDay: day + 10 }],
    } as unknown as BakedGlobalAtlas;

    // 1. Pre-occupied box at battle pill spot suppresses unselected battle pill
    const occupied: ScreenLabelBox[] = [{ x: 370, y: 270, w: 70, h: 18 }];
    drawnTexts.length = 0;
    drawBattleMarkers({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: null,
      day,
      animSec: 0,
      overlayTileShifts: [0],
      toScreenShift: identityScreen,
      onScreen: alwaysVisible,
      measureCached,
      hits: [],
      placedLabels: occupied,
    });
    assert.equal(drawnTexts.some((t) => t.text === 'Normandy'), false, 'Unselected battle pill yields to occupied placedLabels box');

    // 2. Selected battle still force-places pill and registers into shared placedLabels
    const occupiedSel: ScreenLabelBox[] = [{ x: 370, y: 270, w: 70, h: 18 }];
    drawnTexts.length = 0;
    drawBattleMarkers({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: { kind: 'battle', data: fakeBattle },
      day,
      animSec: 0,
      overlayTileShifts: [0],
      toScreenShift: identityScreen,
      onScreen: alwaysVisible,
      measureCached,
      hits: [],
      placedLabels: occupiedSel,
    });
    assert.equal(drawnTexts.some((t) => t.text === 'Normandy'), true, 'Selected battle pill remains visible');
    assert.equal(occupiedSel.length, 2, 'Selected battle registers its box into shared placedLabels');

    // 3. Annotations stagger around shared placedLabels and register their boxes
    const sharedForOverlay: ScreenLabelBox[] = [];
    const pin: MapAnnotation = {
      id: 'ann-1',
      lon: 2.35,
      lat: 48.85,
      label: 'Paris Bridgehead',
      color: 'gold',
      dateISO: '1944-08-25',
    };
    const pinWorld = projectGlobal(pin.lon, pin.lat);
    sharedForOverlay.push({ x: pinWorld[0] - 60, y: pinWorld[1] - 46, w: 120, h: 16 });
    drawnTexts.length = 0;
    drawMapAnnotations({
      ctx: mockCtx,
      annotations: [pin],
      overlayTileShifts: [0],
      toScreenShift: identityScreen,
      onScreen: alwaysVisible,
      measureCached,
      placedLabels: sharedForOverlay,
    });
    const annText = drawnTexts.find((t) => t.text === 'Paris Bridgehead');
    assert.ok(annText, 'Annotation pill should stagger to secondary slot when primary is occupied');
    assert.ok(annText.y < pinWorld[1] - 55, 'Staggered annotation pill must move to second candidate slot');
    assert.equal(sharedForOverlay.length, 2, 'Annotation drawer must register placed box into shared placedLabels');

    // 4. Ruler overlay registers its leg label into shared placedLabels and respects pre-existing boxes
    const beforeRulerCount = sharedForOverlay.length;
    drawRulerOverlay({
      ctx: mockCtx,
      points: [[0, 51.5], [13.4, 52.5]],
      overlayTileShifts: [0],
      toScreenShift: identityScreen,
      onScreen: alwaysVisible,
      measureCached,
      placedLabels: sharedForOverlay,
    });
    assert.equal(sharedForOverlay.length, beforeRulerCount + 1, 'Ruler overlay registers its leg pill in shared placedLabels');

    // 5. Negative control: omitting placedLabels still renders cleanly with internal array
    drawnTexts.length = 0;
    drawBattleMarkers({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: null,
      day,
      animSec: 0,
      overlayTileShifts: [0],
      toScreenShift: identityScreen,
      onScreen: alwaysVisible,
      measureCached,
      hits: [],
    });
    assert.equal(drawnTexts.some((t) => t.text === 'Normandy'), true, 'Standalone caller omitting placedLabels renders normally');

    // 6. Source verification in EuropeMap.tsx
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const declIdx = mapSrc.indexOf('const placedLabels: ScreenLabelBox[] = [];');
    const labelsIfIdx = mapSrc.indexOf('if (ly.labels) {');
    assert.ok(declIdx > 0 && declIdx < labelsIfIdx, 'placedLabels must be declared above if (ly.labels)');
    assert.match(mapSrc, /if \(tryPlaceScreenLabelBox\(bpBox, placedLabels, 2\)\)/);
    assert.match(mapSrc, /drawBattleMarkers\(\{[\s\S]*?placedLabels,/);
    assert.match(mapSrc, /drawRulerOverlay\(\{[\s\S]*?placedLabels,/);
    assert.match(mapSrc, /drawMapAnnotations\(\{[\s\S]*?placedLabels,/);
  });

  it('fans dense annotation and ruler pills horizontally/diagonally with leader lines instead of dropping after 3 vertical collisions (Loop 179)', () => {
    const placed: ScreenLabelBox[] = [];
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(placeStaggeredPillBox(400, 300, 80, 18, [251, 228, 310], placed, 2));
    }
    // First 3 take primary vertical slots (no leader line needed)
    assert.equal(results[0]?.needsLeader, false);
    assert.equal(results[1]?.needsLeader, false);
    assert.equal(results[2]?.needsLeader, false);
    // 4th..6th fan out horizontally/diagonally with leader lines
    assert.equal(results[3]?.needsLeader, true);
    assert.equal(results[4]?.needsLeader, true);
    assert.equal(results[5]?.needsLeader, true);
    assert.equal(placed.length, 6);

    // Verify zero pairwise overlap among all 6 placed boxes
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlaps = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        assert.equal(overlaps, false, `Boxes ${i} and ${j} must not overlap`);
      }
    }

    // Negative control: completely packed neighborhood returns null without mutating placed
    const packed: ScreenLabelBox[] = [{ x: 0, y: 0, w: 1200, h: 900 }];
    assert.equal(placeStaggeredPillBox(400, 300, 80, 18, [251, 230, 310], packed, 2), null);
    assert.equal(packed.length, 1);

    // End-to-end canvas check: 5 co-located annotations all render labels and emit leader lines for #4 & #5
    const drawnTexts: string[] = [];
    const leaderLines: { x0: number; y0: number; x1: number; y1: number }[] = [];
    let lastMove: [number, number] | null = null;
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      beginPath() {
        lastMove = null;
      },
      moveTo(x: number, y: number) {
        lastMove = [x, y];
      },
      lineTo(x: number, y: number) {
        if (lastMove) leaderLines.push({ x0: lastMove[0], y0: lastMove[1], x1: x, y1: y });
      },
      arc() {},
      roundRect() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      fillText(text: string) {
        drawnTexts.push(text);
      },
    } as unknown as CanvasRenderingContext2D;

    const densePins: MapAnnotation[] = Array.from({ length: 5 }, (_, i) => ({
      id: `dense-${i}`,
      lon: 2.35,
      lat: 48.85,
      label: `Pin-${i + 1}`,
      color: 'gold',
      dateISO: '1944-08-25',
    }));
    const annPlaced: ScreenLabelBox[] = [];
    drawMapAnnotations({
      ctx: mockCtx,
      annotations: densePins,
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: annPlaced,
    });
    for (let i = 1; i <= 5; i++) {
      assert.equal(drawnTexts.includes(`Pin-${i}`), true, `Dense cluster annotation Pin-${i} must remain visible`);
    }
    // 5 vertical pin stems + at least 2 angled leader lines for pins #4 and #5
    assert.ok(leaderLines.length >= 7, `Expected >=7 line segments (5 stems + 2 leader lines), got ${leaderLines.length}`);

    // Clustered multi-leg ruler: 4 back-and-forth legs sharing one midpoint keep all 4 leg labels visible
    const rulerPlaced: ScreenLabelBox[] = [];
    drawnTexts.length = 0;
    drawRulerOverlay({
      ctx: mockCtx,
      points: [
        [0, 51.5],
        [10, 51.5],
        [0, 51.5],
        [10, 51.5],
        [0, 51.5],
      ],
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: rulerPlaced,
    });
    assert.equal(rulerPlaced.length, 4, 'All 4 overlapping ruler legs should place without silently vanishing');
  });

  it('draws zoom-gated deconflicted on-map labels for Pacific island nodes and fortification lines sharing placedLabels (Loop 216)', () => {
    // 1. Zoom threshold rules and negative controls
    assert.equal(shouldLabelPacificIsland(0.9, false, false), false);
    assert.equal(shouldLabelPacificIsland(1.0, true, false), false);
    assert.equal(shouldLabelPacificIsland(1.15, true, false), true, 'Contested Pacific islands label at k >= 1.1');
    assert.equal(shouldLabelPacificIsland(1.2, false, false), false, 'Quiet Pacific islands wait until k >= 1.5');
    assert.equal(shouldLabelPacificIsland(1.6, false, false), true);
    assert.equal(shouldLabelPacificIsland(0.8, false, true), true, 'Selected island always labels');

    assert.equal(shouldLabelFortification(2.2, false), false);
    assert.equal(shouldLabelFortification(FORTIFICATION_LABEL_MIN_ZOOM, false), true);
    assert.equal(shouldLabelFortification(1.2, true), true, 'Selected fortification always labels');

    // 2. Shared placedLabels deconfliction across Pacific islands & fortifications
    const drawnTexts: string[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      translate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      roundRect() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      fillText(text: string) {
        drawnTexts.push(text);
      },
    } as unknown as CanvasRenderingContext2D;

    const day = parseDateToDay('1942-08-15');
    const fakeBaked = {
      pacificIslands: [
        {
          node: {
            id: 'isl-guadalcanal',
            name: 'Guadalcanal',
            lon: 160.1,
            lat: -9.6,
            strategicRole: 'Airfield',
            phases: [{ startDate: '1942-08-07', owner: 'contested', note: 'Battle' }],
          },
          pt: [400, 300] as [number, number],
        },
      ],
      fortifications: [
        {
          fort: {
            id: 'fort-maginot',
            name: 'Maginot Line',
            builder: 'france',
            style: 'maginot',
            startDate: '1931-09-01',
            endDate: '1945-05-08',
            breachedDate: '1940-06-14',
            coordinates: [[6, 49], [8, 48]],
            description: 'Desc',
            classroomNote: 'Note',
          },
          startDay: parseDateToDay('1931-09-01'),
          endDay: parseDateToDay('1945-05-08'),
          breachedDay: parseDateToDay('1940-06-14'),
          midPt: [500, 220] as [number, number],
          pts: [[490, 220], [510, 220]],
          bbox: [490, 220, 510, 220],
        },
      ],
    } as unknown as BakedGlobalAtlas;

    // Island renders label at k=1.2 (contested) and registers into shared placedLabels
    const sharedLabels: ScreenLabelBox[] = [];
    drawPacificIslandNodes({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: null,
      day,
      animSec: 0.2,
      k: 1.2,
      labelsEnabled: true,
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      hits: [],
      placedLabels: sharedLabels,
    });
    assert.ok(drawnTexts.includes('Guadalcanal'));
    assert.equal(sharedLabels.length, 1);

    // Fortification skips below k=2.6, renders at k=2.8, and respects occupied placedLabels
    drawnTexts.length = 0;
    drawFortificationLabels({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: null,
      day,
      k: 2.0,
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: sharedLabels,
    });
    assert.equal(drawnTexts.length, 0, 'Fortification labels must stay hidden below k=2.6');

    drawFortificationLabels({
      ctx: mockCtx,
      baked: fakeBaked,
      selected: null,
      day,
      k: 2.8,
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: sharedLabels,
    });
    assert.ok(drawnTexts.includes('MAGINOT LINE'));
    assert.equal(sharedLabels.length, 2);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /drawPacificIslandNodes\(\{[\s\S]*?labelsEnabled:\s*ly\.labels[\s\S]*?placedLabels/);
    assert.match(mapSrc, /drawFortificationLabels\(\{[\s\S]*?placedLabels/);
  });

  it('projects wrapped world coordinates to TacticalMinimap and syncs live battle beacons, annotations, and selected crosshair (Loop 217)', () => {
    const miniW = 352;
    const miniH = 216;
    // Standard center
    const [cx, cy] = projectWorldToMinimap(WORLD_W * 0.5, WORLD_H * 0.5, miniW, miniH);
    assert.equal(cx, miniW * 0.5);
    assert.equal(cy, miniH * 0.5);

    // Unwrapped Pacific (> WORLD_W) and negative wrapped (< 0) coordinates fold cleanly into [0, miniW]
    const [pwX] = projectWorldToMinimap(WORLD_W + WORLD_W * 0.25, WORLD_H * 0.5, miniW, miniH);
    assert.ok(Math.abs(pwX - miniW * 0.25) < 1e-6);
    const [negX] = projectWorldToMinimap(-WORLD_W * 0.25, WORLD_H * 0.5, miniW, miniH);
    assert.ok(Math.abs(negX - miniW * 0.75) < 1e-6);

    // Negative control: out-of-bounds y and NaN inputs stay clamped inside minimap canvas
    const [nanX, clampedY] = projectWorldToMinimap(Number.NaN, WORLD_H * 5, miniW, miniH);
    assert.equal(nanX, miniW * 0.5);
    assert.equal(clampedY, miniH);

    const miniSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'),
      'utf8'
    );
    assert.match(miniSrc, /markersRef\?\.current/);
    assert.match(miniSrc, /markers\.battles\.length/);
    assert.match(miniSrc, /markers\.annotations\.length/);
    assert.match(miniSrc, /markers\.selectedPt/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /markersRef=\{minimapMarkersRef\}/);
    assert.match(mapSrc, /if \(vpChanged \|\| markersChanged\)/);
  });
});
