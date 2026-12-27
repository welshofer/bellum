import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WW2_RANGE_BENCHMARKS, computeRouteMetrics, normalizeRulerPoint } from '../src/utils/ruler';
import { getCachedRulerGeometry, isScreenPolylineVisible } from '../src/map/drawRuler';
import {
  PROJECT_LAT_MAX,
  PROJECT_LAT_MIN,
  WORLD_W,
  clampProjectedLat,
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
});
