import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getBattleVictorColors,
  getCountryBaseFill,
  getFactionColors,
  getGhostOutlineColor,
  getPostWarZoneColors,
  getPowerShading,
  getStatusMeterColors,
} from '../src/utils/colors';
import { chooseScaleBar, kmPerWorldPxAtLat } from '../src/map/projection';
import { BATTLE_EVENTS } from '../src/data/operations';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';

describe('cartographic palettes, scale bar, and expanded dataset coverage', () => {
  it('provides distinct high-contrast Okabe-Ito colorblind-safe fills and power shadings', () => {
    const classicGer = getCountryBaseFill('276', 'classic');
    const cbGer = getCountryBaseFill('276', 'colorblind');
    const cbUssr = getCountryBaseFill('643', 'colorblind');
    const cbUsa = getCountryBaseFill('840', 'colorblind');

    assert.notEqual(classicGer, cbGer);
    assert.notEqual(cbGer, cbUssr);
    assert.notEqual(cbUssr, cbUsa);

    const classicPow = getPowerShading('classic');
    const cbPow = getPowerShading('colorblind');
    assert.notEqual(classicPow.germany.stroke, cbPow.germany.stroke);
    assert.notEqual(cbPow.germany.stroke, cbPow.ussr.stroke);
  });

  it('computes accurate latitude-adjusted scale bars across zoom levels', () => {
    const eqKmPerPx = kmPerWorldPxAtLat(0);
    const highLatKmPerPx = kmPerWorldPxAtLat(60);
    assert.ok(highLatKmPerPx < eqKmPerPx * 0.65, 'High latitude scale should compress significantly vs equator');

    const globalScale = chooseScaleBar(eqKmPerPx / 1.0, 90);
    const zoomedScale = chooseScaleBar(eqKmPerPx / 8.0, 90);
    assert.ok(globalScale.km > zoomedScale.km, 'Zooming in should decrease scale bar km');
    assert.ok(globalScale.widthPx >= 28 && globalScale.widthPx <= 90);
    assert.ok(zoomedScale.widthPx >= 28 && zoomedScale.widthPx <= 90);
  });

  it('includes full pre-war (1931-1939), wartime, post-war (1945-1946), landmark, and Pacific coverage', () => {
    const preWar = BATTLE_EVENTS.filter((b) => b.date < '1939-09-01');
    const postWar = BATTLE_EVENTS.filter((b) => b.date >= '1945-06-01');
    assert.ok(preWar.length >= 12, `Expected >=12 pre-war events, got ${preWar.length}`);
    assert.ok(postWar.length >= 10, `Expected >=10 post-war/endgame events, got ${postWar.length}`);
    assert.ok(TACTICAL_LANDMARKS.length >= 30, `Expected >=30 tactical landmarks, got ${TACTICAL_LANDMARKS.length}`);
    assert.ok(PACIFIC_ISLAND_NODES.length >= 20, `Expected >=20 Pacific island nodes, got ${PACIFIC_ISLAND_NODES.length}`);
  });

  it('synchronizes status meter colors, sidebar base legend, map containerBg, and timeline aria-valuetext (ATTR-2)', () => {
    const classicMeter = getStatusMeterColors('classic');
    const cbMeter = getStatusMeterColors('colorblind');
    assert.notEqual(classicMeter.axisBar, cbMeter.axisBar);
    assert.notEqual(classicMeter.sovietBar, cbMeter.sovietBar);
    assert.notEqual(cbMeter.axisBar, cbMeter.sovietBar);
    assert.notEqual(cbMeter.alliedBar, cbMeter.sovietBar);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    const mapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
      'utf8'
    );
    const timelineSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TimelineBar.tsx'),
      'utf8'
    );

    assert.match(sidebarSrc, /getCountryBaseFill\('276', palette\)/);
    assert.match(inspectorSrc, /getStatusMeterColors\(palette\)/);
    assert.doesNotMatch(inspectorSrc, /bg-\[#c93b3e\]/);
    assert.match(mapSrc, /getMapTheme\(mapTheme\)\.containerBg/);
    assert.doesNotMatch(mapSrc, /bg-\[#08121d\]/);
    assert.match(timelineSrc, /aria-valuetext=\{formatDayLong\(currentDay\)\}/);
  });

  it('wires Okabe-Ito colorblind-safe colors across Canvas badges, battles, arrows, ghost outlines, and post-war zones (USE-2)', () => {
    const classicF = getFactionColors('classic');
    const cbF = getFactionColors('colorblind');
    assert.notEqual(classicF.germany.bg, cbF.germany.bg);
    assert.notEqual(classicF.ussr.bg, cbF.ussr.bg);
    assert.notEqual(cbF.germany.arrow, cbF.ussr.arrow);

    const cbZones = getPostWarZoneColors('colorblind');
    assert.equal(cbZones.ussr.fill, getPowerShading('colorblind').ussr.fill);
    assert.notEqual(cbZones.ussr.fill, getPostWarZoneColors('classic').ussr.fill);

    const classicB = getBattleVictorColors('classic');
    const cbB = getBattleVictorColors('colorblind');
    assert.notEqual(classicB.axisFill, cbB.axisFill);
    assert.notEqual(classicB.ussrFill, cbB.ussrFill);
    assert.notEqual(cbB.axisFill, cbB.ussrFill);

    assert.notEqual(getGhostOutlineColor('germany', 'classic'), getGhostOutlineColor('germany', 'colorblind'));
    assert.notEqual(getGhostOutlineColor('ussr', 'classic'), getGhostOutlineColor('ussr', 'colorblind'));
  });
});
