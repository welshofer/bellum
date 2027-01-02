import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIDEBAR_TAB_ORDER,
  computeGlossaryCategoryCounts,
  computeOobBreakdown,
  filterGlossaryEntries,
  filterSidebarEvents,
  filterSidebarUnits,
  matchesTokenizedQuery,
  resolveSidebarScrollBehavior,
  resolveSidebarTabForKey,
  shouldComputeSidebarUnits,
} from '../src/components/ClassroomSidebar';
import {
  resolveSearchModalKeyAction,
  stepSearchActiveIndex,
} from '../src/components/SearchModal';
import {
  computePhaseBarLayout,
  formatDossierCitation,
  getInspectorViewKey,
  resolveCopyCitationFeedback,
} from '../src/components/InspectorPanel';
import { stepMinimapKeyboardPan } from '../src/components/TacticalMinimap';
import { shouldRestoreTourFocus } from '../src/components/QuickStartTour';
import { WORLD_H, WORLD_W, projectGlobal } from '../src/map/projection';
import { COUNTRIES } from '../src/data/countries';
import { FORTIFICATIONS } from '../src/data/fortifications';
import { POSTWAR_ZONES } from '../src/data/frontlines';
import { resolveMenuFocusIndex } from '../src/components/TopBar';
import { AIR_OPERATIONS, BATTLE_EVENTS, CLASSROOM_CHAPTERS, NAVAL_ROUTES } from '../src/data/operations';
import { WWII_GLOSSARY } from '../src/data/primarySources';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { getTelemetryPaletteColors } from '../src/utils/colors';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';
import { MILITARY_UNITS } from '../src/data/units';
import { parseDateToDay } from '../src/utils/time';

describe('ClassroomSidebar WAI-ARIA tablist & empty states (USE-4)', () => {
  it('wraps ArrowLeft/ArrowRight and jumps Home/End across all 5 sidebar tabs', () => {
    assert.deepEqual(SIDEBAR_TAB_ORDER, ['chapters', 'events', 'units', 'layers', 'legend']);
    assert.equal(resolveSidebarTabForKey('chapters', 'ArrowRight'), 'events');
    assert.equal(resolveSidebarTabForKey('legend', 'ArrowRight'), 'chapters');
    assert.equal(resolveSidebarTabForKey('chapters', 'ArrowLeft'), 'legend');
    assert.equal(resolveSidebarTabForKey('units', 'ArrowLeft'), 'events');
    assert.equal(resolveSidebarTabForKey('layers', 'Home'), 'chapters');
    assert.equal(resolveSidebarTabForKey('events', 'End'), 'legend');
    assert.equal(resolveSidebarTabForKey('chapters', 'Enter'), null);
  });

  it('wires tabpanel ARIA linkage and 0-result filter reset affordances in ClassroomSidebar', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    for (const id of SIDEBAR_TAB_ORDER) {
      assert.ok(src.includes(`id="sidebar-tab-${id}"`), `Missing tab id for ${id}`);
      assert.ok(src.includes(`aria-controls="sidebar-panel-${id}"`), `Missing aria-controls for ${id}`);
      assert.ok(src.includes(`id="sidebar-panel-${id}"`), `Missing tabpanel id for ${id}`);
      assert.ok(src.includes(`aria-labelledby="sidebar-tab-${id}"`), `Missing aria-labelledby for ${id}`);
    }
    assert.match(src, /Reset Event Filters/);
    assert.match(src, /Reset OOB Filters/);
  });

  it('folds diacritics in sidebar filters, syncs OOB badges to colorblind palette, and supports Match Spotlight (USE-13)', () => {
    const unitEntries = MILITARY_UNITS.map((u) => ({ u, sampled: null }));
    const donitzHits = filterSidebarUnits(unitEntries, {
      query: 'donitz',
      branch: 'all',
      onlyActive: false,
    });
    assert.ok(donitzHits.length >= 1, 'Expected ASCII "donitz" to match Dönitz U-boat/naval units');

    const eventEntries = BATTLE_EVENTS.map((b) => ({ b, day: 0 }));
    const komorowskiHits = filterSidebarEvents(eventEntries, {
      query: 'bor-komorowski',
      theater: 'all',
      onlyMajor: false,
    });
    assert.ok(komorowskiHits.some((x) => x.b.id === 'ev-warsaw-uprising'));

    // Spotlight sync filters OOB units to matching faction when enabled
    const ussrOnly = filterSidebarUnits(unitEntries, {
      query: '',
      branch: 'all',
      onlyActive: false,
      factionSpotlight: 'ussr',
      matchSpotlight: true,
    });
    assert.ok(ussrOnly.length >= 3);
    assert.ok(ussrOnly.every((x) => x.u.faction === 'ussr'));

    // Negative control: shouldComputeSidebarUnits still gates closed/non-OOB renders
    assert.equal(shouldComputeSidebarUnits(false, 'units'), false);
    assert.equal(shouldComputeSidebarUnits(true, 'chapters'), false);

    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(src, /getFactionColors\(palette\)/);
    assert.doesNotMatch(src, /FACTION_COLORS\[u\.faction\]/);
    assert.match(src, /Match Spotlight/);
  });
});

