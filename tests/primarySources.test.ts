import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
import {
  WWII_GLOSSARY,
  getPrimarySourceForChapter,
} from '../src/data/primarySources';
import { filterGlossaryEntries } from '../src/components/ClassroomSidebar';

describe('primary source historical quotes and WWII glossary', () => {
  it('provides an authentic primary source quote for every single classroom chapter', () => {
    for (const ch of CLASSROOM_CHAPTERS) {
      const src = getPrimarySourceForChapter(ch.id);
      assert.ok(src, `Missing primary source quote for chapter ${ch.id}`);
      assert.ok(src.quote.length >= 25, `Quote too short for ${ch.id}`);
      assert.ok(src.speaker.length >= 4);
      assert.ok(src.source.length >= 5);
    }
    assert.equal(getPrimarySourceForChapter('non-existent'), null);
    const ch9Quote = getPrimarySourceForChapter('ch-09-kursk-italy-tarawa')!;
    assert.match(ch9Quote.date, /December 1, 1943/, 'Chapter 9 must use a contemporary 1943 primary source');
    assert.match(ch9Quote.source, /Tehran Conference/i);
  });

  it('contains >=24 unique classroom-ready WWII glossary terms across all 5 categories with filter support (ATTR-13)', () => {
    assert.ok(WWII_GLOSSARY.length >= 24, `Expected >=24 glossary terms, got ${WWII_GLOSSARY.length}`);
    const seen = new Set<string>();
    const cats = new Set<string>();
    for (const entry of WWII_GLOSSARY) {
      assert.ok(!seen.has(entry.term), `Duplicate glossary term: ${entry.term}`);
      seen.add(entry.term);
      cats.add(entry.category);
      assert.ok(entry.definition.length >= 30);
    }
    for (const req of ['doctrine', 'diplomacy', 'intelligence', 'homefront', 'postwar']) {
      assert.ok(cats.has(req), `Missing glossary category ${req}`);
    }
    assert.ok(filterGlossaryEntries(WWII_GLOSSARY, 'manhattan', 'all').some((e) => e.term === 'Manhattan Project'));
    assert.ok(filterGlossaryEntries(WWII_GLOSSARY, '', 'intelligence').length >= 4);
    assert.equal(filterGlossaryEntries(WWII_GLOSSARY, 'nonexistent-xyz', 'all').length, 0);
  });
});
