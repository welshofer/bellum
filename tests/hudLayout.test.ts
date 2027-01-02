import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MIN_TELEMETRY_HEIGHT_PX,
  TopHudState,
  computeBottomDockOffsets,
  computeMapChromeLayout,
  computeSlidePresenterInsets,
  computeStoryCardInsets,
  computeTelemetryGridCols,
  computeTopHudOffsets,
  ensureLayerForEntity,
  formatLiveRegionAnnouncement,
  reconcileSidebarsForWidth,
  resolvePresentationToggle,
  resolveStoryModeExitState,
  shouldAutoFollowChapter,
} from '../src/utils/hudLayout';
import {
  MAX_ERROR_MESSAGE_LEN,
  ModalErrorBoundary,
  createRetryableLazy,
  formatBoundaryErrorMessage,
  resolveSafeResetUrl,
} from '../src/components/ErrorBoundary';
import { BATTLE_EVENTS, CAMERA_VIEWS, CLASSROOM_CHAPTERS } from '../src/data/operations';
import { resolveChapterForDay } from '../src/data/globalOperations';
import { MILITARY_UNITS } from '../src/data/units';
import { computeBattleReplayPlan } from '../src/utils/relations';
import { LayerVisibility } from '../src/types/ww2';
import { computePresetScrollDelta, getOrderedTopBarPresets } from '../src/components/TopBar';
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

test('resolveSafeResetUrl guards opaque/file origins and ModalErrorBoundary isolates all 4 lazy modals (STAB-8)', () => {
  assert.equal(
    resolveSafeResetUrl({ origin: 'https://bellum.edu', pathname: '/atlas/', protocol: 'https:' }),
    'https://bellum.edu/atlas/'
  );
  assert.equal(
    resolveSafeResetUrl({ origin: 'http://127.0.0.1:5173', pathname: '', protocol: 'http:' }),
    'http://127.0.0.1:5173/'
  );
  // Negative controls: opaque sandboxed iframe origin and local file:// must return null
  assert.equal(
    resolveSafeResetUrl({ origin: 'null', pathname: '/index.html', protocol: 'file:' }),
    null
  );
  assert.equal(
    resolveSafeResetUrl({ origin: 'null', pathname: '/embed', protocol: 'https:' }),
    null
  );
  assert.equal(
    resolveSafeResetUrl({ origin: '', pathname: '/index.html', protocol: 'file:' }),
    null
  );

  // ModalErrorBoundary error state derivation & toast callback
  const derived = ModalErrorBoundary.getDerivedStateFromError(new Error('ChunkLoadError'));
  assert.equal(derived.hasError, true);
  assert.equal(derived.errorMessage, 'ChunkLoadError');

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  for (const modal of ['LazySearchModal', 'LazyQuickStartTour', 'LazyQuizModal', 'LazyBookmarkDeckModal']) {
    const idx = appSrc.indexOf(`<${modal}`);
    assert.ok(idx > 0, `Expected ${modal} in App.tsx`);
    const preceding = appSrc.slice(Math.max(0, idx - 320), idx);
    assert.match(preceding, /<ModalErrorBoundary/, `${modal} must be wrapped in ModalErrorBoundary`);
  }
});

test('shareToastTopPx clears top banners, sidebar/TopBar responsive controls avoid clipping, and dispatch timer re-arms on resume (USE-10)', () => {
  const withToast = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: true,
    hasGhostCompare: true,
    hasGhostDeltas: true,
    hasSpotlight: true,
    hasSlidePresenter: false,
    hasDispatchToast: true,
    hasShareToast: true,
  });
  assert.ok(withToast.ghostCompareTopPx >= withToast.trackedUnitTopPx + 34 + 8);
  assert.ok(withToast.spotlightTopPx >= withToast.ghostCompareTopPx + 58 + 8);
  assert.ok(withToast.dispatchTopPx >= withToast.spotlightTopPx + 30 + 8);
  assert.ok(withToast.shareToastTopPx >= withToast.dispatchTopPx + 74 + 8);
  assert.ok(withToast.winterPillTopPx >= withToast.shareToastTopPx + 34 + 8);

  // Negative control: omitting hasShareToast leaves winterPillTopPx directly below dispatchTopPx
  const withoutToast = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: false,
    hasGhostCompare: true,
    hasGhostDeltas: false,
    hasSpotlight: false,
    hasSlidePresenter: false,
  });
  assert.equal(withoutToast.shareToastTopPx, withoutToast.winterPillTopPx);

  const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'), 'utf8');
  assert.match(sidebarSrc, /min-w-0 flex-1 items-center gap-0\.5 overflow-x-auto no-scrollbar/);
  assert.match(sidebarSrc, /aria-label="Hide Sidebar"[\s\S]{0,120}shrink-0/);

  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
  assert.match(topBarSrc, /aria-label="Scroll theater presets left"/);
  assert.match(topBarSrc, /aria-label="Scroll theater presets right"/);

  const tmSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'), 'utf8');
  assert.match(tmSrc, /computeTelemetryGridCols\(/);
  assert.match(tmSrc, /aria-label="Hide Strategic Telemetry HUD"/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /style=\{\{ top: `\$\{topHud\.shareToastTopPx\}px` \}\}/);
  assert.match(appSrc, /const hasGhostCompareBanner = showAxisPeak && !quizOpen && !isTourVisible;/);
  assert.match(appSrc, /const openRightInspector = useCallback/);

  const playbackSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useTimelinePlayback.ts'), 'utf8');
  assert.match(playbackSrc, /if \(hasActiveDispatch && !dispatchTimerRef\.current\)/);
});

