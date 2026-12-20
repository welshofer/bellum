import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
import { resolveChapterForDay } from '../src/data/globalOperations';
import { findAdjacentBattleEvent } from '../src/components/TimelineBar';
import {
  MAJOR_DISPATCH_EVENTS,
  findCrossedDispatchEvent,
  resolvePlayStartDay,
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
