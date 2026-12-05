import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_THEME_LIST, getMapTheme, isValidMapTheme } from '../src/utils/mapThemes';

describe('cartographic map surface themes', () => {
  it('provides 3 distinct validated cartographic themes (Obsidian, Archival, Projector)', () => {
    assert.equal(MAP_THEME_LIST.length, 3);
    assert.equal(isValidMapTheme('obsidian'), true);
    assert.equal(isValidMapTheme('parchment'), true);
    assert.equal(isValidMapTheme('projector'), true);
    assert.equal(isValidMapTheme('neon-invalid'), false);

    const obs = getMapTheme('obsidian');
    const parch = getMapTheme('parchment');
    const proj = getMapTheme('projector');
    assert.notEqual(obs.oceanStops[0], parch.oceanStops[0]);
    assert.notEqual(obs.oceanStops[0], proj.oceanStops[0]);
    assert.notEqual(parch.shelfInner, proj.shelfInner);
  });
});
