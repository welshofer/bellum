import test from 'node:test';
import assert from 'node:assert/strict';
import { TopHudState, computeTopHudOffsets } from '../src/utils/hudLayout';

test('computeTopHudOffsets prevents vertical overlap across all 64 top-center HUD combinations', () => {
  const bools = [false, true];
  for (const hasPresentationBanner of bools) {
    for (const hasTrackedUnit of bools) {
      for (const hasGhostCompare of bools) {
        for (const hasGhostDeltas of bools) {
          for (const hasSpotlight of bools) {
            for (const hasSlidePresenter of bools) {
              const state: TopHudState = {
                hasPresentationBanner,
                hasTrackedUnit,
                hasGhostCompare,
                hasGhostDeltas,
                hasSpotlight,
                hasSlidePresenter,
              };
              const offsets = computeTopHudOffsets(state);
              const activeIntervals: [number, number][] = [];
              if (hasPresentationBanner) activeIntervals.push([offsets.presentationTopPx, offsets.presentationTopPx + 32]);
              if (hasTrackedUnit) activeIntervals.push([offsets.trackedUnitTopPx, offsets.trackedUnitTopPx + 34]);
              if (hasGhostCompare) {
                activeIntervals.push([
                  offsets.ghostCompareTopPx,
                  offsets.ghostCompareTopPx + (hasGhostDeltas ? 58 : 34),
                ]);
              }
              if (hasSpotlight) activeIntervals.push([offsets.spotlightTopPx, offsets.spotlightTopPx + 30]);
              if (hasSlidePresenter) activeIntervals.push([offsets.slidePresenterTopPx, offsets.slidePresenterTopPx + 64]);
              // Canvas Winter Pill always sits beneath every active React HUD element
              activeIntervals.push([offsets.winterPillTopPx, offsets.winterPillTopPx + 20]);

              for (let i = 1; i < activeIntervals.length; i++) {
                assert.ok(
                  activeIntervals[i][0] >= activeIntervals[i - 1][1] + 8,
                  `Overlap detected between HUD slots ${i - 1} and ${i} for ${JSON.stringify(state)}`
                );
              }
            }
          }
        }
      }
    }
  }
});

test('negative control: Winter pill moves cleanly below Ghost Compare + Spotlight instead of fixed 64px', () => {
  const offsets = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: false,
    hasGhostCompare: true,
    hasGhostDeltas: true,
    hasSpotlight: true,
    hasSlidePresenter: false,
  });
  assert.equal(offsets.ghostCompareTopPx, 64);
  assert.ok(offsets.spotlightTopPx >= 130);
  assert.ok(offsets.winterPillTopPx >= 168, 'Winter pill must clear Ghost Compare + Spotlight');
});
