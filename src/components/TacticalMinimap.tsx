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
import { MapThemeId, getMapTheme } from '../utils/mapThemes';
import { buildMinimapViewportSignature } from '../utils/perfUtils';

interface TacticalMinimapProps {
  baked: BakedGlobalAtlas;
  viewportRef: React.MutableRefObject<{ wx: number; wy: number; ww: number; wh: number }>;
  viewportNotifyRef?: React.MutableRefObject<(() => void) | null>;
  onNavigateToLonLat: (lon: number, lat: number) => void;
  leftSidebarOpen: boolean;
  leftPx?: number;
  telemetryOpen: boolean;
  telemetryHeight?: number;
  bottomClearancePx?: number;
  presentationMode: boolean;
  mapTheme?: MapThemeId;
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
  onNavigateToLonLat,
  leftSidebarOpen,
  leftPx,
  telemetryOpen,
  telemetryHeight = 0,
  bottomClearancePx = 128,
  presentationMode,
  mapTheme = 'obsidian',
}) => {
  const [expanded, setExpanded] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const triggerRedrawRef = useRef<(() => void) | null>(null);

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
        const sig = `${mapTheme}|${buildMinimapViewportSignature(vp)}`;
        if (sig !== lastSig) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, MINI_W * 2, MINI_H * 2);
            ctx.drawImage(base, 0, 0);

            const rects = computeMinimapRects(vp, MINI_W * 2, MINI_H * 2);
            ctx.fillStyle = theme.minimapFrameFill;
            for (const r of rects) {
              ctx.fillRect(r.x, r.y, r.w, r.h);
            }
            const edges = buildMinimapStrokeEdges(rects, MINI_W * 2, MINI_H * 2);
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
  }, [expanded, presentationMode, viewportRef, viewportNotifyRef, baked, mapTheme]);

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
      className="no-print hidden md:block absolute z-20 transition-all duration-200"
    >
      {expanded ? (
        <div className="war-panel rounded-xl overflow-hidden border border-[#d4a857]/30 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1 bg-[#0b121c]/90 border-b border-white/8">
            <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#d4a857] flex items-center gap-1">
              <Globe2 className="w-3 h-3" /> Overview
            </span>
            <button
              onClick={() => setExpanded(false)}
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
          onClick={() => setExpanded(true)}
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
