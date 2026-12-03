import React, { useState } from 'react';
import { Anchor, BarChart3, Eye, EyeOff, Factory, Plane, X } from 'lucide-react';
import { sampleTelemetryAtDay } from '../data/telemetry';
import { formatDayShort } from '../utils/time';

interface TelemetryBarProps {
  currentDay: number;
  isOpen: boolean;
  onClose: () => void;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
}

export const TelemetryBar: React.FC<TelemetryBarProps> = React.memo(({
  currentDay,
  isOpen,
  onClose,
  leftSidebarOpen,
  rightSidebarOpen,
}) => {
  const [showCasualties, setShowCasualties] = useState(true);

  if (!isOpen) return null;

  const tm = sampleTelemetryAtDay(currentDay);
  const totalCarriers = Math.max(1, tm.usnCarriers + tm.ijnCarriers);
  const usnPct = (tm.usnCarriers / totalCarriers) * 100;

  const maxShipping = Math.max(1250, tm.atlanticSunkK, tm.alliedBuiltK);
  const sunkPct = Math.min(100, (tm.atlanticSunkK / maxShipping) * 100);
  const builtPct = Math.min(100, (tm.alliedBuiltK / maxShipping) * 100);
  const atlanticWinning = tm.alliedBuiltK >= tm.atlanticSunkK;

  const totalAir = Math.max(1, tm.axisAircraftK + tm.alliedAircraftK);
  const alliedAirPct = (tm.alliedAircraftK / totalAir) * 100;

  return (
    <div
      style={{
        left: leftSidebarOpen ? '326px' : '12px',
        right: rightSidebarOpen ? '366px' : '12px',
      }}
      className="war-panel absolute bottom-[126px] z-20 rounded-xl px-3.5 py-2.5 transition-all"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-3.5 h-3.5 text-[#e6bd6b] shrink-0" />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#e6bd6b] shrink-0">
            Strategic Balance · {formatDayShort(currentDay)}
          </span>
          <span className="text-[11px] text-[#b8c4d4] truncate hidden xl:inline">
            — {tm.eraSummary}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowCasualties((v) => !v)}
            title={showCasualties ? 'Hide cumulative casualty estimate' : 'Show cumulative casualty estimate'}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/10 text-[9.5px] font-mono-tech text-[#9aa6b5] hover:text-[#f5d58e] cursor-pointer"
          >
            {showCasualties ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Toll</span>
          </button>
          <button
            onClick={onClose}
            title="Hide Strategic Telemetry HUD"
            className="p-0.5 text-[#8995a5] hover:text-[#f4e4bf] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className={`grid gap-2.5 ${showCasualties ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-3'}`}>
        {/* 1. Pacific Fleet Carriers */}
        <div className="rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1">
              <Anchor className="w-3 h-3 text-[#7ac8ff]" /> PACIFIC CARRIERS
            </span>
            <span>
              <strong className="text-[#7ac8ff]">{tm.usnCarriers}</strong>
              <span className="text-[#697788]"> vs </span>
              <strong className="text-[#ff9c59]">{tm.ijnCarriers}</strong>
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#1a2433]">
            <div style={{ width: `${usnPct}%` }} className="bg-[#3d9cf0] transition-all duration-200" />
            <div style={{ width: `${100 - usnPct}%` }} className="bg-[#e87932] transition-all duration-200" />
          </div>
          <div className="flex justify-between text-[8.5px] font-mono-tech text-[#8995a5] mt-1">
            <span>USN / Allied</span>
            <span>Imp. Japan</span>
          </div>
        </div>

        {/* 2. Battle of the Atlantic Tonnage */}
        <div className="rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1">
              <Factory className="w-3 h-3 text-[#6fe8b6]" /> ATLANTIC SHIPPING
            </span>
            <span className={atlanticWinning ? 'text-[#6fe8b6]' : 'text-[#ff7878]'}>
              {tm.alliedBuiltK}k / -{tm.atlanticSunkK}k
            </span>
          </div>
          <div className="space-y-1">
            <div className="h-1 w-full rounded-full bg-[#1a2433] overflow-hidden">
              <div style={{ width: `${builtPct}%` }} className="h-full bg-[#44cf95] transition-all duration-200" />
            </div>
            <div className="h-1 w-full rounded-full bg-[#1a2433] overflow-hidden">
              <div style={{ width: `${sunkPct}%` }} className="h-full bg-[#e64b4e] transition-all duration-200" />
            </div>
          </div>
          <div className="flex justify-between text-[8.5px] font-mono-tech text-[#8995a5] mt-0.5">
            <span>Built (Liberty)</span>
            <span>U-Boat Sunk (GRT/mo)</span>
          </div>
        </div>

        {/* 3. Arsenal of Democracy Air Production */}
        <div className="rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[9.5px] font-mono-tech text-[#9aa6b5] mb-1">
            <span className="flex items-center gap-1">
              <Plane className="w-3 h-3 text-[#f0c771]" /> AIRCRAFT / YR
            </span>
            <span>
              <strong className="text-[#7ec4ff]">{tm.alliedAircraftK}k</strong>
              <span className="text-[#697788]"> vs </span>
              <strong className="text-[#f2787a]">{tm.axisAircraftK}k</strong>
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#1a2433]">
            <div style={{ width: `${alliedAirPct}%` }} className="bg-[#4fa8f5] transition-all duration-200" />
            <div style={{ width: `${100 - alliedAirPct}%` }} className="bg-[#cf3e44] transition-all duration-200" />
          </div>
          <div className="flex justify-between text-[8.5px] font-mono-tech text-[#8995a5] mt-1">
            <span>Allies + USSR</span>
            <span>Axis Powers</span>
          </div>
        </div>

        {/* 4. Cumulative Global Human Toll (optional classroom toggle) */}
        {showCasualties && (
          <div className="rounded-lg bg-[#0d1521]/85 border border-white/8 px-2.5 py-1.5 flex flex-col justify-between">
            <div className="text-[9.5px] font-mono-tech text-[#9aa6b5]">EST. GLOBAL DEATHS</div>
            <div className="flex items-baseline justify-between gap-1 mt-0.5">
              <span className="font-mono-tech text-sm font-bold text-[#f4d799]">
                ~{tm.casualtiesM.toFixed(1)}M
              </span>
              <span className="text-[8.5px] text-[#8d99a8]">Military &amp; Civilian</span>
            </div>
            <div className="h-1 w-full rounded-full bg-[#1a2433] overflow-hidden mt-1">
              <div
                style={{ width: `${Math.min(100, (tm.casualtiesM / 75) * 100)}%` }}
                className="h-full bg-gradient-to-r from-[#d4a857] to-[#e05252] transition-all duration-200"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
