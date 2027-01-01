import React, { useCallback, useEffect, useRef } from 'react';
import { Flame, Radio, X } from 'lucide-react';
import { BattleEvent } from '../types/ww2';
import { CartographicPalette, getBattleVictorColors } from '../utils/colors';

/**
 * Keeps the War Dispatch auto-dismiss timer paused whenever EITHER the pointer
 * hovers the card OR keyboard focus sits inside its interactive controls.
 */
export function computeDispatchToastPaused(hovered: boolean, focused: boolean): boolean {
  return hovered || focused;
}

/**
 * Builds a concise screen-reader announcement for the permanently mounted aria-live
 * status region when a Live War Dispatch appears (empty string when dismissed).
 */
export function formatDispatchAnnouncement(battle: BattleEvent | null): string {
  if (!battle) return '';
  return `War Dispatch, ${battle.date}, ${battle.theater}: ${battle.name}. ${battle.whyItMatters}`;
}

/**
 * Resolves a palette-synchronized accent color for a Live War Dispatch toast
 * (Classic vs Okabe-Ito Colorblind-Safe), keeping atomic & political dispatches distinct.
 */
export function resolveDispatchAccentColor(
  battle: Pick<BattleEvent, 'type' | 'victor'>,
  palette: CartographicPalette = 'classic'
): string {
  if (battle.type === 'atomic') return '#fff099';
  if (battle.victor === 'political') return '#f0c771';
  const colors = getBattleVictorColors(palette);
  if (battle.victor === 'axis') return colors.axisFill;
  if (battle.victor === 'ussr') return colors.ussrFill;
  return colors.alliesFill;
}

interface DispatchToastProps {
  battle: BattleEvent | null;
  onInspect: (battle: BattleEvent) => void;
  onDismiss: () => void;
  topPx: number;
  palette?: CartographicPalette;
  onPauseChange?: (paused: boolean) => void;
}

export const DispatchToast: React.FC<DispatchToastProps> = React.memo(({
  battle,
  onInspect,
  onDismiss,
  topPx,
  palette = 'classic',
  onPauseChange,
}) => {
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  const emitPauseState = useCallback(() => {
    onPauseChange?.(computeDispatchToastPaused(hoveredRef.current, focusedRef.current));
  }, [onPauseChange]);

  useEffect(() => {
    if (!battle) {
      const wasPaused = computeDispatchToastPaused(hoveredRef.current, focusedRef.current);
      hoveredRef.current = false;
      focusedRef.current = false;
      if (wasPaused) {
        onPauseChange?.(false);
      }
    }
  }, [battle, onPauseChange]);

  useEffect(() => {
    return () => {
      if (computeDispatchToastPaused(hoveredRef.current, focusedRef.current)) {
        hoveredRef.current = false;
        focusedRef.current = false;
        onPauseChange?.(false);
      }
    };
  }, [onPauseChange]);

  const announcement = formatDispatchAnnouncement(battle);
  const isAtomic = battle?.type === 'atomic';
  const accentColor = battle ? resolveDispatchAccentColor(battle, palette) : '';

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
      {battle && (
        <div
          onMouseEnter={() => {
            hoveredRef.current = true;
            emitPauseState();
          }}
          onMouseLeave={() => {
            hoveredRef.current = false;
            emitPauseState();
          }}
          onFocus={() => {
            focusedRef.current = true;
            emitPauseState();
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              focusedRef.current = false;
              emitPauseState();
            }
          }}
          className="no-print absolute left-1/2 -translate-x-1/2 z-30 w-[390px] max-w-[calc(100vw-24px)] transition-all"
          style={{ top: `${topPx}px` }}
        >
          <div
            className="war-panel war-fade-in rounded-xl px-3.5 py-2.5 border shadow-2xl"
            style={{ borderColor: `${accentColor}66` }}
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
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider">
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
                  className="px-2 py-1 rounded-md bg-[#d4a857]/20 hover:bg-[#d4a857]/35 border border-[#d4a857]/50 font-mono-tech text-[10px] font-semibold text-[#f8db93] transition cursor-pointer"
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
        </div>
      )}
    </>
  );
});
