import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeSparklineDayFromFraction,
  stepSparklineDayForKey,
} from '../src/components/TelemetryBar';
import { computeMinimapWorldCoords } from '../src/components/TacticalMinimap';
import { MAX_DAY, MIN_DAY } from '../src/utils/time';
import { WORLD_H, WORLD_W } from '../src/map/projection';

describe('InteractiveSparkline scrubbing & keyboard slider helpers (FUNC-4)', () => {
  it('clamps out-of-range and non-finite fractions cleanly into [MIN_DAY, MAX_DAY]', () => {
    assert.equal(computeSparklineDayFromFraction(0), MIN_DAY);
    assert.equal(computeSparklineDayFromFraction(1), MAX_DAY);
    assert.equal(computeSparklineDayFromFraction(-0.4), MIN_DAY);
    assert.equal(computeSparklineDayFromFraction(1.8), MAX_DAY);
    assert.equal(computeSparklineDayFromFraction(Number.NaN), MIN_DAY);
    const mid = computeSparklineDayFromFraction(0.5);
    assert.ok(mid > MIN_DAY && mid < MAX_DAY);
  });

  it('steps days deterministically on Arrow, Shift+Arrow, PageUp/Down, Home, and End', () => {
    const mid = Math.round((MIN_DAY + MAX_DAY) / 2);
    assert.equal(stepSparklineDayForKey(mid, 'ArrowLeft', false), mid - 7);
    assert.equal(stepSparklineDayForKey(mid, 'ArrowRight', false), mid + 7);
    assert.equal(stepSparklineDayForKey(mid, 'ArrowLeft', true), mid - 30);
    assert.equal(stepSparklineDayForKey(mid, 'ArrowRight', true), mid + 30);
    assert.equal(stepSparklineDayForKey(mid, 'PageDown', false), mid - 30);
    assert.equal(stepSparklineDayForKey(mid, 'PageUp', false), mid + 30);
    assert.equal(stepSparklineDayForKey(mid, 'Home', false), MIN_DAY);
    assert.equal(stepSparklineDayForKey(mid, 'End', false), MAX_DAY);
    assert.equal(stepSparklineDayForKey(MIN_DAY + 2, 'ArrowLeft', false), MIN_DAY);
    assert.equal(stepSparklineDayForKey(MAX_DAY - 2, 'ArrowRight', false), MAX_DAY);
    assert.equal(stepSparklineDayForKey(mid, 'Enter', false), null);
    assert.equal(stepSparklineDayForKey(mid, ' ', false), null);
  });
});

describe('TacticalMinimap pointer coordinate clamping (FUNC-4)', () => {
  it('maps normalized canvas coordinates to world coordinates and clamps overshoots', () => {
    assert.deepEqual(computeMinimapWorldCoords(0, 0, 176, 88), { wx: 0, wy: 0 });
    assert.deepEqual(computeMinimapWorldCoords(176, 88, 176, 88), { wx: WORLD_W, wy: WORLD_H });
    assert.deepEqual(computeMinimapWorldCoords(-50, 200, 176, 88), { wx: 0, wy: WORLD_H });
    assert.deepEqual(computeMinimapWorldCoords(500, -10, 176, 88), { wx: WORLD_W, wy: 0 });
    assert.deepEqual(computeMinimapWorldCoords(Number.NaN, Number.NaN, 0, 0), {
      wx: WORLD_W * 0.5,
      wy: WORLD_H * 0.5,
    });
  });

  it('uses Pointer Events with capture and touch-none instead of mouse-only handlers', () => {
    const telemetrySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
      'utf8'
    );
    const minimapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TacticalMinimap.tsx'),
      'utf8'
    );

    assert.doesNotMatch(telemetrySrc, /\bonMouseDown\b|\bonMouseMove\b/);
    assert.doesNotMatch(minimapSrc, /\bonMouseDown\b|\bonMouseMove\b/);
    assert.match(telemetrySrc, /onPointerDown/);
    assert.match(telemetrySrc, /setPointerCapture/);
    assert.match(telemetrySrc, /touch-none/);
    assert.match(telemetrySrc, /role=\{onScrubDay \? 'slider' : 'img'\}/);
    assert.match(telemetrySrc, /aria-valuetext=/);
    assert.match(minimapSrc, /onPointerDown/);
    assert.match(minimapSrc, /setPointerCapture/);
    assert.match(minimapSrc, /touch-none/);
  });

  it('guards ResizeObserver, prevents stroke distortion via non-scaling-stroke, and bounds TelemetryBar height (USE-21)', () => {
    const telemetrySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TelemetryBar.tsx'),
      'utf8'
    );
    assert.match(telemetrySrc, /typeof ResizeObserver !== 'undefined'/);
    const nonScalingCount = (telemetrySrc.match(/vectorEffect="non-scaling-stroke"/g) || []).length;
    assert.ok(nonScalingCount >= 3, `Expected >=3 non-scaling-stroke SVG elements, found ${nonScalingCount}`);
    assert.match(telemetrySrc, /max-h-\[45vh\] overflow-y-auto/);
  });
});
