import { useEffect, useRef } from 'react';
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
  presentationMode?: boolean;
  hasSelection?: boolean;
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
  onExitPresentation?: () => void;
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
  isComposing?: boolean;
  keyCode?: number;
  repeat?: boolean;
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
  presentationMode?: boolean;
  hasSelection?: boolean;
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
        | 'presentation'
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

const CONTINUOUS_REPEAT_ACTIONS = new Set<AtlasHotkeyAction['type']>([
  'step_days',
  'zoom_by',
  'step_chapter',
]);

function classifyUnfilteredHotkeyAction(
  e: HotkeyEventLike,
  ctx: HotkeyContext
): AtlasHotkeyAction {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
    return { type: 'toggle_search', preventDefault: true };
  }

  if (e.key === 'Escape') {
    if (ctx.searchOpen) return { type: 'escape', target: 'search' };
    if (ctx.bookmarksOpen) return { type: 'escape', target: 'bookmarks' };
    if (ctx.helpOpen) return { type: 'escape', target: 'help' };
    if (ctx.quizOpen) return { type: 'escape', target: 'quiz' };
    if (ctx.tourOpen) return { type: 'escape', target: 'tour' };
    if (ctx.annotateActive) return { type: 'escape', target: 'annotate' };
    if (ctx.rulerActive) return { type: 'escape', target: 'ruler' };
    if (ctx.hasSelection) return { type: 'escape', target: 'selection' };
    if (ctx.storyMode) return { type: 'escape', target: 'story' };
    if (ctx.presentingDeck) return { type: 'escape', target: 'deck' };
    if (ctx.trackedUnitId) return { type: 'escape', target: 'tracking' };
    if (ctx.presentationMode) return { type: 'escape', target: 'presentation' };
    return { type: 'escape', target: 'selection' };
  }

  // Never intercept OS/browser shortcuts (Cmd+F, Ctrl+S, Cmd+A, Cmd+L, Cmd+T, Alt+...)
  if (e.metaKey || e.ctrlKey || e.altKey) return { type: 'none' };

  // Never intercept typing inside text inputs, textareas, selects, or contentEditable regions
  if (isEditableTarget(e.target)) return { type: 'none' };

  // Suppress background atlas shortcuts while blocking modals are open,
  // while still letting ?, B, and Q toggle-close their own active foreground dialog.
  if (ctx.searchOpen || ctx.bookmarksOpen || ctx.helpOpen || ctx.quizOpen) {
    if (ctx.helpOpen && !ctx.searchOpen && !ctx.bookmarksOpen && e.key === '?') {
      return { type: 'toggle_help', preventDefault: true };
    }
    if (ctx.bookmarksOpen && !ctx.searchOpen && !ctx.helpOpen && e.key.toLowerCase() === 'b') {
      return { type: 'toggle_bookmarks' };
    }
    if (
      ctx.quizOpen &&
      !ctx.searchOpen &&
      !ctx.bookmarksOpen &&
      !ctx.helpOpen &&
      e.key.toLowerCase() === 'q'
    ) {
      return { type: 'toggle_quiz' };
    }
    return { type: 'none' };
  }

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
 * Pure keyboard event classifier for BELLUM global hotkeys.
 * Protects IME composition, key-repeat toggles, browser/OS modifier combos,
 * form controls, focused buttons, and open modals.
 */
