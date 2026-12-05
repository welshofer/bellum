import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeRouteMetrics } from '../src/utils/ruler';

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
});