describe('SearchModal keyboard navigation, listbox ARIA & Help close label (USE-4)', () => {
  it('steps search result indices cleanly with wraparound and Home/End support', () => {
    assert.equal(stepSearchActiveIndex(0, 5, 'ArrowDown'), 1);
    assert.equal(stepSearchActiveIndex(4, 5, 'ArrowDown'), 0);
    assert.equal(stepSearchActiveIndex(0, 5, 'ArrowUp'), 4);
    assert.equal(stepSearchActiveIndex(2, 5, 'Home'), 0);
    assert.equal(stepSearchActiveIndex(2, 5, 'End'), 4);
    assert.equal(stepSearchActiveIndex(0, 0, 'ArrowDown'), null);
    assert.equal(stepSearchActiveIndex(1, 5, 'a'), null);
  });

  it('keeps active SearchModal item scrolled into view with combobox/listbox ARIA and labels Help modal close button', () => {
    const searchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SearchModal.tsx'),
      'utf8'
    );
    assert.match(searchSrc, /scrollIntoView\?\.\(\{ block: 'nearest' \}\)/);
    assert.match(searchSrc, /role="combobox"/);
    assert.match(searchSrc, /aria-activedescendant=/);
    assert.match(searchSrc, /role="listbox"/);
    assert.match(searchSrc, /role="option"/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /aria-label="Close Teaching Guide"/);
  });

  it('scopes SearchModal Enter/Arrow selection to the combobox input without hijacking filter or Clear buttons (USE-3)', () => {
    // Non-input targets (category filter pill, Clear button) must never have Enter/Arrow hijacked
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Enter',
        isInputTarget: false,
        queryLength: 4,
        activeIdx: 0,
        totalItems: 5,
      }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'ArrowDown',
        isInputTarget: false,
        queryLength: 0,
        activeIdx: 0,
        totalItems: 5,
      }),
      { type: 'none' }
    );
    // Escape still closes from anywhere in the dialog
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Escape',
        isInputTarget: false,
        queryLength: 4,
        activeIdx: 0,
        totalItems: 5,
      }),
      { type: 'close' }
    );

    // Combobox input still navigates & selects active option
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'ArrowDown',
        isInputTarget: true,
        queryLength: 4,
        activeIdx: 0,
        totalItems: 5,
      }),
      { type: 'move', nextIndex: 1 }
    );
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Enter',
        isInputTarget: true,
        queryLength: 4,
        activeIdx: 1,
        totalItems: 5,
      }),
      { type: 'select_active' }
    );

    // Home/End stay native text-cursor navigation when query is non-empty, and jump list when empty
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Home',
        isInputTarget: true,
        queryLength: 5,
        activeIdx: 2,
        totalItems: 5,
      }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'End',
        isInputTarget: true,
        queryLength: 0,
        activeIdx: 0,
        totalItems: 5,
      }),
      { type: 'move', nextIndex: 4 }
    );

    const searchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SearchModal.tsx'),
      'utf8'
    );
    assert.match(searchSrc, /onKeyDown=\{handleDialogKeyDown\}/);
    assert.match(searchSrc, /onKeyDown=\{handleInputKeyDown\}/);
    const tabIndexMatches = searchSrc.match(/role="option"\s+tabIndex=\{-1\}/g) || [];
    assert.equal(tabIndexMatches.length, 2, 'Both DATE JUMP and result options must set tabIndex={-1}');
    assert.match(searchSrc, /id="atlas-search-option-0"[\s\S]*?onMouseEnter=\{\(\) => setActiveIdx\(0\)\}/);

    // FUNC-18: IME composition guard, safeActiveIdx clamping, no redundant 20ms timeout, Clear refocuses input
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Enter',
        isInputTarget: true,
        queryLength: 2,
        activeIdx: 0,
        totalItems: 5,
        isComposing: true,
      }),
      { type: 'none' }
    );
    assert.deepEqual(
      resolveSearchModalKeyAction({
        key: 'Escape',
        isInputTarget: true,
        queryLength: 2,
        activeIdx: 0,
        totalItems: 5,
        isComposing: true,
      }),
      { type: 'none' }
    );
    assert.match(searchSrc, /const safeActiveIdx =/);
    assert.doesNotMatch(searchSrc, /setTimeout\(\(\) => inputRef\.current\?\.focus\(\), 20\)/);
    assert.match(searchSrc, /inputRef\.current\?\.focus\(\)/);
  });
});

