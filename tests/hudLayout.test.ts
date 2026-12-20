import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TopHudState,
  computeStoryCardInsets,
  computeTopHudOffsets,
  formatLiveRegionAnnouncement,
  resolvePresentationToggle,
  shouldAutoFollowChapter,
} from '../src/utils/hudLayout';
import { parseDateToDay } from '../src/utils/time';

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

test('dispatchTopPx clears every active top-center HUD banner across all combinations (ATTR-2)', () => {
  const bools = [false, true];
  for (const hasPresentationBanner of bools) {
    for (const hasTrackedUnit of bools) {
      for (const hasGhostCompare of bools) {
        for (const hasGhostDeltas of bools) {
          for (const hasSpotlight of bools) {
            for (const hasSlidePresenter of bools) {
              const offsets = computeTopHudOffsets({
                hasPresentationBanner,
                hasTrackedUnit,
                hasGhostCompare,
                hasGhostDeltas,
                hasSpotlight,
                hasSlidePresenter,
                hasDispatchToast: true,
              });
              let bottomOfTopStack = 56; // BASE_TOP_PX - 8 when empty
              if (hasPresentationBanner) bottomOfTopStack = Math.max(bottomOfTopStack, offsets.presentationTopPx + 32);
              if (hasTrackedUnit) bottomOfTopStack = Math.max(bottomOfTopStack, offsets.trackedUnitTopPx + 34);
              if (hasGhostCompare) {
                bottomOfTopStack = Math.max(
                  bottomOfTopStack,
                  offsets.ghostCompareTopPx + (hasGhostDeltas ? 58 : 34)
                );
              }
              if (hasSpotlight) bottomOfTopStack = Math.max(bottomOfTopStack, offsets.spotlightTopPx + 30);
              if (hasSlidePresenter) bottomOfTopStack = Math.max(bottomOfTopStack, offsets.slidePresenterTopPx + 64);

              assert.ok(
                offsets.dispatchTopPx >= bottomOfTopStack + 8,
                `DispatchToast overlapped top HUD stack (${offsets.dispatchTopPx} < ${bottomOfTopStack + 8})`
              );
              assert.ok(
                offsets.winterPillTopPx >= offsets.dispatchTopPx + 74 + 8,
                'Winter pill must clear active DispatchToast'
              );
            }
          }
        }
      }
    }
  }

  // Spotlight alone -> DispatchToast moves below Spotlight (64 + 30 + 8 = 102)
  const spotlightOnly = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: false,
    hasGhostCompare: false,
    hasGhostDeltas: false,
    hasSpotlight: true,
    hasSlidePresenter: false,
    hasDispatchToast: true,
  });
  assert.equal(spotlightOnly.spotlightTopPx, 64);
  assert.equal(spotlightOnly.dispatchTopPx, 102);
});

test('StoryCaptionCard insets clear sidebars/telemetry and Exit Present cleanly exits Story Mode (ATTR-2)', () => {
  assert.deepEqual(
    computeStoryCardInsets({
      leftPanelVisible: false,
      rightPanelVisible: true,
      telemetryOpen: false,
      telemetryHeight: 0,
    }),
    { leftPx: 16, rightPx: 366, bottomPx: 128 }
  );
  assert.deepEqual(
    computeStoryCardInsets({
      leftPanelVisible: true,
      rightPanelVisible: true,
      telemetryOpen: true,
      telemetryHeight: 150,
    }),
    { leftPx: 328, rightPx: 366, bottomPx: 286 }
  );

  // Turning presentationMode off while storyMode is active exits storyMode
  assert.deepEqual(resolvePresentationToggle(true, true), {
    nextPresentationMode: false,
    nextStoryMode: false,
  });
  // Turning presentationMode on leaves storyMode unchanged
  assert.deepEqual(resolvePresentationToggle(false, false), {
    nextPresentationMode: true,
    nextStoryMode: false,
  });
});

test('formatLiveRegionAnnouncement stays invariant across playback ticks within a chapter (USE-1)', () => {
  const d1 = parseDateToDay('1944-06-06');
  const d2 = parseDateToDay('1944-06-14');
  const playing1 = formatLiveRegionAnnouncement({
    chapterNumber: 10,
    chapterTitle: 'D-Day & Saipan',
    day: d1,
    isPlaying: true,
  });
  const playing2 = formatLiveRegionAnnouncement({
    chapterNumber: 10,
    chapterTitle: 'D-Day & Saipan',
    day: d2,
    isPlaying: true,
  });
  assert.equal(playing1, playing2, 'Playback day ticks within same chapter must not mutate live region');
  assert.equal(playing1, 'Chapter 10: D-Day & Saipan.');

  const nextChapter = formatLiveRegionAnnouncement({
    chapterNumber: 11,
    chapterTitle: 'Liberation & Bulge',
    day: parseDateToDay('1944-09-17'),
    isPlaying: true,
  });
  assert.notEqual(nextChapter, playing1);

  const paused = formatLiveRegionAnnouncement({
    chapterNumber: 10,
    chapterTitle: 'D-Day & Saipan',
    day: d1,
    isPlaying: false,
  });
  assert.equal(paused, 'Chapter 10: D-Day & Saipan. Current date: 1944-06-06.');
});

test('shouldAutoFollowChapter ignores paused jumps and active unit tracking (FUNC-4)', () => {
  // Paused cross-chapter jump (e.g. Search, Bookmark, Quiz, Battle inspect) must NOT hijack camera
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: false,
      isPlaying: false,
      trackedUnitId: null,
      prevChapterId: 'ch-01',
      nextChapterId: 'ch-10',
    }),
    false
  );
  // Active playback across chapter boundary WITH autoFollow enabled flies to new chapter
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: false,
      isPlaying: true,
      trackedUnitId: null,
      prevChapterId: 'ch-09',
      nextChapterId: 'ch-10',
    }),
    true
  );
  // Active unit tracking suppresses chapter camera takeover
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: false,
      isPlaying: true,
      trackedUnitId: 'us-1-inf-big-red-one',
      prevChapterId: 'ch-09',
      nextChapterId: 'ch-10',
    }),
    false
  );
  // Story Mode always advances chapter cameras cleanly
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: false,
      storyMode: true,
      isPlaying: true,
      trackedUnitId: null,
      prevChapterId: 'ch-09',
      nextChapterId: 'ch-10',
    }),
    true
  );
});
