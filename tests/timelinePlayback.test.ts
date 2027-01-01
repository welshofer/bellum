import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../src/data/operations';
import { resolveChapterForDay } from '../src/data/globalOperations';
import {
  computeDispatchToastPaused,
  formatDispatchAnnouncement,
} from '../src/components/DispatchToast';
import {
  TIMELINE_YEAR_TICKS,
  findAdjacentBattleEvent,
  findNearestMilestonePinIndex,
  isMobileAnchorYear,
  layoutMilestonePins,
  parseClampedDateInput,
  parseInRangeDateInput,
  resolveActiveSpeedOption,
  resolveMilestonePinFocusIndex,
  resolvePinTooltipAlign,
} from '../src/components/TimelineBar';
import {
  MAJOR_DISPATCH_EVENTS,
  findCrossedDispatchEvent,
  reconcileLoopBoundsForDay,
  resolvePlayStartDay,
  shouldClearActiveDispatchOnJump,
  snapPlaybackDay,
  stepPlaybackFrame,
} from '../src/hooks/useTimelinePlayback';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

test('resolvePlayStartDay wraps at MAX_DAY and respects chapter loop bounds', () => {
  const ch4 = CLASSROOM_CHAPTERS[3];
  const ch4Start = parseDateToDay(ch4.startDate);
  const ch4End = parseDateToDay(ch4.endDate);

  assert.equal(resolvePlayStartDay(MAX_DAY, false, ch4), MIN_DAY);
  assert.equal(resolvePlayStartDay(MAX_DAY - 0.5, false, ch4), MIN_DAY);
  assert.equal(resolvePlayStartDay(parseDateToDay('1944-06-06'), false, ch4), null);

  // When chapter loop is active and playhead sits at end of chapter, wrap to chapter startDate (not jumpDate)
  assert.equal(resolvePlayStartDay(ch4End, true, ch4), ch4Start);
  assert.equal(resolvePlayStartDay(ch4Start + 10, true, ch4), null);
});

test('all 14 chapters partition [MIN_DAY, MAX_DAY] contiguously without overlap so Ch 6 & Ch 7 loop cleanly (FUNC-6)', () => {
  assert.equal(parseDateToDay(CLASSROOM_CHAPTERS[0].startDate), MIN_DAY);
  assert.equal(parseDateToDay(CLASSROOM_CHAPTERS[CLASSROOM_CHAPTERS.length - 1].endDate), MAX_DAY);
  for (let i = 0; i < CLASSROOM_CHAPTERS.length; i++) {
    const ch = CLASSROOM_CHAPTERS[i];
    const s = parseDateToDay(ch.startDate);
    const e = parseDateToDay(ch.endDate);
    assert.ok(s < e, `Chapter ${ch.id} must have startDate < endDate`);
    // Every day inside [startDate, endDate] must resolve back to the SAME chapter (no loop escape)
    assert.equal(resolveChapterForDay(s, CLASSROOM_CHAPTERS).id, ch.id);
    assert.equal(resolveChapterForDay(e, CLASSROOM_CHAPTERS).id, ch.id);
    if (i > 0) {
      const prevEnd = parseDateToDay(CLASSROOM_CHAPTERS[i - 1].endDate);
      assert.equal(s, prevEnd + 1, `Chapter ${ch.id} must start exactly 1 day after ${CLASSROOM_CHAPTERS[i - 1].id}`);
    }
  }
});

test('stepPlaybackFrame clamps large dt spikes, loops chapters, and halts at MAX_DAY', () => {
  const chStart = parseDateToDay('1944-06-01');
  const chEnd = parseDateToDay('1944-08-31');

  // Huge 5-second tab-switch dt must clamp to 0.1s
  const normal = stepPlaybackFrame(chStart, 5.0, 20, false, chStart, chEnd);
  assert.equal(normal.nextDay, chStart + 2);
  assert.equal(normal.wrapped, false);
  assert.equal(normal.reachedEnd, false);

  // Looping past chEnd wraps cleanly to chStart
  const looped = stepPlaybackFrame(chEnd - 0.5, 0.1, 16, true, chStart, chEnd);
  assert.equal(looped.nextDay, chStart);
  assert.equal(looped.wrapped, true);
  assert.equal(looped.reachedEnd, false);

  // Negative control: without restarting before MAX_DAY, stepping from MAX_DAY halts immediately
  const halted = stepPlaybackFrame(MAX_DAY, 0.05, 16, false, chStart, chEnd);
  assert.equal(halted.nextDay, MAX_DAY);
  assert.equal(halted.reachedEnd, true);
});

