import React from 'react';
import { Flame, Radio, X } from 'lucide-react';
import { BattleEvent } from '../types/ww2';

interface DispatchToastProps {
  battle: BattleEvent | null;
  onInspect: (battle: BattleEvent) => void;
  onDismiss: () => void;
  topPx: number;
}

export const DispatchToast: React.FC<DispatchToastProps> = React.memo(({
  battle,
  onInspect,
  onDismiss,
  topPx,
}) => {
  if (!battle) return null;

  const isAtomic = battle.type === 'atomic';
  const accentColor = isAtomic
    ? '#fff099'
    : battle.victor === 'axis'
    ? '#ff7a7d'
    : battle.victor === 'ussr'
    ? '#5ee8a7'
    : battle.victor === 'political'
    ? '#f0c771'
    : '#7ec4ff';

  return (
    <div
      role="status"
      aria-live="polite"
      className="war-panel absolute left-1/2 -translate-x-1/2 z-30 w-[390px] max-w-[calc(100vw-24px)] rounded-xl px-3.5 py-2.5 border shadow-2xl transition-all"
      style={{ top: `${topPx}px`, borderColor: `${accentColor}66` }}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: `${accentColor}22`, border: `1px solid ${accentColor}55` }}
          >
            {isAtomic || battle.type !== 'political' ? (
              <Flame className="w-3.5 h-3.5" style={{ color: accentColor }} />
            ) : (
              <Radio className="w-3.5 h-3.5" style={{ color: accentColor }} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono-tech text-[9.5px] uppercase tracking-wider">
              <span style={{ color: accentColor }} className="font-bold">
                WAR DISPATCH · {battle.date}
              </span>
              <span className="text-[#8d9aa9] truncate">· {battle.theater}</span>
            </div>
            <div className="text-xs font-bold text-[#f7f2e7] leading-snug truncate mt-0.5">
              {battle.name}
            </div>
            <div className="text-[11px] text-[#b8c4d4] line-clamp-1 mt-0.5">
              {battle.whyItMatters}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onInspect(battle)}
            className="px-2 py-1 rounded-md bg-[#d4a857]/20 hover:bg-[#d4a857]/35 border border-[#d4a857]/50 font-mono-tech text-[9.5px] font-semibold text-[#f8db93] transition cursor-pointer"
          >
            Focus
          </button>
          <button
            onClick={onDismiss}
            aria-label="Dismiss war dispatch"
            title="Dismiss dispatch"
            className="p-1 text-[#8d9aa9] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
});
