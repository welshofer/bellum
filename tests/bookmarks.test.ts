import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  BOOKMARK_NOTE_MAX_LEN,
  LessonBookmark,
  MAX_BOOKMARKS,
  STARTER_LECTURE_DECK,
  appendBookmarkWithLimit,
  createBookmarkId,
  deleteBookmarkWithReconcile,
  loadBookmarks,
  mergeBookmarksAppend,
  parseBookmarksJson,
  parseBookmarksJsonWithReport,
  reconcileDeckReplacement,
  reorderBookmark,
  restoreDeletedBookmark,
  updateBookmarkDetails,
  updateBookmarkNote,
  validateBookmarkTitleInput,
} from '../src/utils/bookmarks';
import { resolveModalFocusTarget } from '../src/components/BookmarkDeckModal';

describe('lesson bookmarks & slide deck schema validation', () => {
  it('round-trips starter lecture deck cleanly', () => {
    const json = JSON.stringify(STARTER_LECTURE_DECK);
    const parsed = parseBookmarksJson(json);
    assert.ok(parsed);
    assert.equal(parsed.length, STARTER_LECTURE_DECK.length);
    assert.equal(parsed[0].date, '1940-05-20');
  });

  it('rejects non-array or corrupt payloads safely', () => {
    assert.equal(parseBookmarksJson('not json'), null);
    assert.equal(parseBookmarksJson('{"title":"hack"}'), null);
  });

  it('sanitizes out-of-range dates, extreme zoom, and ignores invalid entries', () => {
    const raw = JSON.stringify([
      {
        id: 'good-1',
        title: 'Valid Slide',
        note: 'Notes here',
        date: '1999-01-01', // Should clamp to 1946-12-31
        center: [10, 50],
        zoom: 999, // Should clamp to 12
        showAxisPeak: true,
        ghostBenchmark: 'invalid-bench', // Should fallback to peak-1942
        showTelemetry: false,
      },
      { title: '', date: '1944-06-06', center: [0, 0], zoom: 2 }, // Empty title rejected
      { title: 'Bad date', date: 'yesterday', center: [0, 0], zoom: 2 }, // Bad date rejected
    ]);
    const parsed = parseBookmarksJson(raw);
    assert.ok(parsed);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].date, '1946-12-31');
    assert.equal(parsed[0].zoom, 12);
    assert.equal(parsed[0].ghostBenchmark, 'peak-1942');
  });

  it('reorders slides immutably and updates teacher notes safely', () => {
    const moved = reorderBookmark(STARTER_LECTURE_DECK, 0, 2);
    assert.equal(moved[2].id, STARTER_LECTURE_DECK[0].id);
    assert.equal(STARTER_LECTURE_DECK[0].id, 'starter-1-sickle-cut');
    assert.equal(reorderBookmark(STARTER_LECTURE_DECK, -1, 1), STARTER_LECTURE_DECK);

    const edited = updateBookmarkNote(moved, 'starter-1-sickle-cut', '  Updated class note  ');
    assert.equal(edited[2].note, 'Updated class note');
  });

  it('mints collision-free IDs in createBookmarkId and updates title+note safely (REL-2)', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      ids.add(createBookmarkId());
    }
    assert.equal(ids.size, 50);

    const updated = updateBookmarkDetails(STARTER_LECTURE_DECK, 'starter-1-sickle-cut', {
      title: '  Renamed Slide Title  ',
      note: '  Fresh talking point  ',
    });
    assert.equal(updated[0].title, 'Renamed Slide Title');
    assert.equal(updated[0].note, 'Fresh talking point');

    // Blank title preserves existing title rather than corrupting slide
    const blankTitle = updateBookmarkDetails(STARTER_LECTURE_DECK, 'starter-1-sickle-cut', {
      title: '   ',
      note: 'Cleared? No, updated note',
    });
    assert.equal(blankTitle[0].title, STARTER_LECTURE_DECK[0].title);
    assert.equal(blankTitle[0].note, 'Cleared? No, updated note');
  });

  it('deduplicates duplicate IDs inside loadBookmarks and prevents orphaned editors in BookmarkDeckModal (REL-2)', () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const store = new Map<string, string>();
    try {
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
        },
      };
      store.set(
        'bellum.v1.lesson_bookmarks',
        JSON.stringify([
          STARTER_LECTURE_DECK[0],
          { ...STARTER_LECTURE_DECK[1], id: STARTER_LECTURE_DECK[0].id },
          STARTER_LECTURE_DECK[2],
        ])
      );
      const loaded = loadBookmarks();
      assert.equal(loaded.length, 2);
      assert.deepEqual(
        loaded.map((b) => b.id),
        [STARTER_LECTURE_DECK[0].id, STARTER_LECTURE_DECK[2].id]
      );
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
    }

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /!bookmarks\.some\(\(b\) => b\.id === editingId\)/);
    assert.match(modalSrc, /updateBookmarkDetails/);
    assert.match(modalSrc, /e\.key === 'Escape'/);
  });

  it('enforces MAX_BOOKMARKS limit, propagates storage failures, and reconciles activeSlideId on replace (REL-3)', () => {
    assert.equal(MAX_BOOKMARKS, 60);

    const fullDeck: LessonBookmark[] = Array.from({ length: MAX_BOOKMARKS }, (_, idx) => ({
      ...STARTER_LECTURE_DECK[0],
      id: `slide-${idx + 1}`,
      title: `Slide ${idx + 1}`,
    }));
    const extra: LessonBookmark = {
      ...STARTER_LECTURE_DECK[0],
      id: 'slide-61',
      title: 'Overflow Slide',
    };

    // At 60 slides, save is blocked without diverging state from storage
    const limitRes = appendBookmarkWithLimit(fullDeck, extra, () => true);
    assert.equal(limitRes.outcome, 'limit_reached');
    assert.equal(limitRes.next.length, MAX_BOOKMARKS);
    assert.equal(limitRes.next, fullDeck);

    // Storage QuotaExceededError propagates 'storage_error' via saveBookmarks
    const origWindow = (globalThis as Record<string, unknown>).window;
    try {
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: () => null,
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
        },
      };
      const storageFail = appendBookmarkWithLimit(STARTER_LECTURE_DECK.slice(0, 2), extra);
      assert.equal(storageFail.outcome, 'storage_error');
      assert.equal(storageFail.next.length, 3);

      const replaceFail = reconcileDeckReplacement(STARTER_LECTURE_DECK, 'deleted-id', true);
      assert.equal(replaceFail.outcome, 'storage_error');
      assert.equal(replaceFail.nextActiveSlideId, null);
      assert.equal(replaceFail.nextPresentingDeck, true);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
    }

    // Reconcile activeSlideId preservation, stale clear, and empty-deck presenter reset
    const keepActive = reconcileDeckReplacement(
      STARTER_LECTURE_DECK,
      STARTER_LECTURE_DECK[1].id,
      true,
      () => true
    );
    assert.equal(keepActive.outcome, 'saved');
    assert.equal(keepActive.nextActiveSlideId, STARTER_LECTURE_DECK[1].id);
    assert.equal(keepActive.nextPresentingDeck, true);

    const clearedEmpty = reconcileDeckReplacement([], STARTER_LECTURE_DECK[0].id, true, () => true);
    assert.equal(clearedEmpty.nextActiveSlideId, null);
    assert.equal(clearedEmpty.nextPresentingDeck, false);

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /outcome === 'limit_reached'/);
    assert.match(modalSrc, /outcome === 'storage_error'/);
  });

  it('renders the slide editor inline inside bookmarks.map with auto-focus and makes Import JSON keyboard-accessible (USE-4)', () => {
    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    const mapStart = modalSrc.indexOf('bookmarks.map((bm, i) =>');
    const inlineFormIdx = modalSrc.indexOf('{editingId === bm.id && (');
    const footerIdx = modalSrc.indexOf('{/* Footer: Slide Stepper');
    assert.ok(mapStart > 0 && inlineFormIdx > mapStart && inlineFormIdx < footerIdx);
    assert.doesNotMatch(modalSrc, /editingId && bookmarks\.some\(\(b\) => b\.id === editingId\)/);
    assert.match(modalSrc, /Editing Slide \{i \+ 1\}/);
    assert.match(modalSrc, /editTitleInputRef\.current\?\.focus\(\)/);
    assert.match(modalSrc, /focus-within:ring-2/);
    assert.match(modalSrc, /type="file"[\s\S]*?accept="\.json,application\/json"[\s\S]*?className="sr-only"/);
  });

  it('reconciles delete state, surfaces storage errors, aborts FileReader on close/unmount, and wires visible presenter state to hotkeys (REL-4)', () => {
    // Deleting the last slide clears activeSlideId and presentingDeck
    const singleDeck = STARTER_LECTURE_DECK.slice(0, 1);
    const deletedLast = deleteBookmarkWithReconcile(
      singleDeck,
      singleDeck[0].id,
      singleDeck[0].id,
      true,
      () => true
    );
    assert.equal(deletedLast.next.length, 0);
    assert.equal(deletedLast.nextActiveSlideId, null);
    assert.equal(deletedLast.nextPresentingDeck, false);
    assert.equal(deletedLast.outcome, 'saved');

    // Negative control: deleting a non-active slide from a multi-slide deck preserves activeSlideId & presentingDeck
    const deletedOther = deleteBookmarkWithReconcile(
      STARTER_LECTURE_DECK.slice(0, 3),
      STARTER_LECTURE_DECK[2].id,
      STARTER_LECTURE_DECK[0].id,
      true,
      () => true
    );
    assert.equal(deletedOther.next.length, 2);
    assert.equal(deletedOther.nextActiveSlideId, STARTER_LECTURE_DECK[0].id);
    assert.equal(deletedOther.nextPresentingDeck, true);
    assert.equal(deletedOther.outcome, 'saved');

    // Storage failure during delete propagates 'storage_error'
    const deletedStorageErr = deleteBookmarkWithReconcile(
      STARTER_LECTURE_DECK.slice(0, 2),
      STARTER_LECTURE_DECK[0].id,
      STARTER_LECTURE_DECK[0].id,
      true,
      () => false
    );
    assert.equal(deletedStorageErr.outcome, 'storage_error');
    assert.equal(deletedStorageErr.nextActiveSlideId, null);
    assert.equal(deletedStorageErr.nextPresentingDeck, true);

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /importReaderRef\.current\.abort\(\)/);
    assert.match(modalSrc, /if \(importReaderRef\.current !== reader\) return;/);
    assert.match(modalSrc, /role="alert"[^>]*>\{importError\}/);
    assert.match(modalSrc, /Reordered for this session only/);
    assert.match(modalSrc, /Deleted for this session only/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /deleteBookmarkWithReconcile\(/);
    assert.match(appSrc, /presentingDeck:\s*hasSlidePresenterBar/);
  });

  it('rejects null/boolean/blank zoom coercion, strips C0 control chars, and assigns collision-free fallback IDs (SEC-2)', () => {
    const raw = JSON.stringify([
      { id: '__proto__', title: 'Null\x00Zoom\x07Slide', note: 'Line1\x1b[31mNote', date: '1944-06-06', center: [0, 49], zoom: null },
      { title: 'EmptyZoom', date: '1944-06-06', center: [0, 49], zoom: '' },
      { title: 'BoolZoom', date: '1944-06-06', center: [0, 49], zoom: false },
      { title: 'ValidStringZoom', date: '1944-06-06', center: [0, 49], zoom: '4.5' },
      { title: '\x00\x07\x1f', date: '1944-06-06', center: [0, 49], zoom: 3 },
    ]);
    const parsed = parseBookmarksJson(raw);
    assert.ok(parsed);
    assert.equal(parsed.length, 4, 'Control-char-only title must be rejected');
    assert.equal(parsed[0].zoom, 2.2, 'null zoom must fall back to 2.2, not coerce to 0.5');
    assert.equal(parsed[1].zoom, 2.2, 'empty string zoom must fall back to 2.2');
    assert.equal(parsed[2].zoom, 2.2, 'boolean zoom must fall back to 2.2');
    // Negative control: valid numeric string still parses cleanly
    assert.equal(parsed[3].zoom, 4.5);
    assert.equal(parsed[0].title, 'Null Zoom Slide');
    assert.ok(!/[\u0000-\u001f\u007f]/.test(parsed[0].note));
    assert.notEqual(parsed[0].id, '__proto__');
    assert.equal(new Set(parsed.map((b) => b.id)).size, 4);
  });

  it('clones center & sanitizes control chars in appendBookmarkWithLimit, selects adjacent presenter slide, labels form inputs, restores Edit focus, and guards export (USE-15)', () => {
    const sharedCenter: [number, number] = [2.4, 49.3];
    const appended = appendBookmarkWithLimit(
      [],
      {
        id: 'bm-mut-test',
        title: 'Normandy\x07\x1b[31m Landings',
        note: 'Talk\x00about\x1fMulberry',
        date: '1944-06-06',
        center: sharedCenter,
        zoom: 99,
        showAxisPeak: false,
        ghostBenchmark: 'peak-1942',
        showTelemetry: false,
        createdAt: 1700000099000,
      },
      () => true
    );
    assert.equal(appended.outcome, 'saved');
    // Mutating caller's center tuple must NOT mutate stored bookmark
    sharedCenter[0] = -170;
    sharedCenter[1] = -40;
    assert.deepEqual(appended.next[0].center, [2.4, 49.3]);
    assert.equal(appended.next[0].zoom, 12);
    assert.ok(!/[\u0000-\u001f\u007f]/.test(appended.next[0].title));
    assert.ok(!/[\u0000-\u001f\u007f]/.test(appended.next[0].note));

    // Deleting active slide while presenting with selectAdjacentWhenPresenting=true selects adjacent replacement
    const delFirst = deleteBookmarkWithReconcile(
      STARTER_LECTURE_DECK.slice(0, 3),
      STARTER_LECTURE_DECK[0].id,
      STARTER_LECTURE_DECK[0].id,
      true,
      () => true,
      true
    );
    assert.equal(delFirst.nextActiveSlideId, STARTER_LECTURE_DECK[1].id);
    assert.equal(delFirst.nextPresentingDeck, true);

    const delLastOfThree = deleteBookmarkWithReconcile(
      STARTER_LECTURE_DECK.slice(0, 3),
      STARTER_LECTURE_DECK[2].id,
      STARTER_LECTURE_DECK[2].id,
      true,
      () => true,
      true
    );
    assert.equal(delLastOfThree.nextActiveSlideId, STARTER_LECTURE_DECK[1].id);

    // Negative control: deleting the final remaining slide exits presenter cleanly
    const delOnly = deleteBookmarkWithReconcile(
      STARTER_LECTURE_DECK.slice(0, 1),
      STARTER_LECTURE_DECK[0].id,
      STARTER_LECTURE_DECK[0].id,
      true,
      () => true,
      true
    );
    assert.equal(delOnly.nextActiveSlideId, null);
    assert.equal(delOnly.nextPresentingDeck, false);

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /aria-label="New slide title"/);
    assert.match(modalSrc, /aria-label="Teacher talking-point note"/);
    assert.match(modalSrc, /editBtnRefs\.current\[prevId\]\?\.focus\(\)/);
    assert.match(modalSrc, /Export failed — browser blocked file download/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /deleteBookmarkWithReconcile\(bookmarks, id, activeSlideId, presentingDeck, undefined, true\)/);
  });

  it('strips UTF-8 BOM, reports skipped/truncated counts, appends with collision-free IDs, and adds Delete Undo & Replace-vs-Append UI (Loop 190)', () => {
    // 1. UTF-8 BOM + mixed valid/invalid/duplicate slides
    const rawWithBom =
      '\uFEFF' +
      JSON.stringify([
        STARTER_LECTURE_DECK[0],
        { ...STARTER_LECTURE_DECK[0] }, // duplicate ID -> skipped
        { title: '', date: '1944-06-06', center: [0, 0], zoom: 2 }, // invalid -> skipped
        STARTER_LECTURE_DECK[1],
      ]);
    const report = parseBookmarksJsonWithReport(rawWithBom);
    assert.ok(report, 'UTF-8 BOM JSON must parse cleanly');
    assert.equal(report.items.length, 2);
    assert.equal(report.skipped, 2);
    assert.equal(report.truncated, 0);
    // Backwards-compatible parseBookmarksJson returns identical items
    assert.equal(parseBookmarksJson(rawWithBom)?.length, 2);

    // 2. Over-MAX_BOOKMARKS input accurately tracks truncated count
    const oversized = Array.from({ length: MAX_BOOKMARKS + 4 }, (_, i) => ({
      ...STARTER_LECTURE_DECK[0],
      id: `imp-${i}`,
      title: `Imported ${i}`,
    }));
    const overReport = parseBookmarksJsonWithReport(JSON.stringify(oversized));
    assert.ok(overReport);
    assert.equal(overReport.items.length, MAX_BOOKMARKS);
    assert.equal(overReport.skipped, 0);
    assert.equal(overReport.truncated, 4);

    // 3. mergeBookmarksAppend regenerates colliding IDs, clones center, and caps at MAX_BOOKMARKS
    const existing = STARTER_LECTURE_DECK.slice(0, 2);
    const incoming = [
      { ...STARTER_LECTURE_DECK[0], title: 'Updated Copy' }, // colliding ID!
      STARTER_LECTURE_DECK[2],
    ];
    const appended = mergeBookmarksAppend(existing, incoming);
    assert.equal(appended.added, 2);
    assert.equal(appended.truncated, 0);
    assert.equal(appended.merged.length, 4);
    assert.equal(new Set(appended.merged.map((b) => b.id)).size, 4, 'Colliding imported ID must be regenerated');

    // Cap enforcement during append
    const almostFull: LessonBookmark[] = Array.from({ length: MAX_BOOKMARKS - 1 }, (_, i) => ({
      ...STARTER_LECTURE_DECK[0],
      id: `cur-${i}`,
      title: `Slide ${i}`,
    }));
    const cappedAppend = mergeBookmarksAppend(almostFull, STARTER_LECTURE_DECK.slice(0, 3));
    assert.equal(cappedAppend.added, 1);
    assert.equal(cappedAppend.truncated, 2);
    assert.equal(cappedAppend.merged.length, MAX_BOOKMARKS);

    // 4. Negative control: corrupt or non-array JSON returns null
    assert.equal(parseBookmarksJsonWithReport('\uFEFF{"not":"array"}'), null);
    assert.equal(parseBookmarksJsonWithReport('\uFEFFnot-json'), null);

    // 5. Item-level Delete Undo re-inserts at original index without clobbering intermediate saves/edits
    const deleted = STARTER_LECTURE_DECK[1];
    const afterIntermediateSave: LessonBookmark[] = [
      { ...STARTER_LECTURE_DECK[0], note: 'Edited after delete' },
      STARTER_LECTURE_DECK[2],
      { ...STARTER_LECTURE_DECK[3], id: 'new-slide-saved-after-delete', title: 'New Slide' },
    ];
    const undoRes = restoreDeletedBookmark(afterIntermediateSave, deleted, 1);
    assert.equal(undoRes.restored, true);
    assert.equal(undoRes.next.length, 4);
    assert.equal(undoRes.next[1].id, deleted.id);
    assert.equal(undoRes.next[0].note, 'Edited after delete', 'Intermediate edit must be preserved on undo');
    assert.equal(undoRes.next[3].id, 'new-slide-saved-after-delete', 'Intermediate save must be preserved on undo');

    // Collision-safe ID regeneration and MAX_BOOKMARKS guard on undo
    const collidedUndo = restoreDeletedBookmark(STARTER_LECTURE_DECK.slice(0, 3), deleted, 1);
    assert.equal(collidedUndo.restored, true);
    assert.equal(new Set(collidedUndo.next.map((b) => b.id)).size, 4);
    const fullForUndo: LessonBookmark[] = Array.from({ length: MAX_BOOKMARKS }, (_, i) => ({
      ...STARTER_LECTURE_DECK[0],
      id: `full-${i}`,
      title: `Slide ${i}`,
    }));
    const blockedUndo = restoreDeletedBookmark(fullForUndo, deleted, 0);
    assert.equal(blockedUndo.restored, false);
    assert.equal(blockedUndo.next.length, MAX_BOOKMARKS);

    // 6. BookmarkDeckModal wires Replace-vs-Append, item-level Delete Undo, live refs, aria-live, and stale importError clearing
    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /parseBookmarksJsonWithReport\(/);
    assert.match(modalSrc, /mergeBookmarksAppend\(/);
    assert.match(modalSrc, /restoreDeletedBookmark\(/);
    assert.match(modalSrc, /applyImportedDeck\(pendingImport, 'append'\)/);
    assert.match(modalSrc, /applyImportedDeck\(pendingImport, 'replace'\)/);
    assert.match(modalSrc, /handleUndoDelete/);
    assert.match(modalSrc, /bookmarksRef\.current/);
    assert.match(modalSrc, /aria-live="polite"/);
    assert.match(modalSrc, /appendImportBtnRef\.current\?\.focus\(\)/);
    assert.ok((modalSrc.match(/setImportError\(null\)/g) || []).length >= 7, 'Stale importError must clear across all modal actions including reorder');
  });

  it('validates empty/whitespace slide titles, aligns 400-char note limit, and persists optional layers/spotlight/theme/palette on LessonBookmark (Loop 210)', () => {
    assert.equal(BOOKMARK_NOTE_MAX_LEN, 400);

    // 1. Title validator: inline edit rejects blank/whitespace/control chars; new slide allows empty fallback but rejects spaces-only
    assert.equal(validateBookmarkTitleInput('', false).valid, false);
    assert.equal(validateBookmarkTitleInput('   ', false).valid, false);
    assert.equal(validateBookmarkTitleInput('\x00\x07', false).valid, false);
    assert.deepEqual(validateBookmarkTitleInput('  Battle of Kursk  ', false), {
      valid: true,
      trimmed: 'Battle of Kursk',
      error: null,
    });
    assert.equal(validateBookmarkTitleInput('', true).valid, true);
    assert.equal(validateBookmarkTitleInput('   ', true).valid, false);

    // 2. Optional visual fields survive JSON import, append, merge, and delete undo with deep-cloned layers
    const customLayers = {
      political: true,
      occupationShading: true,
      frontlines: true,
      units: false,
      arrows: false,
      fortifications: true,
      airWar: false,
      navalWar: true,
      battles: true,
      ukBuildup: false,
      geography: true,
      seasons: false,
      labels: true,
    };
    const jsonPayload = JSON.stringify([
      {
        id: 'visual-slide-1',
        title: 'Pacific Naval Focus',
        note: 'N'.repeat(400),
        date: '1942-06-04',
        center: [175, 24],
        zoom: 2.5,
        showAxisPeak: true,
        ghostBenchmark: 'peak-1942',
        showTelemetry: true,
        layers: customLayers,
        factionSpotlight: 'japan',
        mapTheme: 'projector',
        palette: 'colorblind',
      },
      {
        // Negative control: invalid/malicious optional fields are cleanly dropped while valid core slide survives
        id: 'invalid-visuals-2',
        title: 'Legacy & Bad Visuals Slide',
        note: '',
        date: '1944-06-06',
        center: [-1, 49.5],
        zoom: 4.0,
        layers: { __proto__: { polluted: true }, bogusKey: 'nope' },
        factionSpotlight: 'evil_faction',
        mapTheme: 'neon_invalid',
        palette: 'rainbow',
      },
    ]);
    const rep = parseBookmarksJsonWithReport(jsonPayload);
    assert.ok(rep);
    assert.equal(rep.items.length, 2);
    assert.equal(rep.items[0].note.length, 400);
    assert.deepEqual(rep.items[0].layers, customLayers);
    assert.equal(rep.items[0].factionSpotlight, 'japan');
    assert.equal(rep.items[0].mapTheme, 'projector');
    assert.equal(rep.items[0].palette, 'colorblind');

    assert.equal(rep.items[1].layers, undefined, 'Object without valid boolean layer keys must be dropped');
    assert.equal(rep.items[1].factionSpotlight, undefined);
    assert.equal(rep.items[1].mapTheme, undefined);
    assert.equal(rep.items[1].palette, undefined);

    // Deep clone verification in appendBookmarkWithLimit, mergeBookmarksAppend, and restoreDeletedBookmark
    const sourceLayers = { ...customLayers };
    const saved = appendBookmarkWithLimit([], {
      ...rep.items[0],
      layers: sourceLayers,
    }, () => true);
    sourceLayers.units = true;
    assert.equal(saved.next[0].layers?.units, false, 'appendBookmarkWithLimit must deep-clone layers');

    const merged = mergeBookmarksAppend([], saved.next);
    merged.merged[0].layers!.navalWar = false;
    assert.equal(saved.next[0].layers?.navalWar, true, 'mergeBookmarksAppend must deep-clone layers');

    const undone = restoreDeletedBookmark([], saved.next[0], 0);
    undone.next[0].layers!.political = false;
    assert.equal(saved.next[0].layers?.political, true, 'restoreDeletedBookmark must deep-clone layers');

    // 3. UI wiring in BookmarkDeckModal.tsx and App.tsx
    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    assert.match(modalSrc, /validateBookmarkTitleInput\(/);
    assert.match(modalSrc, /maxLength=\{BOOKMARK_NOTE_MAX_LEN\}/);
    assert.doesNotMatch(modalSrc, /maxLength=\{350\}/);
    assert.match(modalSrc, /aria-invalid=\{Boolean\(editError\)\}/);
    assert.match(modalSrc, /aria-invalid=\{Boolean\(saveError\)\}/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /layers:\s*\{\s*\.\.\.layers\s*\}/);
    assert.match(appSrc, /resolveBookmarkVisualPatch\(bm, DEFAULT_LAYERS\)/);
    assert.match(appSrc, /setLayers\(visualPatch\.layers\);/);
    assert.match(appSrc, /setFactionSpotlight\(visualPatch\.factionSpotlight\);/);
    assert.match(appSrc, /if \(visualPatch\.mapTheme\)\s*\{\s*setMapTheme\(visualPatch\.mapTheme\);/);
    assert.match(appSrc, /if \(visualPatch\.palette\)\s*\{\s*setPalette\(visualPatch\.palette\);/);
  });

  it('resets stale layers and factionSpotlight on starter slides while preserving saved visual fields in resolveBookmarkVisualPatch (Loop 254)', () => {
    const req = createRequire(import.meta.url);
    const esbuild = req('esbuild') as {
      transformSync: (input: string, opts: { loader: string; format: string }) => { code: string };
      stop?: () => Promise<void>;
    };
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const match = appSrc.match(/export function resolveBookmarkVisualPatch\([\s\S]*?\n\}/);
    assert.ok(match, 'Expected exported resolveBookmarkVisualPatch helper in src/App.tsx');
    const js = esbuild.transformSync(match[0].replace(/^export\s+/, ''), {
      loader: 'ts',
      format: 'esm',
    }).code;
    esbuild.stop?.().catch(() => {});
    const defaultLayers = {
      political: true,
      occupationShading: true,
      frontlines: true,
      units: true,
      arrows: true,
      fortifications: true,
      airWar: true,
      navalWar: true,
      battles: true,
      ukBuildup: true,
      geography: true,
      seasons: true,
      labels: true,
    };
    const resolveBookmarkVisualPatch = new Function(
      'DEFAULT_LAYERS',
      `${js}\nreturn resolveBookmarkVisualPatch;`
    )(defaultLayers) as (
      bm: Pick<LessonBookmark, 'layers' | 'factionSpotlight' | 'mapTheme' | 'palette'>,
      defs?: typeof defaultLayers
    ) => {
      layers: typeof defaultLayers;
      factionSpotlight: string;
      mapTheme?: string;
      palette?: string;
    };

    // Starter lecture deck slide (omits layers/factionSpotlight/mapTheme/palette):
    // resets layers to defaults & spotlight to 'all' without clobbering theme/palette
    const starterPatch = resolveBookmarkVisualPatch(STARTER_LECTURE_DECK[0], defaultLayers);
    assert.deepEqual(starterPatch.layers, defaultLayers);
    assert.notEqual(starterPatch.layers, defaultLayers, 'Returned default layers must be freshly cloned');
    assert.equal(starterPatch.factionSpotlight, 'all');
    assert.equal(starterPatch.mapTheme, undefined);
    assert.equal(starterPatch.palette, undefined);

    // Negative control: bookmark with explicit visual state restores every saved field verbatim
    const customLayers = { ...defaultLayers, airWar: false, navalWar: false };
    const customPatch = resolveBookmarkVisualPatch(
      {
        layers: customLayers,
        factionSpotlight: 'japan',
        mapTheme: 'projector',
        palette: 'colorblind',
      },
      defaultLayers
    );
    assert.deepEqual(customPatch.layers, customLayers);
    assert.notEqual(customPatch.layers, customLayers);
    assert.equal(customPatch.factionSpotlight, 'japan');
    assert.equal(customPatch.mapTheme, 'projector');
    assert.equal(customPatch.palette, 'colorblind');
  });

  it('restores keyboard focus cleanly when dismissing pendingImport and Undo Delete banners in BookmarkDeckModal (Loop 279)', () => {
    const preferred = { id: 'import-input', focus() {} };
    const panel = { id: 'dialog-panel', focus() {} };
    assert.equal(resolveModalFocusTarget(preferred, panel), preferred);
    assert.equal(resolveModalFocusTarget(null, panel), panel);
    assert.equal(resolveModalFocusTarget(undefined, panel), panel);
    // Negative control: both missing returns null without throwing
    assert.equal(resolveModalFocusTarget(null, null), null);

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BookmarkDeckModal.tsx'),
      'utf8'
    );
    // importInputRef attached to Import JSON file input and restored on Append, Replace All, and Cancel
    assert.match(modalSrc, /const importInputRef = useRef<HTMLInputElement>\(null\);/);
    assert.match(modalSrc, /ref=\{importInputRef\}[\s\S]{0,80}type="file"/);
    assert.match(modalSrc, /const hadPendingPrompt = pendingImport !== null;/);
    assert.match(modalSrc, /if \(hadPendingPrompt\)\s*\{\s*scheduleFocusRestore\(/);
    assert.match(modalSrc, /onClick=\{handleCancelPendingImport\}/);
    assert.match(
      modalSrc,
      /resolveModalFocusTarget\(importInputRef\.current, dialogPanelRef\.current\)/
    );

    // Undo Delete restores focus to restored slide's edit button (with dialogPanelRef fallback on cap)
    assert.match(
      modalSrc,
      /resolveModalFocusTarget\(editBtnRefs\.current\[item\.id\], dialogPanelRef\.current\)/
    );
    assert.match(modalSrc, /if \(!restored\)\s*\{\s*scheduleFocusRestore\(\(\) => dialogPanelRef\.current\);/);

    // Pending rAF focus timers are canceled on both unmount and modal close
    const cancelMatches = modalSrc.match(/window\.cancelAnimationFrame\(restoreFocusRafRef\.current\)/g) || [];
    assert.ok(cancelMatches.length >= 3, 'Expected cancelAnimationFrame in unmount, close, and scheduleFocusRestore');
  });
});
