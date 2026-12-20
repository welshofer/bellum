import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clampTooltipPosition, findClippedPostWarZone, pickBestHitTarget } from '../src/map/hitTest';
import { HitTarget } from '../src/map/drawOverlays';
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
});
