import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_EVENTS } from '../src/data/operations';
import {
  buildWarIntensityProfile,
  getTimelineDayPct,
  intensityToColor,
} from '../src/utils/timelineHeatmap';

describe('war-intensity timeline heatmap profile', () => {
  it('peaks during 1942–1945 global total war and stays low during 1933–1934', () => {
    const profile = buildWarIntensityProfile(BATTLE_EVENTS, 60);
    assert.equal(profile.length, 60);

    // 1933–34 is around bucket index 8–12; 1942–45 is around index 42–54
    const earlyAvg =
      profile.slice(6, 13).reduce((acc, b) => acc + b.intensity, 0) / 7;
    const peakWarAvg =
      profile.slice(42, 54).reduce((acc, b) => acc + b.intensity, 0) / 12;

    assert.ok(peakWarAvg > earlyAvg * 2.5, `Expected wartime intensity (${peakWarAvg}) >> early 1930s (${earlyAvg})`);
    assert.ok(profile.every((b) => b.intensity >= 0 && b.intensity <= 1));
  });

  it('maps intensity levels to distinct visual colors', () => {
    assert.notEqual(intensityToColor(0.05), intensityToColor(0.85));
    assert.notEqual(intensityToColor(0.25), intensityToColor(0.55));
  });

  it('clamps non-finite and oversized bucket counts to [8, 256] and guards getTimelineDayPct(NaN) (SEC-2)', () => {
    assert.equal(buildWarIntensityProfile(BATTLE_EVENTS, NaN).length, 64);
    assert.equal(buildWarIntensityProfile(BATTLE_EVENTS, Infinity).length, 64);
    assert.equal(buildWarIntensityProfile(BATTLE_EVENTS, 1_000_000).length, 256);
    assert.equal(buildWarIntensityProfile(BATTLE_EVENTS, -10).length, 8);
    assert.equal(getTimelineDayPct(NaN), 0);
    assert.equal(getTimelineDayPct(Infinity), 0);
  });
});
