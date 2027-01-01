import { useEffect, useRef } from 'react';
import { BattleEvent, ClassroomChapter } from '../types/ww2';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../data/operations';
import { resolveChapterForDay } from '../data/globalOperations';
import { MAX_DAY, MIN_DAY, clamp, parseDateToDay } from '../utils/time';
import { playDispatch } from '../utils/sound';

export const MAJOR_DISPATCH_EVENTS = BATTLE_EVENTS.filter((b) => b.importance === 3)
  .map((b) => ({ b, day: parseDateToDay(b.date) }))
  .sort((a, b) => a.day - b.day);

/**
 * Resolves the starting day when the user initiates playback (via Space or Play button).
 * Wraps cleanly back to chapter start (when looping) or MIN_DAY when positioned at the end.
 */
export function resolvePlayStartDay(
  currentDay: number,
  loopChapter: boolean,
  activeChapter: Pick<ClassroomChapter, 'startDate' | 'endDate'>
): number | null {
  if (loopChapter) {
    const chStart = parseDateToDay(activeChapter.startDate);
    const chEnd = parseDateToDay(activeChapter.endDate);
    if (currentDay >= chEnd - 1 || currentDay < chStart) {
      return clamp(chStart, MIN_DAY, MAX_DAY);
    }
  }
  if (currentDay >= MAX_DAY - 1) {
    return MIN_DAY;
  }
  return null;
}

export interface PlaybackStepResult {
  nextDay: number;
  wrapped: boolean;
  reachedEnd: boolean;
}

/**
 * Snaps a fractional playback dayRef to an integer day within [MIN_DAY, MAX_DAY]
 * when playback transitions from playing to paused, keeping canvas & React UI in sync.
 */
export function snapPlaybackDay(day: number): number {
  if (!Number.isFinite(day)) return MIN_DAY;
  return clamp(Math.floor(day), MIN_DAY, MAX_DAY);
}

/**
 * Reconciles active chapter loop bounds when dayRef is externally mutated during
 * active playback (e.g., Chapter click, Search jump, or Timeline scrub before
 * React.startTransition commits activeChapter), preventing stale bounds from
 * wrapping the playhead back to the previous chapter.
 */
export function reconcileLoopBoundsForDay(
  day: number,
  prevTickDay: number,
  loopBounds: { start: number; end: number },
  maxFrameDelta: number,
  chapters: readonly ClassroomChapter[] = CLASSROOM_CHAPTERS
): { start: number; end: number } {
  if (!Number.isFinite(day) || chapters.length === 0) return loopBounds;
  const safeMaxDelta = Number.isFinite(maxFrameDelta) && maxFrameDelta >= 0 ? maxFrameDelta : 0;
  const externalJump = Number.isFinite(prevTickDay) && Math.abs(day - prevTickDay) > 0.5;
  const farOutside = day < loopBounds.start || day > loopBounds.end + Math.max(1, safeMaxDelta);
  if (!externalJump && !farOutside) {
    return loopBounds;
  }
  const ch = resolveChapterForDay(Math.floor(day), chapters as ClassroomChapter[]);
  return {
    start: parseDateToDay(ch.startDate),
    end: parseDateToDay(ch.endDate),
  };
}

/**
 * Pure per-frame playback integrator handling dt clamping, chapter looping, and MAX_DAY halt.
 */
