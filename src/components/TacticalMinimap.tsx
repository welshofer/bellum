import React, { useEffect, useRef, useState } from 'react';
import { Globe2, Minimize2 } from 'lucide-react';
import { BakedGlobalAtlas } from '../map/bakedAtlas';
import { WORLD_H, WORLD_W, invertGlobal } from '../map/projection';
import { buildMinimapViewportSignature } from '../utils/perfUtils';

interface TacticalMinimapProps {
  baked: BakedGlobalAtlas;
  viewportRef: React.MutableRefObject<{ wx: number; wy: number; ww: number; wh: number }>;
  onNavigateToLonLat: (lon: number, lat: number) => void;
  leftSidebarOpen: boolean;
  telemetryOpen: boolean;
  telemetryHeight?: number;
  presentationMode: boolean;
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

export const TacticalMinimap: React.FC<TacticalMinimapProps> = React.memo(({
  baked,
  viewportRef,
  onNavigateToLonLat,
  leftSidebarOpen,
  telemetryOpen,
  telemetryHeight = 0,
  presentationMode,
}) => {
  const [expanded, setExpanded] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  // Bake miniature land silhouette once
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = MINI_W * 2;
    c.height = MINI_H * 2;
    const ctx = c.getContext('2d');
    if (ctx) {
      const sx = (MINI_W * 2) / WORLD_W;
      const sy = (MINI_H * 2) / WORLD_H;
      ctx.fillStyle = '#08131f';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.save();
      ctx.scale(sx, sy);
      ctx.fillStyle = '#2b3d52';
      ctx.fill(baked.landPath);
      ctx.strokeStyle = 'rgba(212, 168, 87, 0.35)';
      ctx.lineWidth = 4;
      ctx.stroke(baked.landPath);
      ctx.restore();
    }
    baseCanvasRef.current = c;
  }, [baked]);

  // Draw live viewport box at lightweight ~12.5Hz sync, skipping unchanged frames & pausing when hidden
  useEffect(() => {
    if (!expanded || presentationMode) return;
    let timer = 0;
    let lastSig = '';
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled || (typeof document !== 'undefined' && document.hidden)) return;
      timer = window.setTimeout(draw, 80);
    };

    const draw = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const canvas = canvasRef.current;
      const base = baseCanvasRef.current;
      if (canvas && base) {
        const vp = viewportRef.current;
        const sig = buildMinimapViewportSignature(vp);
        if (sig !== lastSig) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, MINI_W * 2, MINI_H * 2);
            ctx.drawImage(base, 0, 0);

            const sx = (MINI_W * 2) / WORLD_W;
            const sy = (MINI_H * 2) / WORLD_H;

            const normWx = ((vp.wx % WORLD_W) + WORLD_W) % WORLD_W;
            const boxW = Math.min(WORLD_W, vp.ww) * sx;
            const boxH = Math.min(WORLD_H, vp.wh) * sy;
            const boxY = Math.max(0, Math.min(MINI_H * 2 - boxH, vp.wy * sy));

            const drawBox = (xPx: number) => {
              ctx.fillStyle = 'rgba(212, 168, 87, 0.16)';
              ctx.fillRect(xPx, boxY, boxW, boxH);
              ctx.strokeStyle = '#ffd666';
              ctx.lineWidth = 2.4;
              ctx.strokeRect(xPx, boxY, boxW, boxH);
            };

            const bx = normWx * sx;
            drawBox(bx);
            if (bx + boxW > MINI_W * 2) {
              drawBox(bx - MINI_W * 2);
            }
            lastSig = sig;
          }
        }
      }
      scheduleNext();
    };

    const handleVisibilityChange = () => {
      window.clearTimeout(timer);
      if (typeof document !== 'undefined' && !document.hidden && !cancelled) {
        lastSig = '';
        draw();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    draw();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [expanded, presentationMode, viewportRef, baked]);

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

  const bottomPx = telemetryOpen ? 126 + Math.max(122, telemetryHeight) + 12 : 128;
  const leftStyle = leftSidebarOpen ? '326px' : '12px';

  return (
    <div
      style={{ left: leftStyle, bottom: `${bottomPx}px` }}
      className="hidden md:block absolute z-20 transition-all duration-200"
    >
      {expanded ? (
        <div className="war-panel rounded-xl overflow-hidden border border-[#d4a857]/30 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1 bg-[#0b121c]/90 border-b border-white/8">
            <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#d4a857] flex items-center gap-1">
              <Globe2 className="w-3 h-3" /> Overview
            </span>
            <button
              onClick={() => setExpanded(false)}
              title="Minimize Tactical Overview Map"
              className="text-[#8d9aa9] hover:text-[#f5cc74] cursor-pointer"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={MINI_W * 2}
            height={MINI_H * 2}
            style={{ width: MINI_W, height: MINI_H }}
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
            className="block cursor-crosshair touch-none select-none"
            title="Click or drag to pan the global map"
          />
        </div>
      ) : (
        <button
          onClick={() => setExpanded(true)}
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