test('computeBottomDockOffsets dynamically lifts TelemetryBar and map controls above wrapped tablet TimelineBars (REL-5)', () => {
  // Desktop single-row TimelineBar (104px tall) preserves compact 126px clearance
  const desktop = computeBottomDockOffsets({
    timelineHeight: 104,
    telemetryOpen: true,
    telemetryHeight: 150,
    presentationMode: false,
  });
  assert.equal(desktop.dockClearancePx, 126);
  assert.equal(desktop.mapControlBottomPx, 126 + 150 + 12);

  // Tablet 768x1024 wrapped TimelineBar (160px tall) lifts TelemetryBar to 180px (12px bottom + 160px height + 8px gap)
  const tablet = computeBottomDockOffsets({
    timelineHeight: 160,
    telemetryOpen: true,
    telemetryHeight: 148,
    presentationMode: false,
  });
  assert.equal(tablet.dockClearancePx, 180);
  assert.ok(tablet.dockClearancePx >= 160 + 12 + 8, 'TelemetryBar must clear wrapped TimelineBar cleanly');
  assert.equal(tablet.mapControlBottomPx, 180 + 148 + 12);

  const storyTablet = computeStoryCardInsets({
    leftPanelVisible: false,
    rightPanelVisible: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    timelineHeight: 160,
  });
  assert.equal(storyTablet.bottomPx, 180);

  // Verify TimelineBar measures height via ResizeObserver and wires to TelemetryBar via App.tsx
  const tlSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'), 'utf8');
  assert.match(tlSrc, /new ResizeObserver\(report\)/);
  assert.match(tlSrc, /ref=\{dockRef\}/);
  const tmSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'), 'utf8');
  assert.match(tmSrc, /bottom:\s*`\$\{bottomPx\}px`/);
});

test('paused Story Mode does not hijack jumps, handleSelectChapter prevents double flyTo, and Quiz exits Story Mode (FUNC-17)', () => {
  // Paused Story Mode must NOT hijack Search/Bookmark/Quiz cross-chapter jumps
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: true,
      isPlaying: false,
      trackedUnitId: null,
      prevChapterId: 'ch-04',
      nextChapterId: 'ch-10',
    }),
    false
  );
  // Negative control: actively playing Story Mode still advances chapter cameras
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: false,
      storyMode: true,
      isPlaying: true,
      trackedUnitId: null,
      prevChapterId: 'ch-04',
      nextChapterId: 'ch-05',
    }),
    true
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const chStart = appSrc.indexOf('const handleSelectChapter =');
  assert.ok(chStart > 0);
  assert.match(appSrc.slice(chStart, chStart + 360), /lastChapterIdRef\.current = ch\.id;/);

  const quizStart = appSrc.indexOf('const handleToggleQuiz =');
  assert.ok(quizStart > 0);
  assert.match(appSrc.slice(quizStart, quizStart + 360), /if \(storyMode\) exitStoryMode\(false\);/);
});