describe('InspectorPanel dossier scroll reset (USE-5)', () => {
  it('changes view key on entity/briefing switches while staying stable during playback on the same entity', () => {
    const unitSel = { kind: 'unit' as const, data: MILITARY_UNITS[0] };
    const battleSel = { kind: 'battle' as const, data: BATTLE_EVENTS[0] };

    const kUnit = getInspectorViewKey(unitSel);
    const kBattle = getInspectorViewKey(battleSel);
    const kBriefing = getInspectorViewKey(null);

    assert.equal(kUnit, `unit:${MILITARY_UNITS[0].id}`);
    assert.equal(kBattle, `battle:${BATTLE_EVENTS[0].id}`);
    assert.equal(kBriefing, 'briefing');
    assert.notEqual(kUnit, kBattle);
    assert.notEqual(kBattle, kBriefing);
    // Same entity remains identical across day ticks
    assert.equal(getInspectorViewKey({ kind: 'battle', data: BATTLE_EVENTS[0] }), kBattle);
  });

  it('resets bodyScrollRef.current.scrollTop in a useEffect keyed only on viewKey', () => {
    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /const bodyScrollRef = useRef<HTMLDivElement>\(null\);/);
    assert.match(inspectorSrc, /const viewKey = getInspectorViewKey\(selected\);/);
    assert.match(
      inspectorSrc,
      /useEffect\(\(\) => \{\s*if \(bodyScrollRef\.current\) \{\s*bodyScrollRef\.current\.scrollTop = 0;\s*\}\s*\}, \[viewKey\]\);/
    );
    assert.match(inspectorSrc, /<div ref=\{bodyScrollRef\} className="flex-1 overflow-y-auto/);
  });

  it('lays out Country Fate Bar segments strictly non-overlapping, renders solemn Auschwitz framing, focuses Active Ops, and palette-syncs islands (USE-12)', () => {
    // Multi-phase country with short contested window (Belgium or Poland) must never overlap and sum to 100%
    const poland = COUNTRIES.find((c) => c.id === '616')!;
    const layout = computePhaseBarLayout(poland.phases);
    assert.equal(layout.length, poland.phases.length);
    let prevEnd = 0;
    for (const seg of layout) {
      assert.ok(seg.widthPct >= 1.79, `Segment width too thin: ${seg.widthPct}`);
      assert.ok(Math.abs(seg.leftPct - prevEnd) < 1e-6, `Overlap or gap: ${seg.leftPct} vs ${prevEnd}`);
      prevEnd = seg.leftPct + seg.widthPct;
    }
    assert.ok(Math.abs(prevEnd - 100) < 1e-6, `Expected total 100%, got ${prevEnd}`);

    // Negative control: single-phase country spans exact 0..100%
    const switzerland = COUNTRIES.find((c) => c.id === '756')!;
    assert.deepEqual(computePhaseBarLayout([switzerland.phases[0]]), [{ leftPct: 0, widthPct: 100 }]);
    assert.deepEqual(computePhaseBarLayout([]), []);

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /HOLOCAUST MEMORIAL & LIBERATION SITE/);
    assert.match(inspectorSrc, /Historical Remembrance/);
    assert.match(inspectorSrc, /powerShading\.japan\.stroke/);
    assert.match(inspectorSrc, /powerShading\.western_allies\.stroke/);
    assert.match(inspectorSrc, /onJumpToDate\('', \[su\.lon, su\.lat\], 3\.1\)/);
    assert.match(inspectorSrc, /onJumpToDate\('', a\.targets\[0\]\?\.coords \?\? a\.origin, 3\.0\)/);
  });
});

