import React, { useEffect, useRef, useState } from 'react';
import { Globe2, Minimize2 } from 'lucide-react';
import { BakedGlobalAtlas } from '../map/bakedAtlas';
import {
  WORLD_H,
  WORLD_W,
  buildMinimapStrokeEdges,
  computeMinimapPollDelayMs,
  computeMinimapRects,
  invertGlobal,
  normalizeLon,
} from '../map/projection';
import { AnnotationColor, getAnnotationColors } from '../utils/annotations';
import { CartographicPalette, getBattleVictorColors } from '../utils/colors';
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { buildMinimapViewportSignature } from '../utils/perfUtils';

export interface MinimapMarkerSnapshot {
  sig: string;
  battles: { wx: number; wy: number; tone: 'axis' | 'ussr' | 'allies' | 'gold' }[];
  annotations: { wx: number; wy: number; color: AnnotationColor }[];
  selectedPt: [number, number] | null;
}

/**
 * Projects a world-space coordinate (including >WORLD_W unwrapped Pacific coords
 * or negative wrapped shifts) cleanly into [0..miniW] × [0..miniH] minimap pixel space.
 */
export function projectWorldToMinimap(
  wx: number,
  wy: number,
  miniW: number,
  miniH: number
): [number, number] {
  const safeWx = Number.isFinite(wx) ? ((wx % WORLD_W) + WORLD_W) % WORLD_W : WORLD_W * 0.5;
  const safeWy = Number.isFinite(wy) ? Math.max(0, Math.min(WORLD_H, wy)) : WORLD_H * 0.5;
  return [(safeWx / WORLD_W) * miniW, (safeWy / WORLD_H) * miniH];
}

interface TacticalMinimapProps {
  baked: BakedGlobalAtlas;
  viewportRef: React.MutableRefObject<{ wx: number; wy: number; ww: number; wh: number }>;
  viewportNotifyRef?: React.MutableRefObject<(() => void) | null>;
  markersRef?: React.MutableRefObject<MinimapMarkerSnapshot>;
  onNavigateToLonLat: (lon: number, lat: number) => void;
  leftSidebarOpen: boolean;
  leftPx?: number;
  telemetryOpen: boolean;
  telemetryHeight?: number;
  bottomClearancePx?: number;
  presentationMode: boolean;
  mapTheme?: MapThemeId;
  palette?: CartographicPalette;
}

const MINI_W = 176;
const MINI_H = Math.round((WORLD_H / WORLD_W) * MINI_W);

export function computeMinimapWorldCoords(
  offsetX: number,
  offsetY: number,
  width: number,
  height: number
): { wx: number; wy: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  const rawFx = Number.isFinite(offsetX) ? offsetX / safeW : 0.5;
  const rawFy = Number.isFinite(offsetY) ? offsetY / safeH : 0.5;
  const fx = Math.max(0, Math.min(1, rawFx));
  const fy = Math.max(0, Math.min(1, rawFy));
  return {
    wx: fx * WORLD_W,
    wy: fy * WORLD_H,
  };
}

/**
 * Computes the next [lon, lat] map center for keyboard panning on the focused TacticalMinimap.
 * Steps 15° per arrow key (5° with Shift) and recenters globally on Home; returns null for other keys.
 */
export function stepMinimapKeyboardPan(
  vp: { wx: number; wy: number; ww: number; wh: number },
  key: string,
  shiftKey = false
): [number, number] | null {
  if (key === 'Home') {
    return [15, 24];
  }
  const step = shiftKey ? 5 : 15;
  const cx = vp.wx + vp.ww * 0.5;
  const cy = vp.wy + vp.wh * 0.5;
  const [lon, lat] = invertGlobal(cx, cy);
  switch (key) {
    case 'ArrowLeft':
      return [normalizeLon(lon - step), lat];
    case 'ArrowRight':
      return [normalizeLon(lon + step), lat];
    case 'ArrowUp':
      return [normalizeLon(lon), Math.min(74, lat + step)];
    case 'ArrowDown':
      return [normalizeLon(lon), Math.max(-58, lat - step)];
    default:
      return null;
  }
}

