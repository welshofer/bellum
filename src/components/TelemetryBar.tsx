import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Anchor, BarChart3, Eye, EyeOff, Factory, Plane, X } from 'lucide-react';
import { TELEMETRY_SERIES, sampleTelemetryAtDay } from '../data/telemetry';
import { CartographicPalette, getTelemetryPaletteColors } from '../utils/colors';
import { computeTelemetryGridCols } from '../utils/hudLayout';
import { MAX_DAY, MIN_DAY, TOTAL_DAYS, clamp, formatDayLong, formatDayShort, parseDateToDay } from '../utils/time';

interface TelemetryBarProps {
  currentDay: number;
  onChangeDay?: (day: number) => void;
  isOpen: boolean;
  onClose: () => void;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  bottomPx?: number;
  onHeightChange?: (heightPx: number) => void;
  palette?: CartographicPalette;
}

const CHART_W = 160;
const CHART_H = 26;

function buildLineAndArea(values: number[], maxVal: number): { line: string; area: string } {
  const safeMax = Math.max(1, maxVal);
  const pts = TELEMETRY_SERIES.map((pt, idx) => {
    const x = ((pt.day - MIN_DAY) / TOTAL_DAYS) * CHART_W;
    const y = CHART_H - 2 - (values[idx] / safeMax) * (CHART_H - 4);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const;
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
  const lastX = pts[pts.length - 1]?.[0] ?? CHART_W;
  const firstX = pts[0]?.[0] ?? 0;
  const area = `${line} L${lastX},${CHART_H} L${firstX},${CHART_H} Z`;
  return { line, area };
}

const SPARKLINES = {
  usnCarriers: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.usnCarriers), 30),
  ijnCarriers: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.ijnCarriers), 30),
  alliedBuilt: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.alliedBuiltK), 1300),
  atlanticSunk: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.atlanticSunkK), 1300),
  alliedAir: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.alliedAircraftK), 205),
  axisAir: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.axisAircraftK), 205),
  casualties: buildLineAndArea(TELEMETRY_SERIES.map((p) => p.casualtiesM), 78),
};

const QUICK_INFLECTIONS = [
  { label: 'Pearl Harbor', day: parseDateToDay('1941-12-07') },
  { label: 'Midway', day: parseDateToDay('1942-06-07') },
  { label: 'Black May ’43', day: parseDateToDay('1943-05-24') },
  { label: 'D-Day', day: parseDateToDay('1944-06-06') },
];

export function computeSparklineDayFromFraction(frac: number): number {
  const safeFrac = Number.isFinite(frac) ? clamp(frac, 0, 1) : 0;
  return Math.round(MIN_DAY + safeFrac * TOTAL_DAYS);
}

export function stepSparklineDayForKey(
  currentDay: number,
  key: string,
  shiftKey = false
): number | null {
  const baseDay = clamp(Math.round(currentDay), MIN_DAY, MAX_DAY);
  const arrowStep = shiftKey ? 30 : 7;
  switch (key) {
    case 'ArrowLeft':
      return clamp(baseDay - arrowStep, MIN_DAY, MAX_DAY);
    case 'ArrowRight':
      return clamp(baseDay + arrowStep, MIN_DAY, MAX_DAY);
    case 'PageDown':
      return clamp(baseDay - 30, MIN_DAY, MAX_DAY);
    case 'PageUp':
      return clamp(baseDay + 30, MIN_DAY, MAX_DAY);
    case 'Home':
      return MIN_DAY;
    case 'End':
      return MAX_DAY;
    default:
      return null;
  }
}

interface InteractiveSparklineProps {
  primaryPath: { line: string; area: string };
  primaryColor: string;
  secondaryPath?: { line: string; area: string };
  secondaryColor?: string;
  secondaryDash?: string;
  currentDay: number;
  playheadX: number;
  onScrubDay?: (day: number) => void;
  ariaLabel: string;
}

