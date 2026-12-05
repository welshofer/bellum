import React, { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { BATTLE_EVENTS } from '../data/operations';
import {
  MAX_DAY,
  MIN_DAY,
  TOTAL_DAYS,
  formatDayLong,
  formatDayShort,
  getWarPhase,
  parseDateToDay,
} from '../utils/time';

interface TimelineBarProps {
  currentDay: number;
  onChangeDay: (day: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedDaysPerSec: number;
  onChangeSpeed: (s: number) => void;
  onSelectBattleDate: (battleId: string) => void;
  presentationMode: boolean;
}

const SPEED_OPTIONS = [
  { label: '0.5×', daysPerSec: 1.5, title: 'Slow-Mo (1.5 days/sec — ideal for Blitzkrieg, Pearl Harbor, D-Day & Bulge)' },
  { label: '1×', daysPerSec: 5, title: 'Detailed Campaign Pace (5 days/sec)' },
  { label: '2×', daysPerSec: 16, title: 'Standard Lecture Pace (16 days/sec)' },
  { label: '4×', daysPerSec: 45, title: 'Fast Overview (1.5 months/sec)' },
  { label: '8×', daysPerSec: 120, title: 'Full Global Timelapse (~4 months/sec)' },
];

const YEAR_TICKS_PCT = [1934, 1936, 1938, 1939, 1940, 1941, 1942, 1943, 1944, 1945, 1946].map((yr) => ({
  yr,
  pct: ((parseDateToDay(`${yr}-01-01`) - MIN_DAY) / TOTAL_DAYS) * 100,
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

export const TimelineBar: React.FC<TimelineBarProps> = ({
  currentDay,
  onChangeDay,
  isPlaying,
  onTogglePlay,
  speedDaysPerSec,
  onChangeSpeed,
  onSelectBattleDate,
  presentationMode,
}) => {
  const phase = getWarPhase(currentDay);
  const progressPct = ((currentDay - MIN_DAY) / TOTAL_DAYS) * 100;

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
    return raw.map((ev, idx) => {
      const prev = idx > 0 ? raw[idx - 1] : null;
      const stagger = prev && ev.pct - prev.pct < 0.65 ? (idx % 2 === 0 ? -3 : 3) : 0;
      return { ...ev, stagger };
    });
  }, []);

  const stepToAdjacentEvent = (dir: -1 | 1) => {
    if (dir === 1) {
      const next = SORTED_BATTLES.find((x) => x.d > currentDay + 2);
      if (next) {
        onChangeDay(next.d);
        onSelectBattleDate(next.e.id);
      }
    } else {
      for (let i = SORTED_BATTLES.length - 1; i >= 0; i--) {
        if (SORTED_BATTLES[i].d < currentDay - 2) {
          onChangeDay(SORTED_BATTLES[i].d);
          onSelectBattleDate(SORTED_BATTLES[i].e.id);
          break;
        }
      }
    }
  };

  return (
    <div
      className={`war-panel absolute bottom-3 left-3 right-3 z-30 rounded-xl px-4 transition-all ${
        presentationMode ? 'py-2.5' : 'py-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        {/* Left: Playback & Stepper */}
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
              className="p-1.5 text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onChangeDay(Math.max(MIN_DAY, currentDay - 7))}
              title="Back 7 Days (Left Arrow)"
              className="px-1.5 py-1 font-mono-tech text-[10px] text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              -7d
            </button>
            <button
              onClick={() => onChangeDay(Math.min(MAX_DAY, currentDay + 7))}
              title="Forward 7 Days (Right Arrow)"
              className="px-1.5 py-1 font-mono-tech text-[10px] text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              +7d
            </button>
            <button
              onClick={() => stepToAdjacentEvent(1)}
              title="Next Major Event"
              className="p-1.5 text-[#b5bfcc] hover:text-[#f5cc74] transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => onChangeDay(MIN_DAY)}
            title="Reset to September 1, 1931 (Manchuria Crisis)"
            className="p-1.5 rounded-lg border border-white/10 bg-[#0b111a]/60 text-[#9ba6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Live Date & War Era Display */}
        <div className="flex items-center gap-3">
          <div className="text-right sm:text-center">
            <div className="font-mono-tech text-lg sm:text-xl font-semibold tracking-tight text-[#f7f2e7] leading-none">
              {formatDayLong(currentDay)}
            </div>
          </div>
          <div
            className="hidden md:flex items-center gap-2 rounded-full px-3 py-1 border text-[10px] font-mono-tech font-semibold tracking-wider uppercase"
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
              const active = Math.abs(speedDaysPerSec - opt.daysPerSec) < 0.5;
              return (
                <button
                  key={opt.label}
                  onClick={() => onChangeSpeed(opt.daysPerSec)}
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
          </div>
        </div>
      </div>

      {/* Interactive Scrubber Bar with Era Color Segments & Turning-Point Pins */}
      <div className="relative pt-3 pb-4 select-none">
        {/* Turning-Point Milestone Pins */}
        <div className="absolute top-0 left-0 right-0 h-3 pointer-events-none">
          {majorPins.map((pin) => {
            const isNear = Math.abs(currentDay - pin.day) < 16;
            return (
              <button
                key={pin.id}
                onClick={() => {
                  onChangeDay(pin.day);
                  onSelectBattleDate(pin.id);
                }}
                title={`${pin.shortName} (${formatDayShort(pin.day)})`}
                style={{ left: `${pin.pct}%`, transform: `translate(-50%, ${pin.stagger}px)` }}
                className={`pointer-events-auto group absolute top-0.5 flex flex-col items-center cursor-pointer hover:z-40`}
              >
                <span
                  className={`block rounded-full transition-all ${
                    isNear
                      ? 'w-2.5 h-2.5 bg-[#ffe082] shadow-[0_0_8px_#ffe082]'
                      : 'w-1.5 h-1.5 bg-[#d4a857]/75 group-hover:w-2.5 group-hover:h-2.5 group-hover:bg-[#ffe082]'
                  }`}
                />
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 absolute bottom-4 whitespace-nowrap rounded bg-[#0c131d] border border-[#d4a857]/50 px-2 py-0.5 text-[10px] font-medium text-[#f5e6c4] shadow-xl transition-opacity z-40">
                  {pin.shortName} · {pin.date.slice(0, 7)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Era-Colored Background Track */}
        <div className="relative h-2 w-full rounded-full overflow-hidden bg-[#1a2433] mt-1">
          {ERA_SEGMENTS_PCT.map((seg) => (
            <div
              key={seg.label}
              style={{
                left: `${seg.sPct}%`,
                width: `${seg.wPct}%`,
                backgroundColor: seg.color,
              }}
              className="absolute top-0 bottom-0 opacity-45"
            />
          ))}
          {/* Active Progress Fill */}
          <div
            style={{ width: `${progressPct}%` }}
            className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-[#d4a857]/80 via-[#f2c86b] to-[#ffe6a6]"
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
          aria-label="Timeline date scrubber (1931 to 1946)"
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
              className="absolute -translate-x-1/2 flex flex-col items-center"
            >
              <div className="w-px h-1.5 bg-[#d4a857]/40 -mt-1 mb-0.5" />
              <span className="font-mono-tech text-[10px] text-[#9aa6b5] font-medium">{yr}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
