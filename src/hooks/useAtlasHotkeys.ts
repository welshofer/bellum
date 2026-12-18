import { useEffect } from 'react';
import { CameraView, ClassroomChapter } from '../types/ww2';
import { CAMERA_VIEWS, CLASSROOM_CHAPTERS } from '../data/operations';

export interface UseAtlasHotkeysOptions {
  activeChapterId: string;
  dayRef: React.MutableRefObject<number>;
  mapZoomControlRef: React.MutableRefObject<{ zoomBy: (factor: number) => void } | null>;
  searchOpen: boolean;
  bookmarksOpen: boolean;
  quizOpen: boolean;
  storyMode: boolean;
  presentingDeck: boolean;
  tourOpen: boolean;
  helpOpen: boolean;
  annotateActive: boolean;
  rulerActive: boolean;
  trackedUnitId: string | null;
  setDayBoth: (d: number) => void;
  onToggleSearch: () => void;
  onOpenSearch: () => void;
  onTogglePlay: () => void;
  onTogglePresentation: () => void;
  onToggleRuler: () => void;
  onToggleAnnotate: () => void;
  onToggleAxisPeak: () => void;
  onToggleLoopChapter: () => void;
  onToggleTelemetry: () => void;
  onToggleBookmarks: () => void;
  onToggleQuiz: () => void;
  onToggleStoryMode: () => void;
  onResetAllLayers: () => void;
  onTogglePerfHud: () => void;
  onToggleHelp: () => void;
  onSelectCamera: (cam: CameraView) => void;
  onSelectChapter: (ch: ClassroomChapter) => void;
  onCloseSearch: () => void;
  onCloseBookmarks: () => void;
  onCloseQuiz: () => void;
  onExitStoryMode: () => void;
  onExitDeckPresentation: () => void;
  onDismissTour: () => void;
  onCloseHelp: () => void;
  onExitAnnotate: () => void;
  onExitRuler: () => void;
  onStopTracking: () => void;
  onClearSelection: () => void;
}

export interface HotkeyTargetLike {
  tagName?: string;
  inputType?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

export interface HotkeyEventLike {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  defaultPrevented?: boolean;
  target: HotkeyTargetLike | null;
}

export interface HotkeyContext {
  searchOpen: boolean;
  bookmarksOpen: boolean;
  quizOpen: boolean;
  storyMode: boolean;
  presentingDeck: boolean;
  tourOpen: boolean;
  helpOpen: boolean;
  annotateActive: boolean;
  rulerActive: boolean;
  trackedUnitId: string | null;
}

export type AtlasHotkeyAction =
  | { type: 'none' }
  | { type: 'toggle_search'; preventDefault: true }
  | { type: 'open_search'; preventDefault: true }
  | { type: 'toggle_play'; preventDefault: true }
  | { type: 'step_days'; delta: number; preventDefault: true }
  | { type: 'toggle_presentation' }
  | { type: 'toggle_ruler' }
  | { type: 'toggle_annotate' }
  | { type: 'toggle_axis_peak' }
  | { type: 'toggle_loop_chapter' }
  | { type: 'toggle_telemetry' }
  | { type: 'toggle_bookmarks' }
  | { type: 'toggle_quiz' }
  | { type: 'toggle_story_mode' }
  | { type: 'zoom_by'; factor: number; preventDefault: true }
  | { type: 'reset_global_view'; preventDefault: true }
  | { type: 'reset_all_layers' }
  | { type: 'toggle_perf_hud' }
  | { type: 'toggle_help'; preventDefault: true }
  | { type: 'select_camera_index'; index: number }
  | { type: 'step_chapter'; delta: -1 | 1 }
  | {
      type: 'escape';
      target:
        | 'search'
        | 'bookmarks'
        | 'quiz'
        | 'story'
        | 'deck'
        | 'tour'
        | 'help'
        | 'annotate'
        | 'ruler'
        | 'tracking'
        | 'selection';
    };

const EDITABLE_TAGS = new Set(['TEXTAREA', 'SELECT']);
const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'image',
  'color',
]);
const SPACE_INTERACTIVE_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'image',
]);
const SPACE_INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY', 'SELECT']);
const SPACE_INTERACTIVE_ROLES = new Set([
  'button',
  'tab',
  'menuitem',
  'checkbox',
  'switch',
  'radio',
  'slider',
]);

function getInputType(target: HotkeyTargetLike | null): string {
  if (!target) return '';
  return (target.inputType ?? target.getAttribute?.('type') ?? '').toLowerCase();
}

function isRangeSliderTarget(target: HotkeyTargetLike | null): boolean {
  if (!target) return false;
  const tag = target.tagName?.toUpperCase();
  if (tag === 'INPUT' && getInputType(target) === 'range') return true;
  return target.getAttribute?.('role')?.toLowerCase() === 'slider';
}