const InteractiveSparkline: React.FC<InteractiveSparklineProps> = ({
  primaryPath,
  primaryColor,
  secondaryPath,
  secondaryColor,
  secondaryDash,
  currentDay,
  playheadX,
  onScrubDay,
  ariaLabel,
}) => {
  const activePointerIdRef = useRef<number | null>(null);

  const scrubFromClientX = (svgEl: SVGSVGElement, clientX: number) => {
    if (!onScrubDay) return;
    const rect = svgEl.getBoundingClientRect();
    const frac = (clientX - rect.left) / Math.max(1, rect.width);
    onScrubDay(computeSparklineDayFromFraction(frac));
  };

  const endPointerDrag = (svgEl: SVGSVGElement, pointerId: number) => {
    if (activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    if (svgEl.hasPointerCapture?.(pointerId)) {
      try {
        svgEl.releasePointerCapture(pointerId);
      } catch {
        // Ignore if capture was already released by the browser
      }
    }
  };

  const clampedDay = Math.round(clamp(currentDay, MIN_DAY, MAX_DAY));

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      preserveAspectRatio="none"
      role={onScrubDay ? 'slider' : 'img'}
      tabIndex={onScrubDay ? 0 : undefined}
      aria-label={ariaLabel}
      aria-valuemin={onScrubDay ? MIN_DAY : undefined}
      aria-valuemax={onScrubDay ? MAX_DAY : undefined}
      aria-valuenow={onScrubDay ? clampedDay : undefined}
      aria-valuetext={onScrubDay ? formatDayLong(clampedDay) : undefined}
      onPointerDown={(e) => {
        if (!onScrubDay) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        activePointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Synthetic pointer events in tests may not support capture
        }
        scrubFromClientX(e.currentTarget, e.clientX);
      }}
      onPointerMove={(e) => {
        if (activePointerIdRef.current === e.pointerId) {
          scrubFromClientX(e.currentTarget, e.clientX);
        }
      }}
      onPointerUp={(e) => {
        endPointerDrag(e.currentTarget, e.pointerId);
      }}
      onPointerCancel={(e) => {
        endPointerDrag(e.currentTarget, e.pointerId);
      }}
      onLostPointerCapture={() => {
        activePointerIdRef.current = null;
      }}
      onKeyDown={(e) => {
        if (!onScrubDay) return;
        const nextDay = stepSparklineDayForKey(clampedDay, e.key, e.shiftKey);
        if (nextDay !== null) {
          e.preventDefault();
          e.stopPropagation();
          onScrubDay(nextDay);
        }
      }}
      className="w-full h-7 rounded bg-[#08101a]/85 border border-white/6 cursor-ew-resize overflow-visible touch-none select-none focus:outline-none focus:ring-1 focus:ring-[#d4a857]/70"
    >
      <path d={primaryPath.area} fill={primaryColor} fillOpacity="0.18" />
      {secondaryPath && secondaryColor && (
        <>
          <path d={secondaryPath.area} fill={secondaryColor} fillOpacity="0.16" />
          <path
            d={secondaryPath.line}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.5"
            strokeDasharray={secondaryDash}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
      <path
        d={primaryPath.line}
        fill="none"
        stroke={primaryColor}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={playheadX}
        y1={0}
        x2={playheadX}
        y2={CHART_H}
        stroke="#ffe082"
        strokeWidth="1.4"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={playheadX} cy={3} r="2.1" fill="#ffe082" />
    </svg>
  );
};

export const TelemetryBar: React.FC<TelemetryBarProps> = React.memo(({
  currentDay,
  onChangeDay,
  isOpen,
  onClose,
  leftSidebarOpen,
  rightSidebarOpen,
  bottomPx = 126,
  onHeightChange,
  palette = 'classic',
}) => {
  const [showCasualties, setShowCasualties] = useState(true);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const isCompact = viewportWidth < 1024;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      onHeightChange?.(0);
      return;
    }
    const el = panelRef.current;
    if (!el || !onHeightChange) return;
    const report = () => onHeightChange(Math.ceil(el.getBoundingClientRect().height));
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
  }, [isOpen, onHeightChange, showCasualties, leftSidebarOpen, rightSidebarOpen, viewportWidth]);

  const playheadX = useMemo(
    () => Number((((clamp(currentDay, MIN_DAY, MAX_DAY) - MIN_DAY) / TOTAL_DAYS) * CHART_W).toFixed(1)),
    [currentDay]
  );

  if (!isOpen) return null;

  const tm = sampleTelemetryAtDay(currentDay);
  const atlanticWinning = tm.alliedBuiltK >= tm.atlanticSunkK;
  const pal = getTelemetryPaletteColors(palette);

  const bothSidebars = !isCompact && leftSidebarOpen && rightSidebarOpen;
  const gridCols = computeTelemetryGridCols({
    viewportWidth,
    leftSidebarOpen,
    rightSidebarOpen,
    showCasualties,
  });
  const gridColsClass =
    gridCols === 1
      ? 'grid-cols-1'
      : gridCols === 2
      ? 'grid-cols-2'
      : gridCols === 3
      ? 'grid-cols-3'
      : 'grid-cols-4';

  return (
    <div
      ref={panelRef}
      style={{
        left: !isCompact && leftSidebarOpen ? '326px' : '12px',
        right: !isCompact && rightSidebarOpen ? '366px' : '12px',
        bottom: `${bottomPx}px`,
      }}
      className="no-print war-panel war-fade-in absolute z-20 max-h-[45vh] overflow-y-auto rounded-xl px-3.5 py-2.5 transition-all"
    >
      <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <BarChart3 className="w-3.5 h-3.5 text-[#e6bd6b] shrink-0" />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#e6bd6b] truncate">
            Strategic Balance · {formatDayShort(currentDay)}
          </span>
          <span className="text-[11px] text-[#b8c4d4] truncate hidden 2xl:inline">
            — {tm.eraSummary}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onChangeDay && (
            <div className={`${bothSidebars ? 'hidden 2xl:flex' : 'hidden xl:flex'} items-center gap-1 mr-1`}>
              {QUICK_INFLECTIONS.map((inf) => (
                <button
                  key={inf.label}
                  onClick={() => onChangeDay(inf.day)}
                  title={`Jump telemetry & map to ${inf.label}`}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-[#d4a857]/20 border border-white/10 hover:border-[#d4a857]/45 font-mono-tech text-[10px] text-[#b5c2d1] hover:text-[#f8db93] transition cursor-pointer"
                >
                  {inf.label}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => setShowCasualties((v) => !v)}
            aria-pressed={showCasualties}
            title={showCasualties ? 'Hide cumulative casualty estimate' : 'Show cumulative casualty estimate'}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/10 text-[10px] font-mono-tech text-[#9aa6b5] hover:text-[#f5d58e] cursor-pointer"
          >
            {showCasualties ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Toll</span>
          </button>
          <button
            onClick={onClose}
            aria-label="Hide Strategic Telemetry HUD"
            title="Hide Strategic Telemetry HUD"
            className="p-0.5 text-[#8995a5] hover:text-[#f4e4bf] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className={`grid gap-2 ${gridColsClass}`}>
        {/* 1. Pacific Fleet Carriers Sparkline */}
        <div className="min-w-0 rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1.5 min-w-0 text-[10px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1 min-w-0 truncate">
              <Anchor className="w-3 h-3 shrink-0" style={{ color: pal.usnCarriersText }} />
              <span className="truncate">PACIFIC CARRIERS</span>
            </span>
            <span className="shrink-0 whitespace-nowrap">
              <strong style={{ color: pal.usnCarriersText }}>{tm.usnCarriers}</strong>
              <span className="text-[#8d9bad]"> vs </span>
              <strong style={{ color: pal.ijnCarriersText }}>{tm.ijnCarriers}</strong>
            </span>
          </div>
          <InteractiveSparkline
            primaryPath={SPARKLINES.usnCarriers}
            primaryColor={pal.usnCarriers}
            secondaryPath={SPARKLINES.ijnCarriers}
            secondaryColor={pal.ijnCarriers}
            currentDay={currentDay}
            playheadX={playheadX}
            onScrubDay={onChangeDay}
            ariaLabel="Pacific Fleet Carriers 1931 to 1946 trend chart"
          />
          <div className="flex justify-between gap-1 min-w-0 text-[10px] font-mono-tech text-[#8995a5] mt-1">
            <span className="truncate" style={{ color: pal.usnCarriersText }}>USN / Allied</span>
            <span className="truncate" style={{ color: pal.ijnCarriersText }}>Imp. Japan</span>
          </div>
        </div>

        {/* 2. Battle of the Atlantic Tonnage Sparkline */}
        <div className="min-w-0 rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1.5 min-w-0 text-[10px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1 min-w-0 truncate">
              <Factory className="w-3 h-3 shrink-0" style={{ color: pal.atlanticBuiltText }} />
              <span className="truncate">ATLANTIC SHIPPING</span>
            </span>
            <span
              className="shrink-0 whitespace-nowrap"
              style={{ color: atlanticWinning ? pal.atlanticBuiltText : pal.atlanticSunkText }}
            >
              {tm.alliedBuiltK}k / -{tm.atlanticSunkK}k
            </span>
          </div>
          <InteractiveSparkline
            primaryPath={SPARKLINES.alliedBuilt}
            primaryColor={pal.atlanticBuilt}
            secondaryPath={SPARKLINES.atlanticSunk}
            secondaryColor={pal.atlanticSunk}
            secondaryDash={pal.atlanticSunkDash}
            currentDay={currentDay}
            playheadX={playheadX}
            onScrubDay={onChangeDay}
            ariaLabel="Battle of the Atlantic shipping built vs sunk trend chart"
          />
          <div className="flex justify-between gap-1 min-w-0 text-[10px] font-mono-tech text-[#8995a5] mt-1">
            <span className="truncate" style={{ color: pal.atlanticBuiltText }}>Built (Liberty)</span>
            <span className="truncate" style={{ color: pal.atlanticSunkText }}>U-Boat Sunk{pal.atlanticSunkDash ? ' (dashed)' : ''}</span>
          </div>
        </div>

        {/* 3. Arsenal of Democracy Air Production Sparkline */}
        <div className="min-w-0 rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1.5 min-w-0 text-[10px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1 min-w-0 truncate">
              <Plane className="w-3 h-3 shrink-0 text-[#f0c771]" />
              <span className="truncate">AIRCRAFT / YR</span>
            </span>
            <span className="shrink-0 whitespace-nowrap">
              <strong style={{ color: pal.alliedAirText }}>{tm.alliedAircraftK}k</strong>
              <span className="text-[#8d9bad]"> vs </span>
              <strong style={{ color: pal.axisAirText }}>{tm.axisAircraftK}k</strong>
            </span>
          </div>
          <InteractiveSparkline
            primaryPath={SPARKLINES.alliedAir}
            primaryColor={pal.alliedAir}
            secondaryPath={SPARKLINES.axisAir}
            secondaryColor={pal.axisAir}
            secondaryDash={pal.axisAirDash}
            currentDay={currentDay}
            playheadX={playheadX}
            onScrubDay={onChangeDay}
            ariaLabel="Annual aircraft production Allies vs Axis trend chart"
          />
          <div className="flex justify-between gap-1 min-w-0 text-[10px] font-mono-tech text-[#8995a5] mt-1">
            <span className="truncate" style={{ color: pal.alliedAirText }}>Allies + USSR</span>
            <span className="truncate" style={{ color: pal.axisAirText }}>Axis Powers{pal.axisAirDash ? ' (dashed)' : ''}</span>
          </div>
        </div>

        {/* 4. Cumulative Global Human Toll Sparkline */}
        {showCasualties && (
          <div className="min-w-0 rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 min-w-0 text-[10px] font-mono-tech text-[#9aa6b5] mb-1">
              <span className="min-w-0 truncate">EST. GLOBAL DEATHS</span>
              <strong className="shrink-0 whitespace-nowrap text-[#f4d799]">~{tm.casualtiesM.toFixed(1)}M</strong>
            </div>
            <InteractiveSparkline
              primaryPath={SPARKLINES.casualties}
              primaryColor={pal.casualties}
              currentDay={currentDay}
              playheadX={playheadX}
              onScrubDay={onChangeDay}
              ariaLabel="Estimated cumulative global World War II deaths curve"
            />
            <div className="flex justify-between gap-1 min-w-0 text-[10px] font-mono-tech text-[#8d99a8] mt-1">
              <span className="truncate">Drag or arrow to scrub</span>
              <span className="truncate">Mil. &amp; Civilian</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