test('createRetryableLazy recreates lazy wrappers on reset and ModalErrorBoundary truncates & traps focus (REL-6)', () => {
  const loader = createRetryableLazy(() => Promise.resolve({ default: () => null }));
  const first = loader.getComponent();
  // Negative control: repeated getComponent() without reset returns identical reference (no remounts)
  assert.equal(loader.getComponent(), first);
  loader.reset();
  const retried = loader.getComponent();
  assert.notEqual(retried, first, 'reset() must mint a fresh React.lazy wrapper so dynamic import retries');

  // Long error messages truncate cleanly to <= 280 chars while short messages stay verbatim
  const giant = 'ChunkLoadError: ' + 'x'.repeat(900);
  const formatted = formatBoundaryErrorMessage(new Error(giant), 'fallback');
  assert.ok(formatted.length <= MAX_ERROR_MESSAGE_LEN);
  assert.ok(formatted.endsWith('…'));
  assert.equal(formatBoundaryErrorMessage(new Error('Network timeout'), 'fallback'), 'Network timeout');
  assert.equal(formatBoundaryErrorMessage(null, 'Fallback msg'), 'Fallback msg');

  const derived = ModalErrorBoundary.getDerivedStateFromError(new Error(giant));
  assert.ok(derived.errorMessage.length <= MAX_ERROR_MESSAGE_LEN);

  const ebSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');
  assert.match(ebSrc, /this\.props\.onRetry\?\.\(\)/);
  assert.match(ebSrc, /e\.key === 'Escape'/);
  assert.match(ebSrc, /resolveFocusTrapWrapTarget\(/);
  assert.match(ebSrc, /this\.retryBtnRef\.current\?\.focus\(\)/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /onRetry=\{handleRetrySearchModal\}/);
  assert.match(appSrc, /onRetry=\{handleRetryBookmarkModal\}/);
  assert.match(appSrc, /onRetry=\{handleRetryQuizModal\}/);
  assert.match(appSrc, /onRetry=\{handleRetryTourModal\}/);
});

test('clamps StoryCaptionCard & Slide Presenter insets on compact viewports and bounds top-center banners (USE-19)', () => {
  // Compact viewport (<1024px) clamps horizontal insets to 16px even when sidebars are open
  const compactStory = computeStoryCardInsets({
    leftPanelVisible: true,
    rightPanelVisible: true,
    telemetryOpen: false,
    telemetryHeight: 0,
    timelineHeight: 140,
    isCompactViewport: true,
  });
  assert.equal(compactStory.leftPx, 16);
  assert.equal(compactStory.rightPx, 16);
  assert.equal(compactStory.bottomPx, 160);

  assert.deepEqual(
    computeSlidePresenterInsets({
      leftPanelVisible: true,
      rightPanelVisible: true,
      isCompactViewport: true,
    }),
    { leftPx: 16, rightPx: 16 }
  );

  // Negative controls: desktop viewports (false or omitted) retain exact 328px/366px clearances
  const desktopStory = computeStoryCardInsets({
    leftPanelVisible: true,
    rightPanelVisible: true,
    telemetryOpen: false,
    telemetryHeight: 0,
  });
  assert.equal(desktopStory.leftPx, 328);
  assert.equal(desktopStory.rightPx, 366);
  assert.deepEqual(
    computeSlidePresenterInsets({
      leftPanelVisible: true,
      rightPanelVisible: true,
      isCompactViewport: false,
    }),
    { leftPx: 328, rightPx: 366 }
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /computeSlidePresenterInsets\(/);
  const clampCount = (appSrc.match(/max-w-\[calc\(100vw-24px\)\]/g) || []).length;
  assert.ok(clampCount >= 5, `Expected >=5 top-center HUD banners clamped with max-w-[calc(100vw-24px)], found ${clampCount}`);
});

test('reconciles overlapping sidebars on resize, forwards dynamic bottomClearancePx, and polishes QuickStartTour (USE-21)', () => {
  // Below 1024px when both sidebars are open, left closes while inspector retains priority
  assert.deepEqual(reconcileSidebarsForWidth(true, true, 768), { leftOpen: false, rightOpen: true });
  assert.deepEqual(reconcileSidebarsForWidth(true, true, 390), { leftOpen: false, rightOpen: true });
  // Only one open below 1024px stays open untouched
  assert.deepEqual(reconcileSidebarsForWidth(true, false, 768), { leftOpen: true, rightOpen: false });
  assert.deepEqual(reconcileSidebarsForWidth(false, true, 768), { leftOpen: false, rightOpen: true });
  // Negative control: desktop widths >= 1024px keep both sidebars open simultaneously
  assert.deepEqual(reconcileSidebarsForWidth(true, true, 1024), { leftOpen: true, rightOpen: true });
  assert.deepEqual(reconcileSidebarsForWidth(true, true, 1440), { leftOpen: true, rightOpen: true });

  const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'), 'utf8');
  const inspectorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'), 'utf8');
  assert.match(sidebarSrc, /style=\{\{\s*bottom:\s*`\$\{bottomClearancePx\}px`\s*\}\}/);
  assert.match(inspectorSrc, /style=\{\{\s*bottom:\s*`\$\{bottomClearancePx\}px`\s*\}\}/);
  assert.doesNotMatch(sidebarSrc, /bottom-32/);
  assert.doesNotMatch(inspectorSrc, /bottom-32/);

  const tourSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickStartTour.tsx'), 'utf8');
  assert.match(tourSrc, /min-w-\[24px\] min-h-\[24px\]/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /reconcileSidebarsForWidth\(/);
  assert.match(appSrc, /bottomClearancePx=\{bottomDock\.dockClearancePx\}/);
  assert.ok((appSrc.match(/bottomClearancePx=\{bottomDock\.sidebarBottomPx\}/g) || []).length >= 2);
  assert.match(appSrc, /flyTo\(\[-0\.75, 49\.6\], 6\.4, 'custom'\)/);
  assert.match(appSrc, /onTryCompareStats=\{\(\) => \{\s*handleDismissTour\(\);\s*setIsPlaying\(false\);/);
  assert.match(appSrc, /const hasTrackedUnitBanner = Boolean\(trackedUnitId\) && !isTourVisible && !quizOpen;/);
});

test('lifts compact-viewport sidebars above full-width TelemetryBar while keeping desktop side-by-side clearance (REL-9)', () => {
  // Tablet 768x1024 with wrapped TimelineBar (154px) and full-width TelemetryBar (213px) open
  const tabletWithStats = computeBottomDockOffsets({
    timelineHeight: 154,
    telemetryOpen: true,
    telemetryHeight: 213,
    presentationMode: false,
    isCompactViewport: true,
  });
  assert.equal(tabletWithStats.dockClearancePx, 174);
  assert.equal(tabletWithStats.sidebarBottomPx, 174 + 213 + 12);
  assert.ok(
    tabletWithStats.sidebarBottomPx >= tabletWithStats.dockClearancePx + 213 + 8,
    'Compact-viewport sidebar must clear full-width TelemetryBar cleanly'
  );

  // Compact viewport with TelemetryBar closed stays flush above TimelineBar
  const tabletNoStats = computeBottomDockOffsets({
    timelineHeight: 154,
    telemetryOpen: false,
    telemetryHeight: 213,
    presentationMode: false,
    isCompactViewport: true,
  });
  assert.equal(tabletNoStats.sidebarBottomPx, tabletNoStats.dockClearancePx);

  // Negative control: Desktop (>=1024px) keeps sidebars beside TelemetryBar at dockClearancePx
  const desktopWithStats = computeBottomDockOffsets({
    timelineHeight: 110,
    telemetryOpen: true,
    telemetryHeight: 160,
    presentationMode: false,
    isCompactViewport: false,
  });
  assert.equal(desktopWithStats.sidebarBottomPx, desktopWithStats.dockClearancePx);
});

test('restores prior presentationMode on Story Mode exit and clears Ruler/Annotate tools on entry (Loop 183)', () => {
  // Presenter entering Story Mode from Presentation Mode returns to Presentation Mode on exit
  assert.deepEqual(resolveStoryModeExitState(false, true, true, true), {
    nextAutoFollow: false,
    nextPresentationMode: true,
  });
  // Standard viewer returns to presentationMode=false on exit
  assert.deepEqual(resolveStoryModeExitState(true, false, true, true), {
    nextAutoFollow: true,
    nextPresentationMode: false,
  });
  // Negative control: restorePresentation=false preserves caller's explicit currentPresentation
  assert.deepEqual(resolveStoryModeExitState(false, true, false, false), {
    nextAutoFollow: false,
    nextPresentationMode: false,
  });

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /prevPresentationBeforeStoryRef\.current = presentationMode;/);
  assert.match(appSrc, /resolveStoryModeExitState\(/);
  const storyStart = appSrc.indexOf('const handleToggleStoryMode =');
  assert.ok(storyStart > 0);
  const storyBody = appSrc.slice(storyStart, storyStart + 900);
  assert.match(storyBody, /setRulerActive\(false\)/);
  assert.match(storyBody, /setAnnotateActive\(false\)/);
});

test('filters ModalErrorBoundary focusables via isElementFocusableInTree and restores prior focus on dismiss/unmount (Loop 196)', () => {
  const ebSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'),
    'utf8'
  );
  assert.match(ebSrc, /isElementFocusableInTree\(el, container\)/);
  assert.match(ebSrc, /this\.previouslyFocused =/);
  assert.match(ebSrc, /prev && prev\.isConnected && typeof prev\.focus === 'function'/);
  assert.match(ebSrc, /window\.cancelAnimationFrame\(this\.focusRafId\)/);
  assert.match(ebSrc, /componentWillUnmount\(\):\s*void\s*\{\s*this\.restorePreviousFocus\(\);/);
});

test('bounds QuickStartTour scroll height, focuses card on open/replay, and preserves step across temporary overlays (Loop 198)', () => {
  const tourSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuickStartTour.tsx'),
    'utf8'
  );
  assert.match(tourSrc, /max-h-\[calc\(100dvh-140px\)\]/);
  assert.match(tourSrc, /overflow-y-auto/);
  assert.match(tourSrc, /dialogRef\.current\?\.focus\(\)/);
  assert.match(tourSrc, /aria-labelledby="quick-start-tour-title"/);
  assert.match(tourSrc, /if \(!isOpen\) return null;/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /\{tourOpen && \([\s\S]*?<LazyQuickStartTour[\s\S]*?isOpen=\{isTourVisible\}/);
});

test('uses 100dvh viewport sizing with 100vh fallback, TimelineBar safe-area-inset-bottom, and scrollable ErrorBoundary (Loop 201)', () => {
  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(htmlSrc, /viewport-fit=cover/);

  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.match(cssSrc, /@supports \(height: 100dvh\)/);
  assert.match(cssSrc, /\.h-viewport\s*\{[\s\S]*?height:\s*100vh;[\s\S]*?height:\s*100dvh;/);
  assert.match(cssSrc, /\.min-h-viewport\s*\{[\s\S]*?min-height:\s*100vh;[\s\S]*?min-height:\s*100dvh;/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /className="relative w-screen h-viewport overflow-hidden/);
  assert.doesNotMatch(appSrc, /className="relative w-screen h-screen overflow-hidden/);

  const timelineSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(timelineSrc, /bottom-\[calc\(0\.75rem\+env\(safe-area-inset-bottom,0px\)\)\]/);
  assert.match(timelineSrc, /extraSafeBottom/);

  const ebSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'),
    'utf8'
  );
  assert.match(ebSrc, /min-h-viewport[\s\S]*?overflow-y-auto/);
  assert.doesNotMatch(ebSrc, /className="w-screen h-screen bg-\[#0a1017\]/);
});

test('computes collision-free responsive map chrome across 390px-1440px, tracks winterPillTopPx, and wires bottomClearancePx to tooltip clamping (Loop 202)', () => {
  // Mobile (390px): compact margins, Scale Bar hidden, overlay sidebars do not shove controls
  const mobile = computeMapChromeLayout({
    viewportWidth: 390,
    leftPanelVisible: true,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 148,
    winterPillTopPx: 112,
  });
  assert.equal(mobile.isDesktopHud, false);
  assert.equal(mobile.toolHudRightPx, 16);
  assert.equal(mobile.zoomRightPx, 16);
  assert.equal(mobile.perfHudLeftPx, 12);
  assert.equal(mobile.perfHudTopPx, 112);
  assert.equal(mobile.showScaleBar, false);
  assert.equal(mobile.tooltipBottomPx, 148);

  // Tablet (768px) with right Inspector open: right chrome shifts cleanly left of Inspector (364px) so map tools stay unobstructed
  const tablet = computeMapChromeLayout({
    viewportWidth: 768,
    leftPanelVisible: false,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 164,
    winterPillTopPx: 140,
  });
  assert.equal(tablet.isDesktopHud, false);
  assert.equal(tablet.minimapLeftPx, 12);
  assert.equal(tablet.zoomRightPx, 364);
  assert.equal(tablet.toolHudRightPx, 366);
  assert.equal(tablet.showScaleBar, false, '768px with Inspector + Minimap hides Scale Bar cleanly rather than colliding');
  assert.equal(tablet.tooltipBottomPx, 164);

  // Compact laptop (1024px & 1100px) with BOTH sidebars open: hides Scale Bar to prevent overlapping TacticalMinimap
  const laptop1024 = computeMapChromeLayout({
    viewportWidth: 1024,
    leftPanelVisible: true,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: true,
    telemetryHeight: 150,
    bottomClearancePx: 140,
    winterPillTopPx: 186,
  });
  assert.equal(laptop1024.isDesktopHud, true);
  assert.equal(laptop1024.minimapLeftPx, 326);
  assert.equal(laptop1024.scaleBarRightPx, 412);
  assert.equal(laptop1024.showScaleBar, false, '1024px with both sidebars must suppress Scale Bar rather than overlap Minimap');
  assert.equal(laptop1024.perfHudTopPx, 186);
  assert.equal(laptop1024.tooltipBottomPx, 140 + 150 + 12);

  const laptop1100 = computeMapChromeLayout({
    viewportWidth: 1100,
    leftPanelVisible: true,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 128,
  });
  assert.equal(laptop1100.showScaleBar, false);

  // Desktop (1440px) with both sidebars open: full chrome visible without collision
  const desktop = computeMapChromeLayout({
    viewportWidth: 1440,
    leftPanelVisible: true,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 128,
  });
  assert.equal(desktop.showScaleBar, true);
  assert.equal(desktop.minimapLeftPx, 326);
  assert.equal(desktop.toolHudRightPx, 366);
  assert.equal(desktop.zoomRightPx, 364);
  assert.equal(desktop.scaleBarRightPx, 412);

  const mapSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
    'utf8'
  );
  assert.match(mapSrc, /computeMapChromeLayout\(/);
  assert.match(mapSrc, /top:\s*`\$\{chromeLayout\.perfHudTopPx\}px`/);
  assert.match(mapSrc, /bottom:\s*tooltipChrome\.tooltipBottomPx/);
  assert.match(mapSrc, /leftPx=\{chromeLayout\.minimapLeftPx\}/);
});

test('raises shareToast above QuizModal, reserves wrapped Ghost Compare height on narrow viewports, and suppresses banners behind Quiz/Tour (Loop 203)', () => {
  const narrow = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: false,
    hasGhostCompare: true,
    hasGhostDeltas: false,
    hasSpotlight: true,
    hasSlidePresenter: false,
    isNarrowViewport: true,
  });
  assert.equal(narrow.ghostCompareTopPx, 64);
  assert.equal(narrow.spotlightTopPx, 64 + 64 + 8, 'Wrapped narrow-viewport Ghost Compare must reserve 64px + 8px gap');

  // Negative control: desktop without deltas preserves 34px + 8px gap
  const desktop = computeTopHudOffsets({
    hasPresentationBanner: false,
    hasTrackedUnit: false,
    hasGhostCompare: true,
    hasGhostDeltas: false,
    hasSpotlight: true,
    hasSlidePresenter: false,
    isNarrowViewport: false,
  });
  assert.equal(desktop.spotlightTopPx, 64 + 34 + 8);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /z-\[45\][\s\S]{0,240}shareToast\.tone === 'error'/);
  assert.match(appSrc, /const hasPresentationBanner = presentationMode && !storyMode && !quizOpen && !isTourVisible;/);
  assert.match(appSrc, /const hasSlidePresenterBar =[\s\S]*?!quizOpen && !isTourVisible/);
  assert.match(appSrc, /const hasGhostCompareBanner = showAxisPeak && !quizOpen && !isTourVisible;/);
  assert.match(appSrc, /const hasSpotlightBanner = factionSpotlight !== 'all' && !quizOpen && !isTourVisible;/);
  assert.match(appSrc, /\{hasTrackedUnitBanner && trackedUnit && \(/);
});

test('computes container-width-aware TelemetryBar grid columns to prevent card header overflow at 1024px-1199px (Loop 204)', () => {
  // 1024px with both sidebars open -> 332px panel width -> 1 column (never 2 or 3 crushed columns)
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1024,
      leftSidebarOpen: true,
      rightSidebarOpen: true,
      showCasualties: true,
    }),
    1
  );
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1024,
      leftSidebarOpen: true,
      rightSidebarOpen: true,
      showCasualties: false,
    }),
    1
  );
  // 1180px with both sidebars open -> 488px panel width -> 2 columns
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1180,
      leftSidebarOpen: true,
      rightSidebarOpen: true,
      showCasualties: true,
    }),
    2
  );
  // Negative control: 1024px with both sidebars closed -> 1000px panel width -> 4 (or 3) columns
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1024,
      leftSidebarOpen: false,
      rightSidebarOpen: false,
      showCasualties: true,
    }),
    4
  );
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1024,
      leftSidebarOpen: false,
      rightSidebarOpen: false,
      showCasualties: false,
    }),
    3
  );
  // Wide desktop (1600px) with both sidebars open -> 908px panel width -> 4 columns
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 1600,
      leftSidebarOpen: true,
      rightSidebarOpen: true,
      showCasualties: true,
    }),
    4
  );
  // Narrow mobile (390px) -> 1 column
  assert.equal(
    computeTelemetryGridCols({
      viewportWidth: 390,
      leftSidebarOpen: false,
      rightSidebarOpen: false,
      showCasualties: true,
    }),
    1
  );

  const tmSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
    'utf8'
  );
  assert.match(tmSrc, /min-w-0 rounded-lg/);
  assert.match(tmSrc, /shrink-0 whitespace-nowrap/);
  assert.match(tmSrc, /PACIFIC CARRIERS/);
});

