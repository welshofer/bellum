import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { MILITARY_UNITS, sampleUnitAtDay } from '../src/data/units';
import {
  computeUnitChevronOffset,
  drawMilitaryUnitBadge,
  resolveUnitBadgeTypography,
  resolveUnitPlateStyle,
} from '../src/map/drawUnitBadge';
import { resolveOdysseyPillStyle, selectVisibleOdysseyLabels } from '../src/map/drawEntities';
import { getMapTheme } from '../src/utils/mapThemes';
import type { ScreenLabelBox } from '../src/map/geometry';
import { parseDateToDay } from '../src/utils/time';
import type { MilitaryUnit } from '../src/types/ww2';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild') as {
  transformSync: (input: string, opts: { loader: string; format: string }) => { code: string };
  stop?: () => Promise<void>;
};

interface UnitTrackTogglePlan {
  nextTrackedId: string | null;
  targetCenter: [number, number] | null;
  jumpDate: string | null;
}

type ResolveUnitTrackToggleFn = (
  prevTrackedId: string | null,
  unit: MilitaryUnit | null | undefined,
  currentDay: number,
  sampleFn?: (u: MilitaryUnit, day: number) => { lon: number; lat: number } | null
) => UnitTrackTogglePlan;

function loadResolveUnitTrackToggleFromApp(): {
  fn: ResolveUnitTrackToggleFn;
  src: string;
} {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const match = src.match(
    /export function resolveUnitTrackToggle\([\s\S]*?\n\}/
  );
  assert.ok(match, 'Expected exported resolveUnitTrackToggle helper in src/App.tsx');
  const js = esbuild.transformSync(match[0].replace(/^export\s+/, ''), {
    loader: 'ts',
    format: 'esm',
  }).code;
  esbuild.stop?.().catch(() => {});
  const fn = new Function('sampleUnitAtDay', `${js}\nreturn resolveUnitTrackToggle;`)(
    sampleUnitAtDay
  ) as ResolveUnitTrackToggleFn;
  return { fn, src };
}