export function resolveAtlasHotkeyAction(
  e: HotkeyEventLike,
  ctx: HotkeyContext
): AtlasHotkeyAction {
  if (e.defaultPrevented) return { type: 'none' };
  if (e.isComposing || e.key === 'Process' || e.keyCode === 229) return { type: 'none' };

  const action = classifyUnfilteredHotkeyAction(e, ctx);
  if (e.repeat && action.type !== 'none' && !CONTINUOUS_REPEAT_ACTIONS.has(action.type)) {
    return { type: 'none' };
  }
  return action;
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
  const optsRef = useRef<UseAtlasHotkeysOptions>(opts);
  optsRef.current = opts;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const cur = optsRef.current;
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
          isComposing: e.isComposing,
          keyCode: e.keyCode,
          repeat: e.repeat,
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
          searchOpen: cur.searchOpen,
          bookmarksOpen: cur.bookmarksOpen,
          quizOpen: cur.quizOpen,
          storyMode: cur.storyMode,
          presentingDeck: cur.presentingDeck,
          tourOpen: cur.tourOpen,
          helpOpen: cur.helpOpen,
          annotateActive: cur.annotateActive,
          rulerActive: cur.rulerActive,
          trackedUnitId: cur.trackedUnitId,
          presentationMode: cur.presentationMode,
          hasSelection: cur.hasSelection,
        }
      );

      if (action.type === 'none') return;
      if ('preventDefault' in action && action.preventDefault) {
        e.preventDefault();
      }

      switch (action.type) {
        case 'toggle_search':
          cur.onToggleSearch();
          break;
        case 'open_search':
          cur.onOpenSearch();
          break;
        case 'toggle_play':
          cur.onTogglePlay();
          break;
        case 'step_days':
          cur.setDayBoth(computeSteppedDay(cur.dayRef.current, action.delta));
          break;
        case 'toggle_presentation':
          cur.onTogglePresentation();
          break;
        case 'toggle_ruler':
          cur.onToggleRuler();
          break;
        case 'toggle_annotate':
          cur.onToggleAnnotate();
          break;
        case 'toggle_axis_peak':
          cur.onToggleAxisPeak();
          break;
        case 'toggle_loop_chapter':
          cur.onToggleLoopChapter();
          break;
        case 'toggle_telemetry':
          cur.onToggleTelemetry();
          break;
        case 'toggle_bookmarks':
          cur.onToggleBookmarks();
          break;
        case 'toggle_quiz':
          cur.onToggleQuiz();
          break;
        case 'toggle_story_mode':
          cur.onToggleStoryMode();
          break;
        case 'zoom_by':
          cur.mapZoomControlRef.current?.zoomBy(action.factor);
          break;
        case 'reset_global_view':
          if (CAMERA_VIEWS[0]) cur.onSelectCamera(CAMERA_VIEWS[0]);
          break;
        case 'reset_all_layers':
          cur.onResetAllLayers();
          break;
        case 'toggle_perf_hud':
          cur.onTogglePerfHud();
          break;
        case 'toggle_help':
          cur.onToggleHelp();
          break;
        case 'select_camera_index': {
          const cam = CAMERA_VIEWS[action.index];
          if (cam) cur.onSelectCamera(cam);
          break;
        }
        case 'step_chapter': {
          const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === cur.activeChapterId);
          const nextIdx = idx + action.delta;
          if (idx >= 0 && nextIdx >= 0 && nextIdx < CLASSROOM_CHAPTERS.length) {
            cur.onSelectChapter(CLASSROOM_CHAPTERS[nextIdx]);
          }
          break;
        }
        case 'escape':
          switch (action.target) {
            case 'search':
              cur.onCloseSearch();
              break;
            case 'bookmarks':
              cur.onCloseBookmarks();
              break;
            case 'quiz':
              cur.onCloseQuiz();
              break;
            case 'story':
              cur.onExitStoryMode();
              break;
            case 'deck':
              cur.onExitDeckPresentation();
              break;
            case 'tour':
              cur.onDismissTour();
              break;
            case 'help':
              cur.onCloseHelp();
              break;
            case 'annotate':
              cur.onExitAnnotate();
              break;
            case 'ruler':
              cur.onExitRuler();
              break;
            case 'tracking':
              cur.onStopTracking();
              break;
            case 'presentation':
              cur.onExitPresentation?.();
              break;
            case 'selection':
              cur.onClearSelection();
              break;
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