test('hides sidebars, TimelineBar footer landmark, TelemetryBar, minimap, and floating chrome under @media print while keeping canvas visible (Loop 205)', () => {
  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const printIdx = cssSrc.indexOf('@media print');
  assert.ok(printIdx > 0, 'index.css must define @media print');
  const printBlock = cssSrc.slice(printIdx);
  assert.match(printBlock, /\baside,/);
  assert.match(printBlock, /\bfooter,/);
  assert.match(printBlock, /\.no-print,/);
  assert.match(printBlock, /print-color-adjust:\s*exact/);
  assert.doesNotMatch(printBlock, /\bcanvas\b/);
  assert.doesNotMatch(printBlock, /role="img"/);

  const timelineSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(timelineSrc, /<footer\s+ref=\{dockRef\}\s+aria-label="War timeline controls"/);
  assert.match(timelineSrc, /no-print war-panel/);

  const tmSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
    'utf8'
  );
  assert.match(tmSrc, /className="no-print war-panel/);

  const miniSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'),
    'utf8'
  );
  assert.match(miniSrc, /className="no-print hidden md:block/);

  const mapSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
    'utf8'
  );
  assert.ok((mapSrc.match(/\bno-print\b/g) || []).length >= 6);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok((appSrc.match(/\bno-print\b/g) || []).length >= 6);
});

