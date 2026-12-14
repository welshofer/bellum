import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COUNTRIES } from '../src/data/countries';
import { FORTIFICATIONS } from '../src/data/fortifications';
import {
  AIR_OPERATIONS,
  BATTLE_EVENTS,
  NAVAL_ROUTES,
} from '../src/data/operations';
import { MILITARY_UNITS } from '../src/data/units';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import {
  computeBattleReplayPlan,
  computeUnitItineraryState,
  getPolylineFocusCoords,
  getRelatedBattlesForAirOp,
  getRelatedBattlesForCountry,
  getRelatedBattlesForFortification,
  getRelatedBattlesForIsland,
  getRelatedBattlesForNavalRoute,
  getRelatedBattlesForUnit,
  getRelatedForBattle,
} from '../src/utils/relations';
import { parseDateToDay } from '../src/utils/time';

describe('historical entity cross-link relations', () => {
  it('links major battles to nearby active units, sites, and atolls', () => {
    const dday = BATTLE_EVENTS.find((b) => b.shortName.toLowerCase().includes('d-day') || b.name.toLowerCase().includes('normandy'));
    assert.ok(dday, 'Expected D-Day battle in dataset');
    const rel = getRelatedForBattle(dday);
    assert.ok(rel.length >= 2, `Expected >=2 related entities for D-Day, got ${rel.length}`);

    const midway = BATTLE_EVENTS.find((b) => b.name.toLowerCase().includes('midway'));
    assert.ok(midway, 'Expected Battle of Midway in dataset');
    const midwayRel = getRelatedForBattle(midway);
    assert.ok(midwayRel.some((r) => r.badge === 'ATOLL' || r.badge === 'UNIT'));
  });

  it('links iconic units to battles along their historical path', () => {
    const enterprise = MILITARY_UNITS.find((u) => u.name.toLowerCase().includes('enterprise'));
    assert.ok(enterprise, 'Expected USS Enterprise CV-6 in dataset');
    const battles = getRelatedBattlesForUnit(enterprise);
    assert.ok(battles.length >= 2, `Expected >=2 battles linked to Enterprise, got ${battles.length}`);
  });

  it('links Pacific islands to nearby battles', () => {
    const iwo = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-iwo-jima');
    assert.ok(iwo);
    const rel = getRelatedBattlesForIsland(iwo);
    assert.ok(rel.length >= 1);
  });

  it('links countries to iconic events in their territory', () => {
    const poland = COUNTRIES.find((c) => c.id === '616');
    assert.ok(poland);
    const rel = getRelatedBattlesForCountry(poland);
    assert.ok(rel.length >= 2, 'Expected multiple events linked to Poland');
  });

  it('tracks unit itinerary completion and generates battle replay plans', () => {
    const enterprise = MILITARY_UNITS.find((u) => u.name.toLowerCase().includes('enterprise'));
    assert.ok(enterprise);
    const before = computeUnitItineraryState(enterprise, parseDateToDay('1938-01-01'));
    assert.equal(before.activeIndex, -1);
    assert.equal(before.progressPct, 0);

    const mid = computeUnitItineraryState(enterprise, parseDateToDay('1943-06-01'));
    assert.ok(mid.activeIndex >= 1);
    assert.ok(mid.progressPct > 0 && mid.progressPct <= 100);
    assert.equal(mid.statuses[mid.activeIndex], 'active');

    const dday = BATTLE_EVENTS.find((b) => b.name.toLowerCase().includes('normandy'));
    assert.ok(dday);
    const plan = computeBattleReplayPlan(dday);
    assert.equal(plan.startDay, parseDateToDay(dday.date) - 3);
    assert.equal(plan.speedDaysPerSec, 1.5);
    assert.equal(plan.zoom, 3.8);
  });

  it('links fortifications, air operations, and naval routes to overlapping nearby battles (FUNC-6)', () => {
    assert.equal(getPolylineFocusCoords([]), undefined);
    assert.deepEqual(getPolylineFocusCoords([[1, 2], [3, 4], [5, 6]]), [3, 4]);

    const atlanticWall =
      FORTIFICATIONS.find((f) => f.name.toLowerCase().includes('atlantic')) ?? FORTIFICATIONS[0];
    assert.ok(atlanticWall);
    const fortLinks = getRelatedBattlesForFortification(atlanticWall);
    assert.ok(
      fortLinks.length >= 1,
      `Expected >=1 battle linked to ${atlanticWall.name}, got ${fortLinks.length}`
    );

    const airOp =
      AIR_OPERATIONS.find((a) => a.name.toLowerCase().includes('britain') || a.name.toLowerCase().includes('overlord')) ??
      AIR_OPERATIONS[0];
    assert.ok(airOp);
    const airLinks = getRelatedBattlesForAirOp(airOp);
    assert.ok(
      airLinks.length >= 1,
      `Expected >=1 battle linked to ${airOp.name}, got ${airLinks.length}`
    );

    const naval =
      NAVAL_ROUTES.find((n) => getRelatedBattlesForNavalRoute(n).length > 0) ?? NAVAL_ROUTES[0];
    assert.ok(naval);
    const navalLinks = getRelatedBattlesForNavalRoute(naval);
    assert.ok(
      navalLinks.length >= 1,
      `Expected >=1 battle linked to maritime route ${naval.name}`
    );

    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.ok(!inspectorSrc.includes("formatDayShort(currentDay) ? '' : ''"));
    assert.match(inspectorSrc, /getRelatedBattlesForFortification/);
    assert.match(inspectorSrc, /getRelatedBattlesForAirOp/);
    assert.match(inspectorSrc, /getRelatedBattlesForNavalRoute/);
  });
});