test('findCrossedDispatchEvent triggers on Tier-3 crossing during playback and ignores jumps/paused state', () => {
  assert.ok(MAJOR_DISPATCH_EVENTS.length > 5);
  const dday = MAJOR_DISPATCH_EVENTS.find((e) => e.b.date === '1944-06-06');
  assert.ok(dday, 'D-Day should be a Tier-3 dispatch event');

  const hit = findCrossedDispatchEvent(dday.day - 2, dday.day + 1, true);
  assert.equal(hit?.id, dday.b.id);

  // Paused -> never triggers
  assert.equal(findCrossedDispatchEvent(dday.day - 2, dday.day + 1, false), null);
  // Backward scrub -> never triggers
  assert.equal(findCrossedDispatchEvent(dday.day + 2, dday.day - 1, true), null);
  // Large manual leap (> 45 days) -> never triggers
  assert.equal(findCrossedDispatchEvent(dday.day - 60, dday.day + 1, true), null);
});

test('snapPlaybackDay floors fractional playback dayRef and clamps to [MIN_DAY, MAX_DAY] (STAB-2)', () => {
  // Simulate 120 d/s (8x) advancing ~6.36 days in 53ms after last 66ms React sync
  const baseDay = parseDateToDay('1944-06-06');
  const stepped = stepPlaybackFrame(baseDay, 0.053, 120, false, MIN_DAY, MAX_DAY);
  assert.ok(!Number.isInteger(stepped.nextDay), 'Active playback should advance fractionally');

  const snapped = snapPlaybackDay(stepped.nextDay);
  assert.ok(Number.isInteger(snapped), 'Snapped pause day must be strictly integer');
  assert.equal(snapped, Math.floor(stepped.nextDay));
  assert.equal(snapped, baseDay + 6);

  // Bounds clamping
  assert.equal(snapPlaybackDay(MIN_DAY - 5.2), MIN_DAY);
  assert.equal(snapPlaybackDay(MAX_DAY + 3.9), MAX_DAY);
});

