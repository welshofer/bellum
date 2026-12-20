import { formatDayISO } from './time';

export interface TopHudState {
  hasPresentationBanner: boolean;
  hasTrackedUnit: boolean;
  hasGhostCompare: boolean;
  hasGhostDeltas: boolean;
  hasSpotlight: boolean;
  hasSlidePresenter: boolean;
  hasDispatchToast?: boolean;
  hasShareToast?: boolean;
}

export interface TopHudOffsets {
  presentationTopPx: number;
  trackedUnitTopPx: number;
  ghostCompareTopPx: number;
  spotlightTopPx: number;
  slidePresenterTopPx: number;
  dispatchTopPx: number;
  shareToastTopPx: number;
  winterPillTopPx: number;
}

export interface StoryCardInsetInput {
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  telemetryOpen: boolean;
  telemetryHeight: number;
}

export interface StoryCardInsets {
  leftPx: number;
  rightPx: number;
  bottomPx: number;
}

const BASE_TOP_PX = 64;
const GAP_PX = 8;

/**
 * Computes collision-free vertical top offsets for every top-center HUD banner,
 * the Live War Dispatch toast, transient Share/Export toasts, and the Canvas Winter pill.
 */
export function computeTopHudOffsets(state: TopHudState): TopHudOffsets {
  let y = BASE_TOP_PX;

  const presentationTopPx = y;
  if (state.hasPresentationBanner) y += 32 + GAP_PX;

  const trackedUnitTopPx = y;
  if (state.hasTrackedUnit) y += 34 + GAP_PX;

  const ghostCompareTopPx = y;
  if (state.hasGhostCompare) y += (state.hasGhostDeltas ? 58 : 34) + GAP_PX;

  const spotlightTopPx = y;
  if (state.hasSpotlight) y += 30 + GAP_PX;

  const slidePresenterTopPx = y;
  if (state.hasSlidePresenter) y += 64 + GAP_PX;

  const dispatchTopPx = y;
  if (state.hasDispatchToast) y += 74 + GAP_PX;

  const shareToastTopPx = y;
  if (state.hasShareToast) y += 34 + GAP_PX;

  const winterPillTopPx = y;

  return {
    presentationTopPx,
    trackedUnitTopPx,
    ghostCompareTopPx,
    spotlightTopPx,
    slidePresenterTopPx,
    dispatchTopPx,
    shareToastTopPx,
    winterPillTopPx,
  };
}

/**
 * Computes viewport insets for StoryCaptionCard so it never collides with open
 * sidebars or an expanded TelemetryBar.
 */
export function computeStoryCardInsets(input: StoryCardInsetInput): StoryCardInsets {
  return {
    leftPx: input.leftPanelVisible ? 328 : 16,
    rightPx: input.rightPanelVisible ? 366 : 16,
    bottomPx: 128 + (input.telemetryOpen ? Math.max(0, input.telemetryHeight) + 8 : 0),
  };
}

/**
 * Toggling Presentation Mode off while Story Mode is active cleanly exits Story Mode
 * so the documentary lower-third never collides with reopened sidebars or TelemetryBar.
 */
export function resolvePresentationToggle(
  presentationMode: boolean,
  storyMode: boolean
): { nextPresentationMode: boolean; nextStoryMode: boolean } {
  const nextPresentationMode = !presentationMode;
  return {
    nextPresentationMode,
    nextStoryMode: nextPresentationMode ? storyMode : false,
  };
}

/**
 * Formats polite screen-reader status announcements without flooding assistive tech at 15 Hz.
 * While playback is running, announces only chapter transitions; when paused, includes the exact date.
 */
export function formatLiveRegionAnnouncement(input: {
  chapterNumber: number;
  chapterTitle: string;
  day: number;
  isPlaying: boolean;
}): string {
  const base = `Chapter ${input.chapterNumber}: ${input.chapterTitle}.`;
  return input.isPlaying ? base : `${base} Current date: ${formatDayISO(input.day)}.`;
}

/**
 * Determines whether Auto-Follow / Story Mode should fly the camera to the newly active chapter.
 * Auto-Follow only fires during active playback (never clobbering paused jumps) and yields to unit tracking.
 */
export function shouldAutoFollowChapter(input: {
  autoFollow: boolean;
  storyMode: boolean;
  isPlaying: boolean;
  trackedUnitId: string | null;
  prevChapterId: string;
  nextChapterId: string;
}): boolean {
  if (input.nextChapterId === input.prevChapterId) return false;
  if (input.trackedUnitId) return false;
  return input.storyMode || (input.autoFollow && input.isPlaying);
}
