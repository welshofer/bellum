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

  it('compacts short hyphenated codes, enforces <=2-char word-start matching, indexes unit strength and sub-republic regions (FUNC-18)', () => {
    assert.equal(normalizeSearchText('V-E Day'), 've day');
    assert.equal(normalizeSearchText('P-51 Mustang'), 'p51 mustang');
    assert.equal(normalizeSearchText('B-29 Superfortress'), 'b29 superfortress');
    assert.equal(normalizeSearchText('U-Boat'), 'uboat');
    // Negative control: ISO dates & multi-word names do NOT collapse
    assert.equal(normalizeSearchText('1944-06-06'), '1944 06 06');
    assert.equal(normalizeSearchText('El-Alamein'), 'el alamein');

    assert.ok(searchAtlas('V-E Day').some((e) => e.titleLower.includes('ve day')), 'Expected V-E Day hit');
    assert.ok(searchAtlas('B-29').length > 0, 'Expected B-29 hit');
    assert.ok(searchAtlas('P-51').length > 0, 'Expected P-51 hit');
    assert.ok(searchAtlas('U-Boat').length > 0, 'Expected U-Boat hit');

    // Short <=2-char tokens must match strictly at word starts (no mid-word noise)
    const ukHits = searchAtlas('UK', 'all', 50);
    assert.ok(ukHits.length > 0);
    assert.ok(
      !ukHits.some((e) => e.id === 'battle:ev-mukden' || e.id === 'battle:ev-kursk'),
      'Short token "UK" must not match mid-word substrings like Mukden or Zhukov'
    );

    // Historical sub-republics are indexed as REGION instead of silently dropped
    const ukraine = searchAtlas('Ukraine', 'country').find((e) => e.id === 'country:804');
    const belarus = searchAtlas('Belarus', 'country').find((e) => e.id === 'country:112');
    const croatia = searchAtlas('Croatia', 'country').find((e) => e.id === 'country:191');
    assert.equal(ukraine?.kindLabel, 'REGION');
    assert.equal(belarus?.kindLabel, 'REGION');
    assert.equal(croatia?.kindLabel, 'REGION');
    // Negative control: sovereign nations keep NATION label
    const poland = searchAtlas('Poland', 'country').find((e) => e.id === 'country:616');
    assert.equal(poland?.kindLabel, 'NATION');
  });

  it('indexes all WWII Glossary entries cleanly as GLOSSARY results with chapter links (ATTR-13)', () => {
    const manhattan = searchAtlas('Manhattan Project');
    assert.ok(manhattan.some((e) => e.kindLabel === 'GLOSSARY' && e.title === 'Manhattan Project'));
    const charter = searchAtlas('Atlantic Charter', 'chapter');
    assert.ok(charter.some((e) => e.kindLabel === 'GLOSSARY' && e.title === 'Atlantic Charter' && Boolean(e.chapter)));
    const mulberry = searchAtlas('Mulberry Harbors');
    assert.ok(mulberry.some((e) => e.kindLabel === 'GLOSSARY'));
    // Negative control: FEATURED_SEARCH_IDS remain unchanged and resolvable
    const allIds = new Set(getSearchIndex().map((e) => e.id));
    for (const fid of FEATURED_SEARCH_IDS) assert.ok(allIds.has(fid));
  });
});