test('enforces >=10px typography floor across TelemetryBar, InspectorPanel, ClassroomSidebar, and TopBar (Loop 207)', () => {
  const files = [
    'src/components/TelemetryBar.tsx',
    'src/components/InspectorPanel.tsx',
    'src/components/ClassroomSidebar.tsx',
    'src/components/TopBar.tsx',
  ];
  const subTenRe = /\btext-\[([0-9]+(?:\.[0-9]+)?)px\]/g;
  for (const rel of files) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    let match: RegExpExecArray | null;
    while ((match = subTenRe.exec(src)) !== null) {
      const px = Number(match[1]);
      assert.ok(
        px >= 10,
        `${rel} contains sub-10px typography class ${match[0]} (must be >= 10px)`
      );
    }
  }
});

test('orders TopBar theater presets so Pacific & China/Japan stay directly visible at 1024-1280px while preserving hotkeys (Loop 245)', () => {
  const ordered = getOrderedTopBarPresets(CAMERA_VIEWS);
  assert.equal(ordered.length, CAMERA_VIEWS.length);
  assert.equal(new Set(ordered.map((x) => x.cam.id)).size, CAMERA_VIEWS.length);

  // First 6 visible presets surface Global, Europe, Pacific, Eastern Front, West & UK, China / Japan
  const top6Ids = ordered.slice(0, 6).map((x) => x.cam.id);
  assert.deepEqual(top6Ids, [
    'global-world',
    'europe-full',
    'pacific-theater',
    'eastern-front',
    'west-uk',
    'china-manchuria',
  ]);

  // Original keyboard shortcuts (1–9, 0 matching CAMERA_VIEWS index) are preserved verbatim
  assert.equal(ordered.find((x) => x.cam.id === 'global-world')?.hotkey, '1');
  assert.equal(ordered.find((x) => x.cam.id === 'pacific-theater')?.hotkey, '9');
  assert.equal(ordered.find((x) => x.cam.id === 'china-manchuria')?.hotkey, '7');
  assert.equal(ordered.find((x) => x.cam.id === 'postwar-world')?.hotkey, '0');

  // Negative control: unknown extra views are preserved at tail rather than dropped
  const withCustom = getOrderedTopBarPresets([
    ...CAMERA_VIEWS,
    { id: 'custom-arctic', name: 'Arctic', shortName: 'Arctic', center: [10, 70], zoom: 3 },
  ]);
  assert.equal(withCustom.length, CAMERA_VIEWS.length + 1);
  assert.equal(withCustom[withCustom.length - 1].cam.id, 'custom-arctic');

  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
  assert.match(topBarSrc, /getOrderedTopBarPresets\(CAMERA_VIEWS\)/);
  assert.match(topBarSrc, /text-\[10px\] xl:text-\[10\.5px\]/);
});

