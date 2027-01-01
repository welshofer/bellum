import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_RULER_POINTS,
  WW2_RANGE_BENCHMARKS,
  buildGeodesicRangeRingSegments,
  computeRouteMetrics,
  kmToGreatCircleDeg,
  normalizeRulerPoint,
} from '../src/utils/ruler';
import {
  computeRangeRingPillY,
  drawRulerOverlay,
  getCachedRulerGeometry,
  isScreenPolylineVisible,
  resolveRangeRingPillColors,
} from '../src/map/drawRuler';
import { getMapTheme } from '../src/utils/mapThemes';
import {
  PROJECT_LAT_MAX,
  PROJECT_LAT_MIN,
  WORLD_W,
  clampProjectedLat,
  isWorldWrapSeam,
  kmToMiles,
  projectGlobal,
} from '../src/map/projection';

describe('WWII geodesic distance & operational range ruler', () => {
  it('computes Tinian to Tokyo distance inside B-29 combat radius but outside B-17 radius', () => {
    // Tinian/Saipan (145.75, 15.19) -> Tokyo (139.69, 35.69) ≈ 2,360 km
    const m = computeRouteMetrics([
      [145.75, 15.19],
      [139.69, 35.69],
    ]);
    assert.ok(m.totalKm > 2300 && m.totalKm < 2450, `Expected ~2360km, got ${m.totalKm}`);
    assert.equal(m.segmentKm.length, 1);
    const b29 = m.benchmarks.find((b) => b.item.id === 'b29');
    const b17 = m.benchmarks.find((b) => b.item.id === 'b17');
    assert.equal(b29?.withinRange, true);
    assert.equal(b17?.withinRange, false);
  });

  it('sums multi-leg routes accurately', () => {
    // London -> Paris -> Berlin
    const m = computeRouteMetrics([
      [-0.13, 51.51],
      [2.35, 48.86],
      [13.4, 52.52],
    ]);
    assert.equal(m.segmentKm.length, 2);
    assert.ok(Math.abs(m.totalKm - (m.segmentKm[0] + m.segmentKm[1])) < 1e-6);
    assert.ok(m.totalMiles > 700 && m.totalMiles < 820);
  });

  it('normalizes unwrapped multi-tile Pacific longitudes cleanly into primary world bounds', () => {
    // Clicking Pearl Harbor (-157.95°) after panning one full globe east (+202.05°) or west (-517.95°)
    const pEast = normalizeRulerPoint(202.05, 21.35);
    const pWest = normalizeRulerPoint(-517.95, 21.35);
    assert.ok(Math.abs(pEast[0] - -157.95) < 1e-6);
    assert.ok(Math.abs(pWest[0] - -157.95) < 1e-6);
    assert.equal(pEast[1], 21.35);

    const [wx] = projectGlobal(pEast[0], pEast[1]);
    assert.ok(wx >= 0 && wx <= WORLD_W, `Normalized pin must project inside primary tile, got ${wx}`);

    // Negative control: raw unwrapped longitude 500° projects far past 2*WORLD_W
    const [rawWx] = projectGlobal(500, 21.35);
    assert.ok(rawWx > WORLD_W * 1.8);

    // Trans-Pacific great-circle distance Tokyo -> Pearl Harbor (~6,200 km)
    const tokyo = normalizeRulerPoint(139.69 + 360, 35.68);
    const transPac = computeRouteMetrics([tokyo, pEast]);
    assert.ok(transPac.totalKm > 6050 && transPac.totalKm < 6350, `Got ${transPac.totalKm}km`);

    // Clamps extreme latitudes and non-finite inputs safely
    assert.deepEqual(normalizeRulerPoint(NaN, 95), [0, 78]);
    assert.deepEqual(normalizeRulerPoint(10, -85), [10, -62]);
  });

  it('provides descriptive shortName labels for every WWII range benchmark including U-Boat VII (USE-9)', () => {
    const uboat = WW2_RANGE_BENCHMARKS.find((b) => b.id === 'uboat');
    assert.ok(uboat);
    assert.equal(uboat.shortName, 'U-Boat VII');
    for (const bm of WW2_RANGE_BENCHMARKS) {
      assert.ok(bm.shortName.trim().length >= 3, `shortName too short for ${bm.id}`);
      assert.notEqual(bm.shortName, 'Type', `Benchmark ${bm.id} must not truncate to generic "Type"`);
    }
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /\{item\.shortName\}/);
    assert.doesNotMatch(mapSrc, /item\.name\.split\(' '\)\[0\]/);
  });

  it('keeps long ruler arcs visible when crossing the viewport with off-screen endpoints and deconflicts ruler pills (SEC-4)', () => {
    const onScreen = (x: number, y: number, pad = 80) =>
      x >= -pad && x <= 1280 + pad && y >= -pad && y <= 800 + pad;

    // Horizontal arc spanning x=-400..2000 at y=400 has ZERO on-screen vertices, yet crosses dead center
    assert.equal(isScreenPolylineVisible([[-400, 400], [2000, 400]], onScreen, 80), true);
    // Negative control: arc entirely off-screen above viewport returns false
    assert.equal(isScreenPolylineVisible([[-400, -300], [2000, -200]], onScreen, 80), false);
    assert.equal(isScreenPolylineVisible([], onScreen, 80), false);

    const rulerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawRuler.ts'), 'utf8');
    assert.match(rulerSrc, /tryPlaceScreenLabelBox\(/);
    assert.match(rulerSrc, /isScreenPolylineVisible\(/);
  });

  it('unifies Miller projection lat bounds, flags trans-polar clipped ruler legs, and avoids km->mi double rounding (Loop 167)', () => {
    assert.equal(PROJECT_LAT_MIN, -62);
    assert.equal(PROJECT_LAT_MAX, 78);
    assert.equal(clampProjectedLat(84), 78);
    assert.equal(clampProjectedLat(-80), -62);

    // Trans-polar route: New York (-74.0, 40.7) -> Chongqing (106.5, 29.6) crosses Arctic (>78°N)
    const polar = getCachedRulerGeometry([
      [-74.0, 40.7],
      [106.5, 29.6],
    ]);
    assert.equal(polar.polarClippedSegments[0], true, 'Trans-polar NY -> Chongqing arc crosses >78°N');
    assert.match(polar.segLabels[0], / · Polar$/);

    // Mid-latitude negative control: London -> Berlin stays below 78°N and uses exact kmToMiles
    const midLat = getCachedRulerGeometry([
      [-0.13, 51.51],
      [13.4, 52.52],
    ]);
    assert.equal(midLat.polarClippedSegments[0], false);
    assert.doesNotMatch(midLat.segLabels[0], /Polar/);
    const expectedKm = Math.round(midLat.metrics.segmentKm[0]).toLocaleString();
    const expectedMi = Math.round(kmToMiles(midLat.metrics.segmentKm[0])).toLocaleString();
    assert.equal(midLat.segLabels[0], `${expectedKm} km (${expectedMi} mi)`);
  });

  it('projects clickable WWII geodesic combat range rings with antimeridian seam splitting and shows n/25 ruler cap (Loop 218)', () => {
    assert.equal(MAX_RULER_POINTS, 25);
    // Angular degree conversion: 10,000 km ≈ 90° quarter-circumference
    const quarterDeg = kmToGreatCircleDeg(10007.5);
    assert.ok(Math.abs(quarterDeg - 90) < 0.2, `Expected ~90°, got ${quarterDeg}`);
    assert.equal(kmToGreatCircleDeg(-10), 0.1);

    // Mid-continent ring (London Spitfire 390 km) stays a single contiguous segment
    const londonSpitfire = buildGeodesicRangeRingSegments([-0.13, 51.51], 390);
    assert.equal(londonSpitfire.length, 1);
    assert.ok(londonSpitfire[0].length > 20);

    // Negative control: ring crossing the 180° Pacific Date Line (175°E, 20°N, B-29 2,600 km)
    // splits cleanly into >=2 segments with zero consecutive world-wrap streaks!
    const dateLineB29 = buildGeodesicRangeRingSegments([175, 20], 2600);
    assert.ok(dateLineB29.length >= 2, `Expected antimeridian split into >=2 segments, got ${dateLineB29.length}`);
    for (const seg of dateLineB29) {
      for (let i = 1; i < seg.length; i++) {
        assert.equal(
          isWorldWrapSeam(seg[i - 1][0], seg[i][0]),
          false,
          'Geodesic range ring segments must never cross a horizontal world-wrap seam'
        );
      }
    }

    // drawRulerOverlay renders ring label pill even with a single Pin #1
    const drawnTexts: string[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      beginPath() {},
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
    const b29 = WW2_RANGE_BENCHMARKS.find((b) => b.id === 'b29')!;
    drawRulerOverlay({
      ctx: mockCtx,
      points: [[145.6, 15.0]],
      activeRangeBenchmark: b29,
      overlayTileShifts: [0],
      toScreenShift: (pt) => pt,
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: [],
    });
    assert.ok(drawnTexts.some((t) => t.includes('B-29') && t.includes('2,600 km')));

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /Tactical Range Ruler \(\{rulerPoints\.length\}\/\{MAX_RULER_POINTS\}\)/);
    assert.match(mapSrc, /Waypoint limit reached \(\{MAX_RULER_POINTS\} max\)/);
    assert.match(mapSrc, /activeRangeBenchmark:\s*stateRef\.current\.activeRangeBenchmark/);
    assert.match(mapSrc, /aria-pressed=\{isRingActive\}/);
  });

  it('stitches antimeridian seam crossing endpoints at x=0 and x=WORLD_W with matching y (Loop 265)', () => {
    const checkStitchedRing = (center: [number, number], radiusKm: number, label: string) => {
      const segs = buildGeodesicRangeRingSegments(center, radiusKm);
      assert.ok(segs.length >= 2, `${label}: expected >=2 segments across antimeridian`);

      let seamPairs = 0;
      for (let s = 0; s < segs.length; s++) {
        const seg = segs[s];
        assert.ok(seg.length >= 2, `${label}: segment ${s} too short`);
        for (let i = 1; i < seg.length; i++) {
          assert.equal(
            isWorldWrapSeam(seg[i - 1][0], seg[i][0]),
            false,
            `${label}: horizontal wrap streak inside segment ${s}`
          );
        }
        const tail = seg[seg.length - 1];
        const onBoundary = tail[0] === 0 || tail[0] === WORLD_W;
        if (onBoundary && s + 1 < segs.length) {
          const nextHead = segs[s + 1][0];
          const expectedOppositeX = tail[0] === WORLD_W ? 0 : WORLD_W;
          assert.equal(nextHead[0], expectedOppositeX, `${label}: seam exit must pair with opposite edge`);
          assert.ok(
            Math.abs(tail[1] - nextHead[1]) < 1e-6,
            `${label}: paired seam vertices must share exact y (${tail[1]} vs ${nextHead[1]})`
          );
          seamPairs += 1;
        }
      }
      assert.ok(seamPairs >= 1, `${label}: expected at least one stitched seam boundary pair`);
    };

    checkStitchedRing([-177.37, 28.21], 2600, 'Midway B-29 2,600 km');
    checkStitchedRing([-0.13, 51.51], 15100, 'London U-Boat VII 15,100 km');

    // Negative control: non-wrapping London Spitfire 390 km stays 1 segment with no x=0/WORLD_W seam vertices
    const nonWrap = buildGeodesicRangeRingSegments([-0.13, 51.51], 390);
    assert.equal(nonWrap.length, 1);
    assert.ok(nonWrap[0].every(([x]) => x > 10 && x < WORLD_W - 10));
  });

  it('refreshes static coords on canvas mouseleave, deduplicates MAX_RULER_POINTS, and themes range-ring pills (Loop 284)', () => {
    const obs = resolveRangeRingPillColors('obsidian');
    const proj = resolveRangeRingPillColors('projector');
    const parch = resolveRangeRingPillColors('parchment');
    assert.equal(parch.text, getMapTheme('parchment').pillText);
    assert.equal(parch.stroke, getMapTheme('parchment').pillBorder);
    // Negative control: Obsidian and Projector retain crisp cyan range-ring accents
    assert.equal(obs.text, '#c4ecff');
    assert.equal(proj.text, '#c4ecff');
    assert.notEqual(parch.text, obs.text);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    // MAX_RULER_POINTS is imported from ../utils/ruler, not redeclared locally
    assert.doesNotMatch(mapSrc, /const MAX_RULER_POINTS\s*=/);
    assert.match(mapSrc, /MAX_RULER_POINTS,[\s\S]{0,120}from '\.\.\/utils\/ruler';/);

    // Canvas onMouseLeave invalidates lastStaticSigRef so static/reduced-motion frames refresh center coords
    const leaveIdx = mapSrc.indexOf('onMouseLeave={() => {');
    assert.ok(leaveIdx > 0);
    const leaveBlock = mapSrc.slice(leaveIdx, leaveIdx + 420);
    assert.match(leaveBlock, /lastCenterCoordKeyRef\.current = '';/);
    assert.match(leaveBlock, /lastStaticSigRef\.current = '';/);

    const rulerDrawSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawRuler.ts'), 'utf8');
    assert.match(rulerDrawSrc, /resolveRangeRingPillColors\(mapTheme\)/);
  });

  it('themes geodesic range-ring strokes and flips northern-edge pills clear of TopBar (Loop 296)', () => {
    const obs = resolveRangeRingPillColors('obsidian');
    const proj = resolveRangeRingPillColors('projector');
    const parch = resolveRangeRingPillColors('parchment');
    assert.equal(parch.ringStroke, 'rgba(232, 196, 126, 0.90)');
    assert.equal(obs.ringStroke, 'rgba(110, 214, 255, 0.88)');
    assert.equal(proj.ringStroke, 'rgba(110, 214, 255, 0.88)');
    assert.notEqual(parch.ringStroke, obs.ringStroke);

    // Near TopBar (aboveY = 75 - 18 - 6 = 51 < 62) -> flips cleanly below apex (81)
    assert.equal(computeRangeRingPillY(75, 18), 81);
    // Very top edge behind TopBar (apexY = 12) -> clamps to topClearancePx (62)
    assert.equal(computeRangeRingPillY(12, 18), 62);
    // Negative control: normal mid-screen apex stays cleanly above the ring
    assert.equal(computeRangeRingPillY(240, 18), 216);
    assert.equal(computeRangeRingPillY(Number.NaN, 18), 68);

    // Behavioral draw check: Parchment strokes dashed ring in warm brass & flips near-top pill below TopBar
    const ringStrokes: string[] = [];
    const pillYs: number[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      roundRect(_x: number, y: number) {
        pillYs.push(y);
      },
      fill() {},
      stroke() {
        ringStrokes.push(this.strokeStyle);
      },
      setLineDash() {},
      fillText() {},
    } as unknown as CanvasRenderingContext2D;
    const b29 = WW2_RANGE_BENCHMARKS.find((b) => b.id === 'b29')!;
    drawRulerOverlay({
      ctx: mockCtx,
      points: [[145.6, 15.0]],
      activeRangeBenchmark: b29,
      mapTheme: 'parchment',
      overlayTileShifts: [0],
      toScreenShift: (pt) => [pt[0], 40],
      onScreen: () => true,
      measureCached: (_c, t) => t.length * 6,
      placedLabels: [],
    });
    assert.ok(ringStrokes.includes(parch.ringStroke), 'Parchment range ring must stroke with warm brass ringStroke');
    assert.ok(pillYs.length > 0 && pillYs[0] >= 62, `Expected top-edge ring pill y >= 62, got ${pillYs[0]}`);
  });
});
