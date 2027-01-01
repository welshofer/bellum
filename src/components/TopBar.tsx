import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Film,
  HelpCircle,
  History,
  Link2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Search,
  Trophy,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CameraView } from '../types/ww2';
import { CAMERA_VIEWS } from '../data/operations';
import {
  PopoverDismissReason,
  shouldRestoreFocusOnDismiss,
  useDismissablePopover,
} from '../hooks/useDismissablePopover';
import { isElementFocusableInTree } from '../hooks/useFocusTrap';

export type ShareLinkOutcome = 'copied' | 'address_bar_only' | 'unavailable';

export interface OrderedTopBarPreset {
  cam: CameraView;
  hotkey: string;
}

const TOPBAR_PRESET_PRIORITY: readonly string[] = [
  'global-world',
  'europe-full',
  'pacific-theater',
  'eastern-front',
  'west-uk',
  'china-manchuria',
  'north-africa',
  'se-asia-india',
  'atlantic-usa',
  'postwar-world',
];

/**
 * Orders theater camera presets for the TopBar strip so core global theaters
 * (Global, Europe, Pacific, Eastern Front, West & UK, China/Japan) remain visible
 * without horizontal scrolling at 1024–1280px while preserving original 1–9, 0 hotkeys.
 */
export function getOrderedTopBarPresets(
  views: readonly CameraView[]
): OrderedTopBarPreset[] {
  const withHotkey = views.map((cam, idx) => ({
    cam,
    hotkey: idx === 9 ? '0' : String(idx + 1),
    origIdx: idx,
  }));
  const priorityIndex = new Map<string, number>(
    TOPBAR_PRESET_PRIORITY.map((id, i) => [id, i])
  );
  withHotkey.sort((a, b) => {
    const pa = priorityIndex.get(a.cam.id) ?? TOPBAR_PRESET_PRIORITY.length + a.origIdx;
    const pb = priorityIndex.get(b.cam.id) ?? TOPBAR_PRESET_PRIORITY.length + b.origIdx;
    return pa - pb;
  });
  return withHotkey.map(({ cam, hotkey }) => ({ cam, hotkey }));
}

/**
 * Pure WAI-ARIA Menu keyboard index resolver (ArrowDown, ArrowUp, Home, End).
 */
export function resolveMenuFocusIndex(
  currentIndex: number,
  totalItems: number,
  key: string
): number | null {
  if (totalItems <= 0) return null;
  if (key === 'ArrowDown') return (currentIndex + 1 + totalItems) % totalItems;
  if (key === 'ArrowUp') return (currentIndex - 1 + totalItems) % totalItems;
  if (key === 'Home') return 0;
  if (key === 'End') return totalItems - 1;
  return null;
}

/**
 * Computes a viewport-proportional horizontal scroll step for the TopBar theater preset strip
 * (70% of container width, clamped to [120, 260]px) so chevron clicks advance cleanly across
 * both 768px tablets and 1440px monitors without hard-coded jumps.
 */
export function computePresetScrollDelta(containerWidth: number, direction: -1 | 1): number {
  const safeW = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 240;
  const step = Math.max(120, Math.min(260, Math.round(safeW * 0.7)));
  return direction < 0 ? -step : step;
}

/**
 * Safely updates browser history and copies an atlas deep link to the clipboard,
 * reporting honest outcomes when non-HTTP(S) origins, SecurityErrors, or clipboard
 * restrictions prevent automatic copying.
 */
export async function executeShareDeepLink(
  shareUrl: string,
  env: {
    replaceState?: (url: string) => void;
    writeClipboard?: (text: string) => Promise<void>;
  }
): Promise<ShareLinkOutcome> {
  if (!shareUrl) return 'unavailable';
  let addressBarUpdated = false;
  if (env.replaceState) {
    try {
      env.replaceState(shareUrl);
      addressBarUpdated = true;
    } catch {
      addressBarUpdated = false;
    }
  }
  if (env.writeClipboard) {
    try {
      await env.writeClipboard(shareUrl);
      return 'copied';
    } catch {
      return addressBarUpdated ? 'address_bar_only' : 'unavailable';
    }
  }
  return addressBarUpdated ? 'address_bar_only' : 'unavailable';
}