test('prevents Portrait Tablet Inspector chrome occlusion and snaps bottom offsets immediately on resize (Loop 251)', () => {
  // 768px with Inspector closed shows Scale Bar and keeps zoom controls at right edge
  const tabletClosed = computeMapChromeLayout({
    viewportWidth: 768,
    leftPanelVisible: false,
    rightPanelVisible: false,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 128,
  });
  assert.equal(tabletClosed.zoomRightPx, 16);
  assert.equal(tabletClosed.showScaleBar, true);

  // 768px with left sidebar open shifts Minimap clear of left drawer (326px)
  const tabletLeft = computeMapChromeLayout({
    viewportWidth: 768,
    leftPanelVisible: true,
    rightPanelVisible: false,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 128,
  });
  assert.equal(tabletLeft.minimapLeftPx, 326);
  assert.equal(tabletLeft.zoomRightPx, 16);

  // Negative control: 390px phone keeps compact 16px/12px margins even with drawer open
  const phone = computeMapChromeLayout({
    viewportWidth: 390,
    leftPanelVisible: false,
    rightPanelVisible: true,
    presentationMode: false,
    telemetryOpen: false,
    telemetryHeight: 0,
    bottomClearancePx: 180,
  });
  assert.equal(phone.zoomRightPx, 16);
  assert.equal(phone.minimapLeftPx, 12);

  // Vertical bottom offsets snap instantaneously (transition-[left,right]) so Minimap/Zoom never lag over TimelineBar
  const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
  const miniSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
  assert.match(mapSrc, /transition-\[left,right\] duration-200/);
  assert.match(miniSrc, /transition-\[left,right\] duration-200/);
});

test('feathers TopBar preset overflow with 28px fade, scroll-snap alignment, responsive tablet width, and proportional stepping (Loop 258)', () => {
  assert.equal(computePresetScrollDelta(240, 1), 168);
  assert.equal(computePresetScrollDelta(240, -1), -168);
  assert.equal(computePresetScrollDelta(340, 1), 238);
  // Clamping & negative controls for extreme/invalid container widths
  assert.equal(computePresetScrollDelta(80, 1), 120);
  assert.equal(computePresetScrollDelta(600, -1), -260);
  assert.equal(computePresetScrollDelta(Number.NaN, 1), 168);
  assert.equal(computePresetScrollDelta(-100, -1), -168);

  const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
  assert.match(topBarSrc, /transparent 0%, black 28px/);
  assert.match(topBarSrc, /black calc\(100% - 28px\), transparent 100%/);
  assert.match(topBarSrc, /snap-x snap-proximity/);
  assert.match(topBarSrc, /snap-start whitespace-nowrap/);
  assert.match(topBarSrc, /Global WWII · 1931–1946/);
  assert.match(topBarSrc, /tracking-wider uppercase hidden lg:block/);
  assert.match(topBarSrc, /computePresetScrollDelta\(el\.clientWidth, direction\)/);
});

test('locks in Wave 10 multi-viewport HUD zero-occlusion layout matrix across 1440, 1280, 1024, 768, and 390px (Loop 259)', () => {
  const cases = [
    { name: 'Desktop 1440x900 (both sidebars)', w: 1440, h: 900, tlH: 110, left: true, right: true, expectScaleBar: true },
    { name: 'Laptop 1280x720 (both sidebars)', w: 1280, h: 720, tlH: 110, left: true, right: true, expectScaleBar: true },
    { name: 'Compact Laptop 1024x768 (left open)', w: 1024, h: 768, tlH: 110, left: true, right: false, expectScaleBar: true },
    { name: 'Portrait Tablet 768x1024 (Inspector open)', w: 768, h: 1024, tlH: 150, left: false, right: true, expectScaleBar: false },
    { name: 'Portrait Tablet 768x1024 (Sidebar open)', w: 768, h: 1024, tlH: 150, left: true, right: false, expectScaleBar: true },
    { name: 'Phone 390x844 (Inspector open)', w: 390, h: 844, tlH: 165, left: false, right: true, expectScaleBar: false },
  ] as const;

  for (const c of cases) {
    const dock = computeBottomDockOffsets({
      timelineHeight: c.tlH,
      telemetryOpen: false,
      telemetryHeight: 0,
      presentationMode: false,
      isCompactViewport: c.w < 1024,
    });
    const chrome = computeMapChromeLayout({
      viewportWidth: c.w,
      leftPanelVisible: c.left,
      rightPanelVisible: c.right,
      presentationMode: false,
      telemetryOpen: false,
      telemetryHeight: 0,
      bottomClearancePx: dock.dockClearancePx,
    });

    // Bottom chrome must strictly clear TimelineBar (12px bottom offset + tlH + >=8px breathing gap)
    assert.ok(
      chrome.controlsBottomPx >= c.tlH + 20,
      `${c.name}: controlsBottomPx (${chrome.controlsBottomPx}) must clear TimelineBar (${c.tlH + 20})`
    );
    // On >=640px with Inspector open (344px drawer + 12px right inset = 356px), zoom/pin stack stays strictly left of Inspector
    if (c.w >= 640 && c.right) {
      assert.ok(
        chrome.zoomRightPx >= 364 && chrome.toolHudRightPx >= 364,
        `${c.name}: right controls must shift clear of 356px Inspector drawer`
      );
    }
    assert.equal(chrome.showScaleBar, c.expectScaleBar, `${c.name}: unexpected Scale Bar visibility`);
  }
});

