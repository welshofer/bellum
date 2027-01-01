import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  D3_TRANSITION_END_EVENTS,
  computeOceanBufferSize,
  resolveZoomTransitionDuration,
} from '../src/map/projection';
import {
  buildMinimapViewportSignature,
  buildStaticFrameSignature,
  buildUnitSampleCacheKey,
  computeSpringAlpha,
  createLazyEraCache,
  pruneSpringOffsets,
  resetCanvasCacheKeys,
  resetPerfCounters,
  shouldSkipStaticCanvasFrame,
} from '../src/utils/perfUtils';
import { buildRulerPointsKey, getCachedRulerGeometry } from '../src/map/drawRuler';
import { getCachedAnnotationWorldPts } from '../src/map/drawAnnotations';
import { createAnnotation } from '../src/utils/annotations';
import { LayerVisibility } from '../src/types/ww2';

const BASE_LAYERS: LayerVisibility = {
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

describe('render cache keys & adaptive frame pacing helpers', () => {
  it('generates identical signatures for identical idle frames and changes on any visual mutation', () => {
    const base = {
      day: 4660,
      tx: 120.5,
      ty: -45.2,
      k: 2.5,
      width: 1440,
      height: 900,
      dpr: 2,
      palette: 'classic' as const,
      layers: BASE_LAYERS,
      selected: null,
      hoverCountryId: null,
      showAxisPeak: false,
      ghostBenchmark: 'peak-1942' as const,
      presentationMode: false,
      rulerActive: false,
      rulerPointCount: 0,
    };

    const sig1 = buildStaticFrameSignature(base);
    const sig2 = buildStaticFrameSignature({ ...base });
    assert.equal(sig1, sig2);

    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, day: 4661 }));
    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, hoverCountryId: '276' }));
    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, palette: 'colorblind' }));
    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, layers: { ...BASE_LAYERS, airWar: false } }));
    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, showAxisPeak: true }));
    assert.notEqual(sig1, buildStaticFrameSignature({ ...base, rulerActive: true, rulerPointCount: 2 }));
  });

  it('invalidates unit sampling cache key on day or naval/air layer toggles', () => {
    const k1 = buildUnitSampleCacheKey(4660, BASE_LAYERS);
    const k2 = buildUnitSampleCacheKey(4660, BASE_LAYERS);
    assert.equal(k1, k2);
    assert.notEqual(k1, buildUnitSampleCacheKey(4660.25, BASE_LAYERS));
    assert.notEqual(k1, buildUnitSampleCacheKey(4660, { ...BASE_LAYERS, navalWar: false }));
  });

  it('memoizes projected ruler geometry across identical waypoints and invalidates on edits', () => {
    const pts: [number, number][] = [
      [-0.12, 51.5],
      [13.4, 52.52],
    ];
    const g1 = getCachedRulerGeometry(pts);
    const g2 = getCachedRulerGeometry([
      [-0.12, 51.5],
      [13.4, 52.52],
    ]);
    assert.strictEqual(g1, g2, 'identical waypoints must return exact cached geometry instance');
    assert.equal(g1.worldArcs.length, 1);
    assert.equal(g1.worldArcs[0].length, 29);
    assert.equal(g1.worldPins.length, 2);

    const g3 = getCachedRulerGeometry([
      [-0.12, 51.5],
      [37.62, 55.75],
    ]);
    assert.notStrictEqual(g1, g3);
    assert.notEqual(buildRulerPointsKey(pts), g3.key);
  });

  it('invalidates static frame signature when annotation or ruler content changes at identical count', () => {
    const base = {
      day: 4660,
      tx: 120.5,
      ty: -45.2,
      k: 2.5,
      width: 1440,
      height: 900,
      dpr: 2,
      palette: 'classic' as const,
      layers: BASE_LAYERS,
      selected: null,
      hoverCountryId: null,
      showAxisPeak: false,
      ghostBenchmark: 'peak-1942' as const,
      presentationMode: false,
      rulerActive: true,
      rulerPointCount: 2,
      rulerSignature: '0,0;10,10',
      annotationCount: 1,
      annotationsSignature: 'p1:2.3:48.8:gold:Paris',
    };
    const s1 = buildStaticFrameSignature(base);
    const sPinReplaced = buildStaticFrameSignature({
      ...base,
      annotationsSignature: 'p2:13.4:52.5:crimson:Berlin',
    });
    const sRulerMoved = buildStaticFrameSignature({
      ...base,
      rulerSignature: '0,0;20,20',
    });
    assert.notEqual(s1, sPinReplaced);
    assert.notEqual(s1, sRulerMoved);
  });

  it('produces stable minimap viewport signatures when stationary and invalidates on pan/zoom (PERF-2)', () => {
    const vp = { wx: 412.34, wy: 188.62, ww: 640.0, wh: 360.0 };
    assert.equal(
      buildMinimapViewportSignature(vp),
      buildMinimapViewportSignature({ wx: 412.34, wy: 188.62, ww: 640.0, wh: 360.0 })
    );
    assert.notEqual(
      buildMinimapViewportSignature(vp),
      buildMinimapViewportSignature({ ...vp, wx: 413.0 })
    );
    assert.notEqual(
      buildMinimapViewportSignature(vp),
      buildMinimapViewportSignature({ ...vp, ww: 500.0 })
    );

    const minimapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'),
      'utf8'
    );
    assert.match(minimapSrc, /buildMinimapViewportSignature/);
    assert.match(minimapSrc, /visibilitychange/);
    assert.match(minimapSrc, /document\.hidden/);
  });

  it('prunes inactive unit spring offsets and resets all offsets on large timeline leaps (PERF-2)', () => {
    const springs = new Map<string, { dx: number; dy: number }>([
      ['u-active', { dx: 12, dy: -4 }],
      ['u-retired', { dx: -20, dy: 15 }],
    ]);

    const didResetSmall = pruneSpringOffsets(springs, new Set(['u-active']), 2);
    assert.equal(didResetSmall, false);
    assert.equal(springs.has('u-active'), true);
    assert.equal(springs.has('u-retired'), false);

    const didResetJump = pruneSpringOffsets(springs, new Set(['u-active']), 90);
    assert.equal(didResetJump, true);
    assert.equal(springs.size, 0);

    springs.set('u-back', { dx: 5, dy: 5 });
    const didResetBackJump = pruneSpringOffsets(springs, new Set(['u-back']), -45);
    assert.equal(didResetBackJump, true);
    assert.equal(springs.size, 0);
  });

  it('normalizes spring damping across 60Hz/120Hz frame rates and snaps instantaneously in reducedMotion (STAB-5)', () => {
    const a60 = computeSpringAlpha(1000 / 60, 0.14, false);
    assert.ok(Math.abs(a60 - 0.14) < 1e-6);

    // Two 120Hz steps must converge to the exact same position as one 60Hz step
    const a120 = computeSpringAlpha(1000 / 120, 0.14, false);
    let pos120 = 0;
    pos120 += (100 - pos120) * a120;
    pos120 += (100 - pos120) * a120;
    const pos60 = 100 * a60;
    assert.ok(Math.abs(pos120 - pos60) < 1e-6, `Expected 120Hz convergence ${pos120} == 60Hz ${pos60}`);

    // Reduced-motion snaps instantaneously (alpha = 1)
    assert.equal(computeSpringAlpha(1000 / 60, 0.14, true), 1);
    assert.equal(computeSpringAlpha(1000 / 120, 0.24, true), 1);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /if \(trackedId && !isFlyingRef\.current\)/);
    assert.match(mapSrc, /if \(isInitialTarget \|\| stateRef\.current\.reducedMotion\)/);
  });

  it('tracks winterPillTopPx in static frame signatures and resets Perf HUD counters across visibility changes (REL-1)', () => {
    const base = {
      day: 4660,
      tx: 120.5,
      ty: -45.2,
      k: 2.5,
      width: 1440,
      height: 900,
      dpr: 2,
      palette: 'classic' as const,
      layers: BASE_LAYERS,
      selected: null,
      hoverCountryId: null,
      showAxisPeak: false,
      ghostBenchmark: 'peak-1942' as const,
      presentationMode: false,
      rulerActive: false,
      rulerPointCount: 0,
      winterPillTopPx: 64,
    };
    const sTop = buildStaticFrameSignature(base);
    const sShifted = buildStaticFrameSignature({ ...base, winterPillTopPx: 130 });
    assert.notEqual(sTop, sShifted, 'winterPillTopPx change must invalidate reduced-motion idle frame cache');

    const counters = { frames: 42, totalRenderMs: 210, frontHits: 38, frontTotal: 40, lastFlushMs: 12345 };
    resetPerfCounters(counters);
    assert.deepEqual(counters, { frames: 0, totalRenderMs: 0, frontHits: 0, frontTotal: 0, lastFlushMs: 0 });

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /IDLE \(REDUCED MOTION\)/);
    assert.match(mapSrc, /resetPerfCounters\(perfStatsRef\.current\)/);
  });

  it('invalidates all offscreen canvas cache keys on remount/reallocation and lazily recreates hitCtxRef (STAB-9)', () => {
    const cacheRefs = {
      ocean: { current: 'obsidian|1440x900' },
      worldBase: { current: '1942|obsidian|classic' },
      front: { current: '4660|120|45' },
      frontHasContent: { current: true },
      lastStaticSig: { current: '4660|sig' },
    };
    resetCanvasCacheKeys(cacheRefs);
    assert.equal(cacheRefs.ocean.current, '');
    assert.equal(cacheRefs.worldBase.current, '');
    assert.equal(cacheRefs.front.current, '');
    assert.equal(cacheRefs.frontHasContent.current, false);
    assert.equal(cacheRefs.lastStaticSig.current, '');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /if \(!worldBaseCanvasRef\.current\) \{[\s\S]*?worldBaseCacheKeyRef\.current = '';/);
    assert.match(mapSrc, /resetCanvasCacheKeys\(\{/);
    assert.match(mapSrc, /const ensureHitCtx = useCallback/);
    assert.match(mapSrc, /const findCountryAtScreen[\s\S]{0,160}ensureHitCtx\(\)/);
    assert.match(mapSrc, /const findPostWarZoneAtScreen[\s\S]{0,120}ensureHitCtx\(\)/);
  });

  it('clears isFlyingRef on D3 transition cancel, guards handleZoomBy/dblclick, and snaps reducedMotion synchronously (STAB-10)', () => {
    assert.equal(D3_TRANSITION_END_EVENTS, 'end interrupt cancel');
    assert.equal(resolveZoomTransitionDuration(280, false), 280);
    assert.equal(resolveZoomTransitionDuration(280, true), 0);
    assert.equal(resolveZoomTransitionDuration(-10, false), 0);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.doesNotMatch(mapSrc, /\.on\('end interrupt'\s*,/);
    const cancelListeners = mapSrc.match(/\.on\(D3_TRANSITION_END_EVENTS,/g) || [];
    assert.equal(cancelListeners.length, 3, 'targetCamera, handleZoomBy, and handleDoubleClick must handle cancel');
    assert.match(mapSrc, /const handleZoomBy[\s\S]*?if \(dur === 0\)[\s\S]*?zoomBehaviorRef\.current\.scaleBy/);
    assert.match(mapSrc, /const handleDoubleClick[\s\S]*?if \(dur === 0\)[\s\S]*?zoomBehaviorRef\.current\.transform/);
  });

  it('sizes oceanCache at half CSS resolution for >90% VRAM savings and recovers on contextrestored (PERF-7)', () => {
    const hd = computeOceanBufferSize(1920, 1080);
    assert.deepEqual(hd, { width: 960, height: 540, scale: 0.5 });
    // Compare against 4K DPR=2 main buffer (3840*2160*4 = 33.17 MB) vs half-res (960*540*4 = 2.07 MB)
    const fullBytes = 3840 * 2160 * 4;
    const halfBytes = hd.width * hd.height * 4;
    assert.ok(halfBytes <= fullBytes * 0.07, `Expected >93% VRAM savings, got ${halfBytes}/${fullBytes}`);

    // Negative control: tiny or invalid dimensions clamp safely to >= 64px without NaN
    const tiny = computeOceanBufferSize(40, 20);
    assert.equal(tiny.width, 64);
    assert.equal(tiny.height, 64);
    const bad = computeOceanBufferSize(Number.NaN, -50);
    assert.equal(bad.width, 64);
    assert.equal(bad.height, 64);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /computeOceanBufferSize\(sz\.width, sz\.height\)/);
    assert.match(mapSrc, /ctx\.drawImage\(oceanCanvasRef\.current, 0, 0, targetW, targetH\)/);
    assert.match(mapSrc, /addEventListener\('contextrestored', handleContextRestored\)/);
    assert.match(mapSrc, /removeEventListener\('contextrestored', handleContextRestored\)/);
    assert.match(mapSrc, /rebuildPatterns\(stateRef\.current\.palette\)/);
  });

  it('restarts rAF after context loss recovery and binds zoomControlRef in useEffect (Loop 166)', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /addEventListener\('contextlost', handleContextLost\)/);
    assert.match(mapSrc, /removeEventListener\('contextlost', handleContextLost\)/);
    assert.match(
      mapSrc,
      /const handleContextRestored = \(\) => \{[\s\S]*?consecutiveNullCtx = 0;[\s\S]*?if \(!document\.hidden && !isDisposed && rafId === 0\) \{\s*rafId = requestAnimationFrame\(render\);/
    );
    assert.match(
      mapSrc,
      /useEffect\(\(\) => \{\s*if \(!zoomControlRef\) return;\s*zoomControlRef\.current = \{ zoomBy: handleZoomBy \};/
    );
  });

  it('skips redundant 60fps redraws in normal mode when calm static frames have zero visible animations (Loop 172)', () => {
    // Calm static frame in normal mode skips redraw
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: false,
        hasActiveAnimations: false,
        isFlying: false,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig-1',
        lastStaticSig: 'sig-1',
      }),
      true
    );
    // Negative controls: active animations in normal mode, flyTo, tracking, unsettled springs, or changed sig must redraw
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: false,
        hasActiveAnimations: true,
        isFlying: false,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig-1',
        lastStaticSig: 'sig-1',
      }),
      false
    );
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: true,
        hasActiveAnimations: true,
        isFlying: false,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig-1',
        lastStaticSig: 'sig-1',
      }),
      true,
      'Reduced motion still skips static frames even when animations exist'
    );
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: false,
        hasActiveAnimations: false,
        isFlying: true,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig-1',
        lastStaticSig: 'sig-1',
      }),
      false
    );
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: false,
        hasActiveAnimations: false,
        isFlying: false,
        trackingMoved: false,
        springsSettled: true,
        staticSig: 'sig-2',
        lastStaticSig: 'sig-1',
      }),
      false
    );

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /shouldSkipStaticCanvasFrame\(/);
    assert.match(mapSrc, /lastFrameHasAnimationsRef\.current = frameHasAnimations;/);
  });

  it('releases frontCanvas VRAM when frontlines are OFF and avoids double land fill when showPolitical is OFF (Loop 173)', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(
      mapSrc,
      /if \(ly\.frontlines\) \{\s*if \(!frontCanvasRef\.current\) frontCanvasRef\.current = document\.createElement\('canvas'\);/
    );
    assert.match(
      mapSrc,
      /else if \(frontCanvasRef\.current\) \{\s*frontCanvasRef\.current\.width = 0;\s*frontCanvasRef\.current\.height = 0;\s*frontCanvasRef\.current = null;/
    );

    const worldBaseSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawWorldBase.ts'), 'utf8');
    assert.match(
      worldBaseSrc,
      /wb\.fillStyle = showPolitical \? theme\.landBase : theme\.nonPoliticalLand;\s*wb\.fill\(bk\.landPath\);/
    );
    const landFillMatches = worldBaseSrc.match(/wb\.fill\(bk\.landPath\)/g) || [];
    assert.equal(landFillMatches.length, 1, 'drawWorldBase should fill bk.landPath exactly once');
  });

  it('builds historical border meshes lazily on demand per era via createLazyEraCache (Loop 174)', () => {
    const built: string[] = [];
    const getMesh = createLazyEraCache<'pre1939' | 'wartime' | 'postwar', string>((era) => {
      built.push(era);
      return `mesh:${era}`;
    });
    assert.equal(built.length, 0, 'Cold start builds zero border meshes before first request');
    assert.equal(getMesh('pre1939'), 'mesh:pre1939');
    assert.equal(getMesh('pre1939'), 'mesh:pre1939');
    assert.deepEqual(built, ['pre1939'], 'Repeated lookups hit cache without rebuilding');
    assert.equal(getMesh('wartime'), 'mesh:wartime');
    assert.deepEqual(built, ['pre1939', 'wartime']);

    const bakedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(bakedSrc, /createLazyEraCache<HistoricalBorderEra, Path2D>/);
    assert.match(mapSrc, /bk\.getBorderMesh\(borderEra\)/);
  });

  it('bbox-culls per-river, Iron Curtain, and Korea 38th Parallel strokes per tile (Loop 175)', () => {
    const bakedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/bakedAtlas.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(bakedSrc, /const rivers = MAJOR_RIVERS\.map\(/);
    assert.match(bakedSrc, /const ironCurtainBBox = computePointsBBox\(/);
    assert.match(bakedSrc, /const korea38BBox = computePointsBBox\(/);
    assert.match(mapSrc, /bboxesIntersect\(bk\.ironCurtainBBox, tileViewBox\)/);
    assert.match(mapSrc, /bboxesIntersect\(bk\.korea38BBox, tileViewBox\)/);
    assert.match(mapSrc, /bboxesIntersect\(river\.bbox, tileViewBox\)/);
  });

  it('memoizes annotation world projections and airborne drop origins without per-frame allocations (Loop 176)', () => {
    const pins = [createAnnotation({ lon: 2.35, lat: 48.86, label: 'Paris', dateISO: '1944-06-06', index: 1 })];
    const pts1 = getCachedAnnotationWorldPts(pins);
    const pts2 = getCachedAnnotationWorldPts(pins);
    assert.equal(pts1, pts2, 'Unchanged annotations array must return identical cached worldPts reference');
    const nextPins = [...pins];
    assert.notEqual(getCachedAnnotationWorldPts(nextPins), pts1, 'New annotations array invalidates worldPts cache');

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const ovSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawOverlays.ts'), 'utf8');
    assert.match(mapSrc, /item\.worldDropOrigin/);
    assert.doesNotMatch(ovSrc, /pts\.map\(\(p\) => toScreenShift\(p, shift\)\)/);
  });

  it('pushes viewport updates directly from EuropeMap to TacticalMinimap without idle polling timers (Loop 177)', () => {
    const miniSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(miniSrc, /const usePushSync = Boolean\(viewportNotifyRef\);/);
    assert.match(miniSrc, /if \(usePushSync \|\| cancelled/);
    assert.match(miniSrc, /viewportNotifyRef\.current = draw;/);
    assert.match(mapSrc, /viewportNotifyRef=\{minimapNotifyRef\}/);
    assert.match(mapSrc, /minimapNotifyRef\.current\?\.\(\)/);
  });

  it('invalidates static frame signatures on left/right sidebar toggles and bottomClearancePx changes (Loop 267)', () => {
    const base = {
      day: 4660,
      tx: 120.5,
      ty: -45.2,
      k: 2.5,
      width: 1440,
      height: 900,
      dpr: 2,
      palette: 'classic' as const,
      layers: BASE_LAYERS,
      selected: null,
      hoverCountryId: null,
      showAxisPeak: false,
      ghostBenchmark: 'peak-1942' as const,
      presentationMode: false,
      rulerActive: false,
      rulerPointCount: 0,
      leftPanelVisible: true,
      rightPanelVisible: true,
      bottomClearancePx: 126,
    };

    const sBase = buildStaticFrameSignature(base);
    assert.notEqual(sBase, buildStaticFrameSignature({ ...base, leftPanelVisible: false }));
    assert.notEqual(sBase, buildStaticFrameSignature({ ...base, rightPanelVisible: false }));
    assert.notEqual(sBase, buildStaticFrameSignature({ ...base, bottomClearancePx: 268 }));

    // Negative control: identical layout margins preserve idle frame skip
    assert.equal(
      shouldSkipStaticCanvasFrame({
        reducedMotion: true,
        hasActiveAnimations: false,
        isFlying: false,
        trackingMoved: false,
        springsSettled: true,
        staticSig: buildStaticFrameSignature({ ...base }),
        lastStaticSig: sBase,
      }),
      true
    );

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /leftPanelVisible:\s*stateRef\.current\.leftPanelVisible/);
    assert.match(mapSrc, /rightPanelVisible:\s*stateRef\.current\.rightPanelVisible/);
    assert.match(mapSrc, /bottomClearancePx:\s*stateRef\.current\.bottomClearancePx/);
  });

  it('shuts down esbuild service via await stop() and guarantees .test-dist cleanup on build failure (Loop 271)', async () => {
    const esbuild = await import('esbuild');
    assert.equal(typeof esbuild.stop, 'function');
    const bundled = await esbuild.build({
      stdin: { contents: 'export const ok = 42;', loader: 'ts' },
      bundle: false,
      write: false,
      format: 'esm',
    });
    assert.equal(bundled.outputFiles.length, 1);
    await esbuild.stop();

    const runnerSrc = fs.readFileSync(path.resolve(process.cwd(), 'scripts/run-tests.mjs'), 'utf8');
    assert.match(runnerSrc, /import\s*\{\s*build,\s*stop\s*\}\s*from\s*'esbuild';/);
    assert.match(
      runnerSrc,
      /try\s*\{\s*await build\(\{[\s\S]*?\}\);\s*\}\s*finally\s*\{\s*await stop\(\);\s*\}/
    );

    // Outer try/finally must wrap outDir creation and build() so .test-dist is removed even if build() throws
    const outerTryIdx = runnerSrc.indexOf('let exitCode = 0;');
    const mkdirIdx = runnerSrc.indexOf('fs.mkdirSync(outDir');
    const buildIdx = runnerSrc.indexOf('await build(');
    const stopIdx = runnerSrc.indexOf('await stop();');
    const finalRmIdx = runnerSrc.lastIndexOf('fs.rmSync(outDir, { recursive: true, force: true });');
    assert.ok(outerTryIdx > 0 && mkdirIdx > outerTryIdx && buildIdx > mkdirIdx && stopIdx > buildIdx && finalRmIdx > stopIdx);

    // Negative control: test concurrency flags and exit code propagation stay intact
    assert.match(runnerSrc, /'--test-concurrency=4'/);
    assert.match(runnerSrc, /'--test-concurrency=1'/);
    assert.match(runnerSrc, /process\.exit\(exitCode\);/);
  });

  it('invalidates buildStaticFrameSignature on open TelemetryBar changes and lifts latitude ticks via controlsBottomPx (Loop 298)', () => {
    const base = {
      day: 4660,
      tx: 120,
      ty: -45,
      k: 2.0,
      width: 1440,
      height: 900,
      dpr: 2,
      palette: 'classic' as const,
      layers: BASE_LAYERS,
      selected: null,
      hoverCountryId: null,
      showAxisPeak: false,
      ghostBenchmark: 'peak-1942' as const,
      presentationMode: false,
      rulerActive: false,
      rulerPointCount: 0,
      leftPanelVisible: true,
      rightPanelVisible: true,
      bottomClearancePx: 126,
      telemetryOpen: false,
      telemetryHeight: 122,
    };

    const closed1 = buildStaticFrameSignature(base);
    // Negative control: telemetryHeight changes while drawer is closed do not cause redundant redraws
    const closed2 = buildStaticFrameSignature({ ...base, telemetryHeight: 240 });
    assert.equal(closed1, closed2);

    // Opening TelemetryBar or resizing it while open invalidates the static frame signature
    const open1 = buildStaticFrameSignature({ ...base, telemetryOpen: true, telemetryHeight: 122 });
    const open2 = buildStaticFrameSignature({ ...base, telemetryOpen: true, telemetryHeight: 240 });
    assert.notEqual(closed1, open1);
    assert.notEqual(open1, open2);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /telemetryOpen:\s*stateRef\.current\.telemetryOpen/);
    assert.match(mapSrc, /telemetryHeight:\s*stateRef\.current\.telemetryHeight/);
    assert.match(
      mapSrc,
      /const tickBottomEdge = sz\.height - Math\.max\(126, stateRef\.current\.controlsBottomPx\) - 10;/
    );
  });
});
