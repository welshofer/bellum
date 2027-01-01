import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FACTION_SPOTLIGHTS,
  getBattleSpotlightAlpha,
  getSpotlightAlpha,
  inferBattleFactions,
  matchesFactionSpotlight,
} from '../src/utils/factionFilter';
import { EVENT_THEATER_FILTERS, matchesTheaterFilter } from '../src/components/ClassroomSidebar';
import { BATTLE_EVENTS } from '../src/data/operations';
import { parseDateToDay } from '../src/utils/time';

describe('faction spotlight focus filter & sidebar event theater filters', () => {
  it('matches all factions when spotlight is all', () => {
    assert.ok(FACTION_SPOTLIGHTS.length === 6);
    assert.equal(matchesFactionSpotlight('germany', 'all'), true);
    assert.equal(matchesFactionSpotlight('usa', 'all'), true);
    assert.equal(getSpotlightAlpha('japan', 'all'), 1.0);
  });

  it('isolates Western Allies, USSR, European Axis, and Imperial Japan cleanly', () => {
    assert.equal(matchesFactionSpotlight('usa', 'western_allies'), true);
    assert.equal(matchesFactionSpotlight('canada', 'western_allies'), true);
    assert.equal(matchesFactionSpotlight('germany', 'western_allies'), false);
    assert.equal(getSpotlightAlpha('germany', 'western_allies'), 0.16);

    assert.equal(matchesFactionSpotlight('ussr', 'ussr'), true);
    assert.equal(matchesFactionSpotlight('japan', 'ussr'), false);

    assert.equal(matchesFactionSpotlight('germany', 'axis_europe'), true);
    assert.equal(matchesFactionSpotlight('italy', 'axis_europe'), true);
    assert.equal(matchesFactionSpotlight('japan', 'axis_europe'), false);

    assert.equal(matchesFactionSpotlight('japan', 'japan'), true);
    assert.equal(matchesFactionSpotlight('usa', 'japan'), false);
  });

  it('scopes China spotlight to Asia/Pacific Allies (including Australia) and classifies Finland by war phase (FUNC-10)', () => {
    assert.equal(matchesFactionSpotlight('china', 'china', { theater: 'asia', lon: 112 }), true);
    assert.equal(matchesFactionSpotlight('usa', 'china', { theater: 'asia', lon: 102 }), true);
    assert.equal(matchesFactionSpotlight('uk', 'china', { theater: 'asia', lon: 94 }), true);
    assert.equal(matchesFactionSpotlight('australia', 'china', { theater: 'pacific', lon: 147 }), true);

    // Negative controls: Normandy / European US & UK forces must dim under China & Allies Asia spotlight
    assert.equal(matchesFactionSpotlight('usa', 'china', { theater: 'europe', lon: -1.2 }), false);
    assert.equal(matchesFactionSpotlight('uk', 'china', { theater: 'europe', lon: -0.5 }), false);
    assert.equal(getSpotlightAlpha('usa', 'china', { lon: -1.2 }), 0.16);
    assert.equal(getSpotlightAlpha('usa', 'china', { lon: 145.7 }), 1.0);

    // Finland is Axis Europe ONLY during the Continuation War (1941-06-25..1944-09-18)
    assert.equal(
      matchesFactionSpotlight('finland', 'axis_europe', { day: parseDateToDay('1939-12-15') }),
      false,
      'Finland must NOT be classified as Axis Europe during the 1939 Winter War'
    );
    assert.equal(
      matchesFactionSpotlight('finland', 'axis_europe', { day: parseDateToDay('1942-07-01') }),
      true,
      'Finland should match Axis Europe during the 1941-44 Continuation War'
    );
    assert.equal(
      matchesFactionSpotlight('finland', 'axis_europe', { day: parseDateToDay('1944-11-15') }),
      false,
      'Finland must NOT be classified as Axis Europe during the Lapland War against Germany'
    );
  });

  it('maps 100% of BATTLE_EVENTS into canonical theater chips without East Africa/East Front collision (FUNC-10)', () => {
    const nonAllFilters = EVENT_THEATER_FILTERS.filter((f) => f.id !== 'all').map((f) => f.id);
    const orphaned = BATTLE_EVENTS.filter(
      (b) => !nonAllFilters.some((fid) => matchesTheaterFilter(b.theater, fid))
    );
    assert.deepEqual(
      orphaned.map((b) => `${b.id}:${b.theater}`),
      [],
      'Every historical event must be reachable from at least one specific theater chip'
    );

    // Specific regression checks
    assert.equal(matchesTheaterFilter('East Africa', 'africa'), true);
    assert.equal(matchesTheaterFilter('East Africa', 'east'), false, 'East Africa must never match East Front');
    assert.equal(matchesTheaterFilter('UK', 'europe'), true);
    assert.equal(matchesTheaterFilter('Air War', 'europe'), true);
    assert.equal(matchesTheaterFilter('Pre-War', 'europe'), true);
    assert.equal(matchesTheaterFilter('Spain', 'europe'), true);
    assert.equal(matchesTheaterFilter('North', 'europe'), true);
    assert.equal(matchesTheaterFilter('Post-War', 'europe'), true);
    assert.equal(matchesTheaterFilter('Americas', 'pacific'), true);
    assert.equal(matchesTheaterFilter('Post-War Asia', 'asia'), true);
  });

  it('prefers live lon over static theater in Asia spotlight, includes Lapland War Finland & Canada, and exposes Global/Europe Eastern Front filters (USE-13)', () => {
    // Live lon overrides static theater when a unit crosses theaters
    assert.equal(
      matchesFactionSpotlight('usa', 'china', { theater: 'europe', lon: 145.7 }),
      true,
      'Live Pacific longitude must take precedence over static European theater'
    );
    assert.equal(
      matchesFactionSpotlight('usa', 'china', { theater: 'pacific', lon: -74.0 }),
      false,
      'Live Atlantic staging longitude must dim under China/Asia spotlight'
    );

    // Canada included in Asia-Pacific Allied spotlight (Hong Kong / Kiska)
    assert.equal(matchesFactionSpotlight('canada', 'china', { lon: 114.1 }), true);
    assert.equal(matchesFactionSpotlight('canada', 'china', { lon: -1.2 }), false);

    // Finland Lapland War (> 1944-09-18) matches western_allies, negative control: 1942-06-01 stays axis_europe
    assert.equal(
      matchesFactionSpotlight('finland', 'western_allies', { day: parseDateToDay('1944-10-01') }),
      true
    );
    assert.equal(
      matchesFactionSpotlight('finland', 'western_allies', { day: parseDateToDay('1942-06-01') }),
      false
    );
    assert.equal(
      matchesFactionSpotlight('finland', 'axis_europe', { day: parseDateToDay('1942-06-01') }),
      true
    );

    // Global chip & Eastern Front included under Europe
    assert.ok(EVENT_THEATER_FILTERS.some((f) => f.id === 'global'));
    assert.equal(matchesTheaterFilter('Eastern Front', 'europe'), true);
    assert.equal(matchesTheaterFilter('Eastern Front', 'east'), true);
    assert.equal(matchesTheaterFilter('Americas', 'global'), true);
    assert.equal(matchesTheaterFilter('Post-War', 'global'), true);
  });

  it('dims unrelated theater battles under Faction Spotlight while keeping participating and selected battles bright (Loop 212)', () => {
    const byId = (id: string) => {
      const b = BATTLE_EVENTS.find((e) => e.id === id);
      assert.ok(b, `Missing battle ${id}`);
      return b;
    };

    const stalingrad = byId('ev-stalingrad');
    const midway = byId('ev-midway');
    const dday = byId('ev-dday');
    const shanghai = byId('ev-shanghai-nanjing-1937');
    const manchuria = byId('ev-manchuria-1945');

    // Stalingrad: USSR + Euro Axis -> bright under ussr & axis_europe, dimmed under japan/china/western_allies
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'all', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'ussr', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'axis_europe', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'japan', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'china', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'western_allies', false), 0.16);
    // Selected battle always stays bright even under unrelated spotlight
    assert.equal(getBattleSpotlightAlpha(stalingrad, 'japan', true), 1.0);

    // Midway: Western Allies + Japan (+ Asia-Pacific Allies) -> dimmed under ussr & axis_europe
    assert.equal(getBattleSpotlightAlpha(midway, 'japan', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(midway, 'western_allies', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(midway, 'ussr', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(midway, 'axis_europe', false), 0.16);

    // D-Day: Western Allies + Euro Axis -> dimmed under ussr, japan, china
    assert.equal(getBattleSpotlightAlpha(dday, 'western_allies', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(dday, 'axis_europe', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(dday, 'ussr', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(dday, 'japan', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(dday, 'china', false), 0.16);

    // Shanghai: China + Japan -> dimmed under ussr, axis_europe, western_allies
    assert.equal(getBattleSpotlightAlpha(shanghai, 'china', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(shanghai, 'japan', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(shanghai, 'ussr', false), 0.16);
    assert.equal(getBattleSpotlightAlpha(shanghai, 'axis_europe', false), 0.16);

    // August Storm / Manchuria: USSR + Japan
    assert.ok(inferBattleFactions(manchuria).includes('ussr'));
    assert.ok(inferBattleFactions(manchuria).includes('japan'));
    assert.equal(getBattleSpotlightAlpha(manchuria, 'ussr', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(manchuria, 'japan', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(manchuria, 'axis_europe', false), 0.16);

    // Source wiring verification
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /drawBattleMarkers\(\{[\s\S]*?factionSpotlight:\s*stateRef\.current\.factionSpotlight/);
    const entSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.match(entSrc, /getBattleSpotlightAlpha\(ev, factionSpotlight, isSelected, day\)/);
  });

  it('accurately attributes Winter War and 1945-1946 Cold War/Asian events under Faction Spotlight (Loop 264)', () => {
    const byId = (id: string) => {
      const b = BATTLE_EVENTS.find((e) => e.id === id);
      assert.ok(b, `Missing battle ${id}`);
      return b;
    };

    const iran = byId('ev-iran-crisis-1946');
    const korea = byId('ev-korea-38th-parallel-1945');
    const civilWar = byId('ev-chinese-civil-war-1946');
    const phlIndep = byId('ev-philippine-independence-1946');
    const crossroads = byId('ev-operation-crossroads-1946');
    const winterWar = byId('ev-winter-war');

    assert.ok(inferBattleFactions(iran).includes('ussr'));
    assert.equal(getBattleSpotlightAlpha(iran, 'ussr', false), 1.0);

    const koreaFactions = inferBattleFactions(korea);
    assert.ok(koreaFactions.includes('usa') && koreaFactions.includes('ussr'));
    assert.ok(!koreaFactions.includes('japan'));
    assert.equal(getBattleSpotlightAlpha(korea, 'western_allies', false), 1.0);
    assert.equal(getBattleSpotlightAlpha(korea, 'japan', false), 0.16);

    assert.ok(!inferBattleFactions(civilWar).includes('japan'));
    assert.ok(inferBattleFactions(civilWar).includes('china'));
    assert.equal(getBattleSpotlightAlpha(civilWar, 'japan', false), 0.16);

    assert.ok(!inferBattleFactions(phlIndep).includes('japan'));
    assert.ok(inferBattleFactions(phlIndep).includes('usa'));
    assert.equal(getBattleSpotlightAlpha(phlIndep, 'japan', false), 0.16);

    assert.ok(!inferBattleFactions(crossroads).includes('japan'));
    assert.ok(inferBattleFactions(crossroads).includes('usa'));
    assert.equal(getBattleSpotlightAlpha(crossroads, 'japan', false), 0.16);

    assert.deepEqual(inferBattleFactions(winterWar).sort(), ['finland', 'ussr']);
    const dec1939 = parseDateToDay('1939-12-15');
    assert.equal(getBattleSpotlightAlpha(winterWar, 'ussr', false, dec1939), 1.0);
    assert.equal(getBattleSpotlightAlpha(winterWar, 'axis_europe', false, dec1939), 0.16);
    assert.equal(getBattleSpotlightAlpha(winterWar, 'western_allies', false, dec1939), 0.16);

    // Negative controls: Tokyo Trials keeps Japan & USA, Narvik/Norway keeps Germany & Western Allies
    const tokyoTrials = byId('ev-tokyo-trials-1946');
    const narvik = byId('ev-narvik');
    assert.ok(inferBattleFactions(tokyoTrials).includes('japan'));
    assert.ok(inferBattleFactions(tokyoTrials).includes('usa'));
    assert.ok(inferBattleFactions(narvik).includes('germany'));
    assert.ok(inferBattleFactions(narvik).includes('uk'));
  });

  it('excludes dimmed out-of-spotlight battles from activeBattleAnchors repulsion while keeping selected/in-spotlight anchors (Loop 298)', () => {
    const dday = BATTLE_EVENTS.find((b) => b.id === 'ev-dday')!;
    const ddayDay = parseDateToDay(dday.date);
    assert.ok(getBattleSpotlightAlpha(dday, 'japan', false, ddayDay) < 0.5);
    assert.equal(getBattleSpotlightAlpha(dday, 'japan', true, ddayDay), 1.0);
    assert.ok(getBattleSpotlightAlpha(dday, 'western_allies', false, ddayDay) >= 0.5);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(
      mapSrc,
      /if \(isBattleSel \|\| spotAlpha >= 0\.5\)\s*\{\s*activeBattleAnchors\.push\(/
    );
  });
});