test('exits Story Mode without restoring Presentation Mode on Replay Quick-Start Tour and Glossary search jump (Loop 269)', () => {
  // Forced Story Mode exit with restorePresentation=false keeps presentationMode=false even if entered from Presentation Mode
  assert.deepEqual(resolveStoryModeExitState(false, true, false, false), {
    nextAutoFollow: false,
    nextPresentationMode: false,
  });
  // Negative control: normal Story Mode exit (Esc / T) with restorePresentation=true still restores Presentation Mode
  assert.deepEqual(resolveStoryModeExitState(false, true, true, true), {
    nextAutoFollow: false,
    nextPresentationMode: true,
  });

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  // Replay Quick-Start Tour calls exitStoryMode(false) + unconditional setPresentationMode(false)
  const tourBtnIdx = appSrc.indexOf('Replay Quick-Start Tour');
  assert.ok(tourBtnIdx > 0);
  const tourHandlerBlock = appSrc.slice(Math.max(0, tourBtnIdx - 420), tourBtnIdx);
  assert.match(tourHandlerBlock, /if \(storyMode\) exitStoryMode\(false\);\s*setPresentationMode\(false\);/);
  assert.doesNotMatch(tourHandlerBlock, /exitStoryMode\(true\)/);

  // Glossary jump exits Story Mode before dropping Presentation Mode and lists storyMode/exitStoryMode in deps
  const searchHandlerIdx = appSrc.indexOf('const handleSelectSearchEntry =');
  assert.ok(searchHandlerIdx > 0);
  const searchHandlerBlock = appSrc.slice(searchHandlerIdx, searchHandlerIdx + 1600);
  assert.match(
    searchHandlerBlock,
    /if \(storyMode\) \{\s*exitStoryMode\(false\);\s*\}\s*if \(presentationMode\) \{\s*setPresentationMode\(false\);/
  );
  assert.match(searchHandlerBlock, /\[exitStoryMode,[\s\S]*?storyMode\]/);
});

test('prevents Auto-Follow/Story Mode hijack on cross-chapter battle replay and auto-enables tracked unit layers (Loop 270)', () => {
  // 1. Cross-chapter battle replay: syncing lastChapterIdRef to the replay's resolved chapter prevents hijack
  const dday = BATTLE_EVENTS.find((b) => b.id === 'ev-dday');
  assert.ok(dday, 'Expected D-Day battle fixture');
  const replayPlan = computeBattleReplayPlan(dday);
  const replayChapter = resolveChapterForDay(replayPlan.startDay, CLASSROOM_CHAPTERS);
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: true,
      isPlaying: true,
      trackedUnitId: null,
      prevChapterId: replayChapter.id,
      nextChapterId: replayChapter.id,
    }),
    false,
    'Synced lastChapterIdRef must suppress Auto-Follow/Story Mode hijack on replay start'
  );
  // Negative control: natural progression into the next chapter still triggers Auto-Follow/Story Mode
  const nextChapter = CLASSROOM_CHAPTERS[CLASSROOM_CHAPTERS.findIndex((c) => c.id === replayChapter.id) + 1];
  assert.ok(nextChapter);
  assert.equal(
    shouldAutoFollowChapter({
      autoFollow: true,
      storyMode: true,
      isPlaying: true,
      trackedUnitId: null,
      prevChapterId: replayChapter.id,
      nextChapterId: nextChapter.id,
    }),
    true,
    'Natural chapter transition during playback must still trigger Auto-Follow'
  );

  // 2. Track Camera layer auto-enablement for naval, air, and land units
  const allOff: LayerVisibility = {
    political: false,
    occupationShading: false,
    frontlines: false,
    units: false,
    arrows: false,
    fortifications: false,
    airWar: false,
    navalWar: false,
    battles: false,
    ukBuildup: false,
    geography: false,
    seasons: false,
    labels: false,
  };
  const navalUnit = MILITARY_UNITS.find((u) => u.branch === 'carrier' || u.branch === 'naval_fleet' || u.branch === 'battleship');
  const airUnit = MILITARY_UNITS.find((u) => u.branch === 'bomber' || u.branch === 'fighter');
  const landUnit = MILITARY_UNITS.find((u) => u.branch === 'infantry' || u.branch === 'panzer');
  assert.ok(navalUnit && airUnit && landUnit, 'Expected naval, air, and land units in MILITARY_UNITS');

  const afterNaval = ensureLayerForEntity(allOff, { kind: 'unit', data: navalUnit });
  assert.equal(afterNaval.units, true);
  assert.equal(afterNaval.navalWar, true);
  assert.equal(afterNaval.airWar, false);

  const afterAir = ensureLayerForEntity(allOff, { kind: 'unit', data: airUnit });
  assert.equal(afterAir.units, true);
  assert.equal(afterAir.airWar, true);
  assert.equal(afterAir.navalWar, false);

  const afterLand = ensureLayerForEntity(allOff, { kind: 'unit', data: landUnit });
  assert.equal(afterLand.units, true);
  assert.equal(afterLand.navalWar, false);

  // Negative control: null entity (untracking) preserves user layer toggles
  assert.equal(ensureLayerForEntity(allOff, null), allOff);

  // 3. App.tsx handler wiring verification
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  const setDayIdx = appSrc.indexOf('const setDayBoth =');
  assert.ok(setDayIdx > 0);
  const setDayBlock = appSrc.slice(setDayIdx, setDayIdx + 500);
  assert.match(setDayBlock, /\(d: number, immediate = false\)/);
  assert.match(setDayBlock, /if \(immediate\)\s*\{\s*setCurrentDay\(clamped\);\s*\}/);

  const replayIdx = appSrc.indexOf('const handleReplayBattle =');
  assert.ok(replayIdx > 0);
  const replayEnd = appSrc.indexOf('const handleInspectUnitFromOOB =', replayIdx);
  assert.ok(replayEnd > replayIdx);
  const replayBlock = appSrc.slice(replayIdx, replayEnd);
  assert.match(replayBlock, /lastChapterIdRef\.current = resolveChapterForDay\(clampedStartDay, CLASSROOM_CHAPTERS\)\.id;/);
  assert.match(replayBlock, /setDayBoth\(clampedStartDay, true\);/);

  const trackIdx = appSrc.indexOf('const handleToggleTrackUnit =');
  assert.ok(trackIdx > 0);
  const trackEnd = appSrc.indexOf('const handlePlayUnitOdyssey =', trackIdx);
  assert.ok(trackEnd > trackIdx);
  const trackBlock = appSrc.slice(trackIdx, trackEnd);
  assert.match(
    trackBlock,
    /if \(plan\.nextTrackedId && u\)\s*\{\s*setLayers\(\(prev\) => ensureLayerForEntity\(prev, \{ kind: 'unit', data: u \}\)\);\s*\}/
  );
});

