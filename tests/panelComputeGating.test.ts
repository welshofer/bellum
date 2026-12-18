import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIDEBAR_TAB_ORDER,
  shouldComputeSidebarUnits,
} from '../src/components/ClassroomSidebar';
import { shouldComputeBriefingMetrics } from '../src/components/InspectorPanel';
import { BATTLE_EVENTS } from '../src/data/operations';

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
});
