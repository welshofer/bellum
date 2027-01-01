import type { LayerVisibility, SelectedEntity } from '../types/ww2';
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
  isNarrowViewport?: boolean;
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
  timelineHeight?: number;
  isCompactViewport?: boolean;
}

export interface SlidePresenterInsetInput {
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  isCompactViewport?: boolean;
}

export interface BottomDockOffsetInput {
  timelineHeight: number;
  telemetryOpen: boolean;
  telemetryHeight: number;
  presentationMode: boolean;
  isCompactViewport?: boolean;
}

export interface BottomDockOffsets {
  dockClearancePx: number;
  mapControlBottomPx: number;
  storyCardBottomPx: number;
  sidebarBottomPx: number;
}

export interface MapChromeLayoutInput {
  viewportWidth: number;
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  presentationMode: boolean;
  telemetryOpen: boolean;
  telemetryHeight: number;
  bottomClearancePx: number;
  winterPillTopPx?: number;
}

export interface MapChromeLayout {
  isDesktopHud: boolean;
  minimapLeftPx: number;
  perfHudLeftPx: number;
  perfHudTopPx: number;
  toolHudRightPx: number;
  zoomRightPx: number;
  scaleBarRightPx: number;
  showScaleBar: boolean;
  controlsBottomPx: number;
  tooltipBottomPx: number;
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
  if (state.hasGhostCompare) {
    const ghostHeight = state.isNarrowViewport ? 64 : state.hasGhostDeltas ? 58 : 34;
    y += ghostHeight + GAP_PX;
  }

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

export const MIN_TELEMETRY_HEIGHT_PX = 122;

/**
 * Computes dynamic bottom clearance above the TimelineBar dock (including wrapped
 * multi-row docks on 768px tablets) so TelemetryBar, minimap, zoom controls, and
 * StoryCaptionCard never collide with the timeline dock.
 */
export function computeBottomDockOffsets(input: BottomDockOffsetInput): BottomDockOffsets {
  const safeTimelineH = Number.isFinite(input.timelineHeight) && input.timelineHeight > 0
    ? Math.ceil(input.timelineHeight)
    : 106;
  // 12px bottom-3 dock offset + live dock height + 8px vertical breathing gap (min 126px on desktop)
  const dockClearancePx = Math.max(126, safeTimelineH + 20);
  const safeTelemetryH = Number.isFinite(input.telemetryHeight) && input.telemetryHeight > 0
    ? Math.ceil(input.telemetryHeight)
    : 0;
  const effectiveTelemetryH = Math.max(MIN_TELEMETRY_HEIGHT_PX, safeTelemetryH);
  const mapControlBottomPx = input.presentationMode
    ? dockClearancePx
    : input.telemetryOpen
    ? dockClearancePx + effectiveTelemetryH + 12
    : dockClearancePx;
  const storyCardBottomPx =
    Math.max(128, dockClearancePx) + (input.telemetryOpen ? effectiveTelemetryH + 8 : 0);
  // On compact viewports (<1024px) TelemetryBar spans full width, so lift sidebars cleanly above it
  const sidebarBottomPx =
    input.isCompactViewport && input.telemetryOpen && !input.presentationMode
      ? mapControlBottomPx
      : dockClearancePx;

  return {
    dockClearancePx,
    mapControlBottomPx,
    storyCardBottomPx,
    sidebarBottomPx,
  };
}

/**
 * Computes collision-free horizontal/vertical positions and Scale Bar visibility for
 * EuropeMap HUD chrome across phone, tablet (768-1023px), compact laptop (1024-1149px),
 * and desktop (1150px+) viewports, including live TimelineBar clearance and winterPillTopPx.
 */
export function computeMapChromeLayout(input: MapChromeLayoutInput): MapChromeLayout {
  const safeW =
    Number.isFinite(input.viewportWidth) && input.viewportWidth > 0 ? input.viewportWidth : 1280;
  const isDesktopHud = safeW >= 1024;
  // On tablets (640-1023px), reconcileSidebarsForWidth guarantees only one drawer is open at a time,
  // leaving >=360px of unobstructed map canvas; shift edge chrome clear of that open drawer.
  const isTabletOrDesktopHud = safeW >= 640;
  const effectiveLeft = isTabletOrDesktopHud && input.leftPanelVisible && !input.presentationMode;
  const effectiveRight = isTabletOrDesktopHud && input.rightPanelVisible;

  const baseBottom =
    Number.isFinite(input.bottomClearancePx) && input.bottomClearancePx > 0
      ? Math.max(124, Math.ceil(input.bottomClearancePx))
      : 128;
  const safeTelemetryH =
    Number.isFinite(input.telemetryHeight) && input.telemetryHeight > 0
      ? Math.ceil(input.telemetryHeight)
      : 0;
  const controlsBottomPx = input.presentationMode
    ? baseBottom
    : input.telemetryOpen
    ? baseBottom + Math.max(122, safeTelemetryH) + 12
    : baseBottom;

  const minimapLeftPx = effectiveLeft ? 326 : 12;
  const perfHudLeftPx = effectiveLeft ? 328 : 12;
  const perfHudTopPx =
    typeof input.winterPillTopPx === 'number' && Number.isFinite(input.winterPillTopPx)
      ? Math.max(64, Math.round(input.winterPillTopPx))
      : 64;

  const zoomRightPx = effectiveRight ? 364 : 16;
  const toolHudRightPx = effectiveRight ? 366 : 16;
  const scaleBarRightPx = effectiveRight ? 412 : 64;

  // Minimap renders at >=768px outside presentation mode (~180px wide + 10px margin).
  // Require >=188px clear corridor between minimap right edge and scale bar anchor to prevent overlap.
  const minimapVisible = safeW >= 768 && !input.presentationMode;
  const leftOccupied = minimapVisible ? minimapLeftPx + 190 : 12;
  const availableForScaleBar = safeW - leftOccupied - scaleBarRightPx;
  const showScaleBar = safeW >= 640 && availableForScaleBar >= 188;

  return {
    isDesktopHud,
    minimapLeftPx,
    perfHudLeftPx,
    perfHudTopPx,
    toolHudRightPx,
    zoomRightPx,
    scaleBarRightPx,
    showScaleBar,
    controlsBottomPx,
    tooltipBottomPx: controlsBottomPx,
  };
}

export interface TelemetryGridColsInput {
  viewportWidth: number;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  showCasualties: boolean;
}

/**
 * Computes the sparkline grid column count for TelemetryBar from actual available width
 * between open desktop sidebars rather than raw viewport breakpoints, preventing card
 * header crush/overflow at 1024px-1199px when both sidebars are open.
 */
export function computeTelemetryGridCols(input: TelemetryGridColsInput): 1 | 2 | 3 | 4 {
  const safeW =
    Number.isFinite(input.viewportWidth) && input.viewportWidth > 0 ? input.viewportWidth : 1280;
  const isCompact = safeW < 1024;
  const leftInset = !isCompact && input.leftSidebarOpen ? 326 : 12;
  const rightInset = !isCompact && input.rightSidebarOpen ? 366 : 12;
  const availableWidth = Math.max(0, safeW - leftInset - rightInset);

  if (availableWidth < 460) return 1;
  if (availableWidth < 760) return 2;
  return input.showCasualties ? 4 : 3;
}

/**
 * Computes viewport insets for StoryCaptionCard so it never collides with open
 * sidebars, a wrapped TimelineBar, or an expanded TelemetryBar, and clamps to
 * compact 16px margins on narrow viewports (<1024px) to avoid negative card widths.
 */
export function computeStoryCardInsets(input: StoryCardInsetInput): StoryCardInsets {
  const dockBase =
    typeof input.timelineHeight === 'number' && Number.isFinite(input.timelineHeight) && input.timelineHeight > 0
      ? Math.max(128, Math.ceil(input.timelineHeight) + 20)
      : 128;
  const safeTelemetryH =
    Number.isFinite(input.telemetryHeight) && input.telemetryHeight > 0
      ? Math.ceil(input.telemetryHeight)
      : 0;
  return {
    leftPx: !input.isCompactViewport && input.leftPanelVisible ? 328 : 16,
    rightPx: !input.isCompactViewport && input.rightPanelVisible ? 366 : 16,
    bottomPx:
      dockBase + (input.telemetryOpen ? Math.max(MIN_TELEMETRY_HEIGHT_PX, safeTelemetryH) + 8 : 0),
  };
}

/**
 * Computes horizontal viewport insets for the Floating Slide Presenter Mini-Bar,
 * clamping to 16px margins on narrow viewports (<1024px) where sidebars overlay the canvas.
 */
export function computeSlidePresenterInsets(
  input: SlidePresenterInsetInput
): { leftPx: number; rightPx: number } {
  if (input.isCompactViewport) {
    return { leftPx: 16, rightPx: 16 };
  }
  return {
    leftPx: input.leftPanelVisible ? 328 : 16,
    rightPx: input.rightPanelVisible ? 366 : 16,
  };
}

/**
 * Reconciles left & right sidebar open state when a viewport shrinks below 1024px,
 * closing the left sidebar if both are open so the inspector retains priority
 * without colliding over the narrow map viewport.
 */
export function reconcileSidebarsForWidth(
  leftOpen: boolean,
  rightOpen: boolean,
  widthPx: number
): { leftOpen: boolean; rightOpen: boolean } {
  if (Number.isFinite(widthPx) && widthPx < 1024 && leftOpen && rightOpen) {
    return { leftOpen: false, rightOpen: true };
  }
  return { leftOpen, rightOpen };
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
 * Resolves the post-exit autoFollow and presentationMode state when leaving Story Mode.
 * Preserves the caller's prior presentationMode when `restorePresentation` is true
 * (e.g. a presenter who launched Story Mode from Presentation Mode returns to Presentation Mode).
 */
export function resolveStoryModeExitState(
  prevAutoFollow: boolean,
  prevPresentation: boolean,
  currentPresentation: boolean,
  restorePresentation: boolean
): { nextAutoFollow: boolean; nextPresentationMode: boolean } {
  return {
    nextAutoFollow: prevAutoFollow,
    nextPresentationMode: restorePresentation ? prevPresentation : currentPresentation,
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
  return (input.storyMode || input.autoFollow) && input.isPlaying;
}

const NAVAL_UNIT_BRANCHES = new Set<string>([
  'uboat',
  'submarine',
  'naval_fleet',
  'carrier',
  'battleship',
  'convoy',
  'troopship',
]);

const AIR_UNIT_BRANCHES = new Set<string>(['bomber', 'fighter']);

const ENTITY_REQUIRED_LAYERS: Record<
  NonNullable<SelectedEntity>['kind'],
  readonly (keyof LayerVisibility)[]
> = {
  battle: ['battles'],
  unit: ['units'],
  fortification: ['fortifications'],
  air: ['airWar'],
  naval: ['navalWar'],
  island: ['frontlines', 'labels'],
  landmark: ['labels'],
  postwar_zone: ['political', 'labels'],
  country: ['political'],
};

/**
 * Ensures the cartographic layer(s) needed to render `entity` are enabled, including
 * `navalWar` for naval units and `airWar` for air units so EuropeMap never hides them.
 * Returns the exact same `layers` object reference when already visible so React skips re-renders.
 */
export function ensureLayerForEntity(
  layers: LayerVisibility,
  entity: SelectedEntity
): LayerVisibility {
  if (!entity) return layers;
  let required: readonly (keyof LayerVisibility)[] = ENTITY_REQUIRED_LAYERS[entity.kind];
  if (entity.kind === 'unit') {
    if (NAVAL_UNIT_BRANCHES.has(entity.data.branch)) {
      required = ['units', 'navalWar'];
    } else if (AIR_UNIT_BRANCHES.has(entity.data.branch)) {
      required = ['units', 'airWar'];
    }
  }
  if (required.every((k) => layers[k])) {
    return layers;
  }
  const next: LayerVisibility = { ...layers };
  for (const k of required) {
    next[k] = true;
  }
  return next;
}
