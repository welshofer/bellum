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
import { POSTWAR_ZONES } from '../src/data/frontlines';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';
import {
  getPostWarZoneHistoryNote,
  resolveIslandCta,
} from '../src/components/InspectorPanel';
import {
  computeBattleReplayPlan,
  computeUnitItineraryState,
  extractCountryNameAliases,
  getPolylineFocusCoords,
  getRelatedBattlesForAirOp,
  getRelatedBattlesForCountry,
  getRelatedBattlesForFortification,
  getRelatedBattlesForIsland,
  getRelatedBattlesForLandmark,
  getRelatedBattlesForNavalRoute,
  getRelatedBattlesForPostWarZone,
  getRelatedBattlesForUnit,
  getRelatedForBattle,
  minDistanceToPolylineKm,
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

  it('prevents Turkey/Marianas collision, matches major overseas belligerents, links naval/amphibious units, and measures polyline segments (FUNC-9)', () => {
    const turkey = COUNTRIES.find((c) => c.id === '792');
    assert.ok(turkey, 'Expected Turkey in dataset');
    const turkeyLinks = getRelatedBattlesForCountry(turkey, 10);
    assert.ok(
      !turkeyLinks.some((l) => l.label.toLowerCase().includes('marianas') || l.label.toLowerCase().includes('turkey shoot')),
      `Turkey must not falsely match Marianas Turkey Shoot: ${turkeyLinks.map((l) => l.label).join(', ')}`
    );

    for (const [id, label] of [
      ['840', 'United States'],
      ['124', 'Canada'],
      ['036', 'Australia'],
      ['076', 'Brazil'],
      ['643', 'USSR'],
    ] as const) {
      const country = COUNTRIES.find((c) => c.id === id);
      assert.ok(country, `Expected ${label} (${id}) in dataset`);
      const links = getRelatedBattlesForCountry(country, 5);
      assert.ok(links.length >= 2, `Expected >=2 historically relevant events for ${label}, got ${links.length}`);
    }

    const bismarck = MILITARY_UNITS.find((u) => u.id === 'ger-bismarck');
    assert.ok(bismarck);
    const bismarckBattles = getRelatedBattlesForUnit(bismarck, 5);
    assert.ok(
      bismarckBattles.some((b) => b.id === 'b:ev-bismarck'),
      `Expected Bismarck to link to ev-bismarck, got ${bismarckBattles.map((b) => b.id).join(', ')}`
    );

    const torchUnit = MILITARY_UNITS.find((u) => u.id === 'us-torch-2corps');
    assert.ok(torchUnit);
    const torchBattles = getRelatedBattlesForUnit(torchUnit, 5);
    assert.ok(
      torchBattles.some((b) => b.id === 'b:ev-torch'),
      `Expected US II Corps to link to ev-torch, got ${torchBattles.map((b) => b.id).join(', ')}`
    );

    // Mid-segment distance on a long east-west Atlantic leg (vertices 40° apart, point dead center)
    const segDist = minDistanceToPolylineKm([-30, 45], [[-50, 45], [-10, 45]]);
    assert.ok(segDist < 100, `Expected mid-segment distance < 100km, got ${segDist}`);

    // Antimeridian segment from 170°E to 170°W with target at 180°
    const datelineDist = minDistanceToPolylineKm([180, 20], [[170, 20], [-170, 20]]);
    assert.ok(datelineDist < 50, `Expected antimeridian mid-segment distance < 50km, got ${datelineDist}`);
  });

  it('distinguishes Austrian vs German post-war zone dossiers and fixes Ulithi Atoll CTA fallback (FUNC-12)', () => {
    const austriaZones = POSTWAR_ZONES.filter((z) => z.country === 'austria');
    const germanyZones = POSTWAR_ZONES.filter((z) => z.country === 'germany');
    assert.equal(austriaZones.length, 4);
    assert.equal(germanyZones.length, 4);

    for (const az of austriaZones) {
      const note = getPostWarZoneHistoryNote(az);
      assert.match(note, /1955 Austrian State Treaty/i);
      assert.doesNotMatch(note, /West Germany|East Germany/i);
    }
    for (const gz of germanyZones) {
      const note = getPostWarZoneHistoryNote(gz);
      assert.match(note, /West Germany/i);
      assert.match(note, /East Germany/i);
    }

    const ulithi = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-ulithi')!;
    const ulithiCta = resolveIslandCta(ulithi);
    assert.equal(ulithiCta.date, '1944-09-23', 'Unopposed Ulithi Atoll CTA must jump to its 1944 Allied capture, not 1931');
    assert.doesNotMatch(ulithiCta.label, /Battle for/i);

    const iwo = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-iwo-jima')!;
    const iwoCta = resolveIslandCta(iwo);
    assert.match(iwoCta.label, /Battle for Iwo Jima/i);
    assert.ok(iwoCta.date >= '1945-02-01');
  });

  it('matches parenthesized countries, protects strict neutrals, populates battle jumpDates, and links post-war zones (FUNC-29)', () => {
    assert.deepEqual(extractCountryNameAliases('Korea (North)'), ['Korea', 'North Korea']);
    assert.deepEqual(extractCountryNameAliases('Ethiopia (Abyssinia)'), ['Ethiopia', 'Abyssinia']);

    const ethiopia = COUNTRIES.find((c) => c.id === '231')!;
    const ethiopiaLinks = getRelatedBattlesForCountry(ethiopia, 5);
    assert.ok(
      ethiopiaLinks.some((l) => l.id === 'b:ev-ethiopia-1935'),
      `Expected Ethiopia (Abyssinia) to match ev-ethiopia-1935, got ${ethiopiaLinks.map((l) => l.id).join(', ')}`
    );

    const northKorea = COUNTRIES.find((c) => c.id === '408')!;
    const nkLinks = getRelatedBattlesForCountry(northKorea, 5);
    assert.ok(
      nkLinks.some((l) => l.id === 'b:ev-korea-38th-parallel-1945'),
      `Expected Korea (North) to match ev-korea-38th-parallel-1945, got ${nkLinks.map((l) => l.id).join(', ')}`
    );
    assert.ok(
      !nkLinks.some((l) => l.label.toLowerCase().includes('north africa')),
      'Compass stopword North must never match North Africa for Korea (North)'
    );

    // Strict neutrals do not absorb unrelated neighboring foreign battles purely by radius
    const switzerland = COUNTRIES.find((c) => c.id === '756')!;
    const swissLinks = getRelatedBattlesForCountry(switzerland, 5);
    assert.equal(swissLinks.length, 0, `Neutral Switzerland should not pull foreign battles by radius: ${swissLinks.map((l) => l.id).join(', ')}`);

    // Negative control: Turkey still blocks Marianas Turkey Shoot & France still matches local geographic battles
    const turkey = COUNTRIES.find((c) => c.id === '792')!;
    assert.equal(getRelatedBattlesForCountry(turkey, 5).length, 0);
    const france = COUNTRIES.find((c) => c.id === '250')!;
    assert.ok(getRelatedBattlesForCountry(france, 5).length >= 3);

    // Mexico & South Africa surface key Allied campaigns; Brazil/Canada/Germany no longer pull false-positive battles
    const mexico = COUNTRIES.find((c) => c.id === '484')!;
    assert.ok(getRelatedBattlesForCountry(mexico, 5).some((l) => l.id === 'b:ev-manila-1945'));
    const southAfrica = COUNTRIES.find((c) => c.id === '710')!;
    assert.ok(getRelatedBattlesForCountry(southAfrica, 5).some((l) => l.id === 'b:ev-el-alamein'));
    const brazil = COUNTRIES.find((c) => c.id === '076')!;
    assert.ok(!getRelatedBattlesForCountry(brazil, 10).some((l) => l.id === 'b:ev-ethiopia-1935'));
    const germany = COUNTRIES.find((c) => c.id === '276')!;
    assert.ok(!getRelatedBattlesForCountry(germany, 20).some((l) => l.id === 'b:ev-singapore-fall'));

    // Battle -> UNIT and Battle -> ATOLL links carry battle.date jumpDate
    const midway = BATTLE_EVENTS.find((b) => b.id === 'ev-midway')!;
    const midwayRel = getRelatedForBattle(midway, 8);
    const unitAndAtoll = midwayRel.filter((r) => r.badge === 'UNIT' || r.badge === 'ATOLL');
    assert.ok(unitAndAtoll.length >= 2);
    for (const r of unitAndAtoll) {
      assert.equal(r.jumpDate, midway.date, `Expected jumpDate ${midway.date} on ${r.id}`);
    }

    // Post-war occupation zones link to Potsdam, Nuremberg, and Iron Curtain
    const usGermany = POSTWAR_ZONES.find((z) => z.id === 'zone-us-germany')!;
    const usZoneLinks = getRelatedBattlesForPostWarZone(usGermany, 4);
    assert.ok(usZoneLinks.some((l) => l.id === 'b:ev-potsdam'));
    assert.ok(usZoneLinks.some((l) => l.id === 'b:ev-nuremberg'));
    assert.ok(usZoneLinks.some((l) => l.id === 'b:ev-iron-curtain'));

    // InspectorPanel wires getRelatedBattlesForPostWarZone into postwar_zone dossiers (USE-12)
    const inspectorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'),
      'utf8'
    );
    assert.match(inspectorSrc, /selected\.kind === 'postwar_zone'.*getRelatedBattlesForPostWarZone/);
    assert.match(inspectorSrc, /Post-War Milestones & Conferences/);

    // China links directly to Operation Ichi-Go via fixed 'ichi-go' keyword (ATTR-12)
    const china = COUNTRIES.find((c) => c.id === '156')!;
    const chinaLinks = getRelatedBattlesForCountry(china, 15);
    assert.ok(
      chinaLinks.some((l) => l.id === 'b:ev-ichigo-1944'),
      `Expected China to link to ev-ichigo-1944, got ${chinaLinks.map((l) => l.id).join(', ')}`
    );
  });

  it('fixes ahistorical Brazil/Mexico cross-links and links global strategic nations accurately (Loop 241)', () => {
    // Brazil (FEB arrived Italy July 1944) links to Gothic Line & Battle of the Atlantic, NOT Monte Cassino (ended May 1944)
    const brazil = COUNTRIES.find((c) => c.id === '076')!;
    const brazilLinks = getRelatedBattlesForCountry(brazil, 10);
    assert.ok(brazilLinks.some((l) => l.id === 'b:ev-gothic-line-1944'));
    assert.ok(brazilLinks.some((l) => l.id === 'b:ev-black-may'));
    assert.ok(!brazilLinks.some((l) => l.id === 'b:ev-cassino'), 'Brazil must not link to Monte Cassino');

    // Mexico (201st Fighter Squadron fought Luzon/Manila 1945) links to Manila & Atlantic, NOT Leyte Gulf / Bataan
    const mexico = COUNTRIES.find((c) => c.id === '484')!;
    const mexicoLinks = getRelatedBattlesForCountry(mexico, 10);
    assert.ok(mexicoLinks.some((l) => l.id === 'b:ev-manila-1945'));
    assert.ok(mexicoLinks.some((l) => l.id === 'b:ev-black-may'));
    assert.ok(!mexicoLinks.some((l) => l.id === 'b:ev-leyte-gulf'), 'Mexico must not link to Leyte Gulf');
    assert.ok(!mexicoLinks.some((l) => l.id === 'b:ev-bataan-corregidor'), 'Mexico must not link to 1942 Bataan');

    // Strategic global nations all resolve >=2 historically relevant events
    for (const id of ['352', '304', '540', '148', '180', '862', '368', '760', '626', '591', '450', '642', '348', '688']) {
      const c = COUNTRIES.find((x) => x.id === id)!;
      const links = getRelatedBattlesForCountry(c, 5);
      assert.ok(links.length >= 2, `Expected >=2 events for ${c.name} (${id}), got ${links.length}`);
    }

    // Negative controls: strict neutrals remain free of false-positive radius pulls
    assert.equal(getRelatedBattlesForCountry(COUNTRIES.find((c) => c.id === '756')!, 5).length, 0);
    assert.equal(getRelatedBattlesForCountry(COUNTRIES.find((c) => c.id === '792')!, 5).length, 0);
  });

  it('eliminates dead-end islands, forts, landmarks, air ops, and naval routes with air corridor matching (Loop 242)', () => {
    for (const isl of PACIFIC_ISLAND_NODES) {
      assert.ok(getRelatedBattlesForIsland(isl).length >= 1, `Dead-end island: ${isl.id}`);
    }
    for (const fort of FORTIFICATIONS) {
      assert.ok(getRelatedBattlesForFortification(fort).length >= 1, `Dead-end fortification: ${fort.id}`);
    }
    for (const lm of TACTICAL_LANDMARKS) {
      assert.ok(getRelatedBattlesForLandmark(lm).length >= 1, `Dead-end landmark: ${lm.id}`);
    }
    for (const airOp of AIR_OPERATIONS) {
      assert.ok(getRelatedBattlesForAirOp(airOp).length >= 1, `Dead-end air operation: ${airOp.id}`);
    }
    for (const route of NAVAL_ROUTES) {
      assert.ok(getRelatedBattlesForNavalRoute(route).length >= 1, `Dead-end naval route: ${route.id}`);
    }

    // Torch trans-Atlantic route explicitly connects to ev-torch
    const torchRoute = NAVAL_ROUTES.find((n) => n.id === 'naval-us-torch-crossing')!;
    assert.ok(
      getRelatedBattlesForNavalRoute(torchRoute).some((l) => l.id === 'b:ev-torch'),
      'Expected naval-us-torch-crossing to link to ev-torch'
    );

    // Air-op corridor matches mid-route battles along origin->target legs (B-29 Tinian -> Tokyo passes right over Iwo Jima!)
    const b29Op = AIR_OPERATIONS.find((a) => a.id === 'air-b29-japan')!;
    assert.ok(
      getRelatedBattlesForAirOp(b29Op, 8).some((l) => l.id === 'b:ev-iwo-jima'),
      'Expected B-29 Tinian->Tokyo corridor to match mid-route ev-iwo-jima'
    );

    // Negative control: synthetic out-of-era air op flying directly over Berlin in 1932 matches 0 Berlin 1945 battles
    const outOfEraAir = {
      ...b29Op,
      id: 'test-1932-air',
      startDate: '1932-01-01',
      endDate: '1932-01-10',
      origin: [0, 52] as [number, number],
      targets: [{ name: 'Berlin', coords: [13.4, 52.52] as [number, number] }],
    };
    assert.equal(getRelatedBattlesForAirOp(outOfEraAir).length, 0);
  });
});
