export interface TopHudState {
  hasPresentationBanner: boolean;
  hasTrackedUnit: boolean;
  hasGhostCompare: boolean;
  hasGhostDeltas: boolean;
  hasSpotlight: boolean;
  hasSlidePresenter: boolean;
}

export interface TopHudOffsets {
  presentationTopPx: number;
  trackedUnitTopPx: number;
  ghostCompareTopPx: number;
  spotlightTopPx: number;
  slidePresenterTopPx: number;
  winterPillTopPx: number;
}

const BASE_TOP_PX = 64;
const GAP_PX = 8;

/**
 * Computes collision-free vertical top offsets for every top-center HUD banner
 * and the Canvas Northern Winter indicator pill.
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

  const winterPillTopPx = y;

  return {
    presentationTopPx,
    trackedUnitTopPx,
    ghostCompareTopPx,
    spotlightTopPx,
    slidePresenterTopPx,
    winterPillTopPx,
  };
}
