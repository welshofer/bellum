import { useEffect, useRef } from 'react';
import { BattleEvent, ClassroomChapter } from '../types/ww2';
import { BATTLE_EVENTS } from '../data/operations';
import { MAX_DAY, parseDateToDay } from '../utils/time';
import { playDispatch } from '../utils/sound';

const MAJOR_DISPATCH_EVENTS = BATTLE_EVENTS.filter((b) => b.importance === 3)
  .map((b) => ({ b, day: parseDateToDay(b.date) }))
  .sort((a, b) => a.day - b.day);

interface UseTimelinePlaybackOptions {
  currentDay: number;
  dayRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  speedDaysPerSec: number;
  loopChapter: boolean;
  activeChapter: ClassroomChapter;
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
  setCurrentDay,
  setIsPlaying,
  setActiveDispatch,
}: UseTimelinePlaybackOptions): void {
  const lastDispatchCheckDayRef = useRef<number>(currentDay);
  const dispatchTimerRef = useRef<number>(0);

  // Trigger Live War Dispatch Toast when crossing Tier-3 turning points during playback
  useEffect(() => {
    const prevDay = lastDispatchCheckDayRef.current;
    lastDispatchCheckDayRef.current = currentDay;
    if (!isPlaying || currentDay <= prevDay || currentDay - prevDay > 45) return;

    const crossed = MAJOR_DISPATCH_EVENTS.find(
      (ev) => ev.day > prevDay && ev.day <= currentDay
    );
    if (crossed) {
      playDispatch();
      setActiveDispatch(crossed.b);
      window.clearTimeout(dispatchTimerRef.current);
      dispatchTimerRef.current = window.setTimeout(() => {
        setActiveDispatch(null);
      }, 4800);
    }
  }, [currentDay, isPlaying, setActiveDispatch]);

  useEffect(() => () => {
    window.clearTimeout(dispatchTimerRef.current);
  }, []);

  // Smooth 60fps Playback Loop: updates dayRef every frame (zero lag on Canvas!)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;
    const chStart = parseDateToDay(activeChapter.jumpDate);
    const chEnd = parseDateToDay(activeChapter.endDate);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;
      let next = dayRef.current + dt * speedDaysPerSec;
      if (loopChapter && next >= chEnd) {
        next = chStart;
        dayRef.current = next;
        setCurrentDay(Math.floor(next));
      } else if (next >= MAX_DAY) {
        dayRef.current = MAX_DAY;
        setCurrentDay(MAX_DAY);
        setIsPlaying(false);
        return;
      } else {
        dayRef.current = next;
      }
      if (now - lastUiSync >= 66) {
        lastUiSync = now;
        setCurrentDay(Math.floor(next));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeChapter.endDate,
    activeChapter.jumpDate,
    dayRef,
    isPlaying,
    loopChapter,
    setCurrentDay,
    setIsPlaying,
    speedDaysPerSec,
  ]);
}
