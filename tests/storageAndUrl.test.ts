import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { safeParseJSON } from '../src/utils/storage';
import { buildAtlasShareUrl, parseAtlasUrlParams } from '../src/utils/urlState';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

describe('safe storage JSON parser', () => {
  it('returns fallback for invalid or missing JSON', () => {
    assert.deepEqual(safeParseJSON(null, { a: 1 }), { a: 1 });
    assert.deepEqual(safeParseJSON('{broken', { a: 1 }), { a: 1 });
  });

  it('strips prototype pollution keys cleanly', () => {
    const malicious = '{"ok":true,"__proto__":{"polluted":true},"constructor":{"bad":1},"nested":{"prototype":{"x":1},"val":42}}';
    const parsed = safeParseJSON<Record<string, unknown>>(malicious, {});
    assert.equal(parsed.ok, true);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'constructor'), false);
    assert.deepEqual(parsed.nested, { val: 42 });
  });

  it('enforces custom validators', () => {
    const isNum = (v: unknown): v is number => typeof v === 'number' && v >= 0;
    assert.equal(safeParseJSON('12', 0, isNum), 12);
    assert.equal(safeParseJSON('-5', 0, isNum), 0);
    assert.equal(safeParseJSON('"hello"', 0, isNum), 0);
  });
});

describe('URL state parsing & serialization', () => {
  it('parses valid share parameters accurately', () => {
    const parsed = parseAtlasUrlParams('?date=1944-06-06&cam=west-uk&peak=1&stats=1');
    assert.equal(parsed.day, parseDateToDay('1944-06-06'));
    assert.equal(parsed.cam?.id, 'west-uk');
    assert.equal(parsed.peak, true);
    assert.equal(parsed.ghostBenchmark, 'peak-1942');
    assert.equal(parsed.stats, true);

    const parsedGhost = parseAtlasUrlParams('?date=1945-04-01&ghost=dday-1944');
    assert.equal(parsedGhost.peak, true);
    assert.equal(parsedGhost.ghostBenchmark, 'dday-1944');
  });

  it('rejects malicious, malformed, or out-of-range inputs safely', () => {
    const parsed = parseAtlasUrlParams('?date=<script>alert(1)</script>&cam=../../etc/passwd&peak=yes&stats=true');
    assert.equal(parsed.day, MIN_DAY);
    assert.equal(parsed.cam, null);
    assert.equal(parsed.peak, false);
    assert.equal(parsed.stats, false);

    const outOfRange = parseAtlasUrlParams('?date=1800-01-01');
    assert.equal(outOfRange.day, MIN_DAY);
  });

  it('clamps boundary dates and round-trips clean share URLs', () => {
    const url = buildAtlasShareUrl('https://bellum.example/', {
      day: MAX_DAY + 500,
      activeCameraId: 'pacific-theater',
      showAxisPeak: true,
      showTelemetry: false,
    });
    const parsed = parseAtlasUrlParams(new URL(url).search);
    assert.equal(parsed.day, MAX_DAY);
    assert.equal(parsed.cam?.id, 'pacific-theater');
    assert.equal(parsed.peak, true);
    assert.equal(parsed.stats, false);
  });

  it('drops custom/unknown camera IDs when serializing share URLs', () => {
    const url = buildAtlasShareUrl('https://bellum.example/?cam=custom', {
      day: parseDateToDay('1942-11-18'),
      activeCameraId: 'custom',
      showAxisPeak: false,
      showTelemetry: false,
    });
    assert.equal(new URL(url).searchParams.get('cam'), null);
  });
});