test('findAdjacentBattleEvent never skips consecutive-day events and TimelineBar elevates pins with ARIA states (USE-6)', () => {
  const trinityDay = parseDateToDay('1945-07-16');
  const potsdamDay = parseDateToDay('1945-07-17');

  const nextFromTrinity = findAdjacentBattleEvent(trinityDay, 1);
  assert.equal(nextFromTrinity?.e.id, 'ev-potsdam', 'Next Major Event from Trinity (1945-07-16) must land on Potsdam (1945-07-17)');
  assert.equal(nextFromTrinity?.d, potsdamDay);

  const prevFromPotsdam = findAdjacentBattleEvent(potsdamDay, -1);
  assert.equal(prevFromPotsdam?.e.id, 'ev-trinity-test-1945', 'Previous Major Event from Potsdam must land on Trinity');
  assert.equal(prevFromPotsdam?.d, trinityDay);

  // Fractional day on Trinity still advances cleanly to Potsdam
  assert.equal(findAdjacentBattleEvent(trinityDay + 0.8, 1)?.e.id, 'ev-potsdam');

  const timelineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'), 'utf8');
  assert.match(timelineSrc, /h-3 pointer-events-none z-30/);
  assert.match(timelineSrc, /group-focus-visible:opacity-100/);
  assert.match(timelineSrc, /aria-label=\{`Loop Active Chapter/);
  assert.match(timelineSrc, /aria-pressed=\{active\}/);
});

test('reconcileLoopBoundsForDay rebinds external chapter jumps and guided modes clear loopChapter (FUNC-15)', () => {
  const ch3 = CLASSROOM_CHAPTERS[2];
  const ch10 = CLASSROOM_CHAPTERS[9];
  const ch3Bounds = { start: parseDateToDay(ch3.startDate), end: parseDateToDay(ch3.endDate) };
  const ch10Bounds = { start: parseDateToDay(ch10.startDate), end: parseDateToDay(ch10.endDate) };

  // External jump from Ch 3 to D-Day (Ch 10) while playing & looping must rebind immediately to Ch 10
  const dday = parseDateToDay('1944-06-06');
  const rebound = reconcileLoopBoundsForDay(dday, ch3Bounds.start + 15, ch3Bounds, 1.6);
  assert.deepEqual(rebound, ch10Bounds);
  const stepAfterJump = stepPlaybackFrame(dday, 0.05, 16, true, rebound.start, rebound.end);
  assert.equal(stepAfterJump.wrapped, false);
  assert.ok(stepAfterJump.nextDay > dday);

  // External backward jump from Ch 10 to Ch 3 rebinds cleanly to Ch 3
  const reboundBack = reconcileLoopBoundsForDay(ch3Bounds.start + 10, dday, ch10Bounds, 1.6);
  assert.deepEqual(reboundBack, ch3Bounds);

  // Negative control: normal continuous playback approaching ch3End (day === prevTickDay) keeps Ch 3 bounds and wraps!
  const nearEnd = ch3Bounds.end - 0.3;
  const kept = reconcileLoopBoundsForDay(nearEnd, nearEnd, ch3Bounds, 1.6);
  assert.deepEqual(kept, ch3Bounds);
  const wrapped = stepPlaybackFrame(nearEnd, 0.05, 16, true, kept.start, kept.end);
  assert.equal(wrapped.wrapped, true);
  assert.equal(wrapped.nextDay, ch3Bounds.start);

  // Guided multi-chapter modes clear loopChapter in App.tsx while manual Play preserves it
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  for (const fnName of ['handlePlayUnitOdyssey', 'handleReplayBattle', 'handleToggleStoryMode']) {
    const startIdx = appSrc.indexOf(`const ${fnName} =`);
    assert.ok(startIdx > 0, `Expected ${fnName} in App.tsx`);
    const body = appSrc.slice(startIdx, startIdx + 900);
    assert.match(body, /setLoopChapter\(false\)/, `${fnName} must clear loopChapter`);
  }
  const playIdx = appSrc.indexOf('const handleTogglePlay =');
  assert.doesNotMatch(appSrc.slice(playIdx, playIdx + 400), /setLoopChapter\(false\)/);
});

test('snapPlaybackDay and stepPlaybackFrame recover safely from NaN and non-finite inputs (STAB-12)', () => {
  assert.equal(snapPlaybackDay(Number.NaN), MIN_DAY);
  assert.equal(snapPlaybackDay(Number.POSITIVE_INFINITY), MIN_DAY);
  assert.equal(snapPlaybackDay(Number.NEGATIVE_INFINITY), MIN_DAY);

  const nanStep = stepPlaybackFrame(Number.NaN, 0.05, 16, false, MIN_DAY, MAX_DAY);
  assert.ok(Number.isFinite(nanStep.nextDay) && nanStep.nextDay >= MIN_DAY && nanStep.nextDay <= MAX_DAY);
  const nanDt = stepPlaybackFrame(MIN_DAY + 100, Number.NaN, 16, false, MIN_DAY, MAX_DAY);
  assert.equal(nanDt.nextDay, MIN_DAY + 100);
});

test('useTimelinePlayback clears dispatch timers on pause, hover/focus, and manual dismiss without leaving orphan timeouts (USE-17)', () => {
  const playbackSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useTimelinePlayback.ts'),
    'utf8'
  );
  assert.match(playbackSrc, /if \(!isPlaying \|\| dispatchPaused \|\| !hasActiveDispatch\)/);
  assert.match(playbackSrc, /if \(!dispatchPausedRef\.current\)/);
  assert.match(playbackSrc, /if \(hasActiveDispatch && !dispatchTimerRef\.current\)/);
});

test('aligns initial speedDaysPerSec to 2x preset, formats custom Story paces, and edge-clamps pin tooltips (USE-18)', () => {
  assert.deepEqual(resolveActiveSpeedOption(16), { matchedLabel: '2×', customLabel: null });
  assert.deepEqual(resolveActiveSpeedOption(1.5), { matchedLabel: '0.5×', customLabel: null });
  assert.deepEqual(resolveActiveSpeedOption(120), { matchedLabel: '8×', customLabel: null });
  // Custom chapter/Story Mode pace reports custom badge instead of blank active state
  assert.deepEqual(resolveActiveSpeedOption(24), { matchedLabel: null, customLabel: '24 d/s' });
  assert.deepEqual(resolveActiveSpeedOption(12), { matchedLabel: null, customLabel: '12 d/s' });

  // Edge-clamping pin tooltips
  assert.equal(resolvePinTooltipAlign(0.5), 'left');
  assert.equal(resolvePinTooltipAlign(11.9), 'left');
  assert.equal(resolvePinTooltipAlign(92.4), 'right');
  assert.equal(resolvePinTooltipAlign(88.1), 'right');
  // Negative control: mid-timeline pins stay centered
  assert.equal(resolvePinTooltipAlign(50), 'center');
  assert.equal(resolvePinTooltipAlign(12), 'center');
  assert.equal(resolvePinTooltipAlign(88), 'center');

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /useState<number>\(16\)/);
});

test('clears stale War Dispatch toasts and dispatchPaused across manual jumps, scrubs, quiz, and Story Mode (Loop 181)', () => {
  const base = parseDateToDay('1942-11-19');
  // Backward scrub while playing -> stale
  assert.equal(shouldClearActiveDispatchOnJump(base, base - 5, true), true);
  // Multi-month forward leap (> 45d) while playing -> stale
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 90, true), true);
  // Any date change while paused -> stale
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 2, false), true);
  assert.equal(shouldClearActiveDispatchOnJump(base, base - 1, false), true);
  // Non-finite dates -> safe clear
  assert.equal(shouldClearActiveDispatchOnJump(Number.NaN, base, true), true);

  // Negative controls: normal forward playback steps (1..45 days) and unchanged day stay visible
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 1, true), false);
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 45, true), false);
  assert.equal(shouldClearActiveDispatchOnJump(base, base, false), false);
  assert.equal(shouldClearActiveDispatchOnJump(base, base, true), false);

  const playbackSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useTimelinePlayback.ts'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(playbackSrc, /shouldClearActiveDispatchOnJump\(prevDay, currentDay, isPlaying, isPauseFlush\)/);

  for (const fnName of ['setDayBoth', 'handleToggleStoryMode', 'handleToggleQuiz']) {
    const startIdx = appSrc.indexOf(`const ${fnName} =`);
    assert.ok(startIdx > 0, `Expected ${fnName} in App.tsx`);
    assert.match(appSrc.slice(startIdx, startIdx + 320), /clearActiveDispatch\(\)/, `${fnName} must clear activeDispatch and dispatchPaused`);
  }
});

test('includes 1937 on TimelineBar year ticks, preserves iconic mobile WWII anchor years, and enlarges pin hit targets (Loop 206)', () => {
  assert.ok(
    TIMELINE_YEAR_TICKS.includes(1937),
    'Desktop year ticks must include 1937 (Second Sino-Japanese War)'
  );
  const mobileShown = TIMELINE_YEAR_TICKS.filter((yr) => isMobileAnchorYear(yr));
  assert.deepEqual(
    mobileShown,
    [1939, 1941, 1943, 1945],
    'Mobile timeline must explicitly display iconic WWII anchor years (alongside pinned 1931)'
  );
  // Negative control: intermediate years stay hidden below sm so mobile labels never overlap
  for (const yr of [1934, 1936, 1937, 1938, 1940, 1942, 1944, 1946]) {
    assert.equal(isMobileAnchorYear(yr), false, `${yr} should stay hidden on <640px mobile`);
  }

  const timelineSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(timelineSrc, /w-3\.5 h-3\.5 flex flex-col items-center justify-center/);
});

test('deconflicts clustered June 1944 and August 1945 milestone pins in layoutMilestonePins while keeping isolated pins exact (Loop 256)', () => {
  const realMajor = BATTLE_EVENTS.filter((e) => e.importance === 3)
    .map((ev) => ({
      id: ev.id,
      pct: ((parseDateToDay(ev.date) - MIN_DAY) / (MAX_DAY - MIN_DAY)) * 100,
    }))
    .sort((a, b) => a.pct - b.pct);
  const laid = layoutMilestonePins(realMajor);
  assert.equal(laid.length, realMajor.length);

  // June 1944 cluster: D-Day, Saipan, and Bagration must have separated displayPct + alternating stagger
  const dday = laid.find((p) => p.id === 'ev-dday')!;
  const saipan = laid.find((p) => p.id === 'ev-saipan-phil-sea')!;
  const bagration = laid.find((p) => p.id === 'ev-bagration')!;
  assert.ok(dday && saipan && bagration);
  assert.ok(saipan.displayPct - dday.displayPct >= 0.79, 'D-Day and Saipan must be >=0.8% apart');
  assert.ok(bagration.displayPct - saipan.displayPct >= 0.79, 'Saipan and Bagration must be >=0.8% apart');
  assert.ok(bagration.displayPct - dday.displayPct >= 1.58, 'D-Day and Bagration must not overlap hitboxes');
  assert.notEqual(dday.stagger, saipan.stagger, 'Adjacent cluster pins must occupy opposite vertical lanes');
  assert.notEqual(saipan.stagger, bagration.stagger);

  // Negative control: isolated pins (>1.2% from neighbors) remain at exact pct with stagger=0
  const synthetic = layoutMilestonePins([
    { id: 'solo-1', pct: 12.5 },
    { id: 'solo-2', pct: 38.2 },
    { id: 'solo-3', pct: 74.0 },
  ]);
  for (const p of synthetic) {
    assert.equal(p.displayPct, p.pct);
    assert.equal(p.stagger, 0);
  }
});

test('adds TimelineBar Chapter Quick-Jump popover and ArrowLeft/ArrowRight milestone pin navigation (Loop 247)', () => {
  assert.equal(resolveMilestonePinFocusIndex(0, 12, 'ArrowRight'), 1);
  assert.equal(resolveMilestonePinFocusIndex(11, 12, 'ArrowRight'), 11);
  assert.equal(resolveMilestonePinFocusIndex(5, 12, 'ArrowLeft'), 4);
  assert.equal(resolveMilestonePinFocusIndex(0, 12, 'ArrowLeft'), 0);
  assert.equal(resolveMilestonePinFocusIndex(6, 12, 'Home'), 0);
  assert.equal(resolveMilestonePinFocusIndex(2, 12, 'End'), 11);

  // Negative controls: unrelated keys and empty pin list return null cleanly
  assert.equal(resolveMilestonePinFocusIndex(3, 12, 'Escape'), null);
  assert.equal(resolveMilestonePinFocusIndex(3, 12, ' '), null);
  assert.equal(resolveMilestonePinFocusIndex(0, 0, 'ArrowRight'), null);

  const timelineSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(timelineSrc, /aria-label="Jump to WWII Classroom Chapter"/);
  assert.match(timelineSrc, /Quick-jump chapter menu/);
  assert.match(timelineSrc, /resolveMilestonePinFocusIndex\(pinIdx, majorPins\.length, e\.key\)/);
  assert.match(timelineSrc, /useDismissablePopover\(chapterMenuOpen, closeChapterMenu, chapterPopoverRefs\)/);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /onSelectChapter=\{handleSelectChapter\}/);
});

test('preserves active War Dispatch toast across playing-to-paused day flush while clearing manual paused jumps (Loop 261)', () => {
  const base = parseDateToDay('1944-06-06');
  // Forward pause-flush snap (e.g. 1..45 days ahead since last 66ms UI sync) keeps toast readable while paused
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 1, false, true), false);
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 6, false, true), false);

  // Negative controls: manual paused scrub/step (isPauseFlush=false), backward wrap, or >45d leap still clear toast
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 1, false, false), true);
  assert.equal(shouldClearActiveDispatchOnJump(base, base - 1, false, true), true);
  assert.equal(shouldClearActiveDispatchOnJump(base, base + 46, false, true), true);
  assert.equal(shouldClearActiveDispatchOnJump(Number.NaN, base, false, true), true);

  const playbackSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useTimelinePlayback.ts'),
    'utf8'
  );
  assert.match(playbackSrc, /pausedSnapDayRef\.current = snapped !== lastDispatchCheckDayRef\.current \? snapped : null/);
  assert.match(playbackSrc, /pausedSnapDayRef\.current = null/);
  assert.match(playbackSrc, /shouldClearActiveDispatchOnJump\(prevDay, currentDay, isPlaying, isPauseFlush\)/);
});

test('holds local draftDate in TimelineBar Quick Date Picker so mid-typing years never snap back to 1931 (Loop 288)', () => {
  // Partial / mid-typing years while entering '1944-06-06' return null from parseInRangeDateInput
  assert.equal(parseInRangeDateInput('0001-06-06'), null);
  assert.equal(parseInRangeDateInput('0019-06-06'), null);
  assert.equal(parseInRangeDateInput('0194-06-06'), null);
  assert.equal(parseInRangeDateInput('1931-08-31'), null);
  assert.equal(parseInRangeDateInput('1947-01-01'), null);
  assert.equal(parseInRangeDateInput('1944-02-31'), null);
  assert.equal(parseInRangeDateInput(''), null);

  // In-range dates live-commit immediately across [MIN_DAY, MAX_DAY]
  assert.equal(parseInRangeDateInput('1931-09-01'), MIN_DAY);
  assert.equal(parseInRangeDateInput('1944-06-06'), parseDateToDay('1944-06-06'));
  assert.equal(parseInRangeDateInput('1946-12-31'), MAX_DAY);

  // Negative control: parseClampedDateInput still clamps explicit out-of-range commits on Enter / blur
  assert.equal(parseClampedDateInput('1920-01-01'), MIN_DAY);
  assert.equal(parseClampedDateInput('1955-01-01'), MAX_DAY);
  assert.equal(parseClampedDateInput('1944-02-31'), null);

  const tlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  const inputMatch = tlSrc.match(/<input\s+type="date"[\s\S]*?\/>/);
  assert.ok(inputMatch, 'Expected <input type="date"> in TimelineBar.tsx');
  const inputTag = inputMatch[0];
  assert.match(inputTag, /value=\{draftDate\}/);
  assert.match(inputTag, /parseInRangeDateInput\(/);
  assert.match(inputTag, /onBlur=/);
  assert.match(inputTag, /commitDraftDate\(e\.currentTarget\.value\)/);
  assert.match(tlSrc, /const commitDraftDate = useCallback/);
  assert.match(tlSrc, /parseClampedDateInput\(rawValue\)/);
});

test('uses roving tabindex across TimelineBar milestone pins with findNearestMilestonePinIndex (Loop 289)', () => {
  const samplePins = [
    { day: parseDateToDay('1931-09-18') },
    { day: parseDateToDay('1939-09-01') },
    { day: parseDateToDay('1944-06-06') },
    { day: parseDateToDay('1945-09-02') },
  ];
  assert.equal(findNearestMilestonePinIndex(samplePins, parseDateToDay('1931-09-01')), 0);
  assert.equal(findNearestMilestonePinIndex(samplePins, parseDateToDay('1940-01-01')), 1);
  assert.equal(findNearestMilestonePinIndex(samplePins, parseDateToDay('1944-06-10')), 2);
  assert.equal(findNearestMilestonePinIndex(samplePins, parseDateToDay('1946-12-31')), 3);
  // Negative controls: empty list and non-finite day resolve safely to 0
  assert.equal(findNearestMilestonePinIndex([], parseDateToDay('1944-06-06')), 0);
  assert.equal(findNearestMilestonePinIndex(samplePins, Number.NaN), 0);

  const tlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
    'utf8'
  );
  assert.match(tlSrc, /findNearestMilestonePinIndex\(majorPins, currentDay\)/);
  assert.match(tlSrc, /tabIndex=\{pinIdx === activePinIdx \? 0 : -1\}/);
  assert.match(tlSrc, /onFocus=\{\(\) => setFocusedPinIdx\(pinIdx\)\}/);
  assert.match(tlSrc, /setFocusedPinIdx\(nextIdx\);\s*pinBtnRefs\.current\[nextIdx\]\?\.focus\(\)/);
  assert.match(tlSrc, /setFocusedPinIdx\(null\)/);
});

test('tracks DispatchToast hover and focus independently and keeps sr-only aria-live region mounted (Loop 292)', () => {
  // Independent hover/focus state: mouse leave while focused stays paused, blur while hovered stays paused
  assert.equal(computeDispatchToastPaused(true, false), true);
  assert.equal(computeDispatchToastPaused(false, true), true);
  assert.equal(computeDispatchToastPaused(true, true), true);
  // Negative control: unpauses only when neither hovered nor focused
  assert.equal(computeDispatchToastPaused(false, false), false);

  // Screen-reader announcement formatting
  const dday = BATTLE_EVENTS.find((b) => b.id === 'ev-dday')!;
  const msg = formatDispatchAnnouncement(dday);
  assert.ok(msg.includes('War Dispatch') && msg.includes(dday.date) && msg.includes(dday.name));
  assert.equal(formatDispatchAnnouncement(null), '');

  const toastSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DispatchToast.tsx'),
    'utf8'
  );
  // Live region mounts unconditionally outside `{battle && (` without duplicating role="status" on the visual card
  const statusMatches = toastSrc.match(/role="status"/g) || [];
  assert.equal(statusMatches.length, 1, 'Expected exactly one persistent role="status" live region');
  assert.match(
    toastSrc,
    /<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">/
  );
  assert.doesNotMatch(toastSrc, /if \(!battle\) return null;/);
  assert.match(toastSrc, /if \(!battle\)\s*\{[\s\S]*?hoveredRef\.current = false;[\s\S]*?focusedRef\.current = false;/);
});