export function stepPlaybackFrame(
  currentDay: number,
  dtSec: number,
  speedDaysPerSec: number,
  loopChapter: boolean,
  chStart: number,
  chEnd: number
): PlaybackStepResult {
  const safeCurrent = Number.isFinite(currentDay) ? currentDay : MIN_DAY;
  const safeDt = Number.isFinite(dtSec) ? Math.min(Math.max(0, dtSec), 0.1) : 0;
  const safeSpeed = Number.isFinite(speedDaysPerSec) && speedDaysPerSec > 0 ? speedDaysPerSec : 0;
  const safeStart = Number.isFinite(chStart) ? chStart : MIN_DAY;
  const safeEnd = Number.isFinite(chEnd) ? chEnd : MAX_DAY;
  const next = safeCurrent + safeDt * safeSpeed;
  if (loopChapter && next >= safeEnd) {
    return { nextDay: clamp(safeStart, MIN_DAY, MAX_DAY), wrapped: true, reachedEnd: false };
  }
  if (next >= MAX_DAY) {
    return { nextDay: MAX_DAY, wrapped: false, reachedEnd: true };
  }
  return { nextDay: clamp(next, MIN_DAY, MAX_DAY), wrapped: false, reachedEnd: false };
}

/**
 * Finds the first Tier-3 turning point crossed during normal forward playback.
 * Ignores backward jumps and manual multi-month leaps (> 45 days).
 */
export function findCrossedDispatchEvent(
  prevDay: number,
  currentDay: number,
  isPlaying: boolean
): BattleEvent | null {
  if (!isPlaying || currentDay <= prevDay || currentDay - prevDay > 45) return null;
  const crossed = MAJOR_DISPATCH_EVENTS.find(
    (ev) => ev.day > prevDay && ev.day <= currentDay
  );
  return crossed ? crossed.b : null;
}

/**
 * Determines whether an active War Dispatch toast became stale due to a manual or
 * non-continuous timeline jump (backward scrub, multi-month leap > 45 days, or any
 * date change while paused other than the playing -> paused integer-day flush).
 */
export function shouldClearActiveDispatchOnJump(
  prevDay: number,
  currentDay: number,
  isPlaying: boolean,
  isPauseFlush = false
): boolean {
  if (!Number.isFinite(prevDay) || !Number.isFinite(currentDay)) return true;
  if (currentDay === prevDay) return false;
  if (!isPlaying && !isPauseFlush) return true;
  return currentDay < prevDay || currentDay - prevDay > 45;
}

