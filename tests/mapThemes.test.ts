import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

  it('allows dossier text selection, styles Firefox range sliders, wires CSS reduced-motion, and supports @media print (USE-11)', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const bodyMatch = html.match(/<body[^>]*>/);
    assert.ok(bodyMatch, 'Expected <body> tag in index.html');
    assert.doesNotMatch(bodyMatch[0], /\bselect-none\b/, 'Global body must allow selecting dossier quotes and text');

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(css, /timeline-slider::-moz-range-track/);
    assert.match(css, /timeline-slider::-moz-range-thumb/);
    assert.match(css, /textarea:focus-visible/);
    assert.match(css, /summary:focus-visible/);
    assert.match(css, /\[data-reduced-motion="true"\]/);
    assert.match(css, /@media print/);

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /data-reduced-motion=\{reducedMotion \? 'true' : undefined\}/);
  });
});
