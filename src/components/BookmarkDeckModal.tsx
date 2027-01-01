import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Play,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  BOOKMARK_NOTE_MAX_LEN,
  BOOKMARK_TITLE_MAX_LEN,
  BookmarkImportReport,
  BookmarkSaveOutcome,
  LessonBookmark,
  MAX_BOOKMARKS,
  STARTER_LECTURE_DECK,
  mergeBookmarksAppend,
  parseBookmarksJsonWithReport,
  reorderBookmark,
  restoreDeletedBookmark,
  updateBookmarkDetails,
  validateBookmarkTitleInput,
} from '../utils/bookmarks';
import { downloadTextFile } from '../utils/exportData';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface BookmarkDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookmarks: LessonBookmark[];
  activeSlideId: string | null;
  defaultTitle: string;
  currentDateISO: string;
  onSaveCurrent: (title: string, note: string) => BookmarkSaveOutcome;
  onApplyBookmark: (bm: LessonBookmark) => void;
  onDeleteBookmark: (id: string) => BookmarkSaveOutcome;
  onReplaceBookmarks: (items: LessonBookmark[]) => BookmarkSaveOutcome;
  onStartDeckPresentation?: () => void;
}

/**
 * Resolves the primary modal focus restoration target with a deterministic fallback
 * (e.g. `dialogPanelRef`) so dismissing transient banners never drops focus to `document.body`.
 */
export function resolveModalFocusTarget<
  T extends { focus?: () => void },
  F extends { focus?: () => void } = T,
>(
  preferred: T | null | undefined,
  fallback: F | null | undefined
): T | F | null {
  return preferred ?? fallback ?? null;
}

