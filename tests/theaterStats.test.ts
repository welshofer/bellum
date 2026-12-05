import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGlobalWarSnapshot,
  computeStrategicDelta,
  formatSignedDelta,
} from '../src/utils/theaterStats';
import { parseDateToDay } from '../src/utils/time';

describe('global theater balance & territory control estimator', () => {
  it('captures Axis territorial surge at Peak 1942 vs collapse by May 1945', () => {
    const preWar = computeGlobalWarSnapshot(parseDateToDay('1935-01-01'));
    const peak42 = computeGlobalWarSnapshot(parseDateToDay('1942-11-18'));
    const veDay = computeGlobalWarSnapshot(parseDateToDay('1945-05-15'));

    assert.ok(peak42.axis > preWar.axis, 'Axis control should surge by Nov 1942');
    assert.ok(peak42.occupiedCount > preWar.occupiedCount, 'Occupied territories should rise sharply');
    assert.ok(veDay.axis < peak42.axis, 'Axis control should collapse after V-E Day');
    assert.ok(veDay.allied > peak42.allied, 'Allied control should grow significantly by May 1945');
  });

  it('tracks Pacific island swing from Japanese expansion (1942) to Allied liberation (1945)', () => {
    const mid42 = computeGlobalWarSnapshot(parseDateToDay('1942-07-01'));
    const end45 = computeGlobalWarSnapshot(parseDateToDay('1945-09-15'));

    assert.ok(mid42.pacificJapan >= 10, 'Japan should hold >=10 tracked Pacific hubs in mid-1942');
    assert.equal(end45.pacificJapan, 0, 'Japan should hold 0 tracked Pacific hubs after surrender');
    assert.ok(end45.pacificAllied > mid42.pacificAllied);
  });

  it('counts active deployed military units and battles on D-Day', () => {
    const dday = computeGlobalWarSnapshot(parseDateToDay('1944-06-06'));
    assert.ok(dday.totalActiveUnits >= 15, 'Expected >=15 deployed WWII formations on D-Day');
    assert.ok(dday.activeBattles >= 1, 'Expected active battles on D-Day');
  });

  it('computes accurate Then-vs-Now strategic deltas between May 1945 and Peak 1942', () => {
    const delta = computeStrategicDelta(parseDateToDay('1945-05-15'), 'peak-1942');
    assert.equal(delta.benchmarkShortLabel, 'Peak ’42');
    assert.ok(delta.daysDelta > 800);
    assert.ok(delta.axisNationsDelta < 0, 'Axis controlled nations should fall sharply vs Peak 42');
    assert.ok(delta.usnCarriersDelta > 10, 'USN fleet carriers should surge dramatically vs Peak 42');
    assert.ok(delta.pacificJapanDelta < 0, 'Japanese Pacific atolls should drop vs Peak 42');
    assert.equal(formatSignedDelta(12), '+12');
    assert.equal(formatSignedDelta(-5, 'k'), '-5k');
    assert.equal(formatSignedDelta(0), '0');
  });
});