test('commits chapter day synchronously in handleSelectChapter and handleToggleStoryMode to prevent Auto-Follow transition tearing (Loop 273)', () => {
  // Every classroom chapter's jumpDate must resolve back to the exact same chapter id
  for (const ch of CLASSROOM_CHAPTERS) {
    const resolved = resolveChapterForDay(parseDateToDay(ch.jumpDate), CLASSROOM_CHAPTERS);
    assert.equal(
      resolved.id,
      ch.id,
      `Chapter ${ch.id} jumpDate ${ch.jumpDate} must resolve to ${ch.id}, got ${resolved.id}`
    );
    assert.equal(
      shouldAutoFollowChapter({
        autoFollow: true,
        storyMode: true,
        isPlaying: true,
        trackedUnitId: null,
        prevChapterId: ch.id,
        nextChapterId: resolved.id,
      }),
      false
    );
  }

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  const chIdx = appSrc.indexOf('const handleSelectChapter =');
  const chEnd = appSrc.indexOf('const handleSelectCamera =', chIdx);
  assert.ok(chIdx > 0 && chEnd > chIdx);
  const chBlock = appSrc.slice(chIdx, chEnd);
  assert.match(chBlock, /lastChapterIdRef\.current = ch\.id;/);
  assert.match(chBlock, /setDayBoth\(parseDateToDay\(ch\.jumpDate\), true\);/);

  const storyIdx = appSrc.indexOf('const handleToggleStoryMode =');
  const storyEnd = appSrc.indexOf('const handleTogglePlay =', storyIdx);
  assert.ok(storyIdx > 0 && storyEnd > storyIdx);
  const storyBlock = appSrc.slice(storyIdx, storyEnd);
  assert.match(storyBlock, /setDayBoth\(restartDay, true\);/);
  assert.match(storyBlock, /lastChapterIdRef\.current = targetChapter\.id;/);

  // Negative control: high-frequency scrubber callback keeps default transition mode (no immediate=true)
  const scrubIdx = appSrc.indexOf('const handleScrubDay =');
  assert.ok(scrubIdx > 0);
  const scrubBlock = appSrc.slice(scrubIdx, scrubIdx + 220);
  assert.match(scrubBlock, /setDayBoth\(d\);/);
  assert.doesNotMatch(scrubBlock, /setDayBoth\(d,\s*true\)/);
});

test('applies 122px minimum telemetry height floor in computeStoryCardInsets and computeBottomDockOffsets (Loop 285)', () => {
  assert.equal(MIN_TELEMETRY_HEIGHT_PX, 122);

  // Frame 1 before ResizeObserver fires (telemetryHeight = 0 / NaN / negative) still clears TelemetryBar
  for (const h of [0, Number.NaN, -50, 80]) {
    const story = computeStoryCardInsets({
      leftPanelVisible: false,
      rightPanelVisible: false,
      telemetryOpen: true,
      telemetryHeight: h,
    });
    const dock = computeBottomDockOffsets({
      timelineHeight: 106,
      telemetryOpen: true,
      telemetryHeight: h,
      presentationMode: false,
    });
    assert.equal(story.bottomPx, 128 + 122 + 8, `Expected 258px floor clearance for height=${h}`);
    assert.equal(dock.storyCardBottomPx, story.bottomPx, 'computeBottomDockOffsets and computeStoryCardInsets must agree');
  }

  // Measured height >= 122px uses exact measured value
  assert.equal(
    computeStoryCardInsets({
      leftPanelVisible: true,
      rightPanelVisible: true,
      telemetryOpen: true,
      telemetryHeight: 150,
    }).bottomPx,
    128 + 150 + 8
  );

  // Negative control: telemetryOpen = false adds 0 regardless of telemetryHeight
  assert.equal(
    computeStoryCardInsets({
      leftPanelVisible: false,
      rightPanelVisible: false,
      telemetryOpen: false,
      telemetryHeight: 150,
    }).bottomPx,
    128
  );
});

test('restores originating trigger focus in ModalErrorBoundary.handleRetry before remounting retried modal (Loop 302)', () => {
  const events: string[] = [];
  const origWin = (globalThis as Record<string, unknown>).window;
  try {
    (globalThis as Record<string, unknown>).window = {
      cancelAnimationFrame: (id: number) => events.push(`cancelRaf:${id}`),
    };
    const boundary = new ModalErrorBoundary({
      modalName: 'Search',
      onClose: () => {},
      onRetry: () => events.push('onRetry'),
      children: null,
    });
    const internal = boundary as unknown as {
      previouslyFocused: { isConnected: boolean; focus: () => void } | null;
      focusRafId: number;
      setState: (s: { hasError: boolean; errorMessage: string }) => void;
    };
    internal.previouslyFocused = {
      isConnected: true,
      focus: () => events.push('focusTrigger'),
    };
    internal.focusRafId = 42;
    internal.setState = (s) => events.push(`setState:${s.hasError}`);

    boundary.handleRetry();
    assert.deepEqual(
      events,
      ['cancelRaf:42', 'focusTrigger', 'onRetry', 'setState:false'],
      'handleRetry must cancel pending rAF and restore trigger focus before onRetry and setState'
    );
    assert.equal(internal.previouslyFocused, null);
    assert.equal(internal.focusRafId, 0);

    // Negative control: disconnected trigger is skipped cleanly without throwing
    events.length = 0;
    internal.previouslyFocused = {
      isConnected: false,
      focus: () => events.push('shouldNotFocus'),
    };
    boundary.handleRetry();
    assert.deepEqual(events, ['onRetry', 'setState:false']);
    assert.equal(internal.previouslyFocused, null);
  } finally {
    if (origWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = origWin;
  }

  const ebSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');
  assert.match(
    ebSrc,
    /handleRetry = \(\) => \{\s*this\.restorePreviousFocus\(\);\s*this\.props\.onRetry\?\.\(\);\s*this\.setState\(\{ hasError: false, errorMessage: '' \}\);\s*\};/
  );
});