interface TopBarProps {
  activeCameraId: string;
  onSelectCamera: (cam: CameraView) => void;
  autoFollow: boolean;
  onToggleAutoFollow: () => void;
  showAxisPeak: boolean;
  onToggleAxisPeak: () => void;
  showTelemetry: boolean;
  onToggleTelemetry: () => void;
  onCopyShareLink: () => Promise<ShareLinkOutcome> | ShareLinkOutcome | void;
  presentationMode: boolean;
  onTogglePresentation: () => void;
  leftOpen: boolean;
  onToggleLeft: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  bookmarkCount: number;
  onExportPng: () => Promise<boolean> | boolean | void;
  quizOpen: boolean;
  onToggleQuiz: () => void;
  storyMode: boolean;
  onToggleStoryMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenHelp: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  activeCameraId,
  onSelectCamera,
  autoFollow,
  onToggleAutoFollow,
  showAxisPeak,
  onToggleAxisPeak,
  showTelemetry,
  onToggleTelemetry,
  onCopyShareLink,
  presentationMode,
  onTogglePresentation,
  leftOpen,
  onToggleLeft,
  rightOpen,
  onToggleRight,
  onOpenSearch,
  onOpenBookmarks,
  bookmarkCount,
  onExportPng,
  quizOpen,
  onToggleQuiz,
  storyMode,
  onToggleStoryMode,
  soundEnabled,
  onToggleSound,
  onOpenHelp,
}) => {
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [presetScroll, setPresetScroll] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const presetNavRef = useRef<HTMLElement>(null);
  const presetBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const toolsTriggerRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuInitialFocusRef = useRef<'first' | 'last'>('first');
  const toolsMenuRefs = useMemo(() => [toolsMenuRef], []);
  const getVisibleMenuItems = useCallback(
    () =>
      menuItemRefs.current.filter(
        (el): el is HTMLButtonElement => Boolean(el) && isElementFocusableInTree(el, toolsMenuRef.current)
      ),
    []
  );
  const closeToolsMenu = useCallback((returnFocusToTrigger = true) => {
    const returnFocus = Boolean(
      returnFocusToTrigger &&
        typeof document !== 'undefined' &&
        toolsMenuRef.current &&
        toolsMenuRef.current.contains(document.activeElement)
    );
    setToolsMenuOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => toolsTriggerRef.current?.focus());
    }
  }, []);
  const handleDismissToolsPopover = useCallback(
    (reason: PopoverDismissReason) => {
      closeToolsMenu(shouldRestoreFocusOnDismiss(reason));
    },
    [closeToolsMenu]
  );
  useDismissablePopover(toolsMenuOpen, handleDismissToolsPopover, toolsMenuRefs);
  const copyTimerRef = useRef<number>(0);
  const exportTimerRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const exportingRef = useRef<boolean>(false);
  const orderedPresets = useMemo(() => getOrderedTopBarPresets(CAMERA_VIEWS), []);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      const items = getVisibleMenuItems();
      if (items.length === 0) return;
      const target = menuInitialFocusRef.current === 'last' ? items[items.length - 1] : items[0];
      menuInitialFocusRef.current = 'first';
      target?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [getVisibleMenuItems, toolsMenuOpen]);

  useEffect(() => {
    if (!toolsMenuOpen || typeof window === 'undefined') return;
    const onResize = () => {
      if (window.innerWidth >= 1536) {
        setToolsMenuOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [toolsMenuOpen]);

  useEffect(() => {
    if (quizOpen) {
      setToolsMenuOpen(false);
    }
  }, [quizOpen]);

  const handleToolsMenuKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeToolsMenu(true);
        return;
      }
      if (e.key === 'Tab') {
        toolsTriggerRef.current?.focus();
        setToolsMenuOpen(false);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const items = getVisibleMenuItems();
      if (items.length === 0) return;
      const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
      const nextIdx = resolveMenuFocusIndex(activeIdx < 0 ? 0 : activeIdx, items.length, e.key);
      if (nextIdx !== null) {
        e.preventDefault();
        e.stopPropagation();
        items[nextIdx]?.focus();
      }
    },
    [closeToolsMenu, getVisibleMenuItems]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      window.clearTimeout(copyTimerRef.current);
      window.clearTimeout(exportTimerRef.current);
    };
  }, []);

  const syncPresetScroll = useCallback(() => {
    const el = presetNavRef.current;
    if (!el) return;
    const canLeft = el.scrollLeft > 4;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setPresetScroll((prev) =>
      prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight }
    );
  }, []);

  useEffect(() => {
    const el = presetNavRef.current;
    if (!el) return;
    syncPresetScroll();
    el.addEventListener('scroll', syncPresetScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncPresetScroll);
      ro.observe(el);
    }
    window.addEventListener('resize', syncPresetScroll);
    return () => {
      el.removeEventListener('scroll', syncPresetScroll);
      ro?.disconnect();
      window.removeEventListener('resize', syncPresetScroll);
    };
  }, [syncPresetScroll]);

  const scrollPresetsBy = useCallback((direction: -1 | 1) => {
    const el = presetNavRef.current;
    if (!el) return;
    el.scrollBy({ left: computePresetScrollDelta(el.clientWidth, direction), behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const btn = presetBtnRefs.current[activeCameraId];
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }, [activeCameraId]);

  const handleShare = () => {
    void Promise.resolve(onCopyShareLink()).then((outcome) => {
      if (!isMountedRef.current) return;
      if (outcome !== 'copied') {
        setCopied(false);
        return;
      }
      setCopied(true);
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = 0;
        if (isMountedRef.current) setCopied(false);
      }, 1800);
    }).catch(() => {
      if (isMountedRef.current) setCopied(false);
    });
  };

  const handleExport = () => {
    if (exportingRef.current) return;
    exportingRef.current = true;
    void Promise.resolve(onExportPng()).then((ok) => {
      if (!isMountedRef.current) return;
      if (ok !== true) {
        setExported(false);
        return;
      }
      setExported(true);
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = window.setTimeout(() => {
        exportTimerRef.current = 0;
        if (isMountedRef.current) setExported(false);
      }, 1800);
    }).catch(() => {
      if (isMountedRef.current) setExported(false);
    }).finally(() => {
      exportingRef.current = false;
    });
  };
  return (
    <header className="war-panel absolute top-2.5 left-3 right-3 z-[42] h-12 rounded-xl px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-2">
      {/* Left: Brand & Sidebar Toggle */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {!presentationMode && (
          <button
            onClick={onToggleLeft}
            aria-label="Toggle Chapters, Events, Layers and Legend Sidebar"
            aria-pressed={leftOpen}
            title="Toggle Chapters, Layers & Legend"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              leftOpen
                ? 'border-[#d4a857]/50 bg-[#d4a857]/15 text-[#f6d58b]'
                : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e2b65e] to-[#8a6020] flex items-center justify-center shadow-inner border border-[#f8df9c]/50">
            <Compass className="w-4 h-4 text-[#0b1017]" />
          </div>
          <div className="leading-none hidden min-[400px]:block">
            <div className="font-display text-sm font-bold tracking-widest text-[#f5eedc]">
              BELLUM
            </div>
            <div className="font-mono-tech text-[10px] text-[#c4a15a] tracking-wider uppercase hidden lg:block">
              Global WWII · 1931–1946
            </div>
          </div>
        </div>
      </div>

      {/* Center: Quick Theater Camera Focus Pills with horizontal overflow scroll affordances */}
      <div className="hidden sm:flex relative flex-1 min-w-0 items-center overflow-hidden">
        {presetScroll.left && (
          <button
            type="button"
            onClick={() => scrollPresetsBy(-1)}
            aria-label="Scroll theater presets left"
            title="More theater presets left"
            className="shrink-0 z-10 h-7 w-5 flex items-center justify-center rounded-md bg-gradient-to-r from-[#0d1521] via-[#0d1521]/95 to-transparent text-[#d4a857] hover:text-[#ffe4a0] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}
        <nav
          ref={presetNavRef}
          aria-label="Theater camera presets"
          style={
            presetScroll.left || presetScroll.right
              ? {
                  maskImage: `linear-gradient(to right, ${presetScroll.left ? 'transparent 0%, black 28px' : 'black 0%'}, ${presetScroll.right ? 'black calc(100% - 28px), transparent 100%' : 'black 100%'})`,
                  WebkitMaskImage: `linear-gradient(to right, ${presetScroll.left ? 'transparent 0%, black 28px' : 'black 0%'}, ${presetScroll.right ? 'black calc(100% - 28px), transparent 100%' : 'black 100%'})`,
                }
              : undefined
          }
          className="flex flex-1 min-w-0 items-center gap-0.5 xl:gap-1 overflow-x-auto no-scrollbar snap-x snap-proximity py-1 px-0.5 xl:px-1"
        >
          {orderedPresets.map(({ cam, hotkey }) => {
            const isActive = activeCameraId === cam.id;
            return (
              <button
                key={cam.id}
                ref={(el) => {
                  presetBtnRefs.current[cam.id] = el;
                }}
                onClick={() => onSelectCamera(cam)}
                aria-pressed={isActive}
                title={`${cam.name} (Shortcut: ${hotkey})`}
                className={`snap-start whitespace-nowrap px-1.5 xl:px-2 py-1 rounded-md text-[10px] xl:text-[10.5px] font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-[#d4a857]/22 text-[#f8db93] border border-[#d4a857]/50'
                    : 'text-[#a5b0be] hover:text-[#f2ecdf] hover:bg-white/6 border border-transparent'
                }`}
              >
                {cam.shortName}
              </button>
            );
          })}
        </nav>
        {presetScroll.right && (
          <button
            type="button"
            onClick={() => scrollPresetsBy(1)}
            aria-label="Scroll theater presets right"
            title="More theater presets right"
            className="shrink-0 z-10 h-7 w-5 flex items-center justify-center rounded-md bg-gradient-to-l from-[#0d1521] via-[#0d1521]/95 to-transparent text-[#d4a857] hover:text-[#ffe4a0] cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Right: Classroom Controls */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          onClick={onOpenSearch}
          aria-label="Global Atlas Search"
          title="Search Battles, Units, Countries, Forts & Dates (⌘K or /)"
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-white/12 bg-[#0d1521]/80 text-[11px] font-medium text-[#c5cfd9] hover:text-[#f8db93] hover:border-[#d4a857]/45 transition cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[#d4a857]" />
          <span className="hidden xl:inline">Search</span>
          <kbd className="hidden 2xl:inline font-mono-tech text-[10px] text-[#8d9aa9] bg-white/6 px-1 rounded">
            ⌘K
          </kbd>
        </button>

        <button
          onClick={onToggleAxisPeak}
          aria-pressed={showAxisPeak}
          title="Compare current frontlines against dashed historical ghost outlines (Dec ’41, Peak ’42, D-Day ’44, V-E ’45 · Shortcut: G)"
          className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            showAxisPeak
              ? 'bg-[#c43b42]/28 border-[#ff7a7d]/60 text-[#ffd2d4]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Compare</span>
        </button>

        <button
          onClick={onToggleTelemetry}
          aria-pressed={showTelemetry}
          title="Toggle Live Strategic Telemetry HUD (Shortcut: S)"
          className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            showTelemetry
              ? 'bg-[#d4a857]/22 border-[#f0c771]/55 text-[#fae0a2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Stats</span>
        </button>

        <button
          onClick={onToggleAutoFollow}
          aria-pressed={autoFollow}
          title="Auto-Follow Camera tracks each chapter theater during playback"
          className={`hidden 2xl:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            autoFollow
              ? 'bg-[#3b82c4]/25 border-[#6cb8ff]/55 text-[#bce2ff]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span>Auto</span>
        </button>

        <button
          onClick={onToggleStoryMode}
          aria-pressed={storyMode}
          title="Cinematic WWII Documentary Story Mode (auto-plays all 14 chapters with theater camera framing · Shortcut: T)"
          className={`hidden 2xl:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            storyMode
              ? 'bg-[#d4a857] text-[#0c1118] border-[#f6d98c] font-semibold'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f8db93] hover:border-[#d4a857]/40'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>Story</span>
        </button>

        <button
          onClick={onToggleQuiz}
          aria-pressed={quizOpen}
          title="Classroom WWII Strategy Quiz Challenge (Shortcut: Q)"
          className={`hidden xl:flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
            quizOpen
              ? 'bg-[#d4a857]/25 border-[#f0c771]/60 text-[#fae0a2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 text-[#f5cc74]" />
          <span>Quiz</span>
        </button>

        <button
          onClick={onOpenBookmarks}
          aria-label="Open Classroom Lesson Bookmarks and Slide Deck"
          title="Classroom Lesson Bookmarks & Slide Deck (Shortcut: B)"
          className="relative p-1.5 rounded-lg border border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
        >
          <Bookmark className="w-4 h-4" />
          {bookmarkCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-0.5 rounded-full bg-[#d4a857] text-[#0c1118] font-mono-tech text-[10px] font-bold flex items-center justify-center">
              {bookmarkCount}
            </span>
          )}
        </button>

        <button
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute war-room audio cues' : 'Enable subtle war-room audio cues'}
          title={soundEnabled ? 'War-Room Audio Cues ON (click to mute)' : 'War-Room Audio Cues Muted (click to enable subtle telegraph & chime cues)'}
          className={`hidden sm:flex p-1.5 rounded-lg border transition cursor-pointer ${
            soundEnabled
              ? 'border-[#d4a857]/55 bg-[#d4a857]/18 text-[#f8db93]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        <button
          onClick={handleExport}
          aria-label="Export High-Resolution Annotated Slide PNG"
          title="Export High-Resolution Annotated Slide PNG (with date, chapter & legend)"
          className={`hidden sm:flex p-1.5 rounded-lg border transition cursor-pointer ${
            exported
              ? 'border-[#44cf95]/60 bg-[#44cf95]/20 text-[#86f2c2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
          }`}
        >
          {exported ? <Check className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
        </button>

        {/* Responsive Overflow Tools Menu (ensures Compare, Stats, Auto & PNG Export work on tablets & 1024px projectors!) */}
        <div ref={toolsMenuRef} className="relative 2xl:hidden">
          <button
            ref={toolsTriggerRef}
            onClick={() => {
              menuInitialFocusRef.current = 'first';
              setToolsMenuOpen((v) => !v);
            }}
            onKeyDown={(e) => {
              if (!toolsMenuOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault();
                menuInitialFocusRef.current = e.key === 'ArrowUp' ? 'last' : 'first';
                setToolsMenuOpen(true);
              }
            }}
            aria-haspopup="menu"
            aria-expanded={toolsMenuOpen}
            aria-label="More Atlas Tools"
            title="More Tools (Compare, Stats, Auto-Follow, Export)"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              toolsMenuOpen
                ? 'border-[#d4a857]/60 bg-[#d4a857]/20 text-[#f8db93]'
                : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {toolsMenuOpen && (
            <div
              role="menu"
              aria-label="Additional Atlas Tools"
              onKeyDown={handleToolsMenuKeyDown}
              className="war-panel absolute right-0 top-full mt-2 w-48 rounded-xl p-1.5 border border-[#d4a857]/40 shadow-2xl space-y-0.5 z-50"
            >
              <button
                ref={(el) => {
                  menuItemRefs.current[0] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={showAxisPeak}
                onClick={() => {
                  onToggleAxisPeak();
                  closeToolsMenu();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2"><History className="w-3.5 h-3.5 text-[#ff8a8d]" /> Ghost Compare</span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{showAxisPeak ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[1] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={showTelemetry}
                onClick={() => {
                  onToggleTelemetry();
                  closeToolsMenu();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2"><BarChart3 className="w-3.5 h-3.5 text-[#f0c771]" /> Telemetry HUD</span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{showTelemetry ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[2] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={autoFollow}
                onClick={() => {
                  onToggleAutoFollow();
                  closeToolsMenu();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2"><Video className="w-3.5 h-3.5 text-[#7ec4ff]" /> Auto-Follow Cam</span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{autoFollow ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[3] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={storyMode}
                onClick={() => {
                  onToggleStoryMode();
                  closeToolsMenu();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2"><Film className="w-3.5 h-3.5 text-[#f5cc74]" /> Story Mode (T)</span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{storyMode ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[4] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={quizOpen}
                onClick={() => {
                  toolsTriggerRef.current?.focus();
                  onToggleQuiz();
                  closeToolsMenu(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2"><Trophy className="w-3.5 h-3.5 text-[#f5cc74]" /> Strategy Quiz</span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{quizOpen ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[5] = el;
                }}
                role="menuitemcheckbox"
                aria-checked={soundEnabled}
                onClick={() => {
                  onToggleSound();
                  closeToolsMenu();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#f5cc74]" /> : <VolumeX className="w-3.5 h-3.5 text-[#9aa6b5]" />}
                  Audio Cues
                </span>
                <span className="font-mono-tech text-[10px] text-[#d4a857]">{soundEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[6] = el;
                }}
                role="menuitem"
                onClick={() => {
                  handleExport();
                  closeToolsMenu();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#6be0a6]" /> Export Slide PNG
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[7] = el;
                }}
                role="menuitem"
                onClick={() => {
                  handleShare();
                  closeToolsMenu();
                }}
                className="sm:hidden w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-[#7ec4ff]" /> Share Lesson Link
              </button>
              <button
                ref={(el) => {
                  menuItemRefs.current[8] = el;
                }}
                role="menuitem"
                onClick={() => {
                  toolsTriggerRef.current?.focus();
                  onOpenHelp();
                  closeToolsMenu(false);
                }}
                className="sm:hidden w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#e5dfd2] hover:bg-white/8 focus:bg-white/10 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#f5cc74]" /> Shortcuts &amp; Guide
              </button>
            </div>
          )}
        </div>

        <button
          onClick={handleShare}
          aria-label="Copy shareable lesson link"
          title="Copy shareable lesson link to this exact date & theater!"
          className={`hidden sm:flex p-1.5 rounded-lg border transition cursor-pointer ${
            copied
              ? 'border-[#44cf95]/60 bg-[#44cf95]/20 text-[#86f2c2]'
              : 'border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40'
          }`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
        </button>

        <button
          onClick={onTogglePresentation}
          aria-pressed={presentationMode}
          aria-label={presentationMode ? 'Exit Classroom Presentation Mode' : 'Enter Classroom Presentation Mode'}
          title="Classroom Presentation Mode (Shortcut: F)"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
            presentationMode
              ? 'bg-[#d4a857] text-[#0c1118] border-[#f6d98c]'
              : 'border-[#d4a857]/35 bg-[#d4a857]/12 text-[#f3d186] hover:bg-[#d4a857]/22'
          }`}
        >
          {presentationMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{presentationMode ? 'Exit Present' : 'Present'}</span>
        </button>

        <button
          onClick={onOpenHelp}
          aria-label="Open Teacher Guide and Keyboard Shortcuts"
          title="Teacher Guide & Keyboard Shortcuts (Shortcut: ?)"
          className="hidden sm:flex p-1.5 rounded-lg border border-white/10 text-[#9aa6b5] hover:text-[#f5cc74] hover:border-[#d4a857]/40 transition cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {!presentationMode && (
          <button
            onClick={onToggleRight}
            aria-label="Toggle Classroom Briefing and Dossier Inspector"
            aria-pressed={rightOpen}
            title="Toggle Classroom Briefing & Inspector"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              rightOpen
                ? 'border-[#d4a857]/50 bg-[#d4a857]/15 text-[#f6d58b]'
                : 'border-white/10 text-[#9aa6b5] hover:text-[#efeae0]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
});
