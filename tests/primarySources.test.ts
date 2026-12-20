import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
import {
  WWII_GLOSSARY,
  getPrimarySourceForChapter,
} from '../src/data/primarySources';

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
    assert.match(ch9Quote.date, /1969/, 'Zhukov memoir quote must transparently disclose 1969 publication');
    assert.match(ch9Quote.date, /Summer 1943/i);
  });

  it('contains unique, classroom-ready WWII glossary terms', () => {
    assert.ok(WWII_GLOSSARY.length >= 10);
    const seen = new Set<string>();
    for (const entry of WWII_GLOSSARY) {
      assert.ok(!seen.has(entry.term), `Duplicate glossary term: ${entry.term}`);
      seen.add(entry.term);
      assert.ok(entry.definition.length >= 30);
    }
  });
});
