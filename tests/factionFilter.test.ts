import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FACTION_SPOTLIGHTS,
  getSpotlightAlpha,
  matchesFactionSpotlight,
} from '../src/utils/factionFilter';

describe('faction spotlight focus filter', () => {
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
});
