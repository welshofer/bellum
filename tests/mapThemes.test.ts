import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MAP_THEME_LIST, getMapTheme, isValidMapTheme } from '../src/utils/mapThemes';
import { buildPriorityReservedLabelBoxes } from '../src/map/drawOverlays';
import { tryPlaceScreenLabelBox } from '../src/map/geometry';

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

  it('pre-reserves battle & classroom pin boxes ahead of city labels, adds terrain label halos, and applies theme strokeBoost in drawWorldMilitaryOverlays (Loop 257)', () => {
    const obs = getMapTheme('obsidian');
    const proj = getMapTheme('projector');
    assert.equal(obs.strokeBoost, 1.0, 'Obsidian default strokeBoost must stay 1.0');
    assert.equal(obs.labelFontScale, 1.0, 'Obsidian default labelFontScale must stay 1.0');
    assert.ok(proj.strokeBoost > 1.0 && proj.labelFontScale > 1.0);

    // Priority reservation reserves active importance>=2/selected battles + pins, skipping unselected importance=1 battles
    const res = buildPriorityReservedLabelBoxes(
      [
        { x: 400, y: 300, importance: 3, textWidth: 62 },
        { x: 520, y: 300, importance: 1, textWidth: 44, selected: false },
        { x: 640, y: 300, importance: 1, textWidth: 48, selected: true },
      ],
      [{ x: 250, y: 200, textWidth: 70 }],
      proj.labelFontScale
    );
    assert.equal(res.pinCount, 1);
    assert.equal(res.battleCount, 2, 'Should reserve Tier-3 + selected battle, skipping unselected Tier-1');
    assert.equal(res.boxes.length, 3);

    // Lower-priority city label colliding with reserved Tier-3 battle pill is cleanly rejected
    const battleBox = res.boxes[1];
    const overlappingCity = { x: battleBox.x + 2, y: battleBox.y + 1, w: 40, h: 11 };
    assert.equal(
      tryPlaceScreenLabelBox(overlappingCity, [...res.boxes], 2),
      false,
      'City label overlapping a reserved Tier-3 battle pill must yield'
    );

    // Source wiring verification across drawOverlays.ts and EuropeMap.tsx
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(overlaysSrc, /mapTheme\?: MapThemeId;/);
    assert.match(overlaysSrc, /const strokeBoost = theme\.strokeBoost;/);
    assert.ok((overlaysSrc.match(/\* strokeBoost/g) || []).length >= 10, 'strokeBoost must scale fortifications, naval, arrows, air, ghost & pockets');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /mapTheme:\s*activeTheme,/);
    assert.match(mapSrc, /buildPriorityReservedLabelBoxes\(/);
    assert.match(mapSrc, /placedLabels\.splice\(reservedPriority\.pinCount, reservedPriority\.battleCount\)/);
    assert.match(mapSrc, /placedLabels\.splice\(0, reservedPriority\.pinCount\)/);
    assert.match(mapSrc, /ctx\.strokeText\(item\.tz\.name, sp\[0\], sp\[1\]\)/);
    assert.match(mapSrc, /ctx\.strokeStyle = themeSpec\.cityHalo;/);
  });
});
