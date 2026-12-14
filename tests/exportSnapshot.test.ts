import test from 'node:test';
import assert from 'node:assert/strict';
import { getPowerShading } from '../src/utils/colors';
import {
  buildSnapshotCartoucheMeta,
  buildSnapshotLegendItems,
} from '../src/utils/exportSnapshot';
import { parseDateToDay } from '../src/utils/time';

test('buildSnapshotLegendItems synchronizes exported PNG legend swatches with Classic and Colorblind-Safe palettes', () => {
  const classic = buildSnapshotLegendItems('classic');
  const cb = buildSnapshotLegendItems('colorblind');
  assert.equal(classic.length, 5);
  assert.equal(cb.length, 5);

  const cbShading = getPowerShading('colorblind');
  assert.equal(cb[0].color, cbShading.germany.stroke);
  assert.equal(cb[1].color, cbShading.japan.stroke);
  assert.equal(cb[2].color, cbShading.ussr.stroke);
  assert.equal(cb[3].color, cbShading.western_allies.stroke);
  assert.equal(cb[4].color, cbShading.vichy.stroke);

  // Negative control: colorblind swatches must NOT stay hardcoded to classic colors
  assert.notEqual(cb[0].color, classic[0].color);
  assert.notEqual(cb[2].color, classic[2].color);
});

test('buildSnapshotCartoucheMeta reflects Colorblind-Safe mode, Ghost Comparison, and Faction Spotlight', () => {
  const meta = buildSnapshotCartoucheMeta({
    day: parseDateToDay('1944-06-06'),
    chapterTitle: 'D-Day & Imphal-Kohima',
    chapterNumber: 10,
    ghostLabel: 'Peak Axis Empire (Nov 1942)',
    palette: 'colorblind',
    spotlightLabel: 'Western Allies',
  });
  assert.ok(meta.kicker.includes('CH. 10'));
  assert.ok(meta.kicker.includes('COLORBLIND-SAFE'));
  assert.equal(meta.dateLine, 'June 6, 1944');
  assert.equal(meta.badges.length, 2);
  assert.ok(meta.badges[0].text.includes('GHOST COMPARISON'));
  assert.ok(meta.badges[1].text.includes('WESTERN ALLIES'));
});