interface UseTimelinePlaybackOptions {
  currentDay: number;
  dayRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  speedDaysPerSec: number;
  loopChapter: boolean;
  activeChapter: ClassroomChapter;
  hasActiveDispatch?: boolean;
  dispatchPaused?: boolean;
  setCurrentDay: (day: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setActiveDispatch: (battle: BattleEvent | null) => void;
}

/**
 * Manages the smooth 60fps requestAnimationFrame playback loop (syncing React UI at ~15Hz),
 * chapter loop wrapping, and automatic Tier-3 turning-point dispatch toast triggers.
 */
export function useTimelinePlayback({
  currentDay,
  dayRef,
  isPlaying,
  speedDaysPerSec,
  loopChapter,
  activeChapter,
  hasActiveDispatch = false,
  dispatchPaused = false,
  setCurrentDay,
  setIsPlaying,
  setActiveDispatch,
}: UseTimelinePlaybackOptions): void {
  const lastDispatchCheckDayRef = useRef<number>(currentDay);
  const dispatchTimerRef = useRef<number>(0);
  const hasActiveDispatchRef = useRef<boolean>(hasActiveDispatch);
  hasActiveDispatchRef.current = hasActiveDispatch;
  const dispatchPausedRef = useRef<boolean>(dispatchPaused);
  dispatchPausedRef.current = dispatchPaused;
  const wasPlayingRef = useRef<boolean>(isPlaying);
  const pausedSnapDayRef = useRef<number | null>(null);
  const loopBoundsRef = useRef<{ start: number; end: number }>({
    start: parseDateToDay(activeChapter.startDate),
    end: parseDateToDay(activeChapter.endDate),
  });
  loopBoundsRef.current = {
    start: parseDateToDay(activeChapter.startDate),
    end: parseDateToDay(activeChapter.endDate),
  };

  // Flush fractional dayRef into both dayRef and React currentDay on playing -> paused transition
  useEffect(() => {
    if (wasPlayingRef.current && !isPlaying) {
      const snapped = snapPlaybackDay(dayRef.current);
      dayRef.current = snapped;
      pausedSnapDayRef.current = snapped !== lastDispatchCheckDayRef.current ? snapped : null;
      setCurrentDay(snapped);
    } else if (isPlaying) {
      pausedSnapDayRef.current = null;
    }
    wasPlayingRef.current = isPlaying;
  }, [dayRef, isPlaying, setCurrentDay]);

  // Pause auto-dismiss when playback pauses, dispatch is hovered/focused, or manually dismissed
  useEffect(() => {
    if (!isPlaying || dispatchPaused || !hasActiveDispatch) {
      if (dispatchTimerRef.current) {
        window.clearTimeout(dispatchTimerRef.current);
        dispatchTimerRef.current = 0;
      }
      return;
    }
    if (hasActiveDispatch && !dispatchTimerRef.current) {
      dispatchTimerRef.current = window.setTimeout(() => {
        dispatchTimerRef.current = 0;
        setActiveDispatch(null);
      }, 4800);
    }
  }, [dispatchPaused, hasActiveDispatch, isPlaying, setActiveDispatch]);

  // Trigger Live War Dispatch Toast when crossing Tier-3 turning points during playback
  useEffect(() => {
    const prevDay = lastDispatchCheckDayRef.current;
    lastDispatchCheckDayRef.current = currentDay;
    const isPauseFlush =
      !isPlaying &&
      currentDay !== prevDay &&
      pausedSnapDayRef.current !== null &&
      currentDay === pausedSnapDayRef.current;
    if (currentDay !== prevDay) {
      pausedSnapDayRef.current = null;
    }
    const crossed = findCrossedDispatchEvent(prevDay, currentDay, isPlaying);
    if (crossed) {
      playDispatch();
      setActiveDispatch(crossed);
      window.clearTimeout(dispatchTimerRef.current);
      dispatchTimerRef.current = 0;
      if (!dispatchPausedRef.current) {
        dispatchTimerRef.current = window.setTimeout(() => {
          dispatchTimerRef.current = 0;
          setActiveDispatch(null);
        }, 4800);
      }
    } else if (
      hasActiveDispatchRef.current &&
      shouldClearActiveDispatchOnJump(prevDay, currentDay, isPlaying, isPauseFlush)
    ) {
      window.clearTimeout(dispatchTimerRef.current);
      dispatchTimerRef.current = 0;
      setActiveDispatch(null);
    }
  }, [currentDay, isPlaying, setActiveDispatch]);

  useEffect(() => () => {
    window.clearTimeout(dispatchTimerRef.current);
    dispatchTimerRef.current = 0;
  }, []);

  // Smooth 60fps Playback Loop: updates dayRef every frame (zero lag on Canvas, zero chapter-boundary rAF restarts!)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    let prevTickDay = dayRef.current;

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      if (loopChapter) {
        const maxFrameDelta =
          (Number.isFinite(speedDaysPerSec) && speedDaysPerSec > 0 ? speedDaysPerSec : 0) * 0.1;
        loopBoundsRef.current = reconcileLoopBoundsForDay(
          dayRef.current,
          prevTickDay,
          loopBoundsRef.current,
          maxFrameDelta
        );
      }
      const { start: chStart, end: chEnd } = loopBoundsRef.current;
      const step = stepPlaybackFrame(
        dayRef.current,
        dt,
        speedDaysPerSec,
        loopChapter,
        chStart,
        chEnd
      );
      dayRef.current = step.nextDay;
      prevTickDay = step.nextDay;
      if (step.wrapped) {
        setCurrentDay(Math.floor(step.nextDay));
      } else if (step.reachedEnd) {
        setCurrentDay(MAX_DAY);
        setIsPlaying(false);
        return;
      } else if (now - lastUiSync >= 66) {
        lastUiSync = now;
        setCurrentDay(Math.floor(step.nextDay));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [dayRef, isPlaying, loopChapter, setCurrentDay, setIsPlaying, speedDaysPerSec]);
}
