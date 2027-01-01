import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WWII_GLOSSARY } from '../src/data/primarySources';
import {
  FEATURED_SEARCH_IDS,
  getSearchIndex,
  normalizeSearchText,
  parseDirectDateQuery,
  parseDirectDateQueryWithMeta,
  searchAtlas,
  searchAtlasWithMeta,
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

  it('reports total match counts, flags clamped out-of-range dates, and links Glossary search entries to ClassroomSidebar Glossary (Loop 219)', () => {
    // 1. Broad query returns exact totalMatches > limit
    const broad = searchAtlasWithMeta('army', 'all', 20);
    assert.equal(broad.items.length, 20);
    assert.ok(broad.totalMatches > 20, `Expected >20 total matches for "army", got ${broad.totalMatches}`);

    // 2. Clamped date metadata distinguishes out-of-range vs in-range dates
    const preWarClamped = parseDirectDateQueryWithMeta('1920-05-01');
    assert.deepEqual(preWarClamped, {
      iso: '1931-09-01',
      clamped: true,
      rawInput: '1920-05-01',
    });
    const postWarClamped = parseDirectDateQueryWithMeta('1950-06-25');
    assert.deepEqual(postWarClamped, {
      iso: '1946-12-31',
      clamped: true,
      rawInput: '1950-06-25',
    });
    // Negative control: in-range date is not marked clamped
    const inRange = parseDirectDateQueryWithMeta('1944-06-06');
    assert.deepEqual(inRange, {
      iso: '1944-06-06',
      clamped: false,
      rawInput: '1944-06-06',
    });

    // 3. Glossary search entries carry glossaryTerm while non-glossary entries omit it
    const glossaryHit = searchAtlas('Manhattan Project').find((e) => e.kindLabel === 'GLOSSARY');
    assert.equal(glossaryHit?.glossaryTerm, 'Manhattan Project');
    const battleHit = searchAtlas('D-Day').find((e) => e.id === 'battle:ev-dday');
    assert.equal(battleHit?.glossaryTerm, undefined);

    // 4. UI wiring in SearchModal, App, and ClassroomSidebar
    const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchModal.tsx'), 'utf8');
    assert.match(modalSrc, /Showing \{results\.length\} of \{totalMatches\} matches/);
    assert.match(modalSrc, /directDateMeta\.clamped/);
    assert.match(modalSrc, /CLAMPED/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /if \(entry\.glossaryTerm\)/);
    assert.match(appSrc, /setSidebarTab\('legend'\)/);
    assert.match(appSrc, /focusedGlossaryTerm=\{focusedGlossaryTerm\}/);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /setGlossaryQuery\(focusedGlossaryTerm\.term\)/);
    assert.match(sidebarSrc, /glossarySectionRef\.current\?\.scrollIntoView/);
  });

  it('resolves every Glossary search result from authoritative WWII_GLOSSARY chapterId without stale map drift (Loop 263)', () => {
    const index = getSearchIndex();
    for (const g of WWII_GLOSSARY) {
      const entry = index.find((e) => e.glossaryTerm === g.term);
      assert.ok(entry, `Missing glossary search entry for "${g.term}"`);
      assert.equal(
        entry.chapter?.id,
        g.chapterId,
        `Glossary search entry "${g.term}" drifted to ${entry.chapter?.id} instead of ${g.chapterId}`
      );
      assert.equal(entry.jumpDate, entry.chapter?.jumpDate);
    }

    // Specific previously-drifted terms now resolve to Chapter 6 (Dec 1941)
    assert.equal(
      index.find((e) => e.glossaryTerm === 'Total War')?.chapter?.id,
      'ch-06-pearl-harbor-singapore'
    );
    assert.equal(
      index.find((e) => e.glossaryTerm === 'Rationing & Rosie the Riveter')?.chapter?.id,
      'ch-06-pearl-harbor-singapore'
    );
    // Negative control: already-aligned terms remain intact and hardcoded map is removed
    assert.equal(
      index.find((e) => e.glossaryTerm === 'Blitzkrieg')?.chapter?.id,
      'ch-04-blitzkrieg-britain'
    );
    assert.equal(
      index.find((e) => e.glossaryTerm === 'Marshall Plan')?.chapter?.id,
      'ch-14-postwar-global'
    );
    const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/searchIndex.ts'), 'utf8');
    assert.doesNotMatch(searchSrc, /GLOSSARY_CHAPTER_MAP/);
  });

  it('collapses dotted U.S./U.K. initialisms and ranks sovereign & historical aliases accurately (Loop 286)', () => {
    assert.equal(normalizeSearchText('U.S. Oil Embargo'), 'us oil embargo');
    assert.equal(normalizeSearchText('U.S.-equipped'), 'us equipped');
    assert.equal(normalizeSearchText('Filipino-U.S.'), 'filipino us');
    assert.equal(normalizeSearchText('“U.S.”'), 'us');
    assert.equal(normalizeSearchText('U.S.?'), 'us');
    assert.equal(normalizeSearchText('U.S..'), 'us');
    assert.equal(normalizeSearchText('U.K.'), 'uk');
    assert.equal(normalizeSearchText('U.S.A.'), 'usa');
    assert.equal(normalizeSearchText('U.S.S.R.'), 'ussr');
    // Negative control: ship prefix "U.S.S." does not collapse into "us"
    assert.notEqual(normalizeSearchText('U.S.S. Enterprise'), 'us enterprise');

    // "UK" and "U.K." must rank United Kingdom (country:826) #1 ahead of Ukrainian SSR
    assert.equal(searchAtlas('UK', 'all', 10)[0]?.id, 'country:826');
    assert.equal(searchAtlas('U.K.', 'all', 10)[0]?.id, 'country:826');

    // "US", "U.S.", curly-quoted, and punctuated queries must rank United States (country:840) #1
    assert.equal(searchAtlas('US', 'all', 10)[0]?.id, 'country:840');
    assert.equal(searchAtlas('U.S.', 'all', 10)[0]?.id, 'country:840');
    assert.equal(searchAtlas('“U.S.”', 'all', 10)[0]?.id, 'country:840');
    assert.equal(searchAtlas('U.S.?', 'all', 10)[0]?.id, 'country:840');

    // "US Oil" and hyphenated "U.S.-equipped" dataset entries resolve cleanly
    const usOil = searchAtlas('US Oil', 'all', 20);
    assert.ok(
      usOil.some((e) => e.id === 'battle:ev-oil-embargo-1941'),
      'Expected "US Oil" to find U.S. Oil Embargo & Asset Freeze on Japan'
    );
    assert.ok(
      searchAtlas('US equipped', 'unit', 20).some((e) => e.id === 'unit:chn-new-1-army-burma'),
      'Expected "US equipped" to match U.S.-equipped Chinese New 1st Army'
    );

    // Historical Romanizations & WW2 alias
    assert.ok(searchAtlas('Nanking', 'all', 20).length >= 1, 'Expected "Nanking" alias to match Nanjing entries');
    assert.ok(searchAtlas('Peking', 'all', 20).length >= 1, 'Expected "Peking" alias to match Beijing/China entries');
    assert.ok(searchAtlas('WW2', 'all', 20).length >= 1, 'Expected "WW2" alias to match WWII entries');

    // Negative controls: "Ukraine" and "Ukrainian" still find Ukrainian SSR at #1 and nonsense returns empty
    assert.equal(searchAtlas('Ukraine', 'all', 10)[0]?.id, 'country:804');
    assert.equal(searchAtlas('Ukrainian', 'all', 10)[0]?.id, 'country:804');
    assert.equal(searchAtlas('zzzxxyyynonexistent', 'all', 10).length, 0);
  });
});
