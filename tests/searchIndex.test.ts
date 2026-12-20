import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURED_SEARCH_IDS,
  getSearchIndex,
  normalizeSearchText,
  parseDirectDateQuery,
  searchAtlas,
} from '../src/utils/searchIndex';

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

  it('resolves all curated featured battle IDs and normalizes diacritics/hyphens (FUNC-3)', () => {
    const idxIds = new Set(getSearchIndex().map((e) => e.id));
    for (const fid of FEATURED_SEARCH_IDS) {
      assert.ok(idxIds.has(fid), `Featured search ID '${fid}' missing from search index`);
    }

    const defaultAll = searchAtlas('', 'all', 12);
    assert.equal(defaultAll.length, 12);
    const defaultIds = new Set(defaultAll.map((e) => e.id));
    assert.ok(defaultIds.has('battle:ev-pearl-harbor'));
    assert.ok(defaultIds.has('battle:ev-dday'));
    assert.ok(defaultIds.has('battle:ev-stalingrad'));
    assert.ok(defaultIds.has('battle:ev-midway'));

    const defaultBattles = searchAtlas('', 'battle', 12);
    assert.equal(defaultBattles[0].id, 'battle:ev-pearl-harbor');
    assert.equal(defaultBattles[1].id, 'battle:ev-dday');

    assert.equal(normalizeSearchText('Dönitz · Saint-Lô'), 'donitz saint lo');
    assert.ok(searchAtlas('donitz').length > 0, 'Expected ASCII "donitz" to match Dönitz');
    assert.ok(searchAtlas('schorner').length > 0, 'Expected ASCII "schorner" to match Schörner');
    assert.ok(searchAtlas('dday').some((e) => e.id === 'battle:ev-dday'), 'Expected "dday" to match D-Day');
    assert.ok(searchAtlas('el-alamein').some((e) => e.id === 'battle:ev-el-alamein'));
    assert.ok(searchAtlas('iwo-jima').some((e) => e.id === 'battle:ev-iwo-jima'));
    assert.ok(searchAtlas('st lo').length > 0, 'Expected "st lo" to match Saint-Lô');
  });
});
