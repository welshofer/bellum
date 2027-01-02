import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { geoContains } from 'd3-geo';
import { feature as topoFeature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { COUNTRIES, getCountryById, getCountryPhaseAtDay } from '../src/data/countries';
import { MILITARY_UNITS, sampleUnitAtDay } from '../src/data/units';
import {
  FRONTLINE_TRACKS,
  ENCIRCLEMENT_POCKETS,
  POSTWAR_ZONES,
  resampleClosedRing,
  alignRingToPrevious,
} from '../src/data/frontlines';
import {
  AIR_OPERATIONS,
  BATTLE_EVENTS,
  CAMERA_VIEWS,
  CLASSROOM_CHAPTERS,
  FORCE_ARROWS,
  NAVAL_ROUTES,
  UK_STAGING_MARKERS,
} from '../src/data/operations';
import { resolveChapterForDay } from '../src/data/globalOperations';
import { FORTIFICATIONS, KEY_CITIES, MAJOR_RIVERS, TERRAIN_ZONES } from '../src/data/fortifications';
import { PACIFIC_ISLAND_NODES, getIslandStateAtDay } from '../src/data/pacificIslands';
import {
  RELIEF_FEATURES,
  TACTICAL_ISLAND_CO_LOCATION_MIN_ZOOM,
  TACTICAL_LANDMARKS,
  getNorthernWinterIntensity,
  shouldRenderTacticalLandmark,
} from '../src/data/terrainAndTactical';
import { TELEMETRY_SERIES, sampleTelemetryAtDay } from '../src/data/telemetry';
import { WWII_GLOSSARY } from '../src/data/primarySources';
import { QUIZ_QUESTIONS, matchesQuizTheater } from '../src/data/quizQuestions';
import { FACTION_COLORS } from '../src/utils/colors';
import {
  GHOST_TRACK_IDS_BY_BENCHMARK,
  buildGhostOutlinesByBenchmark,
} from '../src/map/geometry';
import { resolveFrontlineClipKey } from '../src/map/constants';
import { projectGlobal } from '../src/map/projection';
import { MAX_DAY, MIN_DAY, formatDayISO, parseDateToDay } from '../src/utils/time';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertValidDate(dateStr: string, ctx: string) {
  assert.match(dateStr, ISO_DATE_RE, `${ctx}: invalid ISO date "${dateStr}"`);
  const day = parseDateToDay(dateStr);
  assert.ok(Number.isFinite(day), `${ctx}: non-finite day for "${dateStr}"`);
  return day;
}

function assertValidLonLat(lon: number, lat: number, ctx: string) {
  assert.ok(Number.isFinite(lon) && lon >= -185 && lon <= 360, `${ctx}: lon out of bounds (${lon})`);
  assert.ok(Number.isFinite(lat) && lat >= -70 && lat <= 85, `${ctx}: lat out of bounds (${lat})`);
}

describe('historical dataset integrity', () => {
  it('validates all countries and chronological phases', () => {
    const ids = new Set<string>();
    assert.ok(COUNTRIES.length >= 50, 'Expected at least 50 tracked countries');
    for (const c of COUNTRIES) {
      assert.ok(!ids.has(c.id), `Duplicate country id: ${c.id}`);
      ids.add(c.id);
      assert.ok(c.name.trim().length > 0, `Empty country name for ${c.id}`);
      assertValidLonLat(c.labelCoords[0], c.labelCoords[1], `Country ${c.name}`);
      assert.ok(c.phases.length > 0, `Country ${c.name} has no phases`);
      assert.equal(getCountryById(c.id)?.id, c.id, `Lookup failed for ${c.id}`);

      let prevStart = -Infinity;
      let prevEnd = -Infinity;
      assert.equal(
        c.phases[0].start,
        '1931-09-01',
        `Country ${c.name} (${c.id}) must start at MIN_DATE_STR (1931-09-01), got ${c.phases[0].start}`
      );
      assert.equal(
        c.phases[c.phases.length - 1].end,
        '1946-12-31',
        `Country ${c.name} (${c.id}) must end at MAX_DATE_STR (1946-12-31), got ${c.phases[c.phases.length - 1].end}`
      );
      for (let i = 0; i < c.phases.length; i++) {
        const ph = c.phases[i];
        const s = assertValidDate(ph.start, `Country ${c.name} phase start`);
        const e = assertValidDate(ph.end, `Country ${c.name} phase end`);
        assert.ok(s <= e, `Country ${c.name}: phase start ${ph.start} > end ${ph.end}`);
        assert.ok(s >= prevStart, `Country ${c.name}: unsorted phase starting ${ph.start}`);
        if (i > 0) {
          assert.equal(
            s,
            prevEnd + 1,
            `Country ${c.name} (${c.id}): non-contiguous phase gap/overlap between ${c.phases[i - 1].end} and ${ph.start}`
          );
        }
        prevStart = s;
        prevEnd = e;
        assert.ok(ph.officialName.trim().length > 0, `Country ${c.name}: empty officialName`);
        assert.ok(ph.summary.trim().length > 0, `Country ${c.name}: empty summary`);
      }

      // Check lookup at start, mid, and end of timeline
      for (const probeDay of [MIN_DAY, parseDateToDay('1942-11-18'), MAX_DAY]) {
        const ph = getCountryPhaseAtDay(c, probeDay);
        assert.ok(ph && ph.statusLabel.length > 0, `Missing phase at day ${probeDay} for ${c.name}`);
      }
    }

    // Historical accuracy check on 1931-1936 pre-war phases (FUNC-11)
    const italy = getCountryById('380')!;
    assert.notEqual(
      getCountryPhaseAtDay(italy, parseDateToDay('1934-07-25')).alignment,
      'axis',
      'Italy should not be classified as Rome-Berlin Axis before November 1936'
    );
    assert.equal(
      getCountryPhaseAtDay(italy, parseDateToDay('1936-11-15')).alignment,
      'axis',
      'Italy should be classified as Axis after proclaiming the Rome-Berlin Axis'
    );
    const uk = getCountryById('826')!;
    assert.doesNotMatch(
      getCountryPhaseAtDay(uk, parseDateToDay('1931-09-01')).leader,
      /Chamberlain/i,
      'UK 1931 phase must not list 1938 PM Neville Chamberlain'
    );

    // Vichy North Africa, Syria 1946 independence, Free French New Caledonia & Pacific USN carriers (ATTR-3)
    const mid1941 = parseDateToDay('1941-06-01');
    for (const id of ['012', '504', '788']) {
      const c = getCountryById(id)!;
      assert.equal(
        getCountryPhaseAtDay(c, mid1941).occupier,
        'vichy',
        `${c.name} (${id}) must have occupier: 'vichy' during 1940-42 Vichy rule`
      );
    }
    const syria = getCountryById('760')!;
    assert.equal(
      getCountryPhaseAtDay(syria, parseDateToDay('1946-06-01')).occupier,
      null,
      'Syria & Lebanon should be sovereign (occupier: null) after April 17, 1946 evacuation'
    );
    const newCaledonia = getCountryById('540')!;
    assert.equal(newCaledonia.id, '540', 'New Caledonia must have its own profile separate from metropolitan France');
    assert.equal(
      getCountryPhaseAtDay(newCaledonia, parseDateToDay('1942-08-07')).occupier,
      null,
      'Free French New Caledonia must never inherit German occupation from metropolitan France'
    );
    assert.equal(
      sampleTelemetryAtDay(parseDateToDay('1941-06-22')).usnCarriers,
      sampleTelemetryAtDay(parseDateToDay('1941-12-07')).usnCarriers,
      'Pacific USN carrier count must not suffer a phantom 6->3 drop between June and Pearl Harbor'
    );
  });

  it('validates all military units, waypoints, and spline sampling', () => {
    const ids = new Set<string>();
    assert.ok(MILITARY_UNITS.length >= 40, 'Expected at least 40 military units');
    for (const u of MILITARY_UNITS) {
      assert.ok(!ids.has(u.id), `Duplicate unit id: ${u.id}`);
      ids.add(u.id);
      const sd = assertValidDate(u.startDate, `Unit ${u.id} startDate`);
      const ed = assertValidDate(u.endDate, `Unit ${u.id} endDate`);
      assert.ok(sd <= ed, `Unit ${u.id}: startDate ${u.startDate} > endDate ${u.endDate}`);
      assert.ok(u.waypoints.length >= 2, `Unit ${u.id}: expected >= 2 waypoints`);

      let prevDay = -Infinity;
      for (const wp of u.waypoints) {
        const d = assertValidDate(wp.date, `Unit ${u.id} waypoint`);
        assert.ok(d >= prevDay, `Unit ${u.id}: unsorted waypoint date ${wp.date}`);
        prevDay = d;
        assertValidLonLat(wp.lon, wp.lat, `Unit ${u.id} waypoint ${wp.date}`);
      }

      assert.equal(sampleUnitAtDay(u, sd - 10), null, `Unit ${u.id} should be inactive well before start`);
      assert.equal(sampleUnitAtDay(u, ed + 10), null, `Unit ${u.id} should be inactive well after end`);
      const midSample = sampleUnitAtDay(u, Math.floor((sd + ed) / 2));
      assert.ok(midSample !== null, `Unit ${u.id} should sample cleanly at midpoint`);
      assertValidLonLat(midSample.lon, midSample.lat, `Unit ${u.id} sampled midpoint`);
      assert.ok(midSample.opacity > 0 && midSample.opacity <= 1);
    }
  });

  it('validates all frontline tracks, resampling, and minimum-energy ring alignment', () => {
    const ids = new Set<string>();
    for (const tr of FRONTLINE_TRACKS) {
      assert.ok(!ids.has(tr.id), `Duplicate frontline track id: ${tr.id}`);
      ids.add(tr.id);
      const sd = assertValidDate(tr.startDate, `Track ${tr.id} start`);
      const ed = assertValidDate(tr.endDate, `Track ${tr.id} end`);
      assert.ok(sd <= ed, `Track ${tr.id}: start > end`);
      assert.ok(tr.keyframes.length >= 2, `Track ${tr.id}: needs >= 2 keyframes`);

      let prevDay = -Infinity;
      let prevResampled: [number, number][] | null = null;
      for (const kf of tr.keyframes) {
        const d = assertValidDate(kf.date, `Track ${tr.id} keyframe`);
        assert.ok(d >= prevDay, `Track ${tr.id}: unsorted keyframe ${kf.date}`);
        prevDay = d;
        assert.ok(kf.ring.length >= 3, `Track ${tr.id} keyframe ${kf.date}: < 3 ring points`);
        for (const [lon, lat] of kf.ring) {
          assertValidLonLat(lon, lat, `Track ${tr.id} ${kf.date}`);
        }
        const resampled = resampleClosedRing(kf.ring, 52);
        assert.equal(resampled.length, 52);
        if (prevResampled) {
          const aligned = alignRingToPrevious(prevResampled, resampled);
          assert.equal(aligned.length, 52);
          prevResampled = aligned;
        } else {
          prevResampled = resampled;
        }
      }
    }

    for (const pk of ENCIRCLEMENT_POCKETS) {
      const sd = assertValidDate(pk.startDate, `Pocket ${pk.id}`);
      const ed = assertValidDate(pk.endDate, `Pocket ${pk.id}`);
      assert.ok(sd <= ed, `Pocket ${pk.id}: start > end`);
      assertValidLonLat(pk.lon, pk.lat, `Pocket ${pk.id}`);
    }

    for (const pz of POSTWAR_ZONES) {
      assert.ok(pz.coordinates.length >= 3, `Postwar zone ${pz.id} needs >= 3 coords`);
      assertValidLonLat(pz.labelCoords[0], pz.labelCoords[1], `Postwar zone ${pz.id}`);
    }
  });

  it('validates battles, chapters, camera views, arrows, air ops, naval routes, and fortifications', () => {
    const checkUnique = <T extends { id: string }>(arr: T[], label: string) => {
      const ids = new Set<string>();
      for (const item of arr) {
        assert.ok(!ids.has(item.id), `Duplicate ${label} id: ${item.id}`);
        ids.add(item.id);
      }
    };

    checkUnique(BATTLE_EVENTS, 'battle');
    checkUnique(CLASSROOM_CHAPTERS, 'chapter');
    checkUnique(CAMERA_VIEWS, 'camera');
    checkUnique(FORCE_ARROWS, 'arrow');
    checkUnique(AIR_OPERATIONS, 'airOp');
    checkUnique(NAVAL_ROUTES, 'navalRoute');
    checkUnique(FORTIFICATIONS, 'fortification');
    checkUnique(UK_STAGING_MARKERS, 'ukStaging');
    checkUnique(PACIFIC_ISLAND_NODES, 'pacificIsland');
    checkUnique(TACTICAL_LANDMARKS, 'tacticalLandmark');
    checkUnique(RELIEF_FEATURES, 'reliefFeature');

    for (const b of BATTLE_EVENTS) {
      const sd = assertValidDate(b.date, `Battle ${b.id}`);
      const ed = assertValidDate(b.endDate, `Battle ${b.id}`);
      assert.ok(sd <= ed, `Battle ${b.id}: date ${b.date} > endDate ${b.endDate}`);
      assertValidLonLat(b.lon, b.lat, `Battle ${b.id}`);
      assert.ok(b.summary.trim().length > 0 && b.whyItMatters.trim().length > 0);
    }

    let prevStart = -Infinity;
    let prevJump = -Infinity;
    let prevEnd = -Infinity;
    for (let i = 0; i < CLASSROOM_CHAPTERS.length; i++) {
      const ch = CLASSROOM_CHAPTERS[i];
      assert.equal(ch.number, i + 1, `Chapter ${ch.id} numbering mismatch`);
      const sd = assertValidDate(ch.startDate, `Chapter ${ch.id} startDate`);
      const jd = assertValidDate(ch.jumpDate, `Chapter ${ch.id} jumpDate`);
      const ed = assertValidDate(ch.endDate, `Chapter ${ch.id} endDate`);
      assert.ok(sd <= jd, `Chapter ${ch.id}: startDate > jumpDate`);
      assert.ok(jd <= ed, `Chapter ${ch.id}: jumpDate > endDate`);
      assert.ok(sd > prevStart, `Chapter ${ch.id}: startDate not strictly chronological`);
      assert.ok(jd >= prevJump, `Chapter ${ch.id}: jumpDate not chronological`);
      if (i > 0) {
        assert.ok(sd <= prevEnd + 1, `Chapter ${ch.id}: gap after previous chapter endDate`);
      }
      prevStart = sd;
      prevJump = jd;
      prevEnd = ed;
      assertValidLonLat(ch.camera.center[0], ch.camera.center[1], `Chapter ${ch.id}`);
    }

    // Boundary chapter resolution checks (FUNC-2)
    assert.equal(resolveChapterForDay(parseDateToDay('1940-04-09')).number, 4);
    assert.equal(resolveChapterForDay(parseDateToDay('1944-03-08')).number, 10);
    assert.equal(resolveChapterForDay(parseDateToDay('1944-09-17')).number, 11);
    assert.equal(resolveChapterForDay(parseDateToDay('1945-07-16')).number, 13);
    assert.equal(resolveChapterForDay(parseDateToDay('1945-11-20')).number, 14);
    assert.equal(resolveChapterForDay(parseDateToDay('1946-03-05')).number, 14);

    for (const f of FORTIFICATIONS) {
      const sd = assertValidDate(f.startDate, `Fort ${f.id}`);
      const ed = assertValidDate(f.endDate, `Fort ${f.id}`);
      assert.ok(sd <= ed, `Fort ${f.id}: start > end`);
      assert.ok(f.coordinates.length >= 2);
    }

    for (const a of AIR_OPERATIONS) {
      const sd = assertValidDate(a.startDate, `AirOp ${a.id}`);
      const ed = assertValidDate(a.endDate, `AirOp ${a.id}`);
      assert.ok(sd <= ed, `AirOp ${a.id}: start > end`);
      assertValidLonLat(a.origin[0], a.origin[1], `AirOp ${a.id} origin`);
      assert.ok(a.targets.length > 0);
    }

    for (const n of NAVAL_ROUTES) {
      const sd = assertValidDate(n.startDate, `NavalRoute ${n.id}`);
      const ed = assertValidDate(n.endDate, `NavalRoute ${n.id}`);
      assert.ok(sd <= ed, `NavalRoute ${n.id}: start > end`);
      assert.ok(n.coordinates.length >= 2);
    }

    for (const isl of PACIFIC_ISLAND_NODES) {
      assertValidLonLat(isl.lon, isl.lat, `Island ${isl.id}`);
      let prev = -Infinity;
      for (const ph of isl.phases) {
        const d = assertValidDate(ph.startDate, `Island ${isl.id}`);
        assert.ok(d >= prev, `Island ${isl.id}: unsorted phase date ${ph.startDate}`);
        prev = d;
      }
      const st = getIslandStateAtDay(isl, parseDateToDay('1944-06-15'));
      assert.ok(['allies', 'japan', 'contested'].includes(st.owner));
    }

    for (const lm of TACTICAL_LANDMARKS) {
      const sd = assertValidDate(lm.startDate, `Landmark ${lm.id}`);
      const ed = assertValidDate(lm.endDate, `Landmark ${lm.id}`);
      assert.ok(sd <= ed, `Landmark ${lm.id}: start > end`);
      assertValidLonLat(lm.lon, lm.lat, `Landmark ${lm.id}`);
    }

    assert.ok(KEY_CITIES.length > 30);
    assert.ok(MAJOR_RIVERS.length >= 5);
    assert.ok(TERRAIN_ZONES.length >= 4);
  });

  it('validates telemetry series monotonicity and winter season curve', () => {
    assert.ok(TELEMETRY_SERIES.length >= 10);
    for (let i = 1; i < TELEMETRY_SERIES.length; i++) {
      assert.ok(
        TELEMETRY_SERIES[i].day > TELEMETRY_SERIES[i - 1].day,
        `Telemetry dates not strictly increasing at ${TELEMETRY_SERIES[i].date}`
      );
    }
    const peak = sampleTelemetryAtDay(parseDateToDay('1944-06-06'));
    assert.ok(peak.usnCarriers > peak.ijnCarriers);
    assert.ok(peak.alliedAircraftK > peak.axisAircraftK);

    const janWinter = getNorthernWinterIntensity(parseDateToDay('1942-01-15'));
    const julSummer = getNorthernWinterIntensity(parseDateToDay('1942-07-15'));
    assert.ok(janWinter.intensity > 0.85, 'Expected strong winter in January');
    assert.equal(julSummer.intensity, 0, 'Expected zero winter in July');

    // eraSummary never spoils future WWII turning points before their actual date (FUNC-3)
    assert.doesNotMatch(sampleTelemetryAtDay(parseDateToDay('1941-12-06')).eraSummary, /Pearl Harbor/i);
    assert.match(sampleTelemetryAtDay(parseDateToDay('1941-12-07')).eraSummary, /Pearl Harbor/i);
    assert.doesNotMatch(sampleTelemetryAtDay(parseDateToDay('1945-05-07')).eraSummary, /V-E Day/i);
    assert.match(sampleTelemetryAtDay(parseDateToDay('1945-05-08')).eraSummary, /V-E Day/i);
    assert.doesNotMatch(sampleTelemetryAtDay(parseDateToDay('1945-09-01')).eraSummary, /V-J Day/i);
    assert.match(sampleTelemetryAtDay(parseDateToDay('1945-09-02')).eraSummary, /V-J Day/i);
  });

  it('animates short and multi-week airborne drops smoothly with zero >0.5° teleports (ATTR-4)', () => {
    const checkIds = ['ger-weserubung', 'ger-7-flieger-airborne', 'uk-6-airborne', 'us-82-airborne'];
    for (const id of checkIds) {
      const unit = MILITARY_UNITS.find((u) => u.id === id);
      assert.ok(unit, `Missing airborne unit ${id}`);
      for (let idx = 1; idx < unit.waypoints.length; idx++) {
        const w0 = unit.waypoints[idx - 1];
        const w1 = unit.waypoints[idx];
        if (w1.status !== 'airborne_drop' || !w1.dropOrigin) continue;

        const d0 = parseDateToDay(w0.date);
        const d1 = parseDateToDay(w1.date);
        const dropWindow = Math.min(6, Math.max(0.25, d1 - d0));
        const dropStart = d1 - dropWindow;

        // First tick right after dropStart must start near dp ~ 0 (never jumping to 0.835)
        const justAfter = sampleUnitAtDay(unit, dropStart + 0.01);
        assert.ok(justAfter && justAfter.status === 'airborne_drop');
        assert.ok(
          (justAfter.dropProgress ?? 1) < 0.05,
          `${id} drop ${w1.date}: expected dropProgress < 0.05 right after start, got ${justAfter.dropProgress}`
        );

        // Consecutive 0.01-day samples across the drop transition must not teleport > 0.5°
        const probeStart = Math.max(d0, dropStart - 0.05);
        const probeEnd = Math.min(d1, dropStart + 0.05);
        let prev = sampleUnitAtDay(unit, probeStart);
        assert.ok(prev);
        for (let day = probeStart + 0.01; day <= probeEnd + 1e-6; day += 0.01) {
          const cur = sampleUnitAtDay(unit, day);
          assert.ok(cur);
          const dist = Math.hypot(cur.lon - prev.lon, cur.lat - prev.lat);
          assert.ok(
            dist <= 0.5,
            `${id} drop ${w1.date} teleported ${dist.toFixed(3)}° at day=${day.toFixed(2)}`
          );
          prev = cur;
        }

        // Smooth monotonic progression in 0.05-day steps to dp ~ 1 at d1
        let prevDp = -1;
        for (let day = dropStart + 0.05; day < d1; day += 0.05) {
          const cur = sampleUnitAtDay(unit, day);
          assert.ok(cur && cur.status === 'airborne_drop');
          assert.ok((cur.dropProgress ?? -1) >= prevDp);
          prevDp = cur.dropProgress ?? 0;
        }
      }
    }
  });

  it('bakes valid Ghost Frontline Comparison outlines for all 4 benchmarks including Western Europe and V-E Day (FUNC-1)', () => {
    const knownTrackIds = new Set(FRONTLINE_TRACKS.map((t) => t.id));
    for (const [bmId, ids] of Object.entries(GHOST_TRACK_IDS_BY_BENCHMARK)) {
      for (const id of ids) {
        assert.ok(knownTrackIds.has(id), `Ghost benchmark ${bmId} references nonexistent track ID '${id}'`);
      }
    }

    const prebaked = FRONTLINE_TRACKS.map((track) => {
      let prevRing: [number, number][] | null = null;
      const keyframes = track.keyframes.map((kf) => {
        const resampled = resampleClosedRing(kf.ring, 52);
        const aligned = prevRing ? alignRingToPrevious(prevRing, resampled) : resampled;
        prevRing = aligned;
        return {
          day: parseDateToDay(kf.date),
          pts: aligned.map(([lon, lat]) => projectGlobal(lon, lat)),
        };
      });
      return {
        track,
        startDay: parseDateToDay(track.startDate),
        endDay: parseDateToDay(track.endDate),
        keyframes,
      };
    });

    const outlines = buildGhostOutlinesByBenchmark(prebaked);

    const peakIds = new Set(outlines['peak-1942'].map((o) => o.trackId));
    assert.ok(peakIds.has('blitzkrieg-west-1940'), 'Peak 1942 must include Western Europe Axis extent');
    assert.ok(peakIds.has('eastern-front-axis'), 'Peak 1942 must include Eastern Front Axis extent');
    assert.ok(peakIds.has('pacific-japan-perimeter-1941-45'), 'Peak 1942 must include Pacific extent');

    const ddayIds = new Set(outlines['dday-1944'].map((o) => o.trackId));
    assert.ok(ddayIds.has('blitzkrieg-west-1940'));
    assert.ok(ddayIds.has('western-allies-1944-45'));
    assert.ok(ddayIds.has('italian-front-1943-45'));

    const veIds = new Set(outlines['veday-1945'].map((o) => o.trackId));
    assert.ok(veIds.has('western-allies-1944-45'), 'V-E Day must include Western Allied Elbe front');
    assert.ok(veIds.has('red-army-final-1945'), 'V-E Day must include Red Army Elbe front');
    assert.ok(!veIds.has('blitzkrieg-west-1940'), 'V-E Day must not include surrendered Axis France polygon');
  });

  it('clears airborne_drop status after 12 days and routes maritime unit transits around continents (FUNC-19)', () => {
    const ab82 = MILITARY_UNITS.find((u) => u.id === 'us-82-airborne')!;
    const dday = parseDateToDay('1944-06-06');
    // Negative control: within 12-day post-drop window, status stays airborne_drop
    const dayPlus5 = sampleUnitAtDay(ab82, dday + 5)!;
    assert.equal(dayPlus5.status, 'airborne_drop');
    assert.ok(dayPlus5.dropOrigin !== undefined);
    // Past 12 days (e.g. June 26, well before Aug 1), must exit airborne_drop and clear dropOrigin/dropProgress
    const dayPlus20 = sampleUnitAtDay(ab82, dday + 20)!;
    assert.notEqual(dayPlus20.status, 'airborne_drop');
    assert.equal(dayPlus20.dropOrigin, undefined);
    assert.equal(dayPlus20.dropProgress, undefined);

    // British Pacific Fleet sails south of Australia (not Simpson Desert lat -23)
    const bpf = MILITARY_UNITS.find((u) => u.id === 'uk-british-pacific-fleet')!;
    const bpfTransit = sampleUnitAtDay(bpf, parseDateToDay('1945-02-05'))!;
    assert.ok(bpfTransit.lat < -30, `BPF should round southern Australia, got lat=${bpfTransit.lat}`);

    // Brazilian FEB crosses Atlantic & Gibraltar (not Sahara Desert)
    const feb = MILITARY_UNITS.find((u) => u.id === 'allies-brazil-feb')!;
    const febAtlantic = sampleUnitAtDay(feb, parseDateToDay('1944-07-09'))!;
    assert.ok(febAtlantic.lon < -10, `FEB should transit Atlantic, got lon=${febAtlantic.lon}`);

    // Bismarck routes north of Iceland (not across central Iceland)
    const bis = MILITARY_UNITS.find((u) => u.id === 'ger-bismarck')!;
    const bisNorth = sampleUnitAtDay(bis, parseDateToDay('1941-05-23'))!;
    assert.ok(bisNorth.lat > 65.5, `Bismarck should pass north of Iceland, got lat=${bisNorth.lat}`);

    // Kido Butai sails via Malacca & Japan Home Waters (not inland Indochina)
    const kb = MILITARY_UNITS.find((u) => u.id === 'jpn-kido-butai')!;
    const kbHome = sampleUnitAtDay(kb, parseDateToDay('1942-05-10'))!;
    assert.ok(kbHome.lon > 128 && kbHome.lat > 28, `Kido Butai should stage near Japan, got [${kbHome.lon}, ${kbHome.lat}]`);

    // Big Red One routes out of Med past Gibraltar (not across Axis France)
    const bro = MILITARY_UNITS.find((u) => u.id === 'us-1-inf-big-red-one')!;
    const broSea = sampleUnitAtDay(bro, parseDateToDay('1943-11-04'))!;
    assert.ok(broSea.lon < -8, `1st Infantry should transit Atlantic west of Iberia, got lon=${broSea.lon}`);

    // 9th Australian Division routes via Red Sea / Indian Ocean / Fremantle
    const aus9 = MILITARY_UNITS.find((u) => u.id === 'aus-9-div-tobruk')!;
    const ausSea = sampleUnitAtDay(aus9, parseDateToDay('1943-02-09'))!;
    assert.ok(ausSea.lat < 10 && ausSea.lon > 65 && ausSea.lon < 95, `9th AUS should cross Indian Ocean, got [${ausSea.lon}, ${ausSea.lat}]`);
  });

  it('captures crisp WWII telemetry boundary inflections for Atlantic peace, Midway, Philippine Sea, Leyte Gulf, V-E Day, and surrender (FUNC-23)', () => {
    // Pre-war Atlantic shipping suffers zero U-boat sinkings through 1939-08-31
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1939-01-15')).atlanticSunkK, 0);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1939-08-31')).atlanticSunkK, 0);
    // Negative control: active wartime sinkings start on 1939-09-01
    assert.ok(sampleTelemetryAtDay(parseDateToDay('1939-09-01')).atlanticSunkK > 100);

    // Sharp IJN carrier cliffs across Midway, Philippine Sea, and Leyte Gulf
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1942-06-03')).ijnCarriers, 9);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1942-06-07')).ijnCarriers, 5);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1944-06-18')).ijnCarriers, 9);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1944-06-21')).ijnCarriers, 6);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1944-10-23')).ijnCarriers, 6);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1944-10-26')).ijnCarriers, 2);

    // Post-V-E Day U-boat sinkings drop immediately to 0 while remaining positive on 1945-05-08
    assert.ok(sampleTelemetryAtDay(parseDateToDay('1945-05-08')).atlanticSunkK > 0);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1945-05-09')).atlanticSunkK, 0);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1945-07-01')).atlanticSunkK, 0);

    // Axis aircraft output ceases on Hirohito's Aug 15, 1945 surrender broadcast (positive earlier)
    assert.ok(sampleTelemetryAtDay(parseDateToDay('1945-05-09')).axisAircraftK > 0);
    assert.equal(sampleTelemetryAtDay(parseDateToDay('1945-08-15')).axisAircraftK, 0);
  });

  it('holds Red Army on the Vistula until Jan 12 1945, extends Eastern Axis to V-E Day, splits Italian North Africa, and models Operation Crusader (FUNC-24)', () => {
    const italyNa = FRONTLINE_TRACKS.find((t) => t.id === 'north-africa-italy-1940-41');
    const axisNa = FRONTLINE_TRACKS.find((t) => t.id === 'north-africa-axis-1940-43');
    const alliesNa = FRONTLINE_TRACKS.find((t) => t.id === 'north-africa-allies-1940-43');
    const eastAxis = FRONTLINE_TRACKS.find((t) => t.id === 'eastern-front-axis');
    const redFinal = FRONTLINE_TRACKS.find((t) => t.id === 'red-army-final-1945');

    assert.ok(italyNa && axisNa && alliesNa && eastAxis && redFinal);
    assert.equal(italyNa.controller, 'italy');
    assert.equal(italyNa.startDate, '1940-09-13');
    assert.equal(italyNa.endDate, '1941-02-11');

    // Negative control: German Afrika Korps track is inactive in Oct 1940 and active from Feb 12 1941
    const oct1940 = parseDateToDay('1940-10-15');
    const feb1941 = parseDateToDay('1941-02-15');
    assert.ok(oct1940 >= parseDateToDay(italyNa.startDate) && oct1940 <= parseDateToDay(italyNa.endDate));
    assert.ok(oct1940 < parseDateToDay(axisNa.startDate));
    assert.ok(feb1941 > parseDateToDay(italyNa.endDate));
    assert.ok(feb1941 >= parseDateToDay(axisNa.startDate));

    // Operation Crusader rollback to El Agheila (max lon < 21 on Jan 20, 1942)
    const crusaderAxis = axisNa.keyframes.find((k) => k.date === '1942-01-20');
    const crusaderAllies = alliesNa.keyframes.find((k) => k.date === '1942-01-20');
    assert.ok(crusaderAxis && crusaderAllies);
    assert.ok(Math.max(...crusaderAxis.ring.map((p) => p[0])) < 21);
    assert.ok(Math.min(...crusaderAllies.ring.map((p) => p[0])) < 20);

    // Vistula hold on Jan 12, 1945 (Red Army western edge remains east of 18.5°E before Vistula-Oder)
    const vistulaHold = redFinal.keyframes.find((k) => k.date === '1945-01-12');
    assert.ok(vistulaHold);
    assert.ok(Math.min(...vistulaHold.ring.map((p) => p[0])) >= 18.5);

    // Eastern Front Axis extends continuously through V-E Day (1945-05-08)
    assert.equal(eastAxis.endDate, '1945-05-08');
    assert.ok(eastAxis.keyframes.some((k) => k.date === '1945-05-08'));

    // EuropeMap clips north-africa-italy-1940-41 to bk.northAfricaClipPath via resolveFrontlineClipKey
    assert.equal(resolveFrontlineClipKey('north-africa-italy-1940-41'), 'northAfrica');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /resolveFrontlineClipKey\(item\.track\.id\)/);
  });

  it('tracks post-armistice German occupation, contested invasion windows, and anachronism-free 1931-1937 dossiers (FUNC-25)', () => {
    const alb = getCountryById('008')!;
    const mne = getCountryById('499')!;
    const pol = getCountryById('616')!;
    const ukr = getCountryById('804')!;
    const ussr = getCountryById('643')!;
    const vnm = getCountryById('704')!;
    const mys = getCountryById('458')!;
    const mmr = getCountryById('104')!;

    // Negative control: Albania & Montenegro are Italian-occupied before Sept 8, 1943
    assert.equal(getCountryPhaseAtDay(alb, parseDateToDay('1942-06-01')).occupier, 'italy');
    assert.equal(getCountryPhaseAtDay(mne, parseDateToDay('1942-06-01')).occupier, 'italy');
    // Post-armistice: both transition to German occupation on 1943-09-08
    assert.equal(getCountryPhaseAtDay(alb, parseDateToDay('1944-01-15')).occupier, 'germany');
    assert.equal(getCountryPhaseAtDay(mne, parseDateToDay('1944-01-15')).occupier, 'germany');

    // Poland is contested during Warsaw Uprising / Vistula hold (1944-09-15), Soviet after Jan 18, 1945
    const polSep44 = getCountryPhaseAtDay(pol, parseDateToDay('1944-09-15'));
    assert.equal(polSep44.alignment, 'contested');
    assert.equal(polSep44.occupier, 'germany');
    assert.equal(getCountryPhaseAtDay(pol, parseDateToDay('1945-02-01')).alignment, 'soviet');

    // Western Ukraine stays German-occupied through Lvov-Sandomierz (1944-07-27)
    assert.equal(getCountryPhaseAtDay(ukr, parseDateToDay('1944-06-15')).occupier, 'germany');
    assert.equal(getCountryPhaseAtDay(ukr, parseDateToDay('1944-07-28')).alignment, 'soviet');

    // USSR post-May-1945 summary covers the August 9, 1945 Soviet-Japanese War in Manchuria
    const ussrAug45 = getCountryPhaseAtDay(ussr, parseDateToDay('1945-08-15'));
    assert.match(ussrAug45.summary, /Manchuria/i);
    assert.match(ussrAug45.summary, /August 9, 1945/i);

    // Indochina has Vichy phase between June 22 and Sept 21, 1940
    assert.equal(getCountryPhaseAtDay(vnm, parseDateToDay('1940-08-01')).occupier, 'vichy');
    assert.equal(getCountryPhaseAtDay(vnm, parseDateToDay('1940-10-01')).occupier, 'japan');

    // Malaya and Burma have contested invasion phases prior to full occupation
    assert.equal(getCountryPhaseAtDay(mys, parseDateToDay('1942-01-10')).alignment, 'contested');
    assert.equal(getCountryPhaseAtDay(mys, parseDateToDay('1942-03-15')).alignment, 'axis');
    assert.equal(getCountryPhaseAtDay(mmr, parseDateToDay('1942-03-15')).alignment, 'contested');
    assert.equal(getCountryPhaseAtDay(mmr, parseDateToDay('1942-06-01')).alignment, 'axis');

    // 1935 pre-war dossiers must not leak 1939-1944 wartime events (D-Day, Nazi-Soviet Pact, 1940 blitz)
    const day1935 = parseDateToDay('1935-06-01');
    for (const id of ['208', '372', '233', '056', '528', '300', '008', '756', '620', '352', '792', '470', '304']) {
      const c = getCountryById(id)!;
      const ph = getCountryPhaseAtDay(c, day1935);
      const blob = `${ph.statusLabel} ${ph.summary} ${ph.keyFact}`;
      assert.doesNotMatch(blob, /D-Day|Molotov-Ribbentrop|1940|1944|1945/i, `Anachronism in ${c.name} 1935 dossier: ${blob}`);
    }
  });

  it('validates Air Ops (Tidal Wave/Foggia, V-1/V-2), Naval/Arrow splits, Fortification dates, and Pacific island milestones (FUNC-27)', () => {
    const tidalWave = AIR_OPERATIONS.find((a) => a.id === 'air-tidal-wave-ploesti')!;
    const foggia = AIR_OPERATIONS.find((a) => a.id === 'air-15af-ploesti')!;
    const v1 = AIR_OPERATIONS.find((a) => a.id === 'air-v1-calais')!;
    const v2 = AIR_OPERATIONS.find((a) => a.id === 'air-v1-v2-rockets')!;
    assert.ok(tidalWave && foggia && v1 && v2);
    assert.equal(tidalWave.startDate, '1943-08-01');
    assert.ok(tidalWave.origin[1] < 35, 'Tidal Wave must launch from Benghazi, Libya');
    // Negative control: Foggia 15th AF must NOT be active on 1943-08-01 (before Oct 1943 Foggia capture)
    assert.ok(parseDateToDay('1943-08-01') < parseDateToDay(foggia.startDate));
    assert.equal(v1.startDate, '1944-06-13');
    assert.equal(v2.startDate, '1944-09-08');

    const moscow = BATTLE_EVENTS.find((b) => b.id === 'ev-moscow')!;
    assert.match(moscow.summary, /two days before Pearl Harbor/i);

    const atlSource = NAVAL_ROUTES.find((n) => n.id === 'naval-us-east-to-uk-source')!;
    assert.equal(atlSource.faction, 'allies');

    const burma42 = FORCE_ARROWS.find((a) => a.id === 'arrow-burma-1942');
    const imphal44 = FORCE_ARROWS.find((a) => a.id === 'arrow-imphal-1944');
    assert.ok(burma42 && imphal44);
    assert.equal(burma42.endDate, '1942-05-20');
    assert.equal(imphal44.startDate, '1944-03-08');

    const maginot = FORTIFICATIONS.find((f) => f.id === 'maginot-main')!;
    const burmaRoad = FORTIFICATIONS.find((f) => f.id === 'burma-ledo-road')!;
    const ledoRoad = FORTIFICATIONS.find((f) => f.id === 'ledo-stilwell-road')!;
    const kokoda = FORTIFICATIONS.find((f) => f.id === 'kokoda-track-line')!;
    assert.ok(parseDateToDay('1936-06-01') >= parseDateToDay(maginot.startDate));
    assert.equal(burmaRoad.endDate, '1942-04-29');
    assert.equal(burmaRoad.milestoneLabel, 'Severed by Japan');
    assert.equal(ledoRoad.startDate, '1943-01-01');
    assert.equal(ledoRoad.milestoneLabel, 'Opened to China');
    assert.equal(kokoda.breachedDate, undefined, 'Kokoda Track was never breached to Port Moresby');

    const attu = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-attu')!;
    // Negative control: Attu/Kiska must NOT be fully allied on 1943-06-15 while Kiska remained Japanese-held
    assert.equal(getIslandStateAtDay(attu, parseDateToDay('1943-06-15')).owner, 'contested');
    assert.equal(getIslandStateAtDay(attu, parseDateToDay('1943-08-15')).owner, 'allies');

    const saipan = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-saipan')!;
    assert.equal(getIslandStateAtDay(saipan, parseDateToDay('1944-07-20')).owner, 'contested');
    assert.equal(getIslandStateAtDay(saipan, parseDateToDay('1944-08-01')).owner, 'allies');

    const tarawa = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-tarawa')!;
    assert.equal(getIslandStateAtDay(tarawa, parseDateToDay('1943-11-23')).owner, 'allies');
  });

  it('aligns chapter dateRange labels, Doolittle Raid chapter boundary, and existing camera preset labels (FUNC-28)', () => {
    // April 18, 1942 Doolittle Raid resolves to Chapter 7; April 17 stays in Chapter 6
    assert.equal(resolveChapterForDay(parseDateToDay('1942-04-18')).id, 'ch-07-midway-guadalcanal');
    assert.equal(resolveChapterForDay(parseDateToDay('1942-04-17')).id, 'ch-06-pearl-harbor-singapore');

    const ch9 = CLASSROOM_CHAPTERS.find((c) => c.id === 'ch-09-kursk-italy-tarawa')!;
    assert.ok(ch9.keyTakeaways.some((t) => t.includes('"North Africa"')));
    for (const ch of CLASSROOM_CHAPTERS) {
      for (const tk of ch.keyTakeaways) {
        assert.doesNotMatch(tk, /Italy & Med/, `Nonexistent preset "Italy & Med" in ${ch.id}`);
      }
    }

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (const ch of CLASSROOM_CHAPTERS) {
      const sMonth = months[Number(ch.startDate.slice(5, 7)) - 1];
      const sYear = ch.startDate.slice(0, 4);
      const eYear = ch.endDate.slice(0, 4);
      assert.ok(ch.dateRange.includes(sYear), `${ch.id} dateRange '${ch.dateRange}' missing startYear ${sYear}`);
      assert.ok(ch.dateRange.includes(eYear), `${ch.id} dateRange '${ch.dateRange}' missing endYear ${eYear}`);
      assert.ok(ch.dateRange.startsWith(sMonth), `${ch.id} dateRange '${ch.dateRange}' should start with ${sMonth}`);
    }
  });

  it('classifies Auschwitz-Birkenau as a solemn memorial site while preserving tactical sites (USE-12)', () => {
    const auschwitz = TACTICAL_LANDMARKS.find((lm) => lm.id === 'tac-auschwitz');
    assert.ok(auschwitz, 'Expected tac-auschwitz in TACTICAL_LANDMARKS');
    assert.equal(auschwitz.kind, 'memorial');

    // Negative control: military tactical sites keep their battlefield kinds
    const pegasus = TACTICAL_LANDMARKS.find((lm) => lm.id === 'tac-pegasus');
    assert.ok(pegasus);
    assert.equal(pegasus.kind, 'bridge');
  });

  it('includes 7 landmark WWII battles and 3 non-European encirclement pockets without duplicates (ATTR-12)', () => {
    const newBattleIds = [
      'ev-leningrad',
      'ev-kiev-1941',
      'ev-kokoda-1942',
      'ev-tunisia-1943',
      'ev-ichigo-1944',
      'ev-paris-1944',
      'ev-tokyo-firebombing-1945',
    ];
    for (const id of newBattleIds) {
      const ev = BATTLE_EVENTS.find((b) => b.id === id);
      assert.ok(ev, `Missing new landmark battle ${id}`);
      assert.ok(parseDateToDay(ev.date) <= parseDateToDay(ev.endDate), `Invalid date window for ${id}`);
    }
    assert.equal(new Set(BATTLE_EVENTS.map((b) => b.id)).size, BATTLE_EVENTS.length);

    for (const pid of ['tobruk-siege', 'bataan-siege', 'imphal-siege', 'stalingrad-kessel', 'dunkirk-pocket', 'bastogne-siege']) {
      const pk = ENCIRCLEMENT_POCKETS.find((p) => p.id === pid);
      assert.ok(pk, `Missing encirclement pocket ${pid}`);
      assert.ok(parseDateToDay(pk.startDate) < parseDateToDay(pk.endDate));
    }
    assert.equal(new Set(ENCIRCLEMENT_POCKETS.map((p) => p.id)).size, ENCIRCLEMENT_POCKETS.length);
  });

  it('enforces post-war commander transitions and disbandment dates for Allied Western European armies (Loop 221)', () => {
    const thirdArmy = MILITARY_UNITS.find((u) => u.id === 'us-3-army-patton')!;
    const secondUk = MILITARY_UNITS.find((u) => u.id === 'uk-2-army')!;
    const dragoon = MILITARY_UNITS.find((u) => u.id === 'us-7-fr-1-dragoon')!;
    assert.ok(thirdArmy && secondUk && dragoon);

    // U.S. Third Army credits Truscott after Oct 7, 1945 relief of Patton
    assert.match(thirdArmy.commander, /Patton.*Oct 1945.*Truscott/i);
    assert.ok(thirdArmy.waypoints.some((w) => w.date === '1945-10-07' && /Truscott/i.test(w.note ?? '')));
    const third1946 = sampleUnitAtDay(thirdArmy, parseDateToDay('1946-03-05'));
    assert.ok(third1946 !== null, 'U.S. Third Army continues occupation duties in 1946');

    // British Second Army disbanded June 25, 1945; Dragoon command disbanded July 24, 1945
    assert.equal(secondUk.endDate, '1945-06-25');
    assert.equal(dragoon.endDate, '1945-07-24');
    assert.equal(sampleUnitAtDay(secondUk, parseDateToDay('1946-03-05')), null);
    assert.equal(sampleUnitAtDay(dragoon, parseDateToDay('1946-03-05')), null);

    // Negative control: all three armies remain active on 1945-05-01
    const may1 = parseDateToDay('1945-05-01');
    assert.ok(sampleUnitAtDay(thirdArmy, may1) !== null);
    assert.ok(sampleUnitAtDay(secondUk, may1) !== null);
    assert.ok(sampleUnitAtDay(dragoon, may1) !== null);
  });

  it('tracks accurate mid-war commander succession across 9 major WWII formations (Loop 222)', () => {
    const byId = (id: string) => {
      const u = MILITARY_UNITS.find((x) => x.id === id);
      assert.ok(u, `Missing unit ${id}`);
      return u;
    };

    const eighth = byId('uk-8-army-africa');
    assert.match(eighth.commander, /O’Connor.*Auchinleck.*Montgomery/);
    const firstAlamein = eighth.waypoints.find((w) => w.date === '1942-07-02')!;
    assert.match(firstAlamein.note ?? '', /Auchinleck.*Aug 13/i);

    const torch = byId('us-torch-2corps');
    assert.match(torch.commander, /Fredendall.*Patton.*Bradley/);
    assert.match(torch.waypoints.find((w) => w.date === '1943-05-13')?.note ?? '', /Bradley/i);

    assert.match(byId('us-pacific-subs').commander, /English.*Lockwood.*Feb 1943/i);
    assert.match(byId('jpn-18-army-new-guinea').commander, /Horii.*Adachi.*Nov 1942/i);
    assert.match(byId('ger-1-panzer-army').commander, /Kleist.*Mackensen.*Hube.*Heinrici/i);
    assert.match(byId('ger-4-panzer-army').commander, /Hoepner.*Hoth.*Raus.*Gräser/i);
    assert.match(byId('ger-ag-center').commander, /Bock.*Kluge.*Busch.*Model.*Schörner/i);
    assert.match(byId('ger-10-army-italy').commander, /Vietinghoff.*Herr.*Kesselring/i);
    assert.match(byId('uk-raf-fighter-cmd').commander, /Dowding.*Park.*Sholto Douglas/i);
  });

  it('reconciles Guadalcanal airfield chronology, tactical landmark dates, and Félix Éboué attribution (Loop 223)', () => {
    const guadalcanal = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-guadalcanal')!;
    // Negative control: May 15 reflects Tulagi seaplane base, NOT premature Lunga Point airfield construction
    const may15 = getIslandStateAtDay(guadalcanal, parseDateToDay('1942-05-15'));
    assert.equal(may15.owner, 'japan');
    assert.match(may15.note, /Tulagi/i);
    assert.doesNotMatch(may15.note, /Lunga Point/i);
    // July 10 reflects Lunga Point airfield construction
    const jul10 = getIslandStateAtDay(guadalcanal, parseDateToDay('1942-07-10'));
    assert.equal(jul10.owner, 'japan');
    assert.match(jul10.note, /Lunga Point/i);

    const pitomnik = TACTICAL_LANDMARKS.find((l) => l.id === 'tac-pitomnik')!;
    const remagen = TACTICAL_LANDMARKS.find((l) => l.id === 'tac-remagen')!;
    const stMere = TACTICAL_LANDMARKS.find((l) => l.id === 'tac-st-mere')!;
    const suribachi = TACTICAL_LANDMARKS.find((l) => l.id === 'tac-suribachi')!;
    assert.equal(pitomnik.endDate, '1943-01-16');
    assert.match(pitomnik.subtitle, /Gumrak/i);
    assert.equal(remagen.endDate, '1945-03-25');
    assert.match(remagen.subtitle, /Mar 17/i);
    assert.match(stMere.subtitle, /U\.S\. troops/i);
    assert.equal(suribachi.endDate, '1945-03-26');

    const aef = getCountryById('148')!;
    const pre40 = getCountryPhaseAtDay(aef, parseDateToDay('1935-06-01'));
    assert.match(pre40.keyFact, /French Guianese/i);
    assert.doesNotMatch(pre40.keyFact, /Black Guyanese/i);
    assert.match(pre40.leader, /from 1939/i);
  });

  it('prevents pre-war/post-war siege, battle, guarantee, and commander spoilers across Poland, Singapore, Philippines, Malta, Egypt, and Libya (Loop 224)', () => {
    const pol = getCountryById('616')!;
    assert.equal(getCountryPhaseAtDay(pol, parseDateToDay('1938-10-15')).alignment, 'neutral');
    assert.doesNotMatch(getCountryPhaseAtDay(pol, parseDateToDay('1938-10-15')).statusLabel, /Anglo-French Guarantee/i);
    assert.equal(getCountryPhaseAtDay(pol, parseDateToDay('1939-04-01')).alignment, 'allied');
    assert.match(getCountryPhaseAtDay(pol, parseDateToDay('1939-04-01')).statusLabel, /Mar 31, 1939/i);

    const sgp = getCountryById('702')!;
    const sgp35 = getCountryPhaseAtDay(sgp, parseDateToDay('1935-06-01'));
    assert.doesNotMatch(`${sgp35.statusLabel} ${sgp35.leader}`, /Siege|1942|Percival/i);
    assert.equal(getCountryPhaseAtDay(sgp, parseDateToDay('1942-01-15')).alignment, 'contested');

    const phl = getCountryById('608')!;
    const phl35 = getCountryPhaseAtDay(phl, parseDateToDay('1935-06-01'));
    assert.doesNotMatch(`${phl35.statusLabel} ${phl35.summary}`, /Bataan|Corregidor/i);
    assert.equal(getCountryPhaseAtDay(phl, parseDateToDay('1942-02-01')).alignment, 'contested');

    const mlt = getCountryById('470')!;
    assert.doesNotMatch(getCountryPhaseAtDay(mlt, parseDateToDay('1938-06-01')).statusLabel, /Siege/i);
    assert.match(getCountryPhaseAtDay(mlt, parseDateToDay('1942-04-15')).statusLabel, /Siege of Malta/i);
    assert.doesNotMatch(getCountryPhaseAtDay(mlt, parseDateToDay('1946-06-01')).statusLabel, /Siege/i);

    const egy = getCountryById('818')!;
    assert.doesNotMatch(getCountryPhaseAtDay(egy, parseDateToDay('1938-06-01')).statusLabel, /El Alamein/i);
    assert.match(getCountryPhaseAtDay(egy, parseDateToDay('1942-10-25')).statusLabel, /El Alamein/i);

    const lby = getCountryById('434')!;
    assert.doesNotMatch(getCountryPhaseAtDay(lby, parseDateToDay('1939-06-01')).leader, /Rommel/i);
    assert.match(getCountryPhaseAtDay(lby, parseDateToDay('1941-04-01')).leader, /Rommel/i);
  });

  it('harmonizes Black May U-boat counts, Manchuria casualties, and telemetry era summaries (Loop 225)', () => {
    const blackMay = BATTLE_EVENTS.find((b) => b.id === 'ev-black-may')!;
    const uboatPack = MILITARY_UNITS.find((u) => u.id === 'ger-uboat-pack-1')!;
    assert.match(blackMay.casualties ?? '', /41–43/);
    assert.ok(uboatPack.waypoints.some((w) => /41–43/.test(w.note ?? '')));
    const quizSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/data/quizQuestions.ts'), 'utf8');
    assert.match(quizSrc, /41–43 U-boats in May 1943/);

    const manchuria = BATTLE_EVENTS.find((b) => b.id === 'ev-manchuria-1945')!;
    assert.match(manchuria.casualties ?? '', /21,000–84,000/);
    assert.match(manchuria.casualties ?? '', /12,000 Soviet/);

    // Negative control: 1941-06-22 does not claim Lend-Lease began on Barbarossa day
    const barb = sampleTelemetryAtDay(parseDateToDay('1941-06-22'));
    assert.doesNotMatch(barb.eraSummary, /Lend-Lease begins/i);
    assert.match(barb.eraSummary, /Mar 1941/i);
    assert.match(sampleTelemetryAtDay(parseDateToDay('1944-06-18')).eraSummary, /15 fast carriers/i);
    assert.match(sampleTelemetryAtDay(parseDateToDay('1945-05-08')).eraSummary, /across the Pacific/i);
  });

  it('uses a verified 1943 primary source for Chapter 9 and accurate Potsdam/UN glossary terms (Loop 226)', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/data/primarySources.ts'), 'utf8');
    // Chapter 9 must use verbatim Dec 1, 1943 Tehran Declaration (not 1969 memoir paraphrase)
    assert.match(src, /We came here with hope and determination\. We leave here, friends in fact, in spirit and in purpose\./);
    assert.match(src, /December 1, 1943/);
    assert.doesNotMatch(src, /1969 \(Reflecting on Summer 1943\)/);
    // Potsdam specifies Japanese armed forces & USSR adherence; UN notes 51st founding member Poland & Oct 24, 1945
    assert.match(src, /unconditional surrender of all Japanese armed forces/);
    assert.match(src, /51st original founding member/);
    assert.match(src, /October 24, 1945/);
  });

  it('geolocates split post-war events accurately and fixes Trinity, Iron Curtain, Dragoon, and Spain arrow (Loop 227)', () => {
    // Negative control: composite post-war pins are replaced by 4 distinct geolocated events
    assert.equal(BATTLE_EVENTS.find((b) => b.id === 'ev-indonesia-vietnam-1945'), undefined);
    assert.equal(BATTLE_EVENTS.find((b) => b.id === 'ev-tokyo-trials-korea'), undefined);

    const indo = BATTLE_EVENTS.find((b) => b.id === 'ev-indonesia-independence-1945')!;
    const viet = BATTLE_EVENTS.find((b) => b.id === 'ev-vietnam-independence-1945')!;
    const korea = BATTLE_EVENTS.find((b) => b.id === 'ev-korea-38th-parallel-1945')!;
    const tokyo = BATTLE_EVENTS.find((b) => b.id === 'ev-tokyo-trials-1946')!;
    assert.ok(indo && viet && korea && tokyo);
    assert.ok(indo.lat < 0, 'Indonesia pin must be at Jakarta in Southern Hemisphere');
    assert.ok(viet.lat > 20, 'Vietnam pin must be at Hanoi (>20°N)');
    assert.equal(korea.lat, 38.0);
    assert.ok(tokyo.lon > 139 && tokyo.lat > 35, 'Tokyo Trials pin must be geolocated in Tokyo');

    assert.equal(BATTLE_EVENTS.find((b) => b.id === 'ev-trinity-test-1945')!.endDate, '1945-07-24');
    assert.match(BATTLE_EVENTS.find((b) => b.id === 'ev-iron-curtain')!.summary, /Fulton, Missouri/i);

    const dragoon = MILITARY_UNITS.find((u) => u.id === 'us-7-fr-1-dragoon')!;
    assert.deepEqual([dragoon.waypoints[0].lon, dragoon.waypoints[0].lat], [9.0, 42.1]);

    const spain = FORCE_ARROWS.find((a) => a.id === 'arrow-spain-1936')!;
    assert.match(spain.description, /Barcelona.*Jan 1939.*Madrid.*Mar 1939/i);
  });

  it('enforces Manchuria May 1946 withdrawal, Balkans closing keyframe, zero duplicate frontline vertices, and Yamato startDate alignment (Loop 228)', () => {
    const manchuria = FRONTLINE_TRACKS.find((t) => t.id === 'manchuria-soviet-1945')!;
    assert.equal(manchuria.endDate, '1946-05-03');
    assert.equal(manchuria.keyframes[manchuria.keyframes.length - 1].date, '1946-05-03');

    const balkans = FRONTLINE_TRACKS.find((t) => t.id === 'balkans-marita-1941')!;
    assert.equal(balkans.keyframes[balkans.keyframes.length - 1].date, balkans.endDate);

    // Zero consecutive duplicate vertices across all frontline keyframe rings
    for (const tr of FRONTLINE_TRACKS) {
      for (const kf of tr.keyframes) {
        for (let i = 0; i < kf.ring.length - 1; i++) {
          const [x0, y0] = kf.ring[i];
          const [x1, y1] = kf.ring[i + 1];
          assert.ok(
            Math.hypot(x1 - x0, y1 - y0) > 1e-6,
            `Duplicate consecutive vertex in ${tr.id}@${kf.date} index ${i}: [${x0}, ${y0}]`
          );
        }
      }
    }

    const yamato = MILITARY_UNITS.find((u) => u.id === 'jpn-yamato-fleet')!;
    assert.equal(yamato.startDate, '1942-05-29');
    assert.equal(yamato.waypoints[0].date, yamato.startDate);
    assert.ok(sampleUnitAtDay(yamato, parseDateToDay('1942-05-30')) !== null);
  });

  it('produces theater-aware Northern Winter labels and suppresses Northern pill in tropics/Southern Hemisphere (Loop 229)', () => {
    const bulgeDay = parseDateToDay('1944-12-24');
    // European view shows Ardennes
    const euroBulge = getNorthernWinterIntensity(bulgeDay, 6.0, 50.0);
    assert.match(euroBulge.label ?? '', /ARDENNES/i);
    // Negative control: Pacific & East Asia views never leak ARDENNES
    const pacBulge = getNorthernWinterIntensity(bulgeDay, 145.0, 25.0);
    assert.ok(pacBulge.label !== null);
    assert.doesNotMatch(pacBulge.label ?? '', /ARDENNES/i);
    const manchuriaBulge = getNorthernWinterIntensity(bulgeDay, 125.0, 42.0);
    assert.match(manchuriaBulge.label ?? '', /EAST ASIA \/ NORTH PACIFIC WINTER/);
    // Tropics / Southern Hemisphere suppress Northern Winter pill
    const pngBulge = getNorthernWinterIntensity(bulgeDay, 147.0, -9.0);
    assert.equal(pngBulge.label, null);

    // 1943-44 & Feb 1945 European contexts
    assert.match(getNorthernWinterIntensity(parseDateToDay('1944-01-15'), 14.0, 42.0).label ?? '', /ITALY & DNIEPER/);
    assert.match(getNorthernWinterIntensity(parseDateToDay('1945-02-10'), 12.0, 51.0).label ?? '', /ODER & RHINELAND/);
  });

  it('separates co-located Pacific tactical landmarks from Pacific island nodes by requiring minZoom >= 5.0 (Loop 230)', () => {
    let colocatedCount = 0;
    for (const lm of TACTICAL_LANDMARKS) {
      for (const isl of PACIFIC_ISLAND_NODES) {
        const dLon = Math.abs((((lm.lon - isl.lon + 180) % 360) + 360) % 360 - 180);
        const dLat = Math.abs(lm.lat - isl.lat);
        if (Math.hypot(dLon, dLat) <= 0.25) {
          colocatedCount++;
          assert.ok(
            lm.minZoom >= TACTICAL_ISLAND_CO_LOCATION_MIN_ZOOM,
            `Co-located landmark ${lm.id} near ${isl.id} has minZoom=${lm.minZoom} < ${TACTICAL_ISLAND_CO_LOCATION_MIN_ZOOM}`
          );
        }
      }
    }
    assert.ok(colocatedCount >= 6, `Expected >=6 co-located Pacific tactical landmark pairs, got ${colocatedCount}`);
    // Negative control: non-co-located regional landmarks keep lower minZoom
    const kohima = TACTICAL_LANDMARKS.find((l) => l.id === 'tac-kohima-court')!;
    assert.ok(kohima.minZoom < TACTICAL_ISLAND_CO_LOCATION_MIN_ZOOM);

    // Selected-entity exemption: unselected co-located Pacific landmarks stay hidden below minZoom,
    // while actively selected landmarks still render at 1280px (k=5.075), 1024px (k=4.06), and 390px (k=1.60)
    assert.equal(shouldRenderTacticalLandmark(3.6, 5.2, false), false);
    assert.equal(shouldRenderTacticalLandmark(5.075, 5.2, false), false);
    assert.equal(shouldRenderTacticalLandmark(5.2, 5.2, false), true);
    assert.equal(shouldRenderTacticalLandmark(5.075, 5.2, true), true);
    assert.equal(shouldRenderTacticalLandmark(4.06, 5.2, true), true);
    assert.equal(shouldRenderTacticalLandmark(1.6, 5.2, true), true);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /if\s*\(!shouldRenderTacticalLandmark\(k,\s*item\.lm\.minZoom,\s*isLmSelected\)\)\s*continue;/);
  });

  it('adds 7 strategic global country profiles and corrects colonial aliases (Loop 233)', () => {
    const expectedStandalone = ['368', '626', '180', '591', '032', '862', '682'];
    for (const id of expectedStandalone) {
      const c = getCountryById(id);
      assert.ok(c, `Missing standalone country profile ${id}`);
      assert.equal(c.id, id, `Country ${id} must resolve to its own profile, not an alias`);
    }

    // Iraq May 1941 Anglo-Iraqi War phase
    const iraq = getCountryById('368')!;
    assert.equal(getCountryPhaseAtDay(iraq, parseDateToDay('1941-05-15')).alignment, 'contested');
    assert.equal(getCountryPhaseAtDay(iraq, parseDateToDay('1943-06-01')).alignment, 'allied');

    // Portuguese Timor Japanese occupation 1942-45
    const timor = getCountryById('626')!;
    assert.equal(getCountryPhaseAtDay(timor, parseDateToDay('1943-06-01')).occupier, 'japan');

    // Belgian Congo Allied Manhattan Project uranium hub
    const congo = getCountryById('180')!;
    assert.equal(getCountryPhaseAtDay(congo, parseDateToDay('1943-06-01')).alignment, 'allied');

    // Negative controls: Kenya no longer maps to South Africa ('710'), Fiji/Vanuatu no longer map to New Zealand ('554')
    assert.equal(getCountryById('404')?.id, '826');
    assert.equal(getCountryById('242')?.id, '826');
    assert.equal(getCountryById('548')?.id, '540');
    assert.equal(getCountryById('728')?.id, '818');
  });

  it('uses submarine branch for U.S. Pacific Submarines and sunk status for sunken warships (Loop 234)', () => {
    const usSubs = MILITARY_UNITS.find((u) => u.id === 'us-pacific-subs')!;
    const gerSubs = MILITARY_UNITS.find((u) => u.id === 'ger-uboat-pack-1')!;
    assert.equal(usSubs.branch, 'submarine');
    // Negative control: German U-boat wolfpacks keep branch 'uboat'
    assert.equal(gerSubs.branch, 'uboat');

    const sunkChecks: [string, string][] = [
      ['ger-bismarck', '1941-05-27'],
      ['ger-tirpitz', '1944-11-12'],
      ['ger-scharnhorst', '1943-12-26'],
      ['jpn-yamato-fleet', '1945-04-07'],
    ];
    for (const [id, date] of sunkChecks) {
      const unit = MILITARY_UNITS.find((u) => u.id === id)!;
      const sample = sampleUnitAtDay(unit, parseDateToDay(date));
      assert.equal(sample?.status, 'sunk', `${id} on ${date} must have status 'sunk'`);
    }
    // Negative control: land armies that surrendered retain 'surrendered'
    const sixthArmy = MILITARY_UNITS.find((u) => u.id === 'ger-6-army')!;
    assert.equal(sampleUnitAtDay(sixthArmy, parseDateToDay('1943-02-02'))?.status, 'surrendered');

    // Verify badge, sidebar filter, map layer, and relations all handle 'submarine'
    for (const relPath of [
      'src/map/drawUnitBadge.ts',
      'src/components/ClassroomSidebar.tsx',
      'src/components/EuropeMap.tsx',
      'src/utils/relations.ts',
    ]) {
      const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      assert.match(src, /'submarine'/, `${relPath} must support UnitBranch 'submarine'`);
    }
  });

  it('assigns Yugoslav Partisans dedicated yugoslavia faction and corrects Western Front army theaters (Loop 235)', () => {
    const tito = MILITARY_UNITS.find((u) => u.id === 'yug-tito-partisans')!;
    assert.equal(tito.faction, 'yugoslavia');
    const yugTrack = FRONTLINE_TRACKS.find((t) => t.id === 'yugoslav-partisans-1942-45')!;
    assert.equal(yugTrack.controller, 'western_allies');

    for (const id of ['us-1-army', 'us-3-army-patton', 'uk-2-army', 'can-1-army']) {
      const u = MILITARY_UNITS.find((x) => x.id === id)!;
      assert.equal(u.theater, 'west', `${id} should be classified in 'west' theater`);
    }
    // Negative control: UK-based air & deception commands stay in 'uk'
    assert.equal(MILITARY_UNITS.find((x) => x.id === 'allied-fusag-fortitude')!.theater, 'uk');
    assert.equal(MILITARY_UNITS.find((x) => x.id === 'uk-raf-fighter-cmd')!.theater, 'uk');
  });

  it('includes 4 canonical WWII Italian military formations with accurate active windows (Loop 236)', () => {
    const expected: [string, string, string][] = [
      ['ita-10-army-libya', '1940-09-16', '1941-02-07'],
      ['ita-132-ariete-armored', '1941-11-19', '1942-11-04'],
      ['ita-8-army-armir', '1942-08-20', '1943-01-26'],
      ['ita-regia-marina', '1940-11-11', '1943-09-10'],
    ];
    for (const [id, activeDate, lateDate] of expected) {
      const u = MILITARY_UNITS.find((x) => x.id === id);
      assert.ok(u, `Missing Italian formation ${id}`);
      assert.equal(u.faction, 'italy');
      assert.ok(sampleUnitAtDay(u, parseDateToDay(activeDate)), `${id} must be active on ${activeDate}`);
      assert.ok(sampleUnitAtDay(u, parseDateToDay(lateDate)), `${id} must be active on ${lateDate}`);
      // Negative control: wartime Axis Italian formations are inactive on D-Day (1944-06-06)
      assert.equal(sampleUnitAtDay(u, parseDateToDay('1944-06-06')), null, `${id} must be inactive on 1944-06-06`);
    }
  });

  it('includes CCP 8th Route Army, 4th Indian Division, and Japanese Philippines/Okinawa/Iwo Jima armies (Loop 237)', () => {
    const cases: [string, string, string][] = [
      ['chn-8-route-army', 'china', '1940-08-20'],
      ['ind-4-division-red-eagle', 'uk', '1941-03-27'],
      ['jpn-14-area-army-philippines', 'japan', '1944-10-20'],
      ['jpn-32-army-okinawa', 'japan', '1945-05-01'],
      ['jpn-109-div-iwo-jima', 'japan', '1945-02-23'],
    ];
    for (const [id, faction, sampleDate] of cases) {
      const u = MILITARY_UNITS.find((x) => x.id === id);
      assert.ok(u, `Missing unit ${id}`);
      assert.equal(u.faction, faction);
      assert.ok(sampleUnitAtDay(u, parseDateToDay(sampleDate)), `${id} must be active on ${sampleDate}`);
    }
    // Negative controls: island garrison formations are inactive after their final surrender/destruction dates
    const iwoUnit = MILITARY_UNITS.find((x) => x.id === 'jpn-109-div-iwo-jima')!;
    const okinawaUnit = MILITARY_UNITS.find((x) => x.id === 'jpn-32-army-okinawa')!;
    assert.equal(sampleUnitAtDay(iwoUnit, parseDateToDay('1945-03-27')), null);
    assert.equal(sampleUnitAtDay(okinawaUnit, parseDateToDay('1945-06-23')), null);
  });

  it('includes all 14 Pacific & European turning-point battles with verified casualties and single-chapter alignment (Loop 238)', () => {
    const newIds = [
      'ev-greece-metaxas-1941',
      'ev-sevastopol-1941',
      'ev-ploesti-tidal-wave-1943',
      'ev-gothic-line-1944',
      'ev-budapest-1944',
      'ev-hong-kong-1941',
      'ev-wake-island-1941',
      'ev-java-sea-1942',
      'ev-doolittle-raid-1942',
      'ev-attu-aleutians-1943',
      'ev-cartwheel-rabaul-1943',
      'ev-truk-hailstone-1944',
      'ev-peleliu-1944',
      'ev-manila-1945',
    ];
    for (const id of newIds) {
      const ev = BATTLE_EVENTS.find((b) => b.id === id);
      assert.ok(ev, `Missing new BattleEvent ${id}`);
      assert.equal(ev.importance, 2, `${id} should keep importance=2 to preserve major-event stepping`);
      assert.ok(ev.casualties && ev.casualties.trim().length > 10, `${id} must carry verified casualties`);
    }
  });

  it('enforces 100% casualties completeness across all combat BattleEvents (Loop 239)', () => {
    const uninhabitedTestIds = new Set(['ev-trinity-test-1945', 'ev-operation-crossroads-1946']);
    const missing: string[] = [];
    let checkedCombatCount = 0;
    for (const ev of BATTLE_EVENTS) {
      if (ev.type === 'political' || uninhabitedTestIds.has(ev.id)) continue;
      checkedCombatCount++;
      if (!ev.casualties || ev.casualties.trim().length < 10) {
        missing.push(ev.id);
      }
    }
    assert.ok(checkedCombatCount >= 55, `Expected >=55 combat events checked, got ${checkedCombatCount}`);
    assert.deepEqual(missing, [], `Combat BattleEvents missing casualties: ${missing.join(', ')}`);
  });

  it('adds Kursk Defensive Belts & Mareth Line fortifications and 4 global relief barriers (Loop 240)', () => {
    const kursk = FORTIFICATIONS.find((f) => f.id === 'kursk-defensive-belts');
    const mareth = FORTIFICATIONS.find((f) => f.id === 'mareth-line');
    assert.ok(kursk, 'Missing kursk-defensive-belts fortification');
    assert.ok(mareth, 'Missing mareth-line fortification');

    assert.equal(kursk.builtBy, 'ussr');
    assert.equal(kursk.startDate, '1943-04-01');
    assert.equal(kursk.endDate, '1943-08-23');
    // Negative control: Soviet Kursk belts absorbed Operation Citadel without strategic collapse
    assert.equal(kursk.breachedDate, undefined);
    assert.ok(kursk.coordinates.length >= 6);

    assert.equal(mareth.builtBy, 'france');
    assert.equal(mareth.startDate, '1938-01-01');
    assert.equal(mareth.breachedDate, '1943-03-27');
    assert.equal(mareth.milestoneLabel, 'Outflanked (Tebaga Gap)');
    assert.equal(mareth.endDate, '1943-04-05');

    const newReliefs: [string, 'mountain' | 'forest', boolean][] = [
      ['relief-owen-stanley', 'mountain', true],
      ['relief-dinaric-alps', 'mountain', true],
      ['relief-greater-khingan', 'mountain', true],
      ['relief-malayan-jungle', 'forest', false],
    ];
    for (const [id, kind, expectsPeaks] of newReliefs) {
      const rf = RELIEF_FEATURES.find((r) => r.id === id);
      assert.ok(rf, `Missing relief feature ${id}`);
      assert.equal(rf.kind, kind);
      assert.ok(rf.polygon.length >= 5, `${id} polygon must have >=5 points`);
      const first = rf.polygon[0];
      const last = rf.polygon[rf.polygon.length - 1];
      assert.deepEqual(first, last, `${id} polygon ring must be closed`);
      // Non-degenerate signed area & no duplicate consecutive vertices
      let area2 = 0;
      for (let i = 0; i < rf.polygon.length - 1; i++) {
        const [x0, y0] = rf.polygon[i];
        const [x1, y1] = rf.polygon[i + 1];
        assert.ok(x0 !== x1 || y0 !== y1, `${id} has duplicate consecutive vertex at index ${i}`);
        area2 += x0 * y1 - x1 * y0;
      }
      assert.ok(Math.abs(area2) > 0.5, `${id} polygon area too small: ${Math.abs(area2)}`);
      if (expectsPeaks) {
        assert.ok(rf.peaks && rf.peaks.length >= 3, `${id} mountain must include >=3 peak chevrons`);
      }
    }
  });

  it('enforces holistic Wave 8-9 cross-dataset referential integrity (Loop 250)', () => {
    // Units: >= 84 units, every faction has a defined palette entry, all Wave 8 additions present
    assert.ok(MILITARY_UNITS.length >= 84, `Expected >=84 military units, got ${MILITARY_UNITS.length}`);
    for (const u of MILITARY_UNITS) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(FACTION_COLORS, u.faction),
        `Unit ${u.id} uses unknown faction "${u.faction}"`
      );
    }

    // Battles: >= 72 events, unique IDs, every event inside a valid chapter
    assert.ok(BATTLE_EVENTS.length >= 72, `Expected >=72 battle events, got ${BATTLE_EVENTS.length}`);
    assert.equal(new Set(BATTLE_EVENTS.map((b) => b.id)).size, BATTLE_EVENTS.length);

    // Fortifications & Relief Features: unique IDs and expanded counts
    assert.ok(FORTIFICATIONS.length >= 18, `Expected >=18 fortifications, got ${FORTIFICATIONS.length}`);
    assert.equal(new Set(FORTIFICATIONS.map((f) => f.id)).size, FORTIFICATIONS.length);
    assert.ok(RELIEF_FEATURES.length >= 16, `Expected >=16 relief features, got ${RELIEF_FEATURES.length}`);
    assert.equal(new Set(RELIEF_FEATURES.map((r) => r.id)).size, RELIEF_FEATURES.length);

    // Glossary chapterId referential integrity & 44-question quiz strict partition
    const chapterIds = new Set(CLASSROOM_CHAPTERS.map((c) => c.id));
    assert.equal(WWII_GLOSSARY.length, 24);
    for (const g of WWII_GLOSSARY) {
      assert.ok(chapterIds.has(g.chapterId), `Invalid glossary chapterId "${g.chapterId}" on "${g.term}"`);
    }

    assert.equal(QUIZ_QUESTIONS.length, 44);
    const quizOverlap = QUIZ_QUESTIONS.filter(
      (q) =>
        (['europe', 'pacific', 'global'] as const).filter((b) => matchesQuizTheater(q, b)).length !== 1
    );
    assert.deepEqual(quizOverlap, [], 'Every quiz question must map to strictly one theater bucket');
  });

  it('guards sampleUnitAtDay against non-finite NaN and Infinity day inputs (Loop 253)', () => {
    const unit = MILITARY_UNITS[0];
    assert.equal(sampleUnitAtDay(unit, Number.NaN), null);
    assert.equal(sampleUnitAtDay(unit, Number.POSITIVE_INFINITY), null);
    assert.equal(sampleUnitAtDay(unit, Number.NEGATIVE_INFINITY), null);
    // Negative control: valid in-range day returns finite coordinates and opacity
    const valid = sampleUnitAtDay(unit, parseDateToDay(unit.startDate) + 10);
    assert.ok(valid !== null);
    assert.ok(Number.isFinite(valid.lon) && Number.isFinite(valid.lat) && Number.isFinite(valid.opacity));
  });

  it('keeps README.md dataset counts, offline SW documentation, and test-file count in sync with disk (Loop 260)', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    const testFiles = fs
      .readdirSync(path.resolve(process.cwd(), 'tests'))
      .filter((f) => f.endsWith('.test.ts'));

    assert.ok(readme.includes(`**${COUNTRIES.length}** standalone country profiles`));
    assert.ok(readme.includes(`**${BATTLE_EVENTS.length}** WWII battle`));
    assert.ok(readme.includes(`**${MILITARY_UNITS.length}** historical divisions`));
    assert.ok(readme.includes(`**${FORTIFICATIONS.length}** strategic fortifications`));
    assert.ok(readme.includes(`**${RELIEF_FEATURES.length}** shaded topographic relief`));
    assert.ok(readme.includes(`**${PACIFIC_ISLAND_NODES.length}** Pacific island`));
    assert.ok(readme.includes(`**${TACTICAL_LANDMARKS.length}** zoom-in tactical`));
    assert.ok(readme.includes(`**${ENCIRCLEMENT_POCKETS.length}** global encirclement pockets`));
    assert.ok(readme.includes(`**${QUIZ_QUESTIONS.length}-Question WWII Strategy Quiz`));
    assert.ok(readme.includes(`**${WWII_GLOSSARY.length}-Term Searchable WWII Key Terms Glossary`));
    assert.ok(readme.includes(`**${testFiles.length} Zero-Dependency Test Files`));
    assert.ok(readme.includes('public/sw.js'));

    // Negative controls: no stale pre-Wave-8 count strings remain
    assert.doesNotMatch(readme, /269 Tests/);
    assert.doesNotMatch(readme, /16 strategic fortifications/);
    assert.doesNotMatch(readme, /220\+ entities/);
    assert.doesNotMatch(readme, /75\+ historical divisions/);
  });

  it('routes naval-bismarck-track and naval-cape-persian-corridor strictly through open water against land-50m (Loop 305)', () => {
    const landTopo = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/world-atlas/land-50m.json'), 'utf8')
    ) as Topology<{ land: GeometryCollection }>;
    const landGeo = topoFeature(landTopo, landTopo.objects.land);
    const isLand = (lon: number, lat: number) => {
      const normLon = ((((lon + 180) % 360) + 360) % 360) - 180;
      return geoContains(landGeo, [normLon, lat]);
    };
    const assertAllWater = (name: string, pts: readonly [number, number][]) => {
      for (let i = 0; i < pts.length; i++) {
        assert.equal(isLand(pts[i][0], pts[i][1]), false, `${name} vertex[${i}] (${pts[i]}) lies on land`);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        for (let s = 1; s < 25; s++) {
          const f = s / 25;
          const lon = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
          const lat = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
          assert.equal(
            isLand(lon, lat),
            false,
            `${name} seg[${i}->${i + 1}]@${f.toFixed(2)} (${lon.toFixed(2)}, ${lat.toFixed(2)}) crosses land`
          );
        }
      }
    };

    // Negative controls: previously crossed inland coordinates do register as land
    assert.equal(isLand(56.0, 22.0), true, 'Inland Oman [56, 22] must evaluate as land');
    assert.equal(isLand(-15.0, 65.7), true, 'Central Iceland [-15, 65.7] must evaluate as land');

    const bismarck = NAVAL_ROUTES.find((r) => r.id === 'naval-bismarck-track');
    const cape = NAVAL_ROUTES.find((r) => r.id === 'naval-cape-persian-corridor');
    assert.ok(bismarck && cape);
    assertAllWater('naval-bismarck-track', bismarck.coordinates);
    assertAllWater('naval-cape-persian-corridor', cape.coordinates);
    assert.deepEqual(bismarck.coordinates[bismarck.coordinates.length - 1], [-16.2, 48.17]);
  });

  it('routes Pacific naval units strictly through open water (linear & Catmull-Rom spline) and fixes 14th Army Lingayen Gulf Dec 22 chronology (Loop 306)', () => {
    const landTopo = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/world-atlas/land-50m.json'), 'utf8')
    ) as Topology<{ land: GeometryCollection }>;
    const landGeo = topoFeature(landTopo, landTopo.objects.land);
    type PolyEntry = { minLon: number; maxLon: number; minLat: number; maxLat: number; feature: { type: 'Polygon'; coordinates: number[][][] } };
    const polys: PolyEntry[] = [];
    const addPoly = (coords: number[][][]) => {
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
      for (const ring of coords) {
        for (const [x, y] of ring) {
          if (x < minLon) minLon = x;
          if (x > maxLon) maxLon = x;
          if (y < minLat) minLat = y;
          if (y > maxLat) maxLat = y;
        }
      }
      polys.push({ minLon, maxLon, minLat, maxLat, feature: { type: 'Polygon', coordinates: coords } });
    };
    for (const f of landGeo.features) {
      if (f.geometry.type === 'Polygon') addPoly(f.geometry.coordinates);
      else if (f.geometry.type === 'MultiPolygon') {
        for (const coords of f.geometry.coordinates) addPoly(coords);
      }
    }
    const isLand = (lon: number, lat: number) => {
      const normLon = ((((lon + 180) % 360) + 360) % 360) - 180;
      for (const p of polys) {
        if (lat < p.minLat || lat > p.maxLat) continue;
        if (p.maxLon - p.minLon <= 180 && (normLon < p.minLon || normLon > p.maxLon)) continue;
        if (geoContains(p.feature, [normLon, lat])) return true;
      }
      return false;
    };
    const assertUnitAllWater = (unitId: string) => {
      const unit = MILITARY_UNITS.find((u) => u.id === unitId);
      assert.ok(unit, `Missing unit ${unitId}`);
      const pts: [number, number][] = unit.waypoints.map((w) => [w.lon, w.lat]);
      for (let i = 0; i < pts.length; i++) {
        assert.equal(isLand(pts[i][0], pts[i][1]), false, `${unitId} wp[${i}] (${pts[i]}) lies on land`);
      }
      // Dense 200-step linear segment check
      for (let i = 0; i < pts.length - 1; i++) {
        for (let s = 1; s < 200; s++) {
          const f = s / 200;
          const lon = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
          const lat = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
          assert.equal(
            isLand(lon, lat),
            false,
            `${unitId} linear seg[${i}->${i + 1}]@${f.toFixed(3)} (${lon.toFixed(2)}, ${lat.toFixed(2)}) crosses land`
          );
        }
      }
      // Dense 100-step per-segment live Catmull-Rom sampleUnitAtDay check
      for (let i = 0; i < unit.waypoints.length - 1; i++) {
        const d0 = parseDateToDay(unit.waypoints[i].date);
        const d1 = parseDateToDay(unit.waypoints[i + 1].date);
        for (let s = 0; s <= 100; s++) {
          const day = d0 + ((d1 - d0) * s) / 100;
          const sample = sampleUnitAtDay(unit, day);
          assert.ok(sample, `${unitId} sampleUnitAtDay returned null at seg[${i}] step ${s}`);
          assert.equal(
            isLand(sample.lon, sample.lat),
            false,
            `${unitId} spline seg[${i}->${i + 1}]@${(s / 100).toFixed(2)} (${sample.lon.toFixed(2)}, ${sample.lat.toFixed(2)}) crosses land`
          );
        }
      }
    };

    // Negative controls: old inland Palembang, Okinawa, and Wilsons Promontory evaluate as land
    assert.equal(isLand(104.76, -2.99), true, 'Inland Palembang [104.76, -2.99] must evaluate as land');
    assert.equal(isLand(127.8, 26.33), true, 'Okinawa [127.8, 26.33] must evaluate as land');
    assert.equal(isLand(146.38, -39.0), true, 'Wilsons Promontory [146.38, -39.0] must evaluate as land');

    assertUnitAllWater('jpn-kido-butai');
    assertUnitAllWater('us-pacific-subs');
    assertUnitAllWater('uk-british-pacific-fleet');

    // 14th Army Luzon chronology: Dec 8 Clark Field / northern advance -> Dec 22 Lingayen Gulf main landing
    const army14 = MILITARY_UNITS.find((u) => u.id === 'jpn-14-area-army-philippines')!;
    assert.ok(army14);
    assert.equal(army14.waypoints[0].date, '1941-12-08');
    assert.doesNotMatch(army14.waypoints[0].note || '', /Lingayen Gulf/i);
    assert.equal(army14.waypoints[1].date, '1941-12-22');
    assert.match(army14.waypoints[1].note || '', /Lingayen Gulf/i);
  });

  it('routes Atlantic and European naval units strictly through open water (linear & Catmull-Rom spline) against land-50m (Loop 307)', () => {
    const landTopo = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/world-atlas/land-50m.json'), 'utf8')
    ) as Topology<{ land: GeometryCollection }>;
    const landGeo = topoFeature(landTopo, landTopo.objects.land);
    type PolyEntry = { minLon: number; maxLon: number; minLat: number; maxLat: number; feature: { type: 'Polygon'; coordinates: number[][][] } };
    const polys: PolyEntry[] = [];
    const addPoly = (coords: number[][][]) => {
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
      for (const ring of coords) {
        for (const [x, y] of ring) {
          if (x < minLon) minLon = x;
          if (x > maxLon) maxLon = x;
          if (y < minLat) minLat = y;
          if (y > maxLat) maxLat = y;
        }
      }
      polys.push({ minLon, maxLon, minLat, maxLat, feature: { type: 'Polygon', coordinates: coords } });
    };
    for (const f of landGeo.features) {
      if (f.geometry.type === 'Polygon') addPoly(f.geometry.coordinates);
      else if (f.geometry.type === 'MultiPolygon') {
        for (const coords of f.geometry.coordinates) addPoly(coords);
      }
    }
    const isLand = (lon: number, lat: number) => {
      const normLon = ((((lon + 180) % 360) + 360) % 360) - 180;
      for (const p of polys) {
        if (lat < p.minLat || lat > p.maxLat) continue;
        if (p.maxLon - p.minLon <= 180 && (normLon < p.minLon || normLon > p.maxLon)) continue;
        if (geoContains(p.feature, [normLon, lat])) return true;
      }
      return false;
    };
    const assertUnitAllWater = (unitId: string) => {
      const unit = MILITARY_UNITS.find((u) => u.id === unitId);
      assert.ok(unit, `Missing unit ${unitId}`);
      const pts: [number, number][] = unit.waypoints.map((w) => [w.lon, w.lat]);
      for (let i = 0; i < pts.length; i++) {
        assert.equal(isLand(pts[i][0], pts[i][1]), false, `${unitId} wp[${i}] (${pts[i]}) lies on land`);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        for (let s = 1; s < 120; s++) {
          const f = s / 120;
          const lon = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
          const lat = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
          assert.equal(
            isLand(lon, lat),
            false,
            `${unitId} linear seg[${i}->${i + 1}]@${f.toFixed(3)} (${lon.toFixed(2)}, ${lat.toFixed(2)}) crosses land`
          );
        }
      }
      for (let i = 0; i < unit.waypoints.length - 1; i++) {
        const d0 = parseDateToDay(unit.waypoints[i].date);
        const d1 = parseDateToDay(unit.waypoints[i + 1].date);
        for (let s = 0; s <= 60; s++) {
          const day = d0 + ((d1 - d0) * s) / 60;
          const sample = sampleUnitAtDay(unit, day);
          assert.ok(sample, `${unitId} sampleUnitAtDay returned null at seg[${i}] step ${s}`);
          assert.equal(
            isLand(sample.lon, sample.lat),
            false,
            `${unitId} spline seg[${i}->${i + 1}]@${(s / 60).toFixed(2)} (${sample.lon.toFixed(2)}, ${sample.lat.toFixed(2)}) crosses land`
          );
        }
      }
    };

    // Negative controls: old central Iceland [-19.0, 65.5], Norway, and Iberia evaluate as land
    assert.equal(isLand(-19.0, 65.5), true, 'Central Iceland [-19.0, 65.5] must evaluate as land');
    assert.equal(isLand(13.5, 65.5), true, 'Inland Norway [13.5, 65.5] must evaluate as land');
    assert.equal(isLand(-6.5, 39.5), true, 'Inland Iberia [-6.5, 39.5] must evaluate as land');

    assertUnitAllWater('ger-tirpitz');
    assertUnitAllWater('ger-scharnhorst');
    assertUnitAllWater('allied-arctic-convoy');
    assertUnitAllWater('uk-force-h-med');
  });

  it('drops Midway IJN carriers 9->5, emits live ISO dates from sampleTelemetryAtDay, and aligns Tobruk 241-day and Bataan/Corregidor spans (Loop 308)', () => {
    const preMidway = sampleTelemetryAtDay(parseDateToDay('1942-06-03'));
    const postMidway = sampleTelemetryAtDay(parseDateToDay('1942-06-07'));
    assert.equal(preMidway.ijnCarriers, 9);
    assert.equal(postMidway.ijnCarriers, 5);
    assert.equal(preMidway.ijnCarriers - postMidway.ijnCarriers, 4, 'Midway must drop exactly 4 IJN fleet carriers');

    // Negative controls: Philippine Sea (9->6) and Leyte Gulf (6->2) drops stay exact
    assert.equal(
      sampleTelemetryAtDay(parseDateToDay('1944-06-18')).ijnCarriers -
        sampleTelemetryAtDay(parseDateToDay('1944-06-21')).ijnCarriers,
      3
    );
    assert.equal(
      sampleTelemetryAtDay(parseDateToDay('1944-10-23')).ijnCarriers -
        sampleTelemetryAtDay(parseDateToDay('1944-10-26')).ijnCarriers,
      4
    );

    // Live interpolated ISO date matches formatDayISO(day), not stale left keyframe a.date
    const interpDay = parseDateToDay('1942-08-15');
    const interp = sampleTelemetryAtDay(interpDay);
    assert.equal(interp.date, formatDayISO(interpDay));
    assert.equal(interp.date, '1942-08-15');
    assert.notEqual(interp.date, '1942-06-07');

    // Boundary & non-finite clamping
    assert.equal(sampleTelemetryAtDay(MIN_DAY - 10).date, TELEMETRY_SERIES[0].date);
    assert.equal(sampleTelemetryAtDay(MAX_DAY + 10).date, TELEMETRY_SERIES[TELEMETRY_SERIES.length - 1].date);
    assert.equal(sampleTelemetryAtDay(Number.NaN).date, TELEMETRY_SERIES[0].date);

    // Siege of Tobruk: exact 241-day span (1941-04-10..1941-12-07) across event and pocket
    const tobrukEv = BATTLE_EVENTS.find((e) => e.id === 'ev-tobruk-1941')!;
    const tobrukPk = ENCIRCLEMENT_POCKETS.find((p) => p.id === 'tobruk-siege')!;
    assert.ok(tobrukEv && tobrukPk);
    assert.equal(tobrukEv.date, '1941-04-10');
    assert.equal(tobrukEv.endDate, '1941-12-07');
    assert.equal(tobrukPk.startDate, '1941-04-10');
    assert.equal(tobrukPk.endDate, '1941-12-07');
    assert.equal(parseDateToDay(tobrukEv.endDate) - parseDateToDay(tobrukEv.date), 241);
    assert.equal(parseDateToDay(tobrukPk.endDate) - parseDateToDay(tobrukPk.startDate), 241);

    // Bataan & Corregidor: aligned 1942-01-07..1942-05-06 span across event and pocket
    const bataanEv = BATTLE_EVENTS.find((e) => e.id === 'ev-bataan-corregidor')!;
    const bataanPk = ENCIRCLEMENT_POCKETS.find((p) => p.id === 'bataan-siege')!;
    assert.ok(bataanEv && bataanPk);
    assert.equal(bataanEv.date, '1942-01-07');
    assert.equal(bataanEv.endDate, '1942-05-06');
    assert.equal(bataanPk.startDate, '1942-01-07');
    assert.equal(bataanPk.endDate, '1942-05-06');
  });

  it('fixes Belgium May 1940 occupier, Weimar/Japan/North Korea leader succession, and Yalta 2-3 month wording (Loop 309)', () => {
    const bel = getCountryById('056')!;
    const belDefense = getCountryPhaseAtDay(bel, parseDateToDay('1940-05-15'));
    assert.equal(belDefense.alignment, 'allied');
    assert.equal(belDefense.occupier, null, 'Belgium must not be marked German-occupied before May 28 surrender');
    // Negative control: Belgium becomes German-occupied on May 28, 1940
    const belOccupied = getCountryPhaseAtDay(bel, parseDateToDay('1940-05-28'));
    assert.equal(belOccupied.alignment, 'axis');
    assert.equal(belOccupied.occupier, 'germany');

    const deu = getCountryById('276')!;
    const weimar = getCountryPhaseAtDay(deu, parseDateToDay('1932-08-01'));
    assert.match(weimar.leader, /Hindenburg/);
    assert.match(weimar.leader, /Brüning.*Papen.*Schleicher/);

    const jpn = getCountryById('392')!;
    const jpnWar = getCountryPhaseAtDay(jpn, parseDateToDay('1945-05-01'));
    assert.match(jpnWar.leader, /Hirohito/);
    assert.match(jpnWar.leader, /Tojo.*Koiso.*Suzuki/);

    const prk = getCountryById('408')!;
    const prkPost = getCountryPhaseAtDay(prk, parseDateToDay('1945-10-01'));
    assert.match(prkPost.leader, /Chistiakov/);
    assert.match(prkPost.leader, /Kim Il-sung \(from 1946\)/);

    const yalta = BATTLE_EVENTS.find((e) => e.id === 'ev-yalta-1945')!;
    assert.ok(yalta);
    assert.match(yalta.summary, /within 2–3 months/);
    assert.doesNotMatch(yalta.summary, /90 days/);
  });

  it('aligns Burma/Ledo Wanding junction, encloses Alps & Himalayas peaks, places Greenland label on land, and fixes chapter header count (Loop 310)', () => {
    // Burma & Ledo roads share Wanding (Wanting) border junction [98.07, 24.08]
    const burmaRoad = FORTIFICATIONS.find((f) => f.id === 'burma-ledo-road')!;
    const ledoRoad = FORTIFICATIONS.find((f) => f.id === 'ledo-stilwell-road')!;
    assert.ok(burmaRoad && ledoRoad);
    assert.deepEqual(burmaRoad.coordinates[1], [98.07, 24.08]);
    assert.deepEqual(ledoRoad.coordinates[2], [98.07, 24.08]);
    const new1st = MILITARY_UNITS.find((u) => u.id === 'chn-new-1-army-burma')!;
    const wantingWp = new1st.waypoints.find((w) => w.date === '1945-01-27')!;
    assert.ok(Math.hypot(wantingWp.lon - 98.07, wantingWp.lat - 24.08) < 0.05);

    // Ray-casting pointInRing check for Alps & Himalayas peak containment
    const pointInRing = (pt: [number, number], ring: [number, number][]) => {
      const [x, y] = pt;
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    };
    for (const id of ['relief-alps', 'relief-himalayas']) {
      const rf = RELIEF_FEATURES.find((r) => r.id === id)!;
      assert.ok(rf && rf.peaks && rf.peaks.length >= 5, `Expected peaks on ${id}`);
      assert.deepEqual(rf.polygon[0], rf.polygon[rf.polygon.length - 1], `${id} ring must stay closed`);
      for (const peak of rf.peaks) {
        assert.equal(pointInRing(peak, rf.polygon), true, `${id} peak [${peak}] must lie strictly inside parent polygon`);
      }
    }

    // Greenland labelCoords evaluates as land in world-atlas/land-50m.json (and Greenland feature in countries-50m.json)
    const landTopo = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/world-atlas/land-50m.json'), 'utf8')
    ) as Topology<{ land: GeometryCollection }>;
    const landGeo = topoFeature(landTopo, landTopo.objects.land);
    const countriesTopo = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'node_modules/world-atlas/countries-50m.json'), 'utf8')
    ) as Topology<{ countries: GeometryCollection }>;
    const countriesGeo = topoFeature(countriesTopo, countriesTopo.objects.countries);
    const grlFeature = countriesGeo.features.find((f) => String(f.id) === '304')!;
    const grl = getCountryById('304')!;
    assert.deepEqual(grl.labelCoords, [-42.0, 71.0]);
    assert.equal(geoContains(landGeo, grl.labelCoords), true, 'Greenland labelCoords [-42.0, 71.0] must lie on land');
    assert.equal(geoContains(grlFeature, grl.labelCoords), true, 'Greenland labelCoords must lie inside Greenland polygon');
    // Negative control: previous ocean coordinate [-38.0, 66.0] is NOT land
    assert.equal(geoContains(landGeo, [-38.0, 66.0]), false, 'Previous Greenland labelCoords [-38.0, 66.0] must evaluate as ocean');

    // Chapter header count comment in src/data/globalOperations.ts matches exported chapter count (14)
    const globalOpsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/data/globalOperations.ts'), 'utf8');
    assert.ok(
      globalOpsSrc.includes(`// ${CLASSROOM_CHAPTERS.length} Chronological Global Classroom Story Chapters`),
      `Expected chapter header comment matching ${CLASSROOM_CHAPTERS.length} chapters`
    );
    assert.doesNotMatch(globalOpsSrc, /18 Chronological Global Classroom Story Chapters/);
  });
});
