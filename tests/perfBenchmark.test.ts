import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MILITARY_UNITS, sampleUnitAtDay } from '../src/data/units';
import { BATTLE_EVENTS } from '../src/data/operations';
import { WWII_GLOSSARY } from '../src/data/primarySources';
import { QUIZ_QUESTIONS } from '../src/data/quizQuestions';
import { computeGlobalWarSnapshot, computeStrategicDelta } from '../src/utils/theaterStats';
import { searchAtlas } from '../src/utils/searchIndex';
import { buildWarIntensityProfile } from '../src/utils/timelineHeatmap';
import { pickBestHitTarget } from '../src/map/hitTest';
import {
  buildAnnotationsSignature,
  buildPatternZoomKey,
  buildStaticFrameSignature,
  createLazyEraCache,
  shouldSkipStaticCanvasFrame,
} from '../src/utils/perfUtils';
import { getCachedAnnotationWorldPts } from '../src/map/drawAnnotations';
import type { MapAnnotation } from '../src/utils/annotations';
import { HitTarget, indexBakedCountries } from '../src/map/drawOverlays';
import {
  bboxesIntersect,
  computePointsBBox,
  isPointInBBox,
  isVerticalBandVisible,
  mergeWorldBBoxes,
} from '../src/map/geometry';
import { projectGlobal } from '../src/map/projection';
import { MAX_DAY, MIN_DAY } from '../src/utils/time';

/**
 * Measures actual process CPU time (user + system milliseconds) spent inside a
 * synchronous hot-path benchmark so budgets catch real algorithmic regressions
 * without false failures from unrelated host OS scheduler preemption.
 */
function measureCpuMs(fn: () => void): number {
  const start = process.cpuUsage();
  fn();
  const delta = process.cpuUsage(start);
  return (delta.user + delta.system) / 1000;
}

