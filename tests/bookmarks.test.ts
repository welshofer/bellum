import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STARTER_LECTURE_DECK,
  createBookmarkId,
  loadBookmarks,
  parseBookmarksJson,
  reorderBookmark,
  updateBookmarkDetails,
  updateBookmarkNote,
} from '../src/utils/bookmarks';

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
});