describe('TopBar WAI-ARIA Menu & HUD accessible names (USE-9)', () => {
  it('wraps ArrowDown/ArrowUp and jumps Home/End cleanly in resolveMenuFocusIndex', () => {
    assert.equal(resolveMenuFocusIndex(0, 7, 'ArrowDown'), 1);
    assert.equal(resolveMenuFocusIndex(6, 7, 'ArrowDown'), 0);
    assert.equal(resolveMenuFocusIndex(0, 7, 'ArrowUp'), 6);
    assert.equal(resolveMenuFocusIndex(3, 7, 'Home'), 0);
    assert.equal(resolveMenuFocusIndex(3, 7, 'End'), 6);
    // Negative controls: unrelated keys and empty menus return null
    assert.equal(resolveMenuFocusIndex(2, 7, 'Escape'), null);
    assert.equal(resolveMenuFocusIndex(0, 0, 'ArrowDown'), null);
  });

  it('wires menuitemcheckbox ARIA, ArrowLeft/Right propagation guard, and icon-only button labels across HUD', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    assert.match(topBarSrc, /role="menuitemcheckbox"/);
    assert.match(topBarSrc, /aria-checked=\{showAxisPeak\}/);
    assert.match(topBarSrc, /e\.key === 'ArrowLeft' \|\| e\.key === 'ArrowRight'/);
    assert.match(topBarSrc, /toolsTriggerRef\.current\?\.focus\(\)/);
    assert.match(topBarSrc, /aria-label="Global Atlas Search"/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /aria-label="Toggle Great-Circle Distance and Range Ruler"/);
    assert.match(mapSrc, /aria-label="Undo last ruler waypoint"/);
    assert.match(mapSrc, /aria-label="Exit Tactical Range Ruler"/);
    assert.match(mapSrc, /aria-label="Next map pin label"/);

    const miniSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    assert.match(miniSrc, /aria-label="Minimize Tactical Overview Map"/);

    const dispatchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/DispatchToast.tsx'), 'utf8');
    assert.match(dispatchSrc, /aria-label="Dismiss war dispatch"/);

    const tourSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickStartTour.tsx'), 'utf8');
    assert.match(tourSrc, /aria-current=\{i === step \? 'step' : undefined\}/);
  });

  it('fixes TopBar overflow menu Tab close, ArrowUp last-item focus, modal focus handoff, and 2xl resize auto-close (USE-14)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    assert.match(topBarSrc, /menuInitialFocusRef\.current = e\.key === 'ArrowUp' \? 'last' : 'first'/);
    assert.match(topBarSrc, /if \(e\.key === 'Tab'\)\s*\{\s*toolsTriggerRef\.current\?\.focus\(\);\s*setToolsMenuOpen\(false\);\s*return;\s*\}/);
    assert.match(topBarSrc, /closeToolsMenu = useCallback\(\(returnFocusToTrigger = true\)/);
    assert.match(topBarSrc, /onToggleQuiz\(\);\s*closeToolsMenu\(false\);/);
    assert.match(topBarSrc, /if \(window\.innerWidth >= 1536\)\s*\{\s*setToolsMenuOpen\(false\);/);
    assert.match(topBarSrc, /isElementFocusableInTree\(el, toolsMenuRef\.current\)/);
  });

  it('guards TopBar async share & PNG export handlers against unmount races, re-entrancy, and rejections (USE-16)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    assert.match(topBarSrc, /isMountedRef\.current = false/);
    assert.match(topBarSrc, /if \(exportingRef\.current\) return;/);
    assert.match(topBarSrc, /exportingRef\.current = false/);
    assert.ok((topBarSrc.match(/\.catch\(\(\) =>/g) || []).length >= 2, 'Both handleShare and handleExport must attach .catch()');
  });

  it('moves Share & Help to TopBar overflow menu on <640px phones and auto-scrolls active camera preset into view (USE-20)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    assert.match(topBarSrc, /aria-label="Copy shareable lesson link"[\s\S]{0,200}hidden sm:flex/);
    assert.match(topBarSrc, /aria-label="Open Teacher Guide and Keyboard Shortcuts"[\s\S]{0,200}hidden sm:flex/);
    assert.match(topBarSrc, /Share Lesson Link/);
    assert.match(topBarSrc, /Shortcuts &amp; Guide/);
    assert.match(topBarSrc, /onOpenHelp\(\);\s*closeToolsMenu\(false\);/);
    assert.match(topBarSrc, /btn\.scrollIntoView\(\{\s*inline:\s*'nearest',\s*block:\s*'nearest'\s*\}\)/);
    // Negative control: Search, Bookmarks, and Present remain directly visible on mobile (not hidden sm:flex)
    assert.doesNotMatch(topBarSrc, /aria-label="Global Atlas Search"[\s\S]{0,180}hidden sm:flex/);
    assert.doesNotMatch(topBarSrc, /aria-label="Open Classroom Lesson Bookmarks and Slide Deck"[\s\S]{0,180}hidden sm:flex/);
  });

  it('stacks TopBar above z-30 banners and hides/clips the center theater strip on <640px phones to avoid Search occlusion (REL-9)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    assert.match(topBarSrc, /<header className="war-panel absolute top-2\.5 left-3 right-3 z-\[42\]/);
    assert.match(topBarSrc, /hidden sm:flex relative flex-1 min-w-0 items-center overflow-hidden/);
  });

  it('adds ARIA semantics to main map canvas and keyboard arrow-panning + aria-expanded to TacticalMinimap (Loop 194)', () => {
    const [wx, wy] = projectGlobal(10, 48);
    const vp = { wx: wx - 50, wy: wy - 50, ww: 100, wh: 100 };

    const east = stepMinimapKeyboardPan(vp, 'ArrowRight', false);
    assert.ok(east && Math.abs(east[0] - 25) < 0.5 && Math.abs(east[1] - 48) < 0.5);
    const fineWest = stepMinimapKeyboardPan(vp, 'ArrowLeft', true);
    assert.ok(fineWest && Math.abs(fineWest[0] - 5) < 0.5);
    const home = stepMinimapKeyboardPan(vp, 'Home');
    assert.deepEqual(home, [15, 24]);

    // Polar clamp bounds [-58, 74]
    const northEdge = projectGlobal(0, 72);
    const clampedNorth = stepMinimapKeyboardPan(
      { wx: northEdge[0] - 10, wy: northEdge[1] - 10, ww: 20, wh: 20 },
      'ArrowUp'
    );
    assert.ok(clampedNorth && clampedNorth[1] <= 74);
    const southEdge = projectGlobal(0, -56);
    const clampedSouth = stepMinimapKeyboardPan(
      { wx: southEdge[0] - 10, wy: southEdge[1] - 10, ww: 20, wh: 20 },
      'ArrowDown'
    );
    assert.ok(clampedSouth && clampedSouth[1] >= -58);

    // Negative control: unrelated keys return null
    assert.equal(stepMinimapKeyboardPan({ wx: 0, wy: 0, ww: WORLD_W, wh: WORLD_H }, 'a'), null);
    assert.equal(stepMinimapKeyboardPan(vp, 'Enter'), null);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /<canvas[\s\S]{0,120}role="img"[\s\S]{0,120}aria-label=\{canvasAriaLabel\}/);

    const miniSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    assert.match(miniSrc, /role="application"/);
    assert.match(miniSrc, /tabIndex=\{0\}/);
    assert.match(miniSrc, /aria-expanded=\{true\}/);
    assert.match(miniSrc, /aria-expanded=\{false\}/);
    assert.match(miniSrc, /stepMinimapKeyboardPan\(viewportRef\.current, e\.key, e\.shiftKey\)/);
  });

  it('adds missing aria-label, aria-pressed, and aria-current across InspectorPanel, ClassroomSidebar, and TimelineBar (Loop 195)', () => {
    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /aria-label="Collapse Inspector Panel"/);
    assert.match(inspectorSrc, /aria-label=\{`\$\{c\.name\} phase \$\{ph\.start\.slice\(0, 7\)\} to \$\{ph\.end\.slice\(0, 7\)\}: \$\{ph\.statusLabel\}`\}/);
    assert.match(inspectorSrc, /aria-current=\{isCur \? 'step' : undefined\}/);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /aria-current=\{isActive \? 'step' : undefined\}/);
    assert.match(sidebarSrc, /aria-label="Filter battles, years, and commanders"/);
    assert.match(sidebarSrc, /aria-label="Clear event search"/);
    assert.match(sidebarSrc, /aria-pressed=\{eventTheater === f\.id\}/);
    assert.match(sidebarSrc, /aria-pressed=\{onlyMajorEvents\}/);
    assert.match(sidebarSrc, /aria-label="Search military units and commanders"/);
    assert.match(sidebarSrc, /aria-label="Clear unit search"/);
    assert.match(sidebarSrc, /aria-pressed=\{unitBranch === f\.id\}/);

    const tlSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
      'utf8'
    );
    assert.match(tlSrc, /aria-label="Step back 7 days"/);
    assert.match(tlSrc, /aria-label="Step forward 7 days"/);
  });

  it('adds active-chapter scrollIntoView, [ / ] shortcut tooltips, OOB active/total breakdown + selected unit highlight, and .war-fade-in transitions (Loop 220)', () => {
    const sample = { unit: MILITARY_UNITS[0], lon: 0, lat: 0, status: 'moving' as const, headingDeg: 0, isMoving: true, note: '', trail: [] };
    assert.deepEqual(computeOobBreakdown([{ sampled: sample }, { sampled: null }, { sampled: sample }]), {
      active: 2,
      total: 3,
    });
    assert.deepEqual(computeOobBreakdown([{ sampled: null }, { sampled: null }]), {
      active: 0,
      total: 2,
    });
    assert.deepEqual(computeOobBreakdown([]), { active: 0, total: 0 });

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /chapterBtnRefs\.current\[activeChapter\.id\]\?\.scrollIntoView\?\.\(/);
    assert.match(sidebarSrc, /behavior:\s*reducedMotion \? 'auto' : 'smooth'/);
    assert.match(sidebarSrc, /title="Previous Lesson Chapter \(Shortcut: \[\)"/);
    assert.match(sidebarSrc, /title="Next Lesson Chapter \(Shortcut: \]\)"/);
    assert.match(sidebarSrc, /\{oobBreakdown\.active\}<\/strong> active \/ \{oobBreakdown\.total\} total/);
    assert.match(sidebarSrc, /aria-current=\{isUnitSelected \? 'true' : undefined\}/);
    assert.match(sidebarSrc, /war-panel war-fade-in/);

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /war-panel war-fade-in/);

    const tmSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
      'utf8'
    );
    assert.match(tmSrc, /no-print war-panel war-fade-in/);

    const dispatchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/DispatchToast.tsx'),
      'utf8'
    );
    assert.match(dispatchSrc, /no-print absolute left-1\/2 -translate-x-1\/2/);
    assert.match(dispatchSrc, /war-panel war-fade-in/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /selectedUnitId=\{selected\?\.kind === 'unit' \? selected\.data\.id : null\}/);
  });

  it('formats study citations for all 9 dossier kinds and renders accessible Fate Bar phase summary (Loop 246)', () => {
    const dday = parseDateToDay('1944-06-06');
    // Negative control: null selection returns empty string cleanly
    assert.equal(formatDossierCitation(null, dday), '');

    const allNine = [
      { kind: 'country' as const, data: COUNTRIES[0] },
      { kind: 'unit' as const, data: MILITARY_UNITS[0] },
      { kind: 'battle' as const, data: BATTLE_EVENTS.find((b) => !b.casualties) ?? BATTLE_EVENTS[0] },
      { kind: 'fortification' as const, data: FORTIFICATIONS[0] },
      { kind: 'air' as const, data: AIR_OPERATIONS[0] },
      { kind: 'naval' as const, data: NAVAL_ROUTES[0] },
      { kind: 'postwar_zone' as const, data: POSTWAR_ZONES[0] },
      { kind: 'island' as const, data: PACIFIC_ISLAND_NODES[0] },
      { kind: 'landmark' as const, data: TACTICAL_LANDMARKS[0] },
    ];
    for (const entity of allNine) {
      const citation = formatDossierCitation(entity, dday);
      assert.ok(citation.length > 40, `Expected non-empty citation for ${entity.kind}`);
      assert.match(citation, /Source: BELLUM/, `Citation for ${entity.kind} must include BELLUM attribution`);
    }

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /aria-label="Copy dossier facts and citation"/);
    assert.match(inspectorSrc, /Phase \{activePhaseIdx \+ 1\} of \{c\.phases\.length\}/);
    assert.match(inspectorSrc, /focus-visible:ring-2 focus-visible:ring-\[#ffe082\]/);
  });

  it('links all 24 glossary terms to valid chapters and computes live category counts (Loop 249)', () => {
    const chapterIds = new Set(CLASSROOM_CHAPTERS.map((c) => c.id));
    for (const entry of WWII_GLOSSARY) {
      assert.ok(
        chapterIds.has(entry.chapterId),
        `Glossary term "${entry.term}" points to invalid chapterId "${entry.chapterId}"`
      );
    }

    const fullCounts = computeGlossaryCategoryCounts(WWII_GLOSSARY, '');
    assert.equal(fullCounts.all, WWII_GLOSSARY.length);
    assert.equal(
      fullCounts.doctrine +
        fullCounts.diplomacy +
        fullCounts.intelligence +
        fullCounts.homefront +
        fullCounts.postwar,
      fullCounts.all
    );

    const ultraCounts = computeGlossaryCategoryCounts(WWII_GLOSSARY, 'enigma');
    assert.ok(ultraCounts.all >= 1 && ultraCounts.intelligence >= 1);
    // Negative control: nonsense query yields zero across all categories
    const emptyCounts = computeGlossaryCategoryCounts(WWII_GLOSSARY, 'zzzz-nonexistent');
    assert.equal(emptyCounts.all, 0);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /\{cat\.label\} \(\{glossaryCounts\[cat\.id\]\}\)/);
    assert.match(sidebarSrc, /Jump to Ch\. \{linkedCh\.number\} →/);
  });

  it('hands focus synchronously to toolsTriggerRef before Quiz/Help/Tab close and traps Escape + focus inside Map Pin inline editor (Loop 255)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    // Synchronous focus handback before opening Quiz/Help or Tab-closing so useFocusTrap never captures document.body
    assert.match(topBarSrc, /toolsTriggerRef\.current\?\.focus\(\);\s*onToggleQuiz\(\);\s*closeToolsMenu\(false\);/);
    assert.match(topBarSrc, /toolsTriggerRef\.current\?\.focus\(\);\s*onOpenHelp\(\);\s*closeToolsMenu\(false\);/);
    assert.match(topBarSrc, /if \(e\.key === 'Tab'\)\s*\{\s*toolsTriggerRef\.current\?\.focus\(\);\s*setToolsMenuOpen\(false\);/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    // Wrapper-level Escape trap with preventDefault + stopPropagation + closePinEditor focus restoration
    assert.match(
      mapSrc,
      /onKeyDown=\{\(e\) => \{\s*if \(e\.key === 'Escape'\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*closePinEditor\(pin\.id\);/
    );
    assert.match(mapSrc, /editPinInputRef\.current\?\.focus\(\)/);
    assert.match(mapSrc, /editPinBtnRefs\.current\[pinId\]\?\.focus\(\)/);
    assert.match(mapSrc, /ref=\{editPinInputRef\}/);
    assert.match(mapSrc, /editPinBtnRefs\.current\[pin\.id\] = el/);
  });

  it('auto-opens matched Glossary <details> on Search jump and fixes Colorblind Fate Bar non-occupied fill (Loop 256)', () => {
    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /const \[expandedGlossaryTerm, setExpandedGlossaryTerm\] = useState<string \| null>\(null\);/);
    assert.match(sidebarSrc, /setExpandedGlossaryTerm\(focusedGlossaryTerm\.term\);/);
    assert.match(sidebarSrc, /open=\{expandedGlossaryTerm === entry\.term\}/);
    assert.match(sidebarSrc, /onToggle=\{\(e\) => \{/);

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    // Colorblind non-occupied Fate Bar phases must use getAlignmentFill(ph.alignment, palette), never getCountryBaseFill
    assert.doesNotMatch(inspectorSrc, /getCountryBaseFill\(c\.id, palette\)/);
    assert.match(inspectorSrc, /:\s*getAlignmentFill\(ph\.alignment, palette\);/);
  });

  it('adds inset Fate Bar focus ring, phase list aria-current, Track Camera aria-pressed, and polite Copy Citation feedback (Loop 275)', () => {
    assert.deepEqual(resolveCopyCitationFeedback('idle'), { label: 'Copy', announcement: '' });
    assert.deepEqual(resolveCopyCitationFeedback('copied'), {
      label: 'Copied',
      announcement: 'Dossier facts and citation copied to clipboard.',
    });
    assert.deepEqual(resolveCopyCitationFeedback('unavailable'), {
      label: 'Blocked',
      announcement: 'Clipboard access blocked. Copy citation manually.',
    });

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    // 1. Inset focus ring prevents overflow-hidden clipping on Country Fate Bar segments
    assert.match(inspectorSrc, /focus-visible:ring-2 focus-visible:ring-\[#ffe082\] focus-visible:ring-inset/);
    // 2. Both Fate Bar segments and Country phase list cards expose aria-current={isCur ? 'step' : undefined}
    const ariaCurrentMatches = inspectorSrc.match(/aria-current=\{isCur \? 'step' : undefined\}/g) || [];
    assert.equal(ariaCurrentMatches.length, 2, 'Expected aria-current on both Fate Bar segments and phase list buttons');
    // 3. Track Camera toggle exposes aria-pressed
    assert.match(
      inspectorSrc,
      /onClick=\{\(\) => onToggleTrackUnit\(u\.id\)\}\s*aria-pressed=\{trackedUnitId === u\.id\}/
    );
    // 4. Polite live region + no cryptic 'No Clip' text
    assert.match(inspectorSrc, /role="status" aria-live="polite" className="sr-only"/);
    assert.doesNotMatch(inspectorSrc, /No Clip/);
  });

  it('respects reducedMotion via ref on Glossary search jump scrollIntoView without re-triggering on toggle (Loop 278)', () => {
    assert.equal(resolveSidebarScrollBehavior(true), 'auto');
    assert.equal(resolveSidebarScrollBehavior(false), 'smooth');

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /const reducedMotionRef = useRef<boolean>\(reducedMotion\);\s*reducedMotionRef\.current = reducedMotion;/);

    const effIdx = sidebarSrc.indexOf('if (!focusedGlossaryTerm) return;');
    const effEnd = sidebarSrc.indexOf('exportNoticeTimerRef', effIdx);
    assert.ok(effIdx > 0 && effEnd > effIdx);
    const effBlock = sidebarSrc.slice(effIdx, effEnd);
    assert.match(
      effBlock,
      /behavior:\s*resolveSidebarScrollBehavior\(reducedMotionRef\.current\)/
    );
    // Negative control: dependency array stays strictly [focusedGlossaryTerm] so toggling reducedMotion never re-scrolls
    assert.match(effBlock, /\}, \[focusedGlossaryTerm\]\);/);
    assert.doesNotMatch(effBlock, /behavior:\s*'smooth'/);
  });

  it('supports tokenized multi-word cross-field queries in Events, OOB Units, and Glossary filters while preserving exact ISO date tokens (Loop 280)', () => {
    const events = BATTLE_EVENTS.map((b) => ({ b, day: parseDateToDay(b.date) }));
    const units = MILITARY_UNITS.map((u) => ({ u, sampled: null }));

    // 1. Cross-field event queries: name + year and name + ISO year-month
    const normandy1944 = filterSidebarEvents(events, {
      query: 'Normandy 1944',
      theater: 'all',
      onlyMajor: false,
    });
    assert.ok(normandy1944.some((e) => e.b.id === 'ev-dday'), 'Expected Normandy 1944 to match D-Day');

    const normandyJune = filterSidebarEvents(events, {
      query: 'Normandy 1944-06',
      theater: 'all',
      onlyMajor: false,
    });
    assert.ok(normandyJune.some((e) => e.b.id === 'ev-dday'));
    // Exact ISO date token "1944-06" (including wrapped punctuation) matches June 1944 and NOT Jan 6, 1944
    assert.equal(matchesTokenizedQuery('1944-06', ['1944-01-06', 'Winter Battle']), false);
    assert.equal(matchesTokenizedQuery('1944-06', ['1944-06-06', 'Normandy']), true);
    assert.equal(matchesTokenizedQuery('(1944-06),', ['1944-06-06', 'Normandy']), true);

    // 2. Cross-field OOB unit query, hyphenated codes, diacritics, and separator tokens
    const pattonUnits = filterSidebarUnits(units, {
      query: 'Patton Third',
      branch: 'all',
      onlyActive: false,
    });
    assert.ok(
      pattonUnits.some((entry) => entry.u.commander.includes('Patton') && entry.u.name.includes('Third')),
      'Expected "Patton Third" to match across commander and unit name'
    );
    assert.equal(
      filterSidebarUnits(units, { query: 'Patton - Third', branch: 'all', onlyActive: false }).length,
      pattonUnits.length,
      'Delimiter-only separator token "-" must not break cross-field matches'
    );
    assert.ok(
      filterSidebarEvents(events, { query: 'D-Day 1944-06', theater: 'all', onlyMajor: false }).some(
        (e) => e.b.id === 'ev-dday'
      )
    );
    assert.ok(
      filterSidebarEvents(events, { query: 'bor-komorowski 1944', theater: 'all', onlyMajor: false }).length >= 1,
      'Multi-word diacritic query must match Polish commanders + year'
    );
    assert.ok(
      filterSidebarUnits(units, { query: 'donitz', branch: 'all', onlyActive: false }).length >= 1,
      'Diacritic-folded commander query must match Dönitz'
    );
    assert.equal(matchesTokenizedQuery('B-29 Marianas', ['XX Bomber Command (B-29)', 'Marianas']), true);
    assert.equal(matchesTokenizedQuery('JN-25 Midway', ['Magic / JN-25 Decrypt', 'Midway']), true);

    // 3. Cross-field Glossary query & ASCII-hyphen vs Unicode en-dash year spans (e.g. Vichy 1940–1944)
    const intelEnigma = filterGlossaryEntries(WWII_GLOSSARY, 'Enigma intelligence', 'all');
    assert.ok(intelEnigma.length >= 1, 'Expected "Enigma intelligence" to match across definition and category');
    const vichyYears = filterGlossaryEntries(WWII_GLOSSARY, 'Vichy 1940-1944', 'all');
    assert.ok(vichyYears.length >= 1, 'ASCII hyphen year span 1940-1944 must match en-dash 1940–1944 in Glossary');

    // 4. Negative controls: mismatched second token or non-delimiter symbols yield 0; whitespace/pure delimiters preserve all
    assert.equal(
      filterSidebarEvents(events, { query: 'Normandy 1939', theater: 'all', onlyMajor: false }).length,
      0
    );
    assert.equal(
      filterSidebarUnits(units, { query: 'Patton Yamato', branch: 'all', onlyActive: false }).length,
      0
    );
    assert.equal(filterGlossaryEntries(WWII_GLOSSARY, '???', 'all').length, 0);
    assert.equal(filterGlossaryEntries(WWII_GLOSSARY, '---', 'all').length, WWII_GLOSSARY.length);
    assert.equal(filterGlossaryEntries(WWII_GLOSSARY, '   ', 'all').length, WWII_GLOSSARY.length);
  });

  it('elevates TopBar above z-40 QuickStartTour/QuizModal, handles Escape & quizOpen auto-close, and fits 320–375px phones without overflow (Loop 287)', () => {
    const topBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TopBar.tsx'), 'utf8');
    const tourSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickStartTour.tsx'), 'utf8');
    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuizModal.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    // TopBar z-[42] sits strictly above z-40 QuickStartTour/QuizModal and below z-[45] shareToast / z-50 modals
    assert.match(topBarSrc, /<header className="war-panel absolute top-2\.5 left-3 right-3 z-\[42\] h-12 rounded-xl px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-2"/);
    assert.match(tourSrc, /\bz-40\b/);
    assert.match(quizSrc, /\bz-40\b/);
    assert.match(appSrc, /\bz-\[45\]/);

    // Auto-close tools menu when Quiz opens and handle Escape directly inside menu even when QuizModal aria-modal is active
    assert.match(topBarSrc, /if \(quizOpen\)\s*\{\s*setToolsMenuOpen\(false\);\s*\}/);
    assert.match(
      topBarSrc,
      /if \(e\.key === 'Escape'\)\s*\{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*closeToolsMenu\(true\);\s*return;\s*\}/
    );

    // Narrow 320–375px phone fit: BELLUM wordmark hides below 400px while keeping compact control gaps
    assert.match(topBarSrc, /leading-none hidden min-\[400px\]:block/);
    assert.match(topBarSrc, /flex items-center gap-1 sm:gap-1\.5 shrink-0/);
  });

  it('transfers focus on TacticalMinimap user toggles, restores QuickStartTour focus safely, and wraps tour CTAs (Loop 303)', () => {
    const connectedBtn = { isConnected: true, focus: () => {} };
    const detachedBtn = { isConnected: false, focus: () => {} };
    assert.equal(shouldRestoreTourFocus(connectedBtn, false), true);
    // Negative controls: foreground modal, detached node, or null skip focus restore cleanly
    assert.equal(shouldRestoreTourFocus(connectedBtn, true), false);
    assert.equal(shouldRestoreTourFocus(detachedBtn, false), false);
    assert.equal(shouldRestoreTourFocus(null, false), false);

    const miniSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'),
      'utf8'
    );
    assert.match(miniSrc, /const userToggledRef = useRef\(false\);/);
    assert.match(miniSrc, /if \(!userToggledRef\.current\) return;/);
    assert.match(miniSrc, /minimizeBtnRef\.current\?\.focus\(\)/);
    assert.match(miniSrc, /expandBtnRef\.current\?\.focus\(\)/);
    assert.match(miniSrc, /userToggledRef\.current = true;\s*setExpanded\(false\);/);
    assert.match(miniSrc, /userToggledRef\.current = true;\s*setExpanded\(true\);/);

    const tourSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/QuickStartTour.tsx'),
      'utf8'
    );
    assert.match(tourSrc, /previouslyFocusedRef\.current = document\.activeElement;/);
    assert.match(tourSrc, /shouldRestoreTourFocus\(prev, hasModal\)/);
    assert.match(tourSrc, /if \(step === 1\) focusNextOnStep0Ref\.current = true;/);
    assert.match(tourSrc, /nextBtnRef\.current\?\.focus\(\)/);
    assert.match(tourSrc, /flex flex-wrap items-center justify-between gap-2 pt-1/);
    assert.match(tourSrc, /flex items-center gap-1\.5 shrink-0 ml-auto/);
  });

  it('adds explicit aria-label to SearchModal combobox and colorblind (dashed) suffix parity to TelemetryBar Axis Powers (Loop 304)', () => {
    // Telemetry palette check: axisAirDash is set in colorblind mode and omitted in classic mode
    assert.ok(Boolean(getTelemetryPaletteColors('colorblind').axisAirDash));
    assert.equal(Boolean(getTelemetryPaletteColors('classic').axisAirDash), false);

    const searchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SearchModal.tsx'),
      'utf8'
    );
    const comboboxMatch = searchSrc.match(/<input[\s\S]*?role="combobox"[\s\S]*?\/>/);
    assert.ok(comboboxMatch, 'Expected <input role="combobox"> in SearchModal.tsx');
    assert.match(comboboxMatch[0], /aria-label="Search battles, units, commanders, nations, forts, or jump to a WWII date"/);

    const telemetrySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
      'utf8'
    );
    assert.match(
      telemetrySrc,
      /Axis Powers\{pal\.axisAirDash \? ' \(dashed\)' : ''\}/
    );
  });
});
