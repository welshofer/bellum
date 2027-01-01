import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIDEBAR_TAB_ORDER,
  resolveSidebarOobDay,
  shouldComputeSidebarUnits,
} from '../src/components/ClassroomSidebar';
import { resolveInspectorDay, shouldComputeBriefingMetrics } from '../src/components/InspectorPanel';
import { shouldOfferSummaryExpand } from '../src/components/StoryCaptionCard';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../src/data/operations';

describe('off-screen sidebar and inspector playback compute gating (PERF-1)', () => {
  it('skips ClassroomSidebar OOB unit computation across 30 playback ticks when closed or on non-OOB tabs', () => {
    let closedRuns = 0;
    let chaptersRuns = 0;
    let unitsRuns = 0;

    for (let tick = 0; tick < 30; tick++) {
      if (shouldComputeSidebarUnits(false, 'units')) closedRuns++;
      if (shouldComputeSidebarUnits(true, 'chapters')) chaptersRuns++;
      if (shouldComputeSidebarUnits(true, 'units')) unitsRuns++;
    }

    assert.equal(closedRuns, 0);
    assert.equal(chaptersRuns, 0);
    assert.equal(unitsRuns, 30);

    for (const tab of SIDEBAR_TAB_ORDER) {
      assert.equal(shouldComputeSidebarUnits(false, tab), false);
      assert.equal(shouldComputeSidebarUnits(true, tab), tab === 'units');
    }
  });

  it('skips InspectorPanel briefing snapshot & activeNow scans when closed or displaying a selected dossier', () => {
    const selectedBattle = { kind: 'battle' as const, data: BATTLE_EVENTS[0] };
    let closedRuns = 0;
    let dossierRuns = 0;
    let briefingRuns = 0;

    for (let tick = 0; tick < 30; tick++) {
      if (shouldComputeBriefingMetrics(false, null)) closedRuns++;
      if (shouldComputeBriefingMetrics(true, selectedBattle)) dossierRuns++;
      if (shouldComputeBriefingMetrics(true, null)) briefingRuns++;
    }

    assert.equal(closedRuns, 0);
    assert.equal(dossierRuns, 0);
    assert.equal(briefingRuns, 30);
  });

  it('wires both gating guards in component memos and removes dead PARSED_NAVAL_ROUTES scan', () => {
    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /if \(!shouldComputeSidebarUnits\(isOpen, tab\)\) return \[\];/);

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /const briefingActive = shouldComputeBriefingMetrics\(isOpen, selected\);/);
    assert.match(inspectorSrc, /briefingActive \? computeGlobalWarSnapshot\(currentDay\) : null/);
    assert.match(inspectorSrc, /if \(!briefingActive\)\s*\{\s*return \{ battles: \[\], units: \[\], air: \[\] \};/);
    assert.doesNotMatch(inspectorSrc, /PARSED_NAVAL_ROUTES/);
    assert.doesNotMatch(inspectorSrc, /\bnaval\b\s*[,}]/);
  });

  it('keeps React.memo callbacks stable across 15Hz playback, stabilizes hotkey listener, and removes dead preAnschluss rebuild (PERF-3)', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const topBarBlock = appSrc.match(/<TopBar[\s\S]*?\/>/);
    assert.ok(topBarBlock, 'Expected <TopBar .../> in App.tsx');
    assert.doesNotMatch(topBarBlock[0], /=>/, 'TopBar must receive zero inline arrow props so React.memo holds at 15Hz');

    const dispatchBlock = appSrc.match(/<DispatchToast[\s\S]*?\/>/);
    assert.ok(dispatchBlock, 'Expected <DispatchToast .../> in App.tsx');
    assert.doesNotMatch(dispatchBlock[0], /=>/, 'DispatchToast must receive zero inline arrow props');

    const timelineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'), 'utf8');
    assert.match(timelineSrc, /React\.memo\(/);

    const hotkeySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useAtlasHotkeys.ts'), 'utf8');
    assert.match(hotkeySrc, /optsRef\.current = opts/);
    assert.match(hotkeySrc, /\}, \[\]\);/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /const handlePanToLonLat = useCallback\(/);
    assert.doesNotMatch(mapSrc, /preAnschluss/);
  });

  it('stabilizes topHud primitive deps, memoizes StoryCaptionCard, and gates ClassroomSidebar currentDay on non-OOB tabs (PERF-8)', () => {
    // Stable sentinel (0) on closed or non-OOB tabs; live currentDay when open on units tab
    assert.equal(resolveSidebarOobDay(4660, false, 'units'), 0);
    assert.equal(resolveSidebarOobDay(4660, true, 'chapters'), 0);
    assert.equal(resolveSidebarOobDay(4660, true, 'events'), 0);
    assert.equal(resolveSidebarOobDay(4660, true, 'layers'), 0);
    assert.equal(resolveSidebarOobDay(4660, true, 'legend'), 0);
    // Negative control: open OOB tab receives live currentDay
    assert.equal(resolveSidebarOobDay(4660, true, 'units'), 4660);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const storyCardSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/StoryCaptionCard.tsx'),
      'utf8'
    );
    assert.match(storyCardSrc, /React\.memo\(/);

    const topHudBlock = appSrc.match(/const topHud = useMemo\([\s\S]*?\]\s*\);/);
    assert.ok(topHudBlock, 'Expected topHud useMemo in App.tsx');
    assert.match(topHudBlock[0], /hasGhostDeltas/);
    assert.doesNotMatch(topHudBlock[0], /\bghostDelta\b/, 'topHud memo must depend on primitive hasGhostDeltas, not per-tick ghostDelta');

    const storyBlock = appSrc.match(/<StoryCaptionCard[\s\S]*?\/>/);
    assert.ok(storyBlock, 'Expected <StoryCaptionCard .../> in App.tsx');
    assert.doesNotMatch(storyBlock[0], /=>/, 'StoryCaptionCard must receive zero inline arrow props so React.memo holds at 15Hz');

    assert.match(appSrc, /currentDay=\{resolveSidebarOobDay\(currentDay, leftPanelVisible, sidebarTab\)\}/);
  });

  it('memoizes EuropeMap without 15Hz currentDay prop churn and gates closed InspectorPanel currentDay (Loop 171)', () => {
    assert.equal(resolveInspectorDay(4660, false), 0, 'Closed InspectorPanel receives stable sentinel day 0');
    assert.equal(resolveInspectorDay(4660, true), 4660, 'Open InspectorPanel receives live currentDay');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(mapSrc, /export const EuropeMap: React\.FC<EuropeMapProps> = React\.memo\(/);
    const mapBlock = appSrc.match(/<EuropeMap[\s\S]*?\/>/);
    assert.ok(mapBlock, 'Expected <EuropeMap .../> in App.tsx');
    assert.doesNotMatch(mapBlock[0], /currentDay=/, 'EuropeMap must read live day from dayRef without 15Hz currentDay prop churn');
    assert.doesNotMatch(mapBlock[0], /=>/, 'EuropeMap must receive zero inline arrow props so React.memo holds at 15Hz');
    assert.match(appSrc, /currentDay=\{resolveInspectorDay\(currentDay, rightPanelVisible\)\}/);
  });

  it('offers an accessible More/Less toggle on StoryCaptionCard that resets on chapter change (Loop 291)', () => {
    // Every classroom chapter summary is multi-sentence (>100 chars) and gets the expand affordance
    for (const ch of CLASSROOM_CHAPTERS) {
      assert.equal(
        shouldOfferSummaryExpand(ch.summary),
        true,
        `Expected chapter ${ch.id} summary (${ch.summary.length} chars) to offer More/Less expand`
      );
    }
    // Negative controls: brief single-line blurbs and whitespace do not render an unnecessary toggle
    assert.equal(shouldOfferSummaryExpand('Short caption.'), false);
    assert.equal(shouldOfferSummaryExpand('   '), false);
    assert.equal(shouldOfferSummaryExpand('x'.repeat(100)), false);
    assert.equal(shouldOfferSummaryExpand('x'.repeat(101)), true);

    const cardSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/StoryCaptionCard.tsx'),
      'utf8'
    );
    assert.match(cardSrc, /setExpanded\(false\);\s*\}, \[chapter\.id\]\)/);
    assert.match(cardSrc, /id="story-caption-summary"/);
    assert.match(cardSrc, /expanded \? 'max-h-36 overflow-y-auto pr-1' : 'line-clamp-2'/);
    assert.match(cardSrc, /aria-expanded=\{expanded\}/);
    assert.match(cardSrc, /aria-controls="story-caption-summary"/);
  });
});