function isEditableTarget(target: HotkeyTargetLike | null): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  if (!tag) return false;
  if (EDITABLE_TAGS.has(tag)) return true;
  if (tag === 'INPUT') {
    const inputType = getInputType(target);
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}

function isInteractiveSpaceTarget(target: HotkeyTargetLike | null): boolean {
  if (!target) return false;
  const tag = target.tagName?.toUpperCase();
  if (tag && SPACE_INTERACTIVE_TAGS.has(tag)) return true;
  if (tag === 'INPUT') {
    return SPACE_INTERACTIVE_INPUT_TYPES.has(getInputType(target));
  }
  const role = target.getAttribute?.('role')?.toLowerCase();
  return Boolean(role && SPACE_INTERACTIVE_ROLES.has(role));
}

/**
 * Pure keyboard event classifier for BELLUM global hotkeys.
 * Protects browser/OS modifier combos, form controls, focused buttons, and open modals.
 */
export function resolveAtlasHotkeyAction(
  e: HotkeyEventLike,
  ctx: HotkeyContext
): AtlasHotkeyAction {
  if (e.defaultPrevented) return { type: 'none' };

  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    return { type: 'toggle_search', preventDefault: true };
  }

  if (e.key === 'Escape') {
    if (ctx.searchOpen) return { type: 'escape', target: 'search' };
    if (ctx.bookmarksOpen) return { type: 'escape', target: 'bookmarks' };
    if (ctx.quizOpen) return { type: 'escape', target: 'quiz' };
    if (ctx.helpOpen) return { type: 'escape', target: 'help' };
    if (ctx.storyMode) return { type: 'escape', target: 'story' };
    if (ctx.presentingDeck) return { type: 'escape', target: 'deck' };
    if (ctx.tourOpen) return { type: 'escape', target: 'tour' };
    if (ctx.annotateActive) return { type: 'escape', target: 'annotate' };
    if (ctx.rulerActive) return { type: 'escape', target: 'ruler' };
    if (ctx.trackedUnitId) return { type: 'escape', target: 'tracking' };
    return { type: 'escape', target: 'selection' };
  }

  // Never intercept OS/browser shortcuts (Cmd+F, Ctrl+S, Cmd+A, Cmd+L, Cmd+T, Alt+...)
  if (e.metaKey || e.ctrlKey || e.altKey) return { type: 'none' };

  // Never intercept typing inside text inputs, textareas, selects, or contentEditable regions
  if (isEditableTarget(e.target)) return { type: 'none' };

  // Suppress background atlas shortcuts while blocking modals are open
  if (ctx.searchOpen || ctx.bookmarksOpen || ctx.helpOpen || ctx.quizOpen) return { type: 'none' };

  if (e.key === '/') {
    return { type: 'open_search', preventDefault: true };
  }
  if (e.code === 'Space') {
    if (isInteractiveSpaceTarget(e.target)) return { type: 'none' };
    return { type: 'toggle_play', preventDefault: true };
  }
  if (e.key === 'ArrowRight') {
    if (isRangeSliderTarget(e.target)) return { type: 'none' };
    return { type: 'step_days', delta: e.shiftKey ? 1 : 7, preventDefault: true };
  }
  if (e.key === 'ArrowLeft') {
    if (isRangeSliderTarget(e.target)) return { type: 'none' };
    return { type: 'step_days', delta: e.shiftKey ? -1 : -7, preventDefault: true };
  }
  if (e.shiftKey && (e.key === 'D' || e.key === 'd')) {
    return { type: 'toggle_perf_hud' };
  }
  if (e.key === '?') {
    return { type: 'toggle_help', preventDefault: true };
  }
  if (e.key === '+' || e.key === '=') {
    return { type: 'zoom_by', factor: 1.4, preventDefault: true };
  }
  if (e.key === '-' || e.key === '_') {
    return { type: 'zoom_by', factor: 0.7, preventDefault: true };
  }
  if (e.key === 'Home') {
    if (isRangeSliderTarget(e.target)) return { type: 'none' };
    return { type: 'reset_global_view', preventDefault: true };
  }
  if (e.key === ']') {
    return { type: 'step_chapter', delta: 1 };
  }
  if (e.key === '[') {
    return { type: 'step_chapter', delta: -1 };
  }
  if (/^[0-9]$/.test(e.key)) {
    return { type: 'select_camera_index', index: e.key === '0' ? 9 : Number(e.key) - 1 };
  }

  switch (e.key.toLowerCase()) {
    case 'f':
      return { type: 'toggle_presentation' };
    case 'm':
      return { type: 'toggle_ruler' };
    case 'a':
      return { type: 'toggle_annotate' };
    case 'g':
      return { type: 'toggle_axis_peak' };
    case 'l':
      return { type: 'toggle_loop_chapter' };
    case 's':
      return { type: 'toggle_telemetry' };
    case 'b':
      return { type: 'toggle_bookmarks' };
    case 'q':
      return { type: 'toggle_quiz' };
    case 't':
      return { type: 'toggle_story_mode' };
    case 'r':
      return { type: 'reset_all_layers' };
    default:
      return { type: 'none' };
  }
}

