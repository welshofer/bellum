import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Pause,
  Play,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { ClassroomChapter } from '../types/ww2';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../data/operations';
import { buildWarIntensityProfile, intensityToColor } from '../utils/timelineHeatmap';
import {
  PopoverDismissReason,
  shouldRestoreFocusOnDismiss,
  useDismissablePopover,
} from '../hooks/useDismissablePopover';
import {
  MAX_DATE_STR,
  MAX_DAY,
  MIN_DATE_STR,
  MIN_DAY,
  TOTAL_DAYS,
  clamp,
  formatDayISO,
  formatDayLong,
  formatDayShort,
  getWarPhase,
  parseDateToDay,
  parseStrictISODateToDay,
} from '../utils/time';

/**
 * Parses a YYYY-MM-DD value from the Quick Date Picker input and clamps it
 * strictly within [MIN_DAY, MAX_DAY], returning null for incomplete or invalid dates.
 */
export function parseClampedDateInput(value: string): number | null {
  const parsed = parseStrictISODateToDay(value);
  if (parsed === null) return null;
  return clamp(parsed, MIN_DAY, MAX_DAY);
}

/**
 * Parses a YYYY-MM-DD value from the Quick Date Picker ONLY when it falls strictly
 * within [MIN_DAY, MAX_DAY]. Returns null for incomplete/invalid strings or out-of-range
 * mid-typing years (e.g. '0194-06-06' while typing '1944') so live onChange never snaps
 * the timeline back to 1931 before the user finishes typing the 4th digit.
 */
export function parseInRangeDateInput(value: string): number | null {
  const parsed = parseStrictISODateToDay(value);
  if (parsed === null || parsed < MIN_DAY || parsed > MAX_DAY) return null;
  return parsed;
}

/**
 * Resolves keyboard arrow/Home/End navigation across turning-point milestone pins
 * on the timeline scrubber, clamping safely at [0, total - 1].
 */
