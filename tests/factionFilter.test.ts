import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FACTION_SPOTLIGHTS,
  getSpotlightAlpha,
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
});