/**
 * Computes the next integer day when stepping via keyboard arrows,
 * flooring any fractional playback dayRef before adding delta.
 */
export function computeSteppedDay(currentDayRef: number, delta: number): number {
  return Math.floor(currentDayRef) + delta;
}

/**
 * Global keyboard shortcuts for classroom projection, timeline navigation,
 * map zoom/reset, and layered modal Escape dismissal.
 */
export function useAtlasHotkeys(opts: UseAtlasHotkeysOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const action = resolveAtlasHotkeyAction(
        {
          key: e.key,
          code: e.code,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          defaultPrevented: e.defaultPrevented,
          target: target
            ? {
                tagName: target.tagName,
                inputType:
                  target instanceof HTMLInputElement ? target.type.toLowerCase() : undefined,
                isContentEditable:
                  target instanceof HTMLElement ? target.isContentEditable : false,
                getAttribute: (name: string) => target.getAttribute(name),
              }
            : null,
        },
        {
          searchOpen: opts.searchOpen,
          bookmarksOpen: opts.bookmarksOpen,
          quizOpen: opts.quizOpen,
          storyMode: opts.storyMode,
          presentingDeck: opts.presentingDeck,
          tourOpen: opts.tourOpen,
          helpOpen: opts.helpOpen,
          annotateActive: opts.annotateActive,
          rulerActive: opts.rulerActive,
          trackedUnitId: opts.trackedUnitId,
        }
      );

      if (action.type === 'none') return;
      if ('preventDefault' in action && action.preventDefault) {
        e.preventDefault();
      }

      switch (action.type) {
        case 'toggle_search':
          opts.onToggleSearch();
          break;
        case 'open_search':
          opts.onOpenSearch();
          break;
        case 'toggle_play':
          opts.onTogglePlay();
          break;
        case 'step_days':
          opts.setDayBoth(computeSteppedDay(opts.dayRef.current, action.delta));
          break;
        case 'toggle_presentation':
          opts.onTogglePresentation();
          break;
        case 'toggle_ruler':
          opts.onToggleRuler();
          break;
        case 'toggle_annotate':
          opts.onToggleAnnotate();
          break;
        case 'toggle_axis_peak':
          opts.onToggleAxisPeak();
          break;
        case 'toggle_loop_chapter':
          opts.onToggleLoopChapter();
          break;
        case 'toggle_telemetry':
          opts.onToggleTelemetry();
          break;
        case 'toggle_bookmarks':
          opts.onToggleBookmarks();
          break;
        case 'toggle_quiz':
          opts.onToggleQuiz();
          break;
        case 'toggle_story_mode':
          opts.onToggleStoryMode();
          break;
        case 'zoom_by':
          opts.mapZoomControlRef.current?.zoomBy(action.factor);
          break;
        case 'reset_global_view':
          if (CAMERA_VIEWS[0]) opts.onSelectCamera(CAMERA_VIEWS[0]);
          break;
        case 'reset_all_layers':
          opts.onResetAllLayers();
          break;
        case 'toggle_perf_hud':
          opts.onTogglePerfHud();
          break;
        case 'toggle_help':
          opts.onToggleHelp();
          break;
        case 'select_camera_index': {
          const cam = CAMERA_VIEWS[action.index];
          if (cam) opts.onSelectCamera(cam);
          break;
        }
        case 'step_chapter': {
          const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === opts.activeChapterId);
          const nextIdx = idx + action.delta;
          if (idx >= 0 && nextIdx >= 0 && nextIdx < CLASSROOM_CHAPTERS.length) {
            opts.onSelectChapter(CLASSROOM_CHAPTERS[nextIdx]);
          }
          break;
        }
        case 'escape':
          switch (action.target) {
            case 'search':
              opts.onCloseSearch();
              break;
            case 'bookmarks':
              opts.onCloseBookmarks();
              break;
            case 'quiz':
              opts.onCloseQuiz();
              break;
            case 'story':
              opts.onExitStoryMode();
              break;
            case 'deck':
              opts.onExitDeckPresentation();
              break;
            case 'tour':
              opts.onDismissTour();
              break;
            case 'help':
              opts.onCloseHelp();
              break;
            case 'annotate':
              opts.onExitAnnotate();
              break;
            case 'ruler':
              opts.onExitRuler();
              break;
            case 'tracking':
              opts.onStopTracking();
              break;
            case 'selection':
              opts.onClearSelection();
              break;
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opts]);
}