export function resolveMilestonePinFocusIndex(
  currentIdx: number,
  total: number,
  key: string
): number | null {
  if (total <= 0) return null;
  const safeIdx = clamp(Math.trunc(currentIdx), 0, total - 1);
  if (key === 'ArrowRight') return Math.min(total - 1, safeIdx + 1);
  if (key === 'ArrowLeft') return Math.max(0, safeIdx - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}

/**
 * Finds the index of the turning-point milestone pin closest chronologically to currentDay
 * so roving tabindex lands keyboard focus near the active date on entry.
 */
export function findNearestMilestonePinIndex(
  pins: readonly { day: number }[],
  currentDay: number
): number {
  if (pins.length === 0) return 0;
  const safeDay = Number.isFinite(currentDay) ? currentDay : MIN_DAY;
  let bestIdx = 0;
  let bestDist = Math.abs(pins[0].day - safeDay);
  for (let i = 1; i < pins.length; i++) {
    const dist = Math.abs(pins[i].day - safeDay);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface TimelineBarProps {
  currentDay: number;
  onChangeDay: (day: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedDaysPerSec: number;
  onChangeSpeed: (s: number) => void;
  onSelectBattleDate: (battleId: string) => void;
  onSelectChapter?: (ch: ClassroomChapter) => void;
  presentationMode: boolean;
  activeChapter: ClassroomChapter;
  loopChapter: boolean;
  onToggleLoopChapter: () => void;
  onHeightChange?: (heightPx: number) => void;
}

const SPEED_OPTIONS = [
  { label: '0.5×', daysPerSec: 1.5, title: 'Slow-Mo (1.5 days/sec — ideal for Blitzkrieg, Pearl Harbor, D-Day & Bulge)' },
  { label: '1×', daysPerSec: 5, title: 'Detailed Campaign Pace (5 days/sec)' },
  { label: '2×', daysPerSec: 16, title: 'Standard Lecture Pace (16 days/sec)' },
  { label: '4×', daysPerSec: 45, title: 'Fast Overview (1.5 months/sec)' },
  { label: '8×', daysPerSec: 120, title: 'Full Global Timelapse (~4 months/sec)' },
];

/**
 * Resolves the active speed preset label or a formatted custom pace badge
 * when Documentary Story Mode or a chapter sets a non-preset playback speed.
 */
export function resolveActiveSpeedOption(speedDaysPerSec: number): {
  matchedLabel: string | null;
  customLabel: string | null;
} {
  const safeSpeed = Number.isFinite(speedDaysPerSec) && speedDaysPerSec > 0 ? speedDaysPerSec : 16;
  const matched = SPEED_OPTIONS.find((opt) => Math.abs(safeSpeed - opt.daysPerSec) < 0.5);
  if (matched) {
    return { matchedLabel: matched.label, customLabel: null };
  }
  const rounded = Number.isInteger(safeSpeed) ? String(safeSpeed) : safeSpeed.toFixed(1);
  return { matchedLabel: null, customLabel: `${rounded} d/s` };
}

/**
 * Edge-clamps turning-point pin tooltips near the 1931 and 1946 ends of the timeline
 * so hover/focus labels never clip outside the viewport.
 */
export function resolvePinTooltipAlign(pct: number): 'left' | 'center' | 'right' {
  if (!Number.isFinite(pct)) return 'center';
  if (pct < 12) return 'left';
  if (pct > 88) return 'right';
  return 'center';
}

const QUICK_DATE_CHIPS = [
  { label: 'Mukden ’31', iso: '1931-09-18' },
  { label: 'Poland ’39', iso: '1939-09-01' },
  { label: 'Blitzkrieg ’40', iso: '1940-05-10' },
  { label: 'Barbarossa ’41', iso: '1941-06-22' },
  { label: 'Pearl Harbor', iso: '1941-12-07' },
  { label: 'Midway ’42', iso: '1942-06-04' },
  { label: 'Stalingrad', iso: '1942-11-19' },
  { label: 'D-Day ’44', iso: '1944-06-06' },
  { label: 'V-E Day', iso: '1945-05-08' },
  { label: 'V-J Day', iso: '1945-09-02' },
];

export const TIMELINE_YEAR_TICKS = [
  1934, 1936, 1937, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945, 1946,
] as const;

const MOBILE_ANCHOR_YEARS = new Set<number>([1939, 1941, 1943, 1945]);

/**
 * Shows iconic WWII milestone years (1939, 1941, 1943, 1945 alongside pinned 1931)
 * on narrow mobile screens (<640px) instead of hiding all odd years.
 */
export function isMobileAnchorYear(yr: number): boolean {
  return MOBILE_ANCHOR_YEARS.has(yr);
}

const YEAR_TICKS_PCT = TIMELINE_YEAR_TICKS.map((yr) => ({
  yr,
  pct: ((parseDateToDay(`${yr}-01-01`) - MIN_DAY) / TOTAL_DAYS) * 100,
}));

const WAR_HEATMAP = buildWarIntensityProfile(BATTLE_EVENTS, 64);

const CHAPTER_NOTCHES_PCT = CLASSROOM_CHAPTERS.slice(1).map((ch) => ({
  id: ch.id,
  pct: ((parseDateToDay(ch.startDate) - MIN_DAY) / TOTAL_DAYS) * 100,
}));

const ERA_SEGMENTS_PCT = [
  { start: '1931-09-01', end: '1937-07-07', color: '#c4833b', label: 'Manchuria & Axis Rise' },
  { start: '1937-07-07', end: '1939-09-01', color: '#d4a353', label: 'China War & Munich' },
  { start: '1939-09-01', end: '1941-12-07', color: '#c84b4b', label: 'Europe & Africa Aflame' },
  { start: '1941-12-07', end: '1943-02-02', color: '#a82832', label: 'Global Total War' },
  { start: '1943-02-02', end: '1944-06-06', color: '#4784bd', label: 'Tide Turns' },
  { start: '1944-06-06', end: '1945-09-03', color: '#2b7bd6', label: 'Allied Victory' },
  { start: '1945-09-03', end: '1946-12-31', color: '#7e6bc4', label: 'Post-War World' },
].map((seg) => {
  const sPct = ((parseDateToDay(seg.start) - MIN_DAY) / TOTAL_DAYS) * 100;
  const ePct = ((parseDateToDay(seg.end) - MIN_DAY) / TOTAL_DAYS) * 100;
  return { ...seg, sPct, wPct: ePct - sPct };
});

const SORTED_BATTLES = [...BATTLE_EVENTS]
  .map((e) => ({ e, d: parseDateToDay(e.date) }))
  .sort((a, b) => a.d - b.d);

export interface MilestonePinInput {
  id: string;
  pct: number;
}

/**
 * Spreads tightly clustered milestone pins (<1.2% apart, e.g. June 1944 D-Day/Saipan/Bagration
 * and August 1945 Hiroshima/Manchuria/V-J Day) onto alternating vertical lanes (-6px / +5px)
 * with subtle horizontal deconfliction so every pin's hitbox is individually clickable without
 * swallowing neighbors, while well-separated pins stay at their exact chronological pct & stagger=0.
 */
export function layoutMilestonePins<T extends MilestonePinInput>(
  sortedPins: readonly T[],
  clusterGapPct = 1.2,
  minStepPct = 0.8
): (T & { displayPct: number; stagger: number })[] {
  const out: (T & { displayPct: number; stagger: number })[] = [];
  let i = 0;
  while (i < sortedPins.length) {
    let j = i + 1;
    while (j < sortedPins.length && sortedPins[j].pct - sortedPins[j - 1].pct < clusterGapPct) {
      j += 1;
    }
    const count = j - i;
    if (count === 1) {
      const p = sortedPins[i];
      out.push({ ...p, displayPct: p.pct, stagger: 0 });
    } else {
      const cluster = sortedPins.slice(i, j);
      const rawSpan = cluster[count - 1].pct - cluster[0].pct;
      const neededSpan = (count - 1) * minStepPct;
      const mid = (cluster[0].pct + cluster[count - 1].pct) * 0.5;
      const halfSpan = Math.max(rawSpan, neededSpan) * 0.5;
      const startPct = clamp(mid - halfSpan, 0.6, Math.max(0.6, 99.4 - halfSpan * 2));
      const step = count > 1 ? Math.max(minStepPct, rawSpan / (count - 1)) : 0;
      for (let k = 0; k < count; k++) {
        const p = cluster[k];
        const displayPct = clamp(startPct + k * step, 0.5, 99.5);
        const stagger = k % 2 === 0 ? -6 : 5;
        out.push({ ...p, displayPct, stagger });
      }
    }
    i = j;
  }
  return out;
}

/**
 * Finds the next (+1) or previous (-1) chronological battle event strictly after/before
 * the floored current timeline day without skipping consecutive-day turning points.
 */
export function findAdjacentBattleEvent(
  currentDay: number,
  dir: -1 | 1,
  sortedBattles: readonly { e: (typeof BATTLE_EVENTS)[number]; d: number }[] = SORTED_BATTLES
): { e: (typeof BATTLE_EVENTS)[number]; d: number } | null {
  const cur = Number.isFinite(currentDay) ? Math.floor(currentDay) : MIN_DAY;
  if (dir === 1) {
    return sortedBattles.find((x) => x.d > cur) ?? null;
  }
  for (let i = sortedBattles.length - 1; i >= 0; i--) {
    if (sortedBattles[i].d < cur) return sortedBattles[i];
  }
  return null;
}

export const TimelineBar: React.FC<TimelineBarProps> = React.memo(({
  currentDay,
  onChangeDay,
  isPlaying,
  onTogglePlay,
  speedDaysPerSec,
  onChangeSpeed,
  onSelectBattleDate,
  onSelectChapter,
  presentationMode,
  activeChapter,
  loopChapter,
  onToggleLoopChapter,
  onHeightChange,
}) => {
  const dockRef = useRef<HTMLElement>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [chapterMenuOpen, setChapterMenuOpen] = useState(false);
  const pinStripRef = useRef<HTMLDivElement>(null);
  const pinBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focusedPinIdx, setFocusedPinIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = dockRef.current;
    if (!el || !onHeightChange) return;
    const report = () => {
      const rect = el.getBoundingClientRect();
      const extraSafeBottom =
        typeof window !== 'undefined'
          ? Math.max(0, Math.round(window.innerHeight - rect.bottom - 12))
          : 0;
      onHeightChange(Math.ceil(rect.height) + extraSafeBottom);
    };
    report();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(report);
      ro.observe(el);
    }
    window.addEventListener('resize', report);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [onHeightChange, presentationMode]);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const dateTriggerRef = useRef<HTMLButtonElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const wasDatePickerOpenRef = useRef<boolean>(false);
  const restoreDateFocusRef = useRef<boolean>(true);
  const suppressBlurCommitRef = useRef<boolean>(false);
  const currentIso = formatDayISO(currentDay);
  const [draftDate, setDraftDate] = useState<string>(currentIso);
  const datePopoverRefs = useMemo(() => [datePickerRef, dateTriggerRef], []);
  const closeDatePicker = useCallback((reason: PopoverDismissReason) => {
    suppressBlurCommitRef.current = true;
    restoreDateFocusRef.current = shouldRestoreFocusOnDismiss(reason);
    setDatePickerOpen(false);
  }, []);
  useDismissablePopover(datePickerOpen, closeDatePicker, datePopoverRefs);

  useEffect(() => {
    if (!datePickerOpen) {
      setDraftDate(currentIso);
      return;
    }
    const isInputFocused =
      typeof document !== 'undefined' && document.activeElement === dateInputRef.current;
    if (!isInputFocused) {
      setDraftDate(currentIso);
    }
  }, [currentIso, datePickerOpen]);

  const commitDraftDate = useCallback(
    (rawValue: string) => {
      if (rawValue === currentIso) return;
      const clamped = parseClampedDateInput(rawValue);
      if (clamped !== null) {
        setDraftDate(formatDayISO(clamped));
        if (clamped !== Math.floor(currentDay)) {
          onChangeDay(clamped);
        }
      } else {
        setDraftDate(currentIso);
      }
    },
    [currentDay, currentIso, onChangeDay]
  );

  const chapterMenuRef = useRef<HTMLDivElement>(null);
  const chapterTriggerRef = useRef<HTMLButtonElement>(null);
  const activeChapterBtnRef = useRef<HTMLButtonElement>(null);
  const wasChapterMenuOpenRef = useRef<boolean>(false);
  const restoreChapterFocusRef = useRef<boolean>(true);
  const chapterPopoverRefs = useMemo(() => [chapterMenuRef, chapterTriggerRef], []);
  const closeChapterMenu = useCallback((reason: PopoverDismissReason) => {
    restoreChapterFocusRef.current = shouldRestoreFocusOnDismiss(reason);
    setChapterMenuOpen(false);
  }, []);
  useDismissablePopover(chapterMenuOpen, closeChapterMenu, chapterPopoverRefs);

  useEffect(() => {
    if (chapterMenuOpen) {
      wasChapterMenuOpenRef.current = true;
      restoreChapterFocusRef.current = true;
      const rafId = window.requestAnimationFrame(() => activeChapterBtnRef.current?.focus());
      return () => window.cancelAnimationFrame(rafId);
    }
    if (wasChapterMenuOpenRef.current) {
      wasChapterMenuOpenRef.current = false;
      const shouldRestore = restoreChapterFocusRef.current;
      restoreChapterFocusRef.current = true;
      if (shouldRestore) {
        const rafId = window.requestAnimationFrame(() => chapterTriggerRef.current?.focus());
        return () => window.cancelAnimationFrame(rafId);
      }
    }
  }, [chapterMenuOpen]);

  useEffect(() => {
    if (datePickerOpen) {
      wasDatePickerOpenRef.current = true;
      restoreDateFocusRef.current = true;
      suppressBlurCommitRef.current = false;
      const rafId = window.requestAnimationFrame(() => dateInputRef.current?.focus());
      return () => window.cancelAnimationFrame(rafId);
    }
    if (wasDatePickerOpenRef.current) {
      wasDatePickerOpenRef.current = false;
      const shouldRestore = restoreDateFocusRef.current;
      restoreDateFocusRef.current = true;
      if (shouldRestore) {
        const rafId = window.requestAnimationFrame(() => dateTriggerRef.current?.focus());
        return () => window.cancelAnimationFrame(rafId);
      }
    }
  }, [datePickerOpen]);
  const [hoverPreview, setHoverPreview] = useState<{ pct: number; day: number; nearest?: string } | null>(null);
  const speedStatus = resolveActiveSpeedOption(speedDaysPerSec);

  const phase = getWarPhase(currentDay);
  const progressPct = ((currentDay - MIN_DAY) / TOTAL_DAYS) * 100;

  const chapterWindowPct = useMemo(() => {
    const s = ((parseDateToDay(activeChapter.startDate) - MIN_DAY) / TOTAL_DAYS) * 100;
    const e = ((parseDateToDay(activeChapter.endDate) - MIN_DAY) / TOTAL_DAYS) * 100;
    return { left: clamp(s, 0, 100), width: clamp(e - s, 0.5, 100 - s) };
  }, [activeChapter.endDate, activeChapter.startDate]);

  const majorPins = useMemo(() => {
    const raw = BATTLE_EVENTS.filter((e) => e.importance === 3)
      .map((ev) => {
        const d = parseDateToDay(ev.date);
        return {
          ...ev,
          day: d,
          pct: ((d - MIN_DAY) / TOTAL_DAYS) * 100,
        };
      })
      .sort((a, b) => a.day - b.day);
    return layoutMilestonePins(raw);
  }, []);

  const nearestPinIdx = useMemo(
    () => findNearestMilestonePinIndex(majorPins, currentDay),
    [majorPins, currentDay]
  );
  const activePinIdx =
    focusedPinIdx !== null
      ? clamp(focusedPinIdx, 0, Math.max(0, majorPins.length - 1))
      : nearestPinIdx;

  const stepToAdjacentEvent = (dir: -1 | 1) => {
    const target = findAdjacentBattleEvent(currentDay, dir);
    if (target) {
      onChangeDay(target.d);
      onSelectBattleDate(target.e.id);
    }
  };

  const handleTrackHover = (e: React.PointerEvent<HTMLInputElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const hoverDay = Math.round(MIN_DAY + frac * TOTAL_DAYS);
    let nearest: string | undefined;
    let bestDist = 28;
    for (const item of SORTED_BATTLES) {
      const dist = Math.abs(item.d - hoverDay);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = item.e.shortName;
      }
    }
    setHoverPreview({ pct: frac * 100, day: hoverDay, nearest });
  };

  return (
    <footer
      ref={dockRef}
      aria-label="War timeline controls"
      className={`no-print war-panel absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-30 rounded-xl px-4 transition-all ${
        presentationMode ? 'py-2.5' : 'py-3'
      }`}
    >
      {/* Quick Date Picker Popover */}
      {datePickerOpen && (
        <div
          ref={datePickerRef}
          role="dialog"
          aria-label="Jump directly to any WWII date"
          className="war-panel absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-[330px] max-w-[calc(100vw-32px)] rounded-xl p-3 border border-[#d4a857]/45 shadow-2xl space-y-2.5 z-40"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#d4a857]">
              Jump Directly To Date
            </span>
            <button
              onMouseDown={() => {
                suppressBlurCommitRef.current = true;
              }}
              onClick={() => setDatePickerOpen(false)}
              className="text-[10px] font-mono-tech text-[#9aa6b5] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <input
            type="date"
            ref={dateInputRef}
            aria-label="Target WWII date (1931 to 1946)"
            min={MIN_DATE_STR}
            max={MAX_DATE_STR}
            value={draftDate}
            onFocus={() => {
              suppressBlurCommitRef.current = false;
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setDraftDate(nextVal);
              const nextDay = parseInRangeDateInput(nextVal);
              if (nextDay !== null) {
                onChangeDay(nextDay);
              }
            }}
            onBlur={(e) => {
              if (suppressBlurCommitRef.current) {
                suppressBlurCommitRef.current = false;
                setDraftDate(currentIso);
                return;
              }
              commitDraftDate(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                suppressBlurCommitRef.current = true;
                commitDraftDate(e.currentTarget.value);
                setDatePickerOpen(false);
              }
            }}
            className="w-full rounded-lg bg-[#0a111a] border border-white/15 px-2.5 py-1.5 font-mono-tech text-xs text-[#f7f2e7] focus:border-[#d4a857] focus:outline-none"
          />
          <div className="flex flex-wrap gap-1">
            {QUICK_DATE_CHIPS.map((chip) => (
              <button
                key={chip.iso}
                onMouseDown={() => {
                  suppressBlurCommitRef.current = true;
                }}
                onClick={() => {
                  onChangeDay(parseDateToDay(chip.iso));
                  setDatePickerOpen(false);
                }}
                className="px-2 py-0.5 rounded bg-[#141e2c] hover:bg-[#d4a857]/25 border border-white/10 hover:border-[#d4a857]/50 font-mono-tech text-[9.5px] text-[#dce4ee] hover:text-[#f8db93] transition cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Chapter Quick-Jump Popover (works in full-screen Presentation Mode too!) */}
      {chapterMenuOpen && (
        <div
          ref={chapterMenuRef}
          role="dialog"
          aria-label="Jump to WWII Classroom Chapter"
          className="war-panel absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-[350px] max-w-[calc(100vw-32px)] max-h-[60vh] flex flex-col rounded-xl p-2.5 border border-[#d4a857]/45 shadow-2xl z-40"
        >
          <div className="shrink-0 flex items-center justify-between px-1 pb-1.5 border-b border-white/10">
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#d4a857]">
              Jump to Chapter (1–{CLASSROOM_CHAPTERS.length})
            </span>
            <button
              type="button"
              onClick={() => setChapterMenuOpen(false)}
              className="text-[10px] font-mono-tech text-[#9aa6b5] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="mt-1.5 space-y-1 overflow-y-auto pr-0.5">
            {CLASSROOM_CHAPTERS.map((ch) => {
              const isCur = ch.id === activeChapter.id;
              return (
                <button
                  key={ch.id}
                  ref={isCur ? activeChapterBtnRef : undefined}
                  type="button"
                  aria-current={isCur ? 'step' : undefined}
                  onClick={() => {
                    if (onSelectChapter) {
                      onSelectChapter(ch);
                    } else {
                      onChangeDay(parseDateToDay(ch.jumpDate));
                    }
                    setChapterMenuOpen(false);
                  }}
                  className={`w-full text-left rounded-lg px-2.5 py-1.5 border transition cursor-pointer ${
                    isCur
                      ? 'bg-[#d4a857]/20 border-[#d4a857]/60 text-[#fff1cb]'
                      : 'bg-[#101824]/85 border-white/8 text-[#dde3ec] hover:border-[#d4a857]/45 hover:bg-[#162232]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                    <span className="text-[#d4a857] font-semibold">Ch. {ch.number}</span>
                    <span className="text-[#94a3b8]">{ch.dateRange}</span>
                  </div>
                  <div className="text-[11.5px] font-medium truncate mt-0.5">{ch.title}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 lg:gap-3 mb-2">
        {/* Left: Playback, Stepper & Chapter Loop */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            className="flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#e4ba6a] to-[#b88635] px-3.5 py-1.5 text-xs font-bold text-[#0c1118] shadow-lg hover:brightness-110 active:scale-95 transition cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
          </button>

          <div className="flex items-center rounded-lg border border-[#d4a857]/20 bg-[#0b111a]/70 p-0.5">
            <button
              onClick={() => stepToAdjacentEvent(-1)}
              title="Previous Major Event"
              aria-label="Previous Major Event"
              className="p-1.5 text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onChangeDay(Math.max(MIN_DAY, currentDay - 7))}
              title="Back 7 Days (Left Arrow)"
              aria-label="Step back 7 days"
              className="px-1.5 py-1 font-mono-tech text-[10px] text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              -7d
            </button>
            <button
              onClick={() => onChangeDay(Math.min(MAX_DAY, currentDay + 7))}
              title="Forward 7 Days (Right Arrow)"
              aria-label="Step forward 7 days"
              className="px-1.5 py-1 font-mono-tech text-[10px] text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              +7d
            </button>
            <button
              onClick={() => stepToAdjacentEvent(1)}
              title="Next Major Event"
              aria-label="Next Major Event"
              className="p-1.5 text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={onToggleLoopChapter}
            aria-pressed={loopChapter}
            aria-label={`Loop Active Chapter ${activeChapter.number} (${activeChapter.dateRange})`}
            title={`Loop Active Chapter Ch.${activeChapter.number} (${activeChapter.dateRange}) during playback · Shortcut: L`}
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              loopChapter
                ? 'border-[#d4a857]/65 bg-[#d4a857]/22 text-[#f8db93]'
                : 'border-white/10 bg-[#0b111a]/60 text-[#9ba6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => onChangeDay(MIN_DAY)}
            title="Reset to September 1, 1931 (Manchuria Crisis)"
            aria-label="Reset timeline to 1931"
            className="p-1.5 rounded-lg border border-white/10 bg-[#0b111a]/60 text-[#9ba6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Clickable Live Date, Chapter Quick-Jump & War Era Display */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            ref={dateTriggerRef}
            onMouseDown={() => {
              if (datePickerOpen) {
                suppressBlurCommitRef.current = true;
              }
            }}
            onClick={() => {
              if (chapterMenuOpen) {
                restoreChapterFocusRef.current = false;
                setChapterMenuOpen(false);
              }
              setDatePickerOpen((v) => !v);
            }}
            aria-haspopup="dialog"
            aria-expanded={datePickerOpen}
            title="Click to jump directly to any date (1931–1946)"
            className="group flex items-center gap-1.5 sm:gap-2 rounded-lg px-2 py-0.5 hover:bg-white/6 transition cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#d4a857]/80 group-hover:text-[#f8db93]" />
            <span className="font-mono-tech text-base lg:text-lg xl:text-xl font-semibold tracking-tight text-[#f7f2e7] leading-none">
              {formatDayLong(currentDay)}
            </span>
          </button>
          <button
            ref={chapterTriggerRef}
            type="button"
            onMouseDown={() => {
              if (datePickerOpen) {
                suppressBlurCommitRef.current = true;
              }
            }}
            onClick={() => {
              if (datePickerOpen) {
                suppressBlurCommitRef.current = true;
                restoreDateFocusRef.current = false;
                setDatePickerOpen(false);
              }
              setChapterMenuOpen((v) => !v);
            }}
            aria-haspopup="dialog"
            aria-expanded={chapterMenuOpen}
            aria-label={`Quick-jump chapter menu (Current: Chapter ${activeChapter.number}, ${activeChapter.title})`}
            title={`Chapter ${activeChapter.number}: ${activeChapter.title} (Click to jump chapters)`}
            className={`hidden sm:flex items-center gap-1 rounded-full px-2 py-1 border font-mono-tech text-[10px] font-semibold transition cursor-pointer ${
              chapterMenuOpen
                ? 'bg-[#d4a857]/25 border-[#d4a857]/65 text-[#ffe6a3]'
                : 'bg-[#0b111a]/75 border-[#d4a857]/30 text-[#e4c47a] hover:border-[#d4a857]/60 hover:text-[#ffe6a3]'
            }`}
          >
            <BookMarked className="w-3 h-3 shrink-0" />
            <span>Ch.{activeChapter.number}</span>
            <ChevronUp className={`w-3 h-3 transition-transform ${chapterMenuOpen ? 'rotate-180' : ''}`} />
          </button>
          <div
            className="hidden xl:flex items-center gap-2 rounded-full px-3 py-1 border text-[10px] font-mono-tech font-semibold tracking-wider uppercase"
            style={{
              backgroundColor: `${phase.color}22`,
              borderColor: `${phase.color}66`,
              color: '#f7f2e7',
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: phase.color }} />
            <span>{phase.label}</span>
          </div>
        </div>

        {/* Right: Playback Speed Controls */}
        <div className="flex items-center gap-1">
          <FastForward className="w-3.5 h-3.5 text-[#8d99a8] mr-1 hidden sm:block" />
          <div className="flex items-center rounded-lg border border-[#d4a857]/20 bg-[#0b111a]/70 p-0.5">
            {SPEED_OPTIONS.map((opt) => {
              const active = speedStatus.matchedLabel === opt.label;
              return (
                <button
                  key={opt.label}
                  onClick={() => onChangeSpeed(opt.daysPerSec)}
                  aria-pressed={active}
                  aria-label={`Playback speed ${opt.label}`}
                  title={opt.title}
                  className={`px-2 py-1 rounded-md font-mono-tech text-[10.5px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#d4a857]/25 text-[#f7d78c] border border-[#d4a857]/50'
                      : 'text-[#8c97a6] hover:text-[#e5dfd2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {speedStatus.customLabel && (
              <span
                title={`Custom chapter/story pace (${speedStatus.customLabel})`}
                className="ml-0.5 px-1.5 py-0.5 rounded bg-[#d4a857]/20 border border-[#d4a857]/45 font-mono-tech text-[9.5px] font-semibold text-[#f7d78c]"
              >
                {speedStatus.customLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Scrubber Bar with Era Color Segments, Chapter Loop Highlight & Turning-Point Pins */}
      <div className="relative pt-3 pb-4 select-none">
        {/* Live Scrubber Hover Date Preview Bubble */}
        {hoverPreview && (
          <div
            style={{ left: `${clamp(hoverPreview.pct, 6, 94)}%` }}
            className="pointer-events-none absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0c131d]/95 border border-[#d4a857]/55 px-2 py-0.5 font-mono-tech text-[10px] text-[#f7e7c4] shadow-xl z-40"
          >
            {formatDayShort(hoverPreview.day)}
            {hoverPreview.nearest ? ` · ${hoverPreview.nearest}` : ''}
          </div>
        )}

        {/* Turning-Point Milestone Pins */}
        <div
          ref={pinStripRef}
          role="group"
          aria-label="Major WWII turning-point milestones"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setFocusedPinIdx(null);
            }
          }}
          className="absolute top-0 left-0 right-0 h-3 pointer-events-none z-30"
        >
          {majorPins.map((pin, pinIdx) => {
            const isNear = Math.abs(currentDay - pin.day) < 16;
            const tooltipAlign = resolvePinTooltipAlign(pin.displayPct);
            const tooltipAlignClass =
              tooltipAlign === 'left'
                ? 'left-0'
                : tooltipAlign === 'right'
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2';
            return (
              <button
                key={pin.id}
                type="button"
                ref={(el) => {
                  pinBtnRefs.current[pinIdx] = el;
                }}
                tabIndex={pinIdx === activePinIdx ? 0 : -1}
                onFocus={() => setFocusedPinIdx(pinIdx)}
                onClick={() => {
                  setFocusedPinIdx(pinIdx);
                  onChangeDay(pin.day);
                  onSelectBattleDate(pin.id);
                }}
                onKeyDown={(e) => {
                  const nextIdx = resolveMilestonePinFocusIndex(pinIdx, majorPins.length, e.key);
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setFocusedPinIdx(nextIdx);
                  pinBtnRefs.current[nextIdx]?.focus();
                }}
                aria-label={`Jump to ${pin.shortName} (${formatDayShort(pin.day)})`}
                title={`${pin.shortName} (${formatDayShort(pin.day)})`}
                style={{ left: `${pin.displayPct}%`, transform: `translate(-50%, ${pin.stagger}px)` }}
                className={`pointer-events-auto group absolute top-0 w-3.5 h-3.5 flex flex-col items-center justify-center cursor-pointer ${
                  isNear ? 'z-30' : 'z-20'
                } hover:z-40 focus-visible:z-40`}
              >
                <span
                  className={`block rounded-full transition-all ${
                    isNear
                      ? 'w-2.5 h-2.5 bg-[#ffe082] shadow-[0_0_8px_#ffe082]'
                      : 'w-1.5 h-1.5 bg-[#d4a857]/75 group-hover:w-2.5 group-hover:h-2.5 group-hover:bg-[#ffe082] group-focus-visible:w-2.5 group-focus-visible:h-2.5 group-focus-visible:bg-[#ffe082]'
                  }`}
                />
                <span
                  className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 absolute bottom-4 ${tooltipAlignClass} whitespace-nowrap rounded bg-[#0c131d] border border-[#d4a857]/50 px-2 py-0.5 text-[10px] font-medium text-[#f5e6c4] shadow-xl transition-opacity z-40`}
                >
                  {pin.shortName} · {pin.date.slice(0, 7)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Era-Colored Background Track + Combat Intensity Heatmap + Chapter Notches */}
        <div className="relative h-2.5 w-full rounded-full overflow-hidden bg-[#1a2433] mt-1">
          {ERA_SEGMENTS_PCT.map((seg) => (
            <div
              key={seg.label}
              style={{
                left: `${seg.sPct}%`,
                width: `${seg.wPct}%`,
                backgroundColor: seg.color,
              }}
              className="absolute top-0 bottom-0 opacity-35"
            />
          ))}
          {/* Combat Intensity Heatmap Waveform Strip (1931–1946) */}
          <div className="pointer-events-none absolute inset-0 flex items-end">
            {WAR_HEATMAP.map((b, i) => (
              <div
                key={i}
                style={{
                  width: `${b.widthPct}%`,
                  height: `${Math.max(18, Math.round(b.intensity * 100))}%`,
                  backgroundColor: intensityToColor(b.intensity),
                }}
              />
            ))}
          </div>
          {/* Chapter Boundary Dividers */}
          {CHAPTER_NOTCHES_PCT.map((n) => (
            <div
              key={n.id}
              style={{ left: `${n.pct}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-black/45"
            />
          ))}
          {/* Chapter Loop Window Highlight */}
          {loopChapter && (
            <div
              style={{ left: `${chapterWindowPct.left}%`, width: `${chapterWindowPct.width}%` }}
              className="absolute top-0 bottom-0 bg-[#ffe082]/30 border-x border-[#ffe082]"
            />
          )}
          {/* Active Progress Fill */}
          <div
            style={{ width: `${progressPct}%` }}
            className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-[#d4a857]/75 via-[#f2c86b]/85 to-[#ffe6a6]"
          />
        </div>

        {/* Native Smooth Range Input Overlay */}
        <input
          type="range"
          min={MIN_DAY}
          max={MAX_DAY}
          step={1}
          value={Math.round(currentDay)}
          onChange={(e) => onChangeDay(Number(e.target.value))}
          onPointerMove={handleTrackHover}
          onPointerLeave={() => setHoverPreview(null)}
          aria-label="Timeline date scrubber (1931 to 1946)"
          aria-valuetext={formatDayLong(currentDay)}
          className="timeline-slider absolute left-0 right-0 top-3 w-full h-4 z-20"
        />

        {/* Year Tick Labels */}
        <div className="absolute left-0 right-0 bottom-0 h-3.5 pointer-events-none">
          <div style={{ left: '0%' }} className="absolute flex flex-col items-start">
            <div className="w-px h-1.5 bg-[#d4a857]/40 -mt-1 mb-0.5" />
            <span className="font-mono-tech text-[9.5px] text-[#d4a857] font-semibold">1931</span>
          </div>
          {YEAR_TICKS_PCT.map(({ yr, pct }) => (
            <div
              key={yr}
              style={{ left: `${pct}%` }}
              className={`absolute -translate-x-1/2 ${isMobileAnchorYear(yr) ? 'flex' : 'hidden sm:flex'} flex-col items-center`}
            >
              <div className="w-px h-1.5 bg-[#d4a857]/40 -mt-1 mb-0.5" />
              <span className="font-mono-tech text-[10px] text-[#9aa6b5] font-medium">{yr}</span>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
});
TimelineBar.displayName = 'TimelineBar';