export const TacticalMinimap: React.FC<TacticalMinimapProps> = React.memo(({
  baked,
  viewportRef,
  viewportNotifyRef,
  markersRef,
  onNavigateToLonLat,
  leftSidebarOpen,
  leftPx,
  telemetryOpen,
  telemetryHeight = 0,
  bottomClearancePx = 128,
  presentationMode,
  mapTheme = 'obsidian',
  palette = 'classic',
}) => {
  const [expanded, setExpanded] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const triggerRedrawRef = useRef<(() => void) | null>(null);
  const minimizeBtnRef = useRef<HTMLButtonElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const userToggledRef = useRef(false);

  useEffect(() => {
    if (!userToggledRef.current) return;
    userToggledRef.current = false;
    const rafId = window.requestAnimationFrame(() => {
      if (expanded) {
        minimizeBtnRef.current?.focus();
      } else {
        expandBtnRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [expanded]);

  // Bake miniature land silhouette when atlas or map theme changes (and release VRAM on cleanup)
  useEffect(() => {
    const theme = getMapTheme(mapTheme);
    const c = document.createElement('canvas');
    c.width = MINI_W * 2;
    c.height = MINI_H * 2;
    const ctx = c.getContext('2d');
    if (ctx) {
      const sx = (MINI_W * 2) / WORLD_W;
      const sy = (MINI_H * 2) / WORLD_H;
      ctx.fillStyle = theme.minimapOcean;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.save();
      ctx.scale(sx, sy);
      ctx.fillStyle = theme.minimapLand;
      ctx.fill(baked.landPath);
      ctx.strokeStyle = theme.minimapCoast;
      ctx.lineWidth = 4;
      ctx.stroke(baked.landPath);
      ctx.restore();
    }
    baseCanvasRef.current = c;
    return () => {
      c.width = 0;
      c.height = 0;
      if (baseCanvasRef.current === c) {
        baseCanvasRef.current = null;
      }
    };
  }, [baked, mapTheme]);

  // Draw live viewport box via push notifications from EuropeMap (zero idle timers),
  // falling back to adaptive idle polling (80ms -> 250ms) only if viewportNotifyRef is omitted.
  useEffect(() => {
    if (!expanded || presentationMode) return;
    let timer = 0;
    let lastSig = '';
    let idleTicks = 0;
    let cancelled = false;
    const theme = getMapTheme(mapTheme);
    const victorCols = getBattleVictorColors(palette);
    const annCols = getAnnotationColors(palette);
    const usePushSync = Boolean(viewportNotifyRef);

    const scheduleNext = () => {
      if (usePushSync || cancelled || (typeof document !== 'undefined' && document.hidden)) return;
      timer = window.setTimeout(draw, computeMinimapPollDelayMs(idleTicks));
    };

    const draw = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const canvas = canvasRef.current;
      const base = baseCanvasRef.current;
      if (canvas && base) {
        const vp = viewportRef.current;
        const markers = markersRef?.current;
        const sig = `${mapTheme}|${palette}|${buildMinimapViewportSignature(vp)}|${markers?.sig || ''}`;
        if (sig !== lastSig) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const mw = MINI_W * 2;
            const mh = MINI_H * 2;
            ctx.clearRect(0, 0, mw, mh);
            ctx.drawImage(base, 0, 0);

            if (markers) {
              // 1. Live active battle beacons
              for (let i = 0; i < markers.battles.length; i++) {
                const b = markers.battles[i];
                const [mx, my] = projectWorldToMinimap(b.wx, b.wy, mw, mh);
                const col =
                  b.tone === 'axis'
                    ? victorCols.axisFill
                    : b.tone === 'ussr'
                    ? victorCols.ussrFill
                    : b.tone === 'gold'
                    ? '#f5cc74'
                    : victorCols.alliesFill;
                ctx.fillStyle = col;
                ctx.globalAlpha = 0.34;
                ctx.beginPath();
                ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.beginPath();
                ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
                ctx.fill();
              }

              // 2. Classroom annotation pin dots
              for (let i = 0; i < markers.annotations.length; i++) {
                const a = markers.annotations[i];
                const [mx, my] = projectWorldToMinimap(a.wx, a.wy, mw, mh);
                const c = annCols[a.color] || annCols.gold;
                ctx.beginPath();
                ctx.arc(mx, my, 3.0, 0, Math.PI * 2);
                ctx.fillStyle = c.fill;
                ctx.fill();
                ctx.strokeStyle = '#090f17';
                ctx.lineWidth = 1.1;
                ctx.stroke();
              }

              // 3. Selected entity gold crosshair
              if (markers.selectedPt) {
                const [sx, sy] = projectWorldToMinimap(
                  markers.selectedPt[0],
                  markers.selectedPt[1],
                  mw,
                  mh
                );
                ctx.save();
                ctx.strokeStyle = '#ffe082';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(sx, sy, 5.2, 0, Math.PI * 2);
                ctx.moveTo(sx - 9, sy);
                ctx.lineTo(sx - 4, sy);
                ctx.moveTo(sx + 4, sy);
                ctx.lineTo(sx + 9, sy);
                ctx.moveTo(sx, sy - 9);
                ctx.lineTo(sx, sy - 4);
                ctx.moveTo(sx, sy + 4);
                ctx.lineTo(sx, sy + 9);
                ctx.stroke();
                ctx.restore();
              }
            }

            const rects = computeMinimapRects(vp, mw, mh);
            ctx.fillStyle = theme.minimapFrameFill;
            for (const r of rects) {
              ctx.fillRect(r.x, r.y, r.w, r.h);
            }
            const edges = buildMinimapStrokeEdges(rects, mw, mh);
            ctx.strokeStyle = theme.minimapFrameStroke;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i < edges.length; i++) {
              const e = edges[i];
              ctx.moveTo(e[0], e[1]);
              ctx.lineTo(e[2], e[3]);
            }
            ctx.stroke();
            lastSig = sig;
            idleTicks = 0;
          }
        } else {
          idleTicks = Math.min(10, idleTicks + 1);
        }
      }
      scheduleNext();
    };

    if (viewportNotifyRef) {
      viewportNotifyRef.current = draw;
    }

    triggerRedrawRef.current = () => {
      window.clearTimeout(timer);
      idleTicks = 0;
      draw();
    };

    const handleVisibilityChange = () => {
      window.clearTimeout(timer);
      if (typeof document !== 'undefined' && !document.hidden && !cancelled) {
        lastSig = '';
        idleTicks = 0;
        draw();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    draw();
    return () => {
      cancelled = true;
      if (viewportNotifyRef && viewportNotifyRef.current === draw) {
        viewportNotifyRef.current = null;
      }
      triggerRedrawRef.current = null;
      window.clearTimeout(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [expanded, presentationMode, viewportRef, viewportNotifyRef, markersRef, baked, mapTheme, palette]);

  if (presentationMode) return null;

  const navigateFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { wx, wy } = computeMinimapWorldCoords(
      clientX - rect.left,
      clientY - rect.top,
      rect.width,
      rect.height
    );
    const [lon, lat] = invertGlobal(wx, wy);
    onNavigateToLonLat(lon, lat);
    triggerRedrawRef.current?.();
  };

  const endPointerDrag = (canvasEl: HTMLCanvasElement, pointerId: number) => {
    if (activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    if (canvasEl.hasPointerCapture?.(pointerId)) {
      try {
        canvasEl.releasePointerCapture(pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
  };

  const bottomPx = telemetryOpen
    ? bottomClearancePx + Math.max(122, telemetryHeight) + 12
    : bottomClearancePx;
  const leftStyle =
    typeof leftPx === 'number' && Number.isFinite(leftPx)
      ? `${leftPx}px`
      : leftSidebarOpen
      ? '326px'
      : '12px';

  return (
    <div
      style={{ left: leftStyle, bottom: `${bottomPx}px` }}
      className="no-print hidden md:block absolute z-20 transition-[left,right] duration-200"
    >
      {expanded ? (
        <div className="war-panel rounded-xl overflow-hidden border border-[#d4a857]/30 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1 bg-[#0b121c]/90 border-b border-white/8">
            <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#d4a857] flex items-center gap-1">
              <Globe2 className="w-3 h-3" /> Overview
            </span>
            <button
              ref={minimizeBtnRef}
              type="button"
              onClick={() => {
                userToggledRef.current = true;
                setExpanded(false);
              }}
              aria-expanded={true}
              aria-label="Minimize Tactical Overview Map"
              title="Minimize Tactical Overview Map"
              className="text-[#8d9aa9] hover:text-[#f5cc74] cursor-pointer"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          </div>
          <canvas
            ref={canvasRef}
            role="application"
            tabIndex={0}
            aria-label="Tactical world overview minimap. Click, drag, or use arrow keys to pan the map; press Home to recenter."
            width={MINI_W * 2}
            height={MINI_H * 2}
            style={{ width: MINI_W, height: MINI_H }}
            onKeyDown={(e) => {
              if (e.metaKey || e.ctrlKey || e.altKey) return;
              const next = stepMinimapKeyboardPan(viewportRef.current, e.key, e.shiftKey);
              if (!next) return;
              e.preventDefault();
              e.stopPropagation();
              onNavigateToLonLat(next[0], next[1]);
              triggerRedrawRef.current?.();
            }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              activePointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture?.(e.pointerId);
              } catch {
                // Ignore if capture unsupported
              }
              navigateFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (activePointerIdRef.current === e.pointerId) {
                navigateFromClient(e.clientX, e.clientY);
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
            className="block cursor-crosshair touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f5cc74]"
            title="Click, drag, or use arrow keys to pan the global map"
          />
        </div>
      ) : (
        <button
          ref={expandBtnRef}
          type="button"
          onClick={() => {
            userToggledRef.current = true;
            setExpanded(true);
          }}
          aria-expanded={false}
          aria-label="Expand Tactical Overview Map"
          title="Show Tactical Minimap"
          className="war-panel px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-[10px] font-mono-tech text-[#d4a857] hover:border-[#d4a857]/60 cursor-pointer"
        >
          <Globe2 className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>
      )}
    </div>
  );
});