export const BookmarkDeckModal: React.FC<BookmarkDeckModalProps> = ({
  isOpen,
  onClose,
  bookmarks,
  activeSlideId,
  defaultTitle,
  currentDateISO,
  onSaveCurrent,
  onApplyBookmark,
  onDeleteBookmark,
  onReplaceBookmarks,
  onStartDeckPresentation,
}) => {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingNote, setEditingNote] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<BookmarkImportReport | null>(null);
  const [deletedUndo, setDeletedUndo] = useState<{ item: LessonBookmark; index: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const statusTimerRef = useRef<number>(0);
  const undoTimerRef = useRef<number>(0);
  const restoreFocusRafRef = useRef<number>(0);
  const dialogPanelRef = useRef<HTMLDivElement>(null);
  const saveTitleInputRef = useRef<HTMLInputElement>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);
  const appendImportBtnRef = useRef<HTMLButtonElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const editBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const importReaderRef = useRef<FileReader | null>(null);
  const bookmarksRef = useRef<LessonBookmark[]>(bookmarks);
  bookmarksRef.current = bookmarks;
  const onReplaceBookmarksRef = useRef(onReplaceBookmarks);
  onReplaceBookmarksRef.current = onReplaceBookmarks;

  useFocusTrap(isOpen, dialogPanelRef);

  useEffect(() => () => {
    window.clearTimeout(statusTimerRef.current);
    window.clearTimeout(undoTimerRef.current);
    window.cancelAnimationFrame(restoreFocusRafRef.current);
    if (importReaderRef.current) {
      try {
        importReaderRef.current.abort();
      } catch {
        // Ignore abort errors during unmount
      }
      importReaderRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSaveError(null);
      setEditError(null);
      setImportError(null);
      setPendingImport(null);
      setDeletedUndo(null);
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = 0;
      window.cancelAnimationFrame(restoreFocusRafRef.current);
      restoreFocusRafRef.current = 0;
      if (importReaderRef.current) {
        try {
          importReaderRef.current.abort();
        } catch {
          // Ignore abort errors when closing modal
        }
        importReaderRef.current = null;
      }
    }
  }, [isOpen]);

  // Automatically clear orphaned editor state if the edited slide is deleted or deck is replaced
  useEffect(() => {
    if (editingId && !bookmarks.some((b) => b.id === editingId)) {
      setEditingId(null);
      setEditingTitle('');
      setEditingNote('');
    }
  }, [bookmarks, editingId]);

  useEffect(() => {
    if (editingId) {
      editTitleInputRef.current?.focus();
    }
  }, [editingId]);

  useEffect(() => {
    if (pendingImport) {
      const rafId = window.requestAnimationFrame(() => appendImportBtnRef.current?.focus());
      return () => window.cancelAnimationFrame(rafId);
    }
    return undefined;
  }, [pendingImport]);

  if (!isOpen) return null;

  const closeInlineEditor = (restoreFocus = true) => {
    const prevId = editingId;
    setEditingId(null);
    setEditingTitle('');
    setEditingNote('');
    setEditError(null);
    if (restoreFocus && prevId) {
      window.requestAnimationFrame(() => editBtnRefs.current[prevId]?.focus());
    }
  };

  const handleSaveInlineEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setImportError(null);
    const check = validateBookmarkTitleInput(editingTitle, false);
    if (!check.valid) {
      setEditError(check.error);
      editTitleInputRef.current?.focus();
      return;
    }
    setEditError(null);
    const outcome = onReplaceBookmarks(
      updateBookmarkDetails(bookmarks, editingId, {
        title: check.trimmed,
        note: editingNote,
      })
    );
    closeInlineEditor();
    if (outcome === 'storage_error') {
      flashStatus('Updated in memory only — browser storage failed to save.', 3600, 'warn');
    } else {
      flashStatus('Updated slide details.', 1800, 'ok');
    }
  };

  const flashStatus = (msg: string, durationMs = 2300, tone: 'ok' | 'warn' = 'ok') => {
    setStatusTone(tone);
    setStatusMsg(msg);
    window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = 0;
      setStatusMsg(null);
    }, durationMs);
  };

  const formatImportDiagnostics = (skipped: number, truncated: number): string => {
    const parts: string[] = [];
    if (skipped > 0) parts.push(`${skipped} skipped`);
    if (truncated > 0) parts.push(`${truncated} over ${MAX_BOOKMARKS}-slide cap`);
    return parts.length > 0 ? ` (${parts.join(', ')})` : '';
  };

  const clearUndoState = () => {
    setDeletedUndo(null);
    window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = 0;
  };

  const scheduleFocusRestore = (getTarget: () => HTMLElement | null) => {
    window.cancelAnimationFrame(restoreFocusRafRef.current);
    restoreFocusRafRef.current = window.requestAnimationFrame(() => {
      restoreFocusRafRef.current = 0;
      getTarget()?.focus();
    });
  };

  const applyImportedDeck = (
    report: BookmarkImportReport,
    mode: 'replace' | 'append'
  ) => {
    const hadPendingPrompt = pendingImport !== null;
    setPendingImport(null);
    setImportError(null);
    const liveBookmarks = bookmarksRef.current;
    const replaceDeck = onReplaceBookmarksRef.current;
    if (hadPendingPrompt) {
      scheduleFocusRestore(() =>
        resolveModalFocusTarget(importInputRef.current, dialogPanelRef.current)
      );
    }
    if (mode === 'append') {
      const { merged, added, truncated } = mergeBookmarksAppend(liveBookmarks, report.items);
      const totalTruncated = report.truncated + truncated;
      const diag = formatImportDiagnostics(report.skipped, totalTruncated);
      const outcome = replaceDeck(merged);
      if (outcome === 'storage_error') {
        flashStatus(
          `Appended ${added} slides for this session only${diag} — browser storage failed.`,
          4000,
          'warn'
        );
      } else {
        flashStatus(
          `Appended ${added} lesson slide${added === 1 ? '' : 's'}${diag}.`,
          totalTruncated > 0 || report.skipped > 0 ? 3600 : 2400,
          totalTruncated > 0 || report.skipped > 0 ? 'warn' : 'ok'
        );
      }
      return;
    }
    clearUndoState();
    const diag = formatImportDiagnostics(report.skipped, report.truncated);
    const outcome = replaceDeck(report.items);
    if (outcome === 'storage_error') {
      flashStatus(
        `Loaded ${report.items.length} slides for this session only${diag} — browser storage failed.`,
        4000,
        'warn'
      );
    } else {
      flashStatus(
        `Imported ${report.items.length} lesson slide${report.items.length === 1 ? '' : 's'}${diag}.`,
        report.skipped > 0 || report.truncated > 0 ? 3600 : 2400,
        report.skipped > 0 || report.truncated > 0 ? 'warn' : 'ok'
      );
    }
  };

  const handleCancelPendingImport = () => {
    setPendingImport(null);
    scheduleFocusRestore(() =>
      resolveModalFocusTarget(importInputRef.current, dialogPanelRef.current)
    );
  };

  const handleUndoDelete = () => {
    if (!deletedUndo) return;
    const { item, index } = deletedUndo;
    clearUndoState();
    setImportError(null);
    const { next, restored } = restoreDeletedBookmark(bookmarksRef.current, item, index);
    if (!restored) {
      scheduleFocusRestore(() => dialogPanelRef.current);
      flashStatus(
        `Cannot restore "${item.title}" — deck limit reached (${MAX_BOOKMARKS} slides max).`,
        3600,
        'warn'
      );
      return;
    }
    const outcome = onReplaceBookmarksRef.current(next);
    scheduleFocusRestore(() =>
      resolveModalFocusTarget(editBtnRefs.current[item.id], dialogPanelRef.current)
    );
    if (outcome === 'storage_error') {
      flashStatus('Restored slide for this session only — browser storage failed.', 3600, 'warn');
    } else {
      flashStatus(`Restored "${item.title}".`, 2200, 'ok');
    }
  };

  const activeIdx = bookmarks.findIndex((b) => b.id === activeSlideId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setPendingImport(null);
    const check = validateBookmarkTitleInput(title, true);
    if (!check.valid) {
      setSaveError(check.error);
      saveTitleInputRef.current?.focus();
      return;
    }
    setSaveError(null);
    const finalTitle = check.trimmed || defaultTitle;
    const outcome = onSaveCurrent(finalTitle, note.trim());
    if (outcome === 'limit_reached') {
      flashStatus(
        `Deck limit reached (${MAX_BOOKMARKS} slides max). Delete or export slides first.`,
        3600,
        'warn'
      );
      return;
    }
    setTitle('');
    setNote('');
    if (outcome === 'storage_error') {
      flashStatus('Saved for this session only — browser storage is full or blocked.', 3800, 'warn');
    } else {
      flashStatus('Saved slide to your classroom deck.', 2200, 'ok');
    }
  };

  const handleExport = () => {
    try {
      const json = JSON.stringify(bookmarks, null, 2);
      downloadTextFile(
        json,
        `bellum-lesson-deck-${currentDateISO}.json`,
        'application/json;charset=utf-8'
      );
      flashStatus(`Exported ${bookmarks.length} slides to JSON.`, 2200, 'ok');
    } catch {
      flashStatus('Export failed — browser blocked file download.', 3600, 'warn');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (importReaderRef.current) {
      try {
        importReaderRef.current.abort();
      } catch {
        // Ignore abort errors on superseded import
      }
      importReaderRef.current = null;
    }
    setPendingImport(null);
    if (file.size > 250_000) {
      setImportError('File too large (max 250 KB).');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    importReaderRef.current = reader;
    reader.onerror = () => {
      if (importReaderRef.current !== reader) return;
      importReaderRef.current = null;
      setPendingImport(null);
      setImportError('Could not read the selected file.');
    };
    reader.onload = () => {
      if (importReaderRef.current !== reader) return;
      importReaderRef.current = null;
      const report = parseBookmarksJsonWithReport(String(reader.result || ''));
      if (!report || report.items.length === 0) {
        setPendingImport(null);
        setImportError('Invalid lesson deck JSON file.');
        return;
      }
      setImportError(null);
      if (bookmarksRef.current.length > 0) {
        setPendingImport(report);
        return;
      }
      applyImportedDeck(report, 'replace');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Teacher Lesson Bookmarks & Slide Deck"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        ref={dialogPanelRef}
        tabIndex={-1}
        className="war-panel w-full max-w-xl max-h-[84vh] rounded-2xl border border-[#d4a857]/45 flex flex-col overflow-hidden shadow-2xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0d1521]/95">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#d4a857]" />
            <h3 className="font-display text-base font-bold text-[#f7f2e7]">
              Classroom Slide Deck &amp; Bookmarks
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Lesson Deck"
            className="p-1 text-[#8f9cab] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Current Map Snapshot Form */}
        <form onSubmit={handleSave} className="p-4 border-b border-white/10 bg-[#101824]/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#d4a857]">
              Capture Current Moment ({currentDateISO}) · {bookmarks.length}/{MAX_BOOKMARKS}
            </span>
            {statusMsg && (
              <span
                role="status"
                className={`font-mono-tech text-[10px] ${
                  statusTone === 'warn' ? 'text-[#ffb870]' : 'text-[#6be0a6]'
                }`}
              >
                {statusMsg}
              </span>
            )}
          </div>
          <input
            ref={saveTitleInputRef}
            type="text"
            aria-label="New slide title"
            aria-invalid={Boolean(saveError)}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (saveError) setSaveError(null);
            }}
            placeholder={defaultTitle}
            maxLength={BOOKMARK_TITLE_MAX_LEN}
            className={`w-full rounded-lg bg-[#0a111a] border px-3 py-1.5 text-xs text-[#f4efe4] placeholder-[#8d9bad] focus:outline-none ${
              saveError ? 'border-[#ff7a7d]/80 focus:border-[#ff7a7d]' : 'border-white/12 focus:border-[#d4a857]/60'
            }`}
          />
          {saveError && (
            <div role="alert" className="font-mono-tech text-[10px] text-[#ff9c9e]">
              {saveError}
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Teacher talking-point note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional teacher talking-point note for this slide…"
              maxLength={BOOKMARK_NOTE_MAX_LEN}
              className="flex-1 rounded-lg bg-[#0a111a] border border-white/12 px-3 py-1.5 text-xs text-[#f4efe4] placeholder-[#8d9bad] focus:border-[#d4a857]/60 focus:outline-none"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d4a857] text-[#0c1118] text-xs font-bold hover:brightness-110 transition cursor-pointer shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Slide</span>
            </button>
          </div>
          {note.length >= 320 && (
            <div className="text-right font-mono-tech text-[10px] text-[#8d9bad]">
              {note.length}/{BOOKMARK_NOTE_MAX_LEN} characters
            </div>
          )}
        </form>

        {/* Pending Import Append vs Replace Confirmation */}
        {pendingImport && (
          <div
            role="region"
            aria-live="polite"
            aria-label="Confirm lesson deck import mode"
            className="px-4 py-2.5 border-b border-[#d4a857]/35 bg-[#1b170d]/95 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="text-[11px] text-[#f6e3b6]">
              Found <strong className="text-[#ffe29a]">{pendingImport.items.length}</strong> valid slide
              {pendingImport.items.length === 1 ? '' : 's'}
              {formatImportDiagnostics(pendingImport.skipped, pendingImport.truncated)}.{' '}
              {bookmarks.length > 0
                ? `Append to or replace your ${bookmarks.length} slide${bookmarks.length === 1 ? '' : 's'}?`
                : 'Import these slides into your deck?'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {bookmarks.length > 0 && (
                <button
                  ref={appendImportBtnRef}
                  type="button"
                  onClick={() => applyImportedDeck(pendingImport, 'append')}
                  className="px-2.5 py-1 rounded-md bg-[#2a6046] text-[#d9ffeb] text-[11px] font-semibold hover:brightness-110 cursor-pointer"
                >
                  Append
                </button>
              )}
              <button
                ref={bookmarks.length === 0 ? appendImportBtnRef : undefined}
                type="button"
                onClick={() => applyImportedDeck(pendingImport, 'replace')}
                className="px-2.5 py-1 rounded-md bg-[#d4a857] text-[#0c1118] text-[11px] font-bold hover:brightness-110 cursor-pointer"
              >
                {bookmarks.length > 0 ? 'Replace All' : 'Import'}
              </button>
              <button
                type="button"
                onClick={handleCancelPendingImport}
                className="px-2 py-1 rounded-md border border-white/15 text-[11px] text-[#aeb9c7] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Accidental Slide Delete Undo Bar */}
        {deletedUndo && (
          <div
            role="status"
            className="px-4 py-2 border-b border-white/10 bg-[#171216]/95 flex items-center justify-between gap-2"
          >
            <span className="text-[11px] text-[#e6d7d9] truncate">
              Deleted slide &ldquo;{deletedUndo.item.title}&rdquo;.
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#d4a857]/55 bg-[#d4a857]/18 text-[11px] font-semibold text-[#ffe099] hover:bg-[#d4a857]/30 shrink-0 cursor-pointer"
            >
              <Undo2 className="w-3 h-3" /> Undo
            </button>
          </div>
        )}

        {/* Saved Slides List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {bookmarks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#0d1521]/60 p-6 text-center space-y-3">
              <p className="text-xs text-[#c5cfd9] leading-relaxed">
                Save custom map stops (exact date, zoom framing, ghost outline, telemetry) to present smoothly in class—or load our 5-slide WWII starter lecture deck!
              </p>
              <button
                onClick={() => {
                  setImportError(null);
                  setPendingImport(null);
                  clearUndoState();
                  const outcome = onReplaceBookmarks(STARTER_LECTURE_DECK);
                  if (outcome === 'storage_error') {
                    flashStatus(
                      'Loaded starter deck for this session only — browser storage failed.',
                      3600,
                      'warn'
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#d4a857]/20 border border-[#d4a857]/50 text-xs font-semibold text-[#f8db93] hover:bg-[#d4a857]/30 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Load 5-Slide WWII Starter Deck</span>
              </button>
            </div>
          ) : (
            bookmarks.map((bm, i) => {
              const isActive = bm.id === activeSlideId;
              return (
                <div
                  key={bm.id}
                  className={`rounded-xl p-3 border transition space-y-2 ${
                    isActive
                      ? 'bg-[#d4a857]/16 border-[#d4a857]/60'
                      : 'bg-[#111925]/85 border-white/8 hover:border-[#d4a857]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      onClick={() => {
                        onApplyBookmark(bm);
                        onClose();
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-tech text-[10px] text-[#d4a857]">
                        <span>SLIDE {i + 1}</span>
                        <span>·</span>
                        <span>{bm.date}</span>
                        {bm.showAxisPeak && <span className="text-[#ff9ea2]">· GHOST</span>}
                        {bm.showTelemetry && <span className="text-[#7ec4ff]">· STATS</span>}
                        {bm.factionSpotlight && bm.factionSpotlight !== 'all' && (
                          <span className="text-[#f8db93]">· SPOTLIGHT</span>
                        )}
                        {bm.mapTheme && bm.mapTheme !== 'obsidian' && (
                          <span className="text-[#b8d4ff]">· {bm.mapTheme.toUpperCase()}</span>
                        )}
                        {bm.palette === 'colorblind' && (
                          <span className="text-[#56ebd8]">· CB-SAFE</span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#f7f2e7] mt-0.5 truncate">
                        {bm.title}
                      </div>
                      {editingId !== bm.id && bm.note && (
                        <div className="text-[11px] text-[#a5b2c2] mt-0.5 leading-snug">
                          {bm.note}
                        </div>
                      )}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        disabled={i === 0}
                        onClick={() => {
                          setImportError(null);
                          const outcome = onReplaceBookmarks(reorderBookmark(bookmarks, i, i - 1));
                          if (outcome === 'storage_error') {
                            flashStatus('Reordered for this session only — browser storage failed.', 3400, 'warn');
                          }
                        }}
                        title="Move slide up"
                        aria-label={`Move slide ${i + 1} up`}
                        className="p-1 text-[#8d9bad] hover:text-[#f5cc74] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={i === bookmarks.length - 1}
                        onClick={() => {
                          setImportError(null);
                          const outcome = onReplaceBookmarks(reorderBookmark(bookmarks, i, i + 1));
                          if (outcome === 'storage_error') {
                            flashStatus('Reordered for this session only — browser storage failed.', 3400, 'warn');
                          }
                        }}
                        title="Move slide down"
                        aria-label={`Move slide ${i + 1} down`}
                        className="p-1 text-[#8d9bad] hover:text-[#f5cc74] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        ref={(el) => {
                          editBtnRefs.current[bm.id] = el;
                        }}
                        onClick={() => {
                          setEditingId(bm.id);
                          setEditingTitle(bm.title);
                          setEditingNote(bm.note);
                          setEditError(null);
                        }}
                        title="Edit slide title & talking-point note"
                        aria-label={`Edit slide ${i + 1}`}
                        className="p-1 text-[#8d9bad] hover:text-[#7ec4ff] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (editingId === bm.id) closeInlineEditor(false);
                          setImportError(null);
                          setPendingImport(null);
                          const deletedItem: LessonBookmark = {
                            ...bm,
                            center: [bm.center[0], bm.center[1]],
                            ...(bm.layers ? { layers: { ...bm.layers } } : {}),
                          };
                          const deletedIndex = i;
                          const outcome = onDeleteBookmark(bm.id);
                          setDeletedUndo({ item: deletedItem, index: deletedIndex });
                          window.clearTimeout(undoTimerRef.current);
                          undoTimerRef.current = window.setTimeout(() => {
                            undoTimerRef.current = 0;
                            setDeletedUndo(null);
                          }, 8000);
                          if (outcome === 'storage_error') {
                            flashStatus('Deleted for this session only — browser storage failed.', 3400, 'warn');
                          }
                        }}
                        title="Delete slide"
                        aria-label={`Delete slide ${i + 1}`}
                        className="p-1 text-[#8d9bad] hover:text-[#ff8587] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {editingId === bm.id && (
                    <form
                      onSubmit={handleSaveInlineEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          closeInlineEditor();
                        }
                      }}
                      className="rounded-lg p-2.5 border border-[#7ec4ff]/50 bg-[#0d1826] space-y-2"
                    >
                      <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#7ec4ff]">
                        Editing Slide {i + 1} Title &amp; Talking Point (Enter to Save · Esc to Cancel)
                      </div>
                      <input
                        ref={editTitleInputRef}
                        type="text"
                        value={editingTitle}
                        onChange={(e) => {
                          setEditingTitle(e.target.value);
                          if (editError) setEditError(null);
                        }}
                        maxLength={BOOKMARK_TITLE_MAX_LEN}
                        placeholder="Slide title…"
                        aria-label={`Edit slide ${i + 1} title`}
                        aria-invalid={Boolean(editError)}
                        className={`w-full rounded-lg bg-[#080f18] border px-2.5 py-1.5 text-xs text-[#f4efe4] focus:outline-none ${
                          editError ? 'border-[#ff7a7d]/80 focus:border-[#ff7a7d]' : 'border-white/15 focus:border-[#7ec4ff]/70'
                        }`}
                      />
                      {editError && (
                        <div role="alert" className="font-mono-tech text-[10px] text-[#ff9c9e]">
                          {editError}
                        </div>
                      )}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={editingNote}
                          onChange={(e) => setEditingNote(e.target.value)}
                          maxLength={BOOKMARK_NOTE_MAX_LEN}
                          placeholder="Enter classroom talking point…"
                          aria-label={`Edit slide ${i + 1} talking point`}
                          className="flex-1 rounded-lg bg-[#080f18] border border-white/15 px-2.5 py-1.5 text-xs text-[#f4efe4] focus:border-[#7ec4ff]/70 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-lg bg-[#2a6046] text-[#d9ffeb] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => closeInlineEditor(true)}
                          className="px-2 py-1 rounded-lg border border-white/12 text-xs text-[#9aa6b5] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer: Slide Stepper & JSON Export / Import */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-white/10 bg-[#0b121c]/95">
          <div className="flex items-center gap-1.5">
            {bookmarks.length > 0 && (
              <>
                <button
                  disabled={activeIdx <= 0}
                  onClick={() => {
                    const prev = bookmarks[Math.max(0, activeIdx - 1)];
                    if (prev) onApplyBookmark(prev);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/12 text-[11px] text-[#c7cfda] hover:text-[#f5cc74] disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={activeIdx >= bookmarks.length - 1}
                  onClick={() => {
                    const next = bookmarks[activeIdx < 0 ? 0 : activeIdx + 1];
                    if (next) onApplyBookmark(next);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/12 text-[11px] text-[#c7cfda] hover:text-[#f5cc74] disabled:opacity-30 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
                {onStartDeckPresentation && (
                  <button
                    onClick={onStartDeckPresentation}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#d4a857] text-[#0c1118] text-[11px] font-bold hover:brightness-110 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" /> Present Deck
                  </button>
                )}
              </>
            )}
            {importError && (
              <span role="alert" className="font-mono-tech text-[10px] text-[#ff8587]">{importError}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              disabled={bookmarks.length === 0}
              onClick={handleExport}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 text-[11px] text-[#cdd6e0] hover:border-[#d4a857]/45 hover:text-[#f5cc74] disabled:opacity-35 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <label className="relative flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 text-[11px] text-[#cdd6e0] hover:border-[#d4a857]/45 hover:text-[#f5cc74] focus-within:ring-2 focus-within:ring-[#d4a857]/70 focus-within:border-[#d4a857] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Import JSON
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
