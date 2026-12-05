import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getSearchIndex, parseDirectDateQuery, searchAtlas } from '../src/utils/searchIndex';

describe('global atlas search index', () => {
  it('indexes all major entity categories across WWII', () => {
    const idx = getSearchIndex();
    assert.ok(idx.length >= 200, `Expected >=200 indexed entries, got ${idx.length}`);
    const cats = new Set(idx.map((e) => e.category));
    assert.ok(cats.has('battle'));
    assert.ok(cats.has('unit'));
    assert.ok(cats.has('country'));
    assert.ok(cats.has('chapter'));
    assert.ok(cats.has('sea_air'));
    assert.ok(cats.has('site'));
  });

  it('finds iconic battles, units, commanders, forts, and countries accurately', () => {
    assert.ok(searchAtlas('Stalingrad').some((r) => r.title.toLowerCase().includes('stalingrad')));
    assert.ok(searchAtlas('Enterprise', 'unit').some((r) => r.title.toLowerCase().includes('enterprise')));
    assert.ok(searchAtlas('Rommel').some((r) => r.subtitle.toLowerCase().includes('rommel') || r.title.toLowerCase().includes('rommel')));
    assert.ok(searchAtlas('Maginot', 'site').some((r) => r.title.toLowerCase().includes('maginot')));
    assert.ok(searchAtlas('Poland', 'country').some((r) => r.title === 'Poland'));
  });

  it('parses direct ISO dates, year-months, and wartime years cleanly', () => {
    assert.equal(parseDirectDateQuery('1944-06-06'), '1944-06-06');
    assert.equal(parseDirectDateQuery('1942-11'), '1942-11-01');
    assert.equal(parseDirectDateQuery('1941'), '1941-01-01');
    assert.equal(parseDirectDateQuery('1931'), '1931-09-18');
    assert.equal(parseDirectDateQuery('1899'), null);
    assert.equal(parseDirectDateQuery('not a date'), null);
  });
});