describe('hot-path engine performance benchmarks', () => {
  it('samples all military units across 100 timeline days well under budget', () => {
    const step = Math.floor((MAX_DAY - MIN_DAY) / 100);
    let count = 0;
    const elapsed = measureCpuMs(() => {
      for (let i = 0; i < 100; i++) {
        const day = MIN_DAY + i * step;
        for (const u of MILITARY_UNITS) {
          if (sampleUnitAtDay(u, day)) count++;
        }
      }
    });
    assert.ok(count > 500, `Expected >500 sampled unit states, got ${count}`);
    assert.ok(elapsed > 0, `Expected measurable CPU work > 0ms, got ${elapsed}`);
    assert.ok(elapsed < 250, `Unit spline sampling exceeded 250ms budget: ${elapsed.toFixed(1)}ms`);
  });

  it('computes 200 global theater snapshots and strategic deltas within budget', () => {
    const step = Math.floor((MAX_DAY - MIN_DAY) / 200);
    let totalAxis = 0;
    const elapsed = measureCpuMs(() => {
      for (let i = 0; i < 200; i++) {
        const day = MIN_DAY + i * step;
        totalAxis += computeGlobalWarSnapshot(day).axis;
        computeStrategicDelta(day, 'peak-1942');
      }
    });
    assert.ok(totalAxis > 0);
    assert.ok(elapsed < 300, `Theater stats benchmark exceeded 300ms budget: ${elapsed.toFixed(1)}ms`);
  });

  it('executes 150 atlas search queries within interactive typing latency budget', () => {
    const queries = [
      'normandy',
      'stalingrad',
      'midway',
      'rommel',
      'zhukov',
      'enterprise',
      'tuskegee',
      'maginot',
      'imphal',
      'berlin',
      'okinawa',
      'singapore',
      'poland',
      'kursk',
      'tobruk',
    ];
    // Warm up lazy index once before timing repeated interactive keystrokes
    searchAtlas('dday');
    let totalHits = 0;
    const elapsed = measureCpuMs(() => {
      for (let r = 0; r < 10; r++) {
        for (const q of queries) {
          totalHits += searchAtlas(q).length;
        }
      }
    });
    assert.ok(totalHits > 150);
    assert.ok(elapsed < 250, `Search benchmark exceeded 250ms budget: ${elapsed.toFixed(1)}ms`);
  });

  it('executes 5,000 spatial hit-tests and 5,000 idle frame signatures in milliseconds', () => {
    const dummyEntity = { kind: 'unit' as const, data: MILITARY_UNITS[0] };
    const targets: HitTarget[] = Array.from({ length: 80 }, (_, i) => ({
      kind: i % 4 === 0 ? 'battle' : i % 4 === 1 ? 'unit' : i % 4 === 2 ? 'island' : 'naval',
      x: (i % 10) * 100 + 50,
      y: Math.floor(i / 10) * 80 + 40,
      r: 18,
      label: `T-${i}`,
      sub: 'Bench',
      entity: dummyEntity,
    }));

    let hits = 0;
    const hitElapsed = measureCpuMs(() => {
      for (let i = 0; i < 5000; i++) {
        const res = pickBestHitTarget(targets, (i * 37) % 1000, (i * 53) % 640);
        if (res) hits++;
      }
    });
    assert.ok(hits > 0);
    assert.ok(hitElapsed < 250, `Hit-test benchmark exceeded 250ms: ${hitElapsed.toFixed(1)}ms`);

    const layers = {
      political: true,
      occupationShading: true,
      frontlines: true,
      units: true,
      arrows: true,
      fortifications: true,
      airWar: true,
      navalWar: true,
      battles: true,
      ukBuildup: true,
      geography: true,
      seasons: true,
      labels: true,
    };
    let last = '';
    const sigElapsed = measureCpuMs(() => {
      for (let i = 0; i < 5000; i++) {
        last = buildStaticFrameSignature({
          day: 4000 + (i % 20),
          tx: 120.5,
          ty: -45.2,
          k: 2.35,
          width: 1440,
          height: 900,
          dpr: 2,
          palette: 'classic',
          layers,
          selected: null,
          hoverCountryId: null,
          showAxisPeak: true,
          ghostBenchmark: 'peak-1942',
          presentationMode: false,
          rulerActive: false,
          rulerPointCount: 0,
          factionSpotlight: 'all',
          mapTheme: 'obsidian',
          annotationCount: 3,
        });
      }
    });
    assert.ok(last.length > 20);
    assert.ok(sigElapsed < 200, `Signature benchmark exceeded 200ms: ${sigElapsed.toFixed(1)}ms`);
  });

  it('indexes profiled countries into O(1) multi-polygon lookup buckets and eliminates hot-loop scans (PERF-3)', () => {
    const synthetic = Array.from({ length: 240 }, (_, i) => ({
      id: String(i).padStart(3, '0'),
      profile: i < 12 ? { id: '643' } : i < 65 ? { id: String(i) } : undefined,
    }));
    const { profiledCountries, countriesByProfileId } = indexBakedCountries(synthetic);
    assert.equal(profiledCountries.length, 65);
    assert.equal(countriesByProfileId.get('643')?.length, 12);
    assert.equal(countriesByProfileId.get('20')?.length, 1);
    assert.equal(countriesByProfileId.get('999'), undefined);

    let matchedPolys = 0;
    const elapsed = measureCpuMs(() => {
      for (let i = 0; i < 10_000; i++) {
        const bucket = countriesByProfileId.get(i % 2 === 0 ? '643' : '25');
        if (bucket) matchedPolys += bucket.length;
      }
    });
    assert.equal(matchedPolys, 65_000);
    assert.ok(elapsed < 50, `O(1) profile lookup exceeded 50ms budget: ${elapsed.toFixed(1)}ms`);

    const overlaysSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/map/drawOverlays.ts'),
      'utf8'
    );
    const mapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'),
      'utf8'
    );
    assert.match(overlaysSrc, /bk\.countriesByProfileId\.get\(/);
    assert.ok(!overlaysSrc.includes('for (const c of bk.countries)'));
    assert.match(mapSrc, /for \(const c of bk\.profiledCountries\)/);
    assert.match(mapSrc, /const winterSnowBand =/);
  });

  it('culls off-theater frontlines via world bboxes and eliminates per-frame landPath cloning (PERF-1)', () => {
    const normandy = projectGlobal(-0.8, 49.4);
    const tokyo = projectGlobal(139.7, 35.7);
    const normandyView = computePointsBBox(
      [
        [normandy[0] - 40, normandy[1] - 30],
        [normandy[0] + 40, normandy[1] + 30],
      ],
      0
    );
    const franceBox = computePointsBBox(
      [projectGlobal(-4, 43), projectGlobal(7, 51)],
      18
    );
    const pacificBox = computePointsBBox(
      [tokyo, projectGlobal(170, 20)],
      18
    );
    assert.equal(bboxesIntersect(franceBox, normandyView), true);
    assert.equal(bboxesIntersect(pacificBox, normandyView), false);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /sampledFrontsCacheRef/);
    assert.match(mapSrc, /fctx\.clip\(bk\.landPath\)/);
    assert.ok(!mapSrc.includes('combinedLand.addPath'), 'Must not clone 50m landPath per camera frame');
  });

  it('hoists per-day country phase resolution, culls military overlays by bbox, and caches battle aura sprites (PERF-2)', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    const entitiesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');

    assert.match(mapSrc, /countryOccCacheRef/);
    assert.match(overlaysSrc, /bboxesIntersect\(item\.bbox,\s*tileViewBox\)/);
    assert.match(overlaysSrc, /bboxesIntersect\(pk\.bbox,\s*tileViewBox\)/);
    assert.match(entitiesSrc, /BATTLE_AURA_SPRITE_CACHE/);
    assert.ok(!entitiesSrc.includes('ctx.createRadialGradient'), 'Battle markers must use cached aura sprites');
  });

  it('maintains single-pass search NFD folding, sub-50ms heatmap profiling, and README test-file parity (PERF-4)', () => {
    const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/searchIndex.ts'), 'utf8');
    const buildKwMatch = searchSrc.match(/function buildNormalizedKeywords[\s\S]*?\n\}/);
    assert.ok(buildKwMatch, 'Expected buildNormalizedKeywords in searchIndex.ts');
    assert.doesNotMatch(
      buildKwMatch[0],
      /\.normalize\('NFD'\)/,
      'buildNormalizedKeywords must reuse single-pass foldDiacriticsLower instead of re-normalizing NFD'
    );

    let bucketSum = 0;
    const heatmapMs = measureCpuMs(() => {
      for (let i = 0; i < 20; i++) {
        bucketSum += buildWarIntensityProfile(BATTLE_EVENTS, 64).length;
      }
    });
    assert.equal(bucketSum, 1280);
    assert.ok(heatmapMs < 100, `Heatmap benchmark exceeded 100ms budget: ${heatmapMs.toFixed(1)}ms`);

    // Verify README test-file count matches disk so documentation stays synchronized
    const testFiles = fs
      .readdirSync(path.resolve(process.cwd(), 'tests'))
      .filter((f) => f.endsWith('.test.ts'));
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    assert.ok(
      readme.includes(`${testFiles.length} Zero-Dependency Test Files`),
      `README.md test file count out of sync with disk (${testFiles.length} *.test.ts files)`
    );
    assert.doesNotMatch(readme, /32 Zero-Dependency Test Files/);
  });

  it('culls off-screen winter snow bands, radial overlays, frontline tiles, and groups post-war zone clips (PERF-5)', () => {
    const london = projectGlobal(-0.12, 51.5);
    const sydney = projectGlobal(151.2, -33.86);
    const snowTopY = projectGlobal(0, 77)[1];
    const snowBotY = projectGlobal(0, 45.5)[1];

    // Southern Hemisphere viewport excludes the Northern Winter snow band
    assert.equal(isVerticalBandVisible(snowTopY, snowBotY, sydney[1] - 60, sydney[1] + 60), false);
    // Negative control: European viewport intersects the Northern Winter snow band
    assert.equal(isVerticalBandVisible(snowTopY, snowBotY, london[1] - 60, london[1] + 60), true);

    // Point-in-bbox culling for radar / UK staging / encirclement pockets
    const europeBox = computePointsBBox([projectGlobal(-10, 35), projectGlobal(30, 60)], 0);
    assert.equal(isPointInBBox(london, europeBox, 12), true);
    assert.equal(isPointInBBox(sydney, europeBox, 12), false);

    // Merged bbox encloses union of constituent boxes and returns null on empty input
    assert.equal(mergeWorldBBoxes([]), null);
    const merged = mergeWorldBBoxes([
      [10, 20, 30, 40],
      [25, 5, 50, 35],
    ]);
    assert.deepEqual(merged, [10, 5, 50, 40]);

    // Source verification: lazy frontCanvas clear, grouped post-war clips, and radial culling
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const overlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(mapSrc, /if \(!tileHasItaly && !tileHasHungary && !tileHasNorthKorea && !tileHasYugo && !tileHasTrack\) continue;/);
    assert.match(mapSrc, /drawClippedZoneGroup\(bk\.germanyPath, bk\.germanyBBox, bk\.postwarGermanyZones\)/);
    assert.match(mapSrc, /isVerticalBandVisible\(winterSnowBand\.snowTopY, winterSnowBand\.snowBotY/);
    assert.match(overlaysSrc, /isPointInBBox\(bk\.radarPt, tileViewBox/);
    assert.match(overlaysSrc, /isPointInBBox\(item\.pt, tileViewBox, rad \+ 4\)/);
  });

  it('caches pattern zoom transforms, memoizes signatures, caches projected units, and avoids hot .map() allocations (PERF-6)', () => {
    // Pattern zoom key stays stable across unchanged zoom and updates on palette or k changes
    const pk1 = buildPatternZoomKey('classic', 2.5);
    const pk2 = buildPatternZoomKey('classic', 2.5);
    assert.equal(pk1, pk2);
    assert.notEqual(pk1, buildPatternZoomKey('colorblind', 2.5));
    assert.notEqual(pk1, buildPatternZoomKey('classic', 3.0));
    // Clamps below 0.75 consistently with applyPatternZoomScale
    assert.equal(buildPatternZoomKey('classic', 0.45), buildPatternZoomKey('classic', 0.75));
    assert.equal(buildPatternZoomKey('classic', Number.NaN), buildPatternZoomKey('classic', 1));

    // Annotation signature builds deterministically without .map()
    assert.equal(buildAnnotationsSignature([]), '');
    const sig = buildAnnotationsSignature([
      { id: 'p1', lon: 2.3, lat: 48.8, color: 'gold', label: 'Paris' },
      { id: 'p2', lon: 13.4, lat: 52.5, color: 'crimson', label: 'Berlin' },
    ]);
    assert.equal(sig, 'p1:2.3:48.8:gold:Paris;p2:13.4:52.5:crimson:Berlin');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const rulerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawRuler.ts'), 'utf8');
    const entitiesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawEntities.ts'), 'utf8');
    assert.match(mapSrc, /if \(patternZoomKeyRef\.current !== nextPatternZoomKey\)/);
    assert.match(mapSrc, /const annotationsSignature = useMemo/);
    assert.match(mapSrc, /const rulerSignature = useMemo/);
    assert.match(mapSrc, /activeUnitIdsRef\.current/);
    assert.match(mapSrc, /worldTrail:/);
    assert.doesNotMatch(rulerSrc, /worldArcs\[i\]\.map\(/);
    assert.doesNotMatch(entitiesSrc, /cachedWps\.map\(/);
  });

  it('isolates timing-sensitive benchmark & fuzz suites from parallel test workers without skipping files (REL-10)', () => {
    const runnerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'scripts/run-tests.mjs'),
      'utf8'
    );
    assert.match(runnerSrc, /TIMING_SENSITIVE_SUITES/);
    assert.match(runnerSrc, /'perfBenchmark\.test\.mjs'/);
    assert.match(runnerSrc, /'securityFuzz\.test\.mjs'/);
    assert.match(runnerSrc, /--test-concurrency=1/);
    assert.match(runnerSrc, /finally\s*\{\s*fs\.rmSync\(outDir/);
    // Negative control: both batches preserve failure exit status and every builtFile enters one batch
    assert.match(runnerSrc, /isolatedFiles\.push\(file\)/);
    assert.match(runnerSrc, /parallelFiles\.push\(file\)/);
    assert.match(runnerSrc, /process\.exit\(exitCode\)/);
  });

  it('keeps README.md synchronized with live quiz, glossary, and Run 2 test-suite counts (PERF-10)', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    const testFiles = fs
      .readdirSync(path.resolve(process.cwd(), 'tests'))
      .filter((f) => f.endsWith('.test.ts'));
    assert.ok(
      readme.includes(`${QUIZ_QUESTIONS.length}-Question WWII Strategy Quiz`),
      `README.md must list ${QUIZ_QUESTIONS.length}-Question WWII Strategy Quiz`
    );
    assert.ok(
      readme.includes(`${WWII_GLOSSARY.length}-Term Searchable WWII Key Terms Glossary`),
      `README.md must list ${WWII_GLOSSARY.length}-Term Searchable WWII Key Terms Glossary`
    );
    assert.ok(
      readme.includes(`${testFiles.length} Zero-Dependency Test Files (373 Tests)`),
      `README.md must list ${testFiles.length} Zero-Dependency Test Files (373 Tests)`
    );
    // Negative controls: no stale pre-Run-3 counts remain
    assert.doesNotMatch(readme, /28-Question WWII Strategy Quiz/);
    assert.doesNotMatch(readme, /\(201 Tests\)/);
    assert.doesNotMatch(readme, /\(269 Tests\)/);
  });

  it('locks in Wave 2 hot-path benchmarks for static idle skip, lazy era cache, world-space hit-tests, and annotation projection caching (Loop 180)', () => {
    // 1. 10,000 static idle-frame skip decisions
    let skipped = 0;
    const idleMs = measureCpuMs(() => {
      for (let i = 0; i < 10_000; i++) {
        if (
          shouldSkipStaticCanvasFrame({
            reducedMotion: false,
            hasActiveAnimations: i % 10 === 0,
            isFlying: false,
            trackingMoved: false,
            springsSettled: true,
            staticSig: 'sig-1944-06-06',
            lastStaticSig: 'sig-1944-06-06',
          })
        ) {
          skipped++;
        }
      }
    });
    assert.equal(skipped, 9_000, 'Idle normal-mode frames with zero animations should skip cleanly');
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: false,
        hasActiveAnimations: false,
        isFlying: true,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig',
        lastStaticSig: 'sig',
      }),
      false,
      'Negative control: flying camera must never skip frames'
    );
    assert.ok(idleMs < 60, `Static idle-frame check exceeded 60ms CPU budget: ${idleMs.toFixed(1)}ms`);

    // 2. 50,000 lazy era cache lookups across 5 keys (builder called once per unique key)
    let buildCalls = 0;
    const getEra = createLazyEraCache<string, { id: string }>((era) => {
      buildCalls++;
      return { id: era };
    });
    const keys = ['pre1939', 'splitCzech', 'postBessarabia', 'wartime', 'postwar'];
    let refMatches = 0;
    const firstRefs = keys.map((k) => getEra(k));
    const eraMs = measureCpuMs(() => {
      for (let i = 0; i < 50_000; i++) {
        const idx = i % keys.length;
        if (getEra(keys[idx]) === firstRefs[idx]) refMatches++;
      }
    });
    assert.equal(buildCalls, 5, 'Lazy era cache must build each era exactly once');
    assert.equal(refMatches, 50_000);
    // Negative control: distinct key triggers exactly one additional build
    assert.equal(getEra('extraEra').id, 'extraEra');
    assert.equal(buildCalls, 6);
    assert.ok(eraMs < 80, `Lazy era cache exceeded 80ms CPU budget: ${eraMs.toFixed(1)}ms`);

    // 3. 5,000 pointer queries against lazy worldPolyline & worldPolygon hit targets
    const worldTargets: HitTarget[] = Array.from({ length: 40 }, (_, i) => {
      const baseX = (i % 8) * 120 + 60;
      const baseY = Math.floor(i / 8) * 100 + 60;
      if (i % 2 === 0) {
        return {
          kind: 'naval',
          x: baseX,
          y: baseY,
          r: 12,
          label: `Route-${i}`,
          sub: 'Bench',
          entity: null,
          worldPolyline: [
            [baseX - 30, baseY],
            [baseX, baseY + 12],
            [baseX + 30, baseY - 6],
          ],
          worldTransform: { tx: 20, ty: 10, k: 1.5, shift: 0 },
        };
      }
      return {
        kind: 'postwar_zone',
        x: baseX,
        y: baseY,
        r: 10,
        label: `Zone-${i}`,
        sub: 'Bench',
        entity: null,
        worldPolygon: [
          [baseX - 24, baseY - 20],
          [baseX + 24, baseY - 20],
          [baseX + 24, baseY + 20],
          [baseX - 24, baseY + 20],
        ],
        worldTransform: { tx: 20, ty: 10, k: 1.5, shift: 0 },
      };
    });
    let polylineHits = 0;
    let polygonHits = 0;
    const worldHitMs = measureCpuMs(() => {
      for (let i = 0; i < 5_000; i++) {
        const res = pickBestHitTarget(worldTargets, (i * 41) % 1400, (i * 29) % 800);
        if (res?.kind === 'naval') polylineHits++;
        else if (res?.kind === 'postwar_zone') polygonHits++;
      }
    });
    assert.ok(polylineHits > 0, 'Lazy worldPolyline hit targets must resolve pointer hits');
    assert.ok(polygonHits > 0, 'Lazy worldPolygon hit targets must resolve pointer hits');
    assert.equal(
      pickBestHitTarget(worldTargets, -500, -500),
      null,
      'Negative control: out-of-bounds pointer must miss all lazy world-space targets'
    );
    assert.ok(worldHitMs < 250, `Lazy world-space hit-testing exceeded 250ms budget: ${worldHitMs.toFixed(1)}ms`);

    // 4. 10,000 annotation world projection cache lookups
    const deckA: MapAnnotation[] = Array.from({ length: 30 }, (_, i) => ({
      id: `bench-ann-${i}`,
      lon: -10 + i * 3.5,
      lat: 35 + (i % 10) * 2.1,
      label: `Pin ${i}`,
      color: 'gold',
      dateISO: '1944-06-06',
      createdAt: 1_700_000_000_000 + i,
    }));
    const firstProj = getCachedAnnotationWorldPts(deckA);
    let sameRefCount = 0;
    const annMs = measureCpuMs(() => {
      for (let i = 0; i < 10_000; i++) {
        if (getCachedAnnotationWorldPts(deckA) === firstProj) sameRefCount++;
      }
    });
    assert.equal(sameRefCount, 10_000, 'Unchanged annotations reference must hit projection cache');
    // Negative control: distinct annotations array recomputes fresh projected coordinates
    const deckB: MapAnnotation[] = [...deckA];
    assert.notEqual(getCachedAnnotationWorldPts(deckB), firstProj);
    assert.ok(annMs < 60, `Annotation projection cache exceeded 60ms CPU budget: ${annMs.toFixed(1)}ms`);

    // 5. Source invariants locking in Wave 2 architectural wins
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const bakedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const minimapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    assert.match(mapSrc, /shouldSkipStaticCanvasFrame\(/);
    assert.match(mapSrc, /frontCanvasRef\.current\.width = 0/);
    assert.match(mapSrc, /viewportNotifyRef=\{minimapNotifyRef\}/);
    assert.match(bakedSrc, /createLazyEraCache/);
    assert.match(bakedSrc, /ironCurtainBBox/);
    assert.match(bakedSrc, /korea38BBox/);
    assert.match(minimapSrc, /viewportNotifyRef/);
  });
});
