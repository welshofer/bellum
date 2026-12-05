import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_EVENTS } from '../src/data/operations';
import { MILITARY_UNITS } from '../src/data/units';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import {
  getRelatedBattlesForIsland,
  getRelatedBattlesForUnit,
  getRelatedForBattle,
} from '../src/utils/relations';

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
});
