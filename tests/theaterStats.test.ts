import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { matchesFactionSpotlight } from '../src/utils/factionFilter';
import { getCountryById, getCountryPhaseAtDay } from '../src/data/countries';
import {
  classifyUnitSideAtDay,
  computeGlobalWarSnapshot,
  computeStrategicDelta,
  formatSignedDelta,
  resolveOccupationStatDisplay,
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

  it('keeps USSR in Soviet counts during Molotov-Ribbentrop, classifies Finland by war phase, and deduplicates pre-partition Korea/Slovakia (FUNC-4)', () => {
    const sept39 = computeGlobalWarSnapshot(parseDateToDay('1939-09-01'));
    const winterWar = computeGlobalWarSnapshot(parseDateToDay('1940-01-15'));
    const mid42 = computeGlobalWarSnapshot(parseDateToDay('1942-07-01'));
    const lapland = computeGlobalWarSnapshot(parseDateToDay('1944-10-05'));
    const postPartition = computeGlobalWarSnapshot(parseDateToDay('1945-08-20'));
    const preMunich = computeGlobalWarSnapshot(parseDateToDay('1938-09-01'));

    // USSR (643) stays in Soviet sphere during 1939-41 Pact neutrality
    assert.ok(sept39.soviet >= 2, `Expected USSR + Mongolia in soviet (>=2) on 1939-09-01, got ${sept39.soviet}`);

    // Finland unit classification by date: Winter War (neutral), Continuation War (axis), Lapland War (allied)
    assert.equal(classifyUnitSideAtDay('finland', parseDateToDay('1940-01-15')), 'neutral');
    assert.equal(classifyUnitSideAtDay('finland', parseDateToDay('1942-07-01')), 'axis');
    assert.equal(classifyUnitSideAtDay('finland', parseDateToDay('1944-10-05')), 'allied');

    // Pre-partition Korea (410) and Slovakia (703) are deduplicated so totalNations grows by +1 on each partition
    assert.equal(
      postPartition.totalNations,
      mid42.totalNations + 1,
      'Korea partition on 1945-08-15 should add South Korea (410) only after partition'
    );
    assert.equal(
      sept39.totalNations,
      preMunich.totalNations + 1,
      'Slovakia split on 1939-03-14 should add Slovakia (703) only after split'
    );

    // totalNations invariant holds strictly across every sampled date
    for (const snap of [preMunich, sept39, winterWar, mid42, lapland, postPartition]) {
      assert.equal(snap.totalNations, snap.allied + snap.axis + snap.soviet + snap.neutral);
      assert.equal(
        snap.totalActiveUnits,
        snap.axisUnits + snap.alliedUnits + snap.sovietUnits + snap.neutralUnits
      );
    }
  });

  it('counts neutral active units during Winter War, guards non-finite days, and canonicalizes unknown benchmark IDs (STAB-6)', () => {
    const winterWar = computeGlobalWarSnapshot(parseDateToDay('1940-01-15'));
    assert.ok(
      winterWar.neutralUnits >= 1,
      `Expected >=1 neutral active unit (Finland Winter War) on 1940-01-15, got ${winterWar.neutralUnits}`
    );
    assert.equal(
      winterWar.totalActiveUnits,
      winterWar.axisUnits + winterWar.alliedUnits + winterWar.sovietUnits + winterWar.neutralUnits
    );

    const nanSnap = computeGlobalWarSnapshot(Number.NaN);
    const infSnap = computeGlobalWarSnapshot(Number.POSITIVE_INFINITY);
    assert.ok(Number.isFinite(nanSnap.totalNations) && nanSnap.totalNations > 0);
    assert.ok(Number.isFinite(infSnap.totalNations) && infSnap.totalNations > 0);

    const nanDelta = computeStrategicDelta(Number.NaN, 'peak-1942');
    assert.ok(Number.isFinite(nanDelta.daysDelta));

    const fallbackDelta = computeStrategicDelta(
      parseDateToDay('1945-05-15'),
      'nonexistent-benchmark' as unknown as 'peak-1942'
    );
    assert.equal(fallbackDelta.benchmarkId, 'peak-1942');
    assert.equal(fallbackDelta.benchmarkShortLabel, 'Peak ’42');
  });

  it('distinguishes axisOccupiedCount from post-war Allied occupation zones and avoids neutral-counting contested defenses (USE-13)', () => {
    const peak42 = computeGlobalWarSnapshot(parseDateToDay('1942-11-18'));
    const jan46 = computeGlobalWarSnapshot(parseDateToDay('1946-01-15'));

    assert.ok(peak42.axisOccupiedCount >= 10, `Expected >=10 Axis-occupied territories at Peak 42, got ${peak42.axisOccupiedCount}`);
    assert.equal(jan46.axisOccupiedCount, 0, 'Post-war 1946 must report 0 Axis-occupied nations');
    assert.ok(jan46.occupiedCount >= 2, 'Post-war 1946 still tracks Allied/Soviet occupation zones separately in occupiedCount');
    assert.equal(jan46.totalNations, jan46.allied + jan46.axis + jan46.soviet + jan46.neutral);

    // Malaya/Burma fighting Japan in early 1942 (alignment 'contested', occupier null) stay counted in active Allied/total balance
    const jan42 = computeGlobalWarSnapshot(parseDateToDay('1942-01-10'));
    assert.equal(jan42.totalNations, jan42.allied + jan42.axis + jan42.soviet + jan42.neutral);
  });

  it('refines Greenland/Philippines/Iran occupier semantics and excludes political summits from activeBattles (Loop 231)', () => {
    const grl = getCountryById('304')!;
    const phl = getCountryById('608')!;
    const irn = getCountryById('364')!;
    assert.equal(getCountryPhaseAtDay(grl, parseDateToDay('1942-06-01')).occupier, null);
    assert.equal(getCountryPhaseAtDay(phl, parseDateToDay('1945-06-01')).occupier, null);
    assert.equal(getCountryPhaseAtDay(irn, parseDateToDay('1943-11-28')).occupier, 'allied_zones');

    // Pure diplomatic/political events (Nuremberg, Iron Curtain, Iran Crisis in March 1946) do not count as combat clashes
    const mar46 = computeGlobalWarSnapshot(parseDateToDay('1946-03-10'));
    assert.equal(mar46.activeBattles, 0);
    // Negative control: D-Day still counts active military engagements
    const dday = computeGlobalWarSnapshot(parseDateToDay('1944-06-06'));
    assert.ok(dday.activeBattles >= 1);
  });

  it('separates vichyCount from direct axisOccupiedCount and provides era-aware occupation labels (Loop 232)', () => {
    const jun41Day = parseDateToDay('1941-06-01');
    const jun41 = computeGlobalWarSnapshot(jun41Day);
    assert.ok(jun41.vichyCount >= 4, `Expected >=4 Vichy territories in June 1941, got ${jun41.vichyCount}`);
    assert.ok(jun41.axisOccupiedCount > 0);
    assert.ok(jun41.occupiedCount >= jun41.axisOccupiedCount + jun41.vichyCount);

    const jun41Meta = resolveOccupationStatDisplay(jun41, jun41Day);
    assert.equal(jun41Meta.label, 'Axis Occ.');
    assert.match(jun41Meta.tooltip, /Vichy collaborationist/i);

    // Pre-1939 interwar context
    const day36 = parseDateToDay('1936-06-01');
    const snap36 = computeGlobalWarSnapshot(day36);
    const meta36 = resolveOccupationStatDisplay(snap36, day36);
    assert.equal(meta36.label, 'Pre-War Occ.');

    // Post-war 1946 zones
    const day46 = parseDateToDay('1946-01-15');
    const snap46 = computeGlobalWarSnapshot(day46);
    const meta46 = resolveOccupationStatDisplay(snap46, day46);
    assert.equal(meta46.label, 'Post-War Zones');

    // Negative control: after Operation Torch & Case Anton (Nov 18, 1942), vichyCount === 0
    const peak42 = computeGlobalWarSnapshot(parseDateToDay('1942-11-18'));
    assert.equal(peak42.vichyCount, 0);
  });

  it('distinguishes Yugoslav Partisans from USSR and tracks Italy Oct 13, 1943 co-belligerency (Loop 235)', () => {
    const oct42 = parseDateToDay('1942-10-23');
    const nov43 = parseDateToDay('1943-11-01');

    // Yugoslav Partisans classify as Allied (distinct from USSR)
    assert.equal(classifyUnitSideAtDay('yugoslavia', oct42), 'allied');
    assert.equal(matchesFactionSpotlight('yugoslavia', 'western_allies', { day: oct42 }), true);
    assert.equal(matchesFactionSpotlight('yugoslavia', 'ussr', { day: oct42 }), false);

    // Italy transitions from Axis to Allied co-belligerent on Oct 13, 1943
    assert.equal(classifyUnitSideAtDay('italy', oct42), 'axis');
    assert.equal(matchesFactionSpotlight('italy', 'axis_europe', { day: oct42 }), true);
    assert.equal(matchesFactionSpotlight('italy', 'western_allies', { day: oct42 }), false);
    assert.equal(classifyUnitSideAtDay('italy', nov43), 'allied');
    assert.equal(matchesFactionSpotlight('italy', 'axis_europe', { day: nov43 }), false);
    assert.equal(matchesFactionSpotlight('italy', 'western_allies', { day: nov43 }), true);
  });
});
