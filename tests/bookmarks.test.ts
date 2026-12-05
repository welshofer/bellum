import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_LECTURE_DECK,
  parseBookmarksJson,
  reorderBookmark,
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
});
