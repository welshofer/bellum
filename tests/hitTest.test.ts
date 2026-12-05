import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clampTooltipPosition, pickBestHitTarget } from '../src/map/hitTest';
import { HitTarget } from '../src/map/drawOverlays';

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
});
