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

/**
 * Global keyboard shortcuts for classroom projection, timeline navigation,
 * map zoom/reset, and layered modal Escape dismissal.
 */
export function useAtlasHotkeys(opts: UseAtlasHotkeysOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        opts.onToggleSearch();
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === '/') {
        e.preventDefault();
        opts.onOpenSearch();
      } else if (e.code === 'Space') {
        e.preventDefault();
        opts.onTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        opts.setDayBoth(opts.dayRef.current + (e.shiftKey ? 1 : 7));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        opts.setDayBoth(opts.dayRef.current - (e.shiftKey ? 1 : 7));
      } else if (e.key === 'f' || e.key === 'F') {
        opts.onTogglePresentation();
      } else if (e.key === 'm' || e.key === 'M') {
        opts.onToggleRuler();
      } else if (e.key === 'a' || e.key === 'A') {
        opts.onToggleAnnotate();
      } else if (e.key === 'g' || e.key === 'G') {
        opts.onToggleAxisPeak();
      } else if (e.key === 'l' || e.key === 'L') {
        opts.onToggleLoopChapter();
      } else if (e.key === 's' || e.key === 'S') {
        opts.onToggleTelemetry();
      } else if (e.key === 'b' || e.key === 'B') {
        opts.onToggleBookmarks();
      } else if (e.key === 'q' || e.key === 'Q') {
        opts.onToggleQuiz();
      } else if (e.key === 't' || e.key === 'T') {
        opts.onToggleStoryMode();
      } else if ((e.key === '+' || e.key === '=') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        opts.mapZoomControlRef.current?.zoomBy(1.4);
      } else if ((e.key === '-' || e.key === '_') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        opts.mapZoomControlRef.current?.zoomBy(0.7);
      } else if (e.key === 'Home') {
        e.preventDefault();
        if (CAMERA_VIEWS[0]) opts.onSelectCamera(CAMERA_VIEWS[0]);
      } else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) {
        opts.onResetAllLayers();
      } else if (e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        opts.onTogglePerfHud();
      } else if (e.key === '?') {
        e.preventDefault();
        opts.onToggleHelp();
      } else if (/^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const cam = CAMERA_VIEWS[idx];
        if (cam) opts.onSelectCamera(cam);
      } else if (e.key === ']') {
        const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === opts.activeChapterId);
        if (idx < CLASSROOM_CHAPTERS.length - 1) opts.onSelectChapter(CLASSROOM_CHAPTERS[idx + 1]);
      } else if (e.key === '[') {
        const idx = CLASSROOM_CHAPTERS.findIndex((c) => c.id === opts.activeChapterId);
        if (idx > 0) opts.onSelectChapter(CLASSROOM_CHAPTERS[idx - 1]);
      } else if (e.key === 'Escape') {
        if (opts.searchOpen) opts.onCloseSearch();
        else if (opts.bookmarksOpen) opts.onCloseBookmarks();
        else if (opts.quizOpen) opts.onCloseQuiz();
        else if (opts.storyMode) opts.onExitStoryMode();
        else if (opts.presentingDeck) opts.onExitDeckPresentation();
        else if (opts.tourOpen) opts.onDismissTour();
        else if (opts.helpOpen) opts.onCloseHelp();
        else if (opts.annotateActive) opts.onExitAnnotate();
        else if (opts.rulerActive) opts.onExitRuler();
        else if (opts.trackedUnitId) opts.onStopTracking();
        else opts.onClearSelection();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opts]);
}