describe('Track Camera unit targeting & StrictMode safety (STAB-3)', () => {
  it('targets live sampled coordinates on D-Day instead of waypoints[0], falls back when inactive, and toggles off cleanly', () => {
    const { fn: resolveUnitTrackToggle } = loadResolveUnitTrackToggleFromApp();

    const unit = MILITARY_UNITS.find((u) => u.id === 'us-82-airborne') || MILITARY_UNITS.find((u) => u.id === 'us-1-army');
    assert.ok(unit, 'Expected an active D-Day U.S. formation with an earlier staging waypoint');

    const dday = parseDateToDay('1944-06-06');
    const live = sampleUnitAtDay(unit, dday);
    assert.ok(live, 'Unit must be active on D-Day');
    const wp0 = unit.waypoints[0];
    assert.ok(
      Math.hypot(live.lon - wp0.lon, live.lat - wp0.lat) > 1.0,
      'Unit live D-Day position should differ substantially from initial deployment waypoint 0'
    );

    // Active unit on D-Day -> flies to live Normandy coordinates with no date jump
    const activePlan = resolveUnitTrackToggle(null, unit, dday);
    assert.equal(activePlan.nextTrackedId, unit.id);
    assert.equal(activePlan.jumpDate, null);
    assert.deepEqual(activePlan.targetCenter, [live.lon, live.lat]);

    // Inactive unit on 1939-09-01 -> falls back to waypoints[0] + jumps to wp0.date
    const inactivePlan = resolveUnitTrackToggle(null, unit, parseDateToDay('1939-09-01'));
    assert.equal(inactivePlan.nextTrackedId, unit.id);
    assert.equal(inactivePlan.jumpDate, wp0.date);
    assert.deepEqual(inactivePlan.targetCenter, [wp0.lon, wp0.lat]);

    // Toggling off an already-tracked unit stops tracking with no camera jump
    const offPlan = resolveUnitTrackToggle(unit.id, unit, dday);
    assert.deepEqual(offPlan, { nextTrackedId: null, targetCenter: null, jumpDate: null });
  });

  it('keeps flyTo out of setTrackedUnitId updater and clears tracking on Search and Quiz jumps', () => {
    const { src } = loadResolveUnitTrackToggleFromApp();

    const toggleBlock = src.match(/const handleToggleTrackUnit = useCallback\([\s\S]*?\n  \);/);
    assert.ok(toggleBlock, 'Expected handleToggleTrackUnit in App.tsx');
    assert.match(toggleBlock[0], /resolveUnitTrackToggle\(/);
    assert.doesNotMatch(
      toggleBlock[0],
      /setTrackedUnitId\(\(prev\)/,
      'handleToggleTrackUnit must not perform flyTo side effects inside a setState updater'
    );

    const quizBlock = src.match(/const handleFocusQuizQuestion = useCallback\([\s\S]*?\n  \);/);
    assert.ok(quizBlock, 'Expected handleFocusQuizQuestion in App.tsx');
    assert.match(quizBlock[0], /setTrackedUnitId\(null\)/);

    const searchBlock = src.match(/const handleSelectSearchEntry = useCallback\([\s\S]*?\n  \);/);
    assert.ok(searchBlock, 'Expected handleSelectSearchEntry in App.tsx');
    assert.match(searchBlock[0], /setTrackedUnitId\(null\)/);
  });

  it('clears trackedUnitId by default inside flyTo and on map double-click zoom (FUNC-5)', () => {
    const { src } = loadResolveUnitTrackToggleFromApp();
    const flyToBlock = src.match(/const flyTo = useCallback\([\s\S]*?\n  \);/);
    assert.ok(flyToBlock, 'Expected flyTo callback in App.tsx');
    assert.match(flyToBlock[0], /preserveTracking = false/);
    assert.match(flyToBlock[0], /if \(!preserveTracking\)\s*\{\s*setTrackedUnitId\(null\);/);

    // Explicit unit-tracking callers must opt into preserveTracking
    const odysseyBlock = src.match(/const handlePlayUnitOdyssey = useCallback\([\s\S]*?\n  \);/);
    assert.ok(odysseyBlock && /flyTo\([^)]*,\s*true\)/.test(odysseyBlock[0]));
    const oobBlock = src.match(/const handleInspectUnitFromOOB = useCallback\([\s\S]*?\n  \);/);
    assert.ok(oobBlock && /flyTo\([^)]*,\s*track\)/.test(oobBlock[0]));

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const dblBlock = mapSrc.match(/const handleDoubleClick = [\s\S]*?\n  \};/);
    assert.ok(dblBlock, 'Expected handleDoubleClick in EuropeMap.tsx');
    assert.match(dblBlock[0], /onStopTracking\?\.\(\)/);
  });

  it('keeps all React functional state updaters in App.tsx free of side effects for StrictMode safety (STAB-3)', () => {
    const { src } = loadResolveUnitTrackToggleFromApp();
    // Match block-bodied functional updaters: setFoo((prev) => { ... })
    const blockUpdaters = src.matchAll(/set[A-Z]\w*\(\s*\([^)]*\)\s*=>\s*\{([\s\S]*?)\}\s*\)/g);
    const forbidden = /\b(writeStorage|saveBookmarks|saveAnnotations|setSoundEngineEnabled|playClick|playChapterChime|flyTo|setDayBoth|set[A-Z]\w*)\s*\(/;
    for (const m of blockUpdaters) {
      const body = m[1];
      assert.doesNotMatch(
        body,
        forbidden,
        `Impure side effect found inside functional setState updater:\n${m[0]}`
      );
    }
  });

  it('wires InspectorPanel selection through ensureLayerForEntity and pauses playback on explicit Inspector/OOB jumps (Loop 182)', () => {
    const { src } = loadResolveUnitTrackToggleFromApp();

    // InspectorPanel must use handleSelectFromInspector rather than raw setSelected
    const inspectorTag = src.match(/<InspectorPanel[\s\S]*?\/>/);
    assert.ok(inspectorTag, 'Expected <InspectorPanel ... /> in App.tsx');
    assert.match(inspectorTag[0], /onSelect=\{handleSelectFromInspector\}/);
    assert.doesNotMatch(inspectorTag[0], /onSelect=\{setSelected\}/);

    const selectFromInspector = src.match(/const handleSelectFromInspector = useCallback\([\s\S]*?\n  \);/);
    assert.ok(selectFromInspector, 'Expected handleSelectFromInspector in App.tsx');
    assert.match(selectFromInspector[0], /if \(entity\)\s*\{\s*setLayers\(\(prev\) => ensureLayerForEntity\(prev, entity\)\);/);

    // Explicit date jumps from InspectorPanel must pause playback so inspected date stays pinned
    const jumpBlock = src.match(/const handleJumpToDate = useCallback\([\s\S]*?\n  \);/);
    assert.ok(jumpBlock, 'Expected handleJumpToDate in App.tsx');
    assert.match(jumpBlock[0], /setIsPlaying\(false\)/);

    // Non-tracking OOB inspection pauses playback while track=true preserves playback
    const oobBlock = src.match(/const handleInspectUnitFromOOB = useCallback\([\s\S]*?\n  \);/);
    assert.ok(oobBlock, 'Expected handleInspectUnitFromOOB in App.tsx');
    assert.match(oobBlock[0], /if \(!track\)\s*\{\s*setIsPlaying\(false\);\s*\}/);
  });

  it('raises unit badge canvas font floor and scales up in High-Contrast Projector theme (Loop 207)', () => {
    const obsidian = resolveUnitBadgeTypography('obsidian');
    const parchment = resolveUnitBadgeTypography('parchment');
    const projector = resolveUnitBadgeTypography('projector');

    assert.ok(obsidian.echelonPx >= 8.5 && obsidian.codePx >= 8.5);
    assert.equal(parchment.codePx, obsidian.codePx);
    assert.ok(projector.echelonPx >= 10 && projector.codePx >= 10);
    assert.ok(projector.codePx > obsidian.codePx, 'Projector theme must boost badge code font size');
    assert.ok(projector.plateHeight > obsidian.plateHeight);

    const southObsidian = computeUnitChevronOffset(-90, 28, 18, 40, obsidian.plateHeight, obsidian.echelonPx + 2.5);
    const southProjector = computeUnitChevronOffset(-90, 28, 18, 40, projector.plateHeight, projector.echelonPx + 2.5);
    assert.ok(southProjector.distR > southObsidian.distR);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /drawMilitaryUnitBadge\(\{[\s\S]*?mapTheme:\s*activeTheme/);
  });

  it('theme-syncs unit odyssey pills, resets casing globalAlpha per segment, and deconflicts against placedLabels (Loop 277)', () => {
    const obs = resolveOdysseyPillStyle('obsidian');
    const parch = resolveOdysseyPillStyle('parchment');
    const proj = resolveOdysseyPillStyle('projector');

    // Theme-derived fills/borders/text match getMapTheme across all 3 map themes
    assert.equal(obs.pillBg, getMapTheme('obsidian').pillBg);
    assert.equal(parch.pillBg, getMapTheme('parchment').pillBg);
    assert.equal(proj.pillBg, getMapTheme('projector').pillBg);
    assert.notEqual(obs.pillBg, parch.pillBg);
    assert.ok(proj.fontPx > obs.fontPx, 'Projector theme must scale odyssey date font up');
    assert.ok(proj.pillH > obs.pillH, 'Projector theme must scale odyssey pill height up');
    assert.ok(proj.trailStrokeBoost > obs.trailStrokeBoost);

    // Deconfliction against pre-existing placedLabels (e.g. active battle pill at (200, 185))
    const sharedPlaced: ScreenLabelBox[] = [{ x: 170, y: 175, w: 60, h: 15 }];
    const vis = selectVisibleOdysseyLabels(
      [
        { x: 200, y: 200, width: 44, isEndpoint: true, isCurrent: true }, // collides with battle at y=181..194
        { x: 340, y: 200, width: 44, isEndpoint: true, isCurrent: false }, // unobstructed
      ],
      2,
      sharedPlaced,
      obs.pillH,
      obs.pillYOffset
    );
    assert.deepEqual(vis, [false, true], 'Colliding odyssey pill must yield to placedLabels while unobstructed pill draws');
    assert.equal(sharedPlaced.length, 2, 'Accepted odyssey pill must register into shared placedLabels');

    // Negative control: omitting externalPlaced still places unobstructed labels cleanly
    const standalone = selectVisibleOdysseyLabels(
      [
        { x: 200, y: 200, width: 44, isEndpoint: true, isCurrent: true },
        { x: 340, y: 200, width: 44, isEndpoint: true, isCurrent: false },
      ],
      2
    );
    assert.deepEqual(standalone, [true, true]);

    // Source wiring: casing globalAlpha reset before strokeStyle & EuropeMap passes mapTheme + placedLabels
    const entSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.match(entSrc, /ctx\.globalAlpha = 1;\s*ctx\.strokeStyle = 'rgba\(8, 12, 18, 0\.72\)';/);
    assert.match(entSrc, /resolveOdysseyPillStyle\(mapTheme\)/);
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /drawSelectedUnitOdyssey\(\{[\s\S]*?mapTheme:\s*activeTheme,[\s\S]*?placedLabels,/);
  });

  it('theme-syncs unit shortCode plate and strokes echelon text with cityHalo (Loop 295)', () => {
    const obs = resolveUnitPlateStyle('obsidian', false);
    const parch = resolveUnitPlateStyle('parchment', false);
    const proj = resolveUnitPlateStyle('projector', false);
    const dec = resolveUnitPlateStyle('projector', true);

    assert.equal(obs.bg, getMapTheme('obsidian').pillBg);
    assert.equal(obs.text, getMapTheme('obsidian').pillText);
    assert.equal(obs.border, null);

    assert.equal(parch.bg, getMapTheme('parchment').pillBg);
    assert.equal(parch.text, getMapTheme('parchment').pillText);
    assert.equal(parch.border, null);
    assert.notEqual(parch.bg, obs.bg);

    assert.equal(proj.bg, getMapTheme('projector').pillBg);
    assert.equal(proj.text, getMapTheme('projector').pillText);
    assert.equal(proj.border, getMapTheme('projector').pillBorder);

    // Negative control: deception units keep warm gold '#ffe082' shortCode text across themes
    assert.equal(dec.text, '#ffe082');

    // Behavioral canvas check: echelon is stroked with cityHalo before fillText, and Projector strokes shortCode plate
    const ops: string[] = [];
    let strokeRectCount = 0;
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: 'miter',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      ellipse() {},
      roundRect() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      fillRect() {},
      strokeRect() {
        strokeRectCount++;
        ops.push(`strokeRect:${this.strokeStyle}`);
      },
      strokeText(text: string) {
        ops.push(`strokeText:${text}:${this.strokeStyle}`);
      },
      fillText(text: string) {
        ops.push(`fillText:${text}:${this.fillStyle}`);
      },
    } as unknown as CanvasRenderingContext2D;

    const afrika = MILITARY_UNITS[0];
    const su = sampleUnitAtDay(afrika, parseDateToDay(afrika.startDate) + 5)!;
    assert.ok(su);
    drawMilitaryUnitBadge({
      ctx: mockCtx,
      su,
      x: 100,
      y: 100,
      isSelected: false,
      isDeception: false,
      palette: 'classic',
      mapTheme: 'projector',
      measureCached: (_c, t) => t.length * 6,
    });
    const strokeIdx = ops.findIndex((o) =>
      o.startsWith(`strokeText:${afrika.echelon}:${getMapTheme('projector').cityHalo}`)
    );
    const fillIdx = ops.findIndex((o) => o.startsWith(`fillText:${afrika.echelon}:`));
    assert.ok(strokeIdx >= 0 && fillIdx > strokeIdx, 'Echelon must be halo-stroked before fillText');
    assert.equal(strokeRectCount, 1, 'Projector mode must stroke the shortCode plate border');
    assert.ok(ops.includes(`strokeRect:${getMapTheme('projector').pillBorder}`));
  });
});
