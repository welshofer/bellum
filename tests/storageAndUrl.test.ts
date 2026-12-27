import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readStorage, removeStorage, safeParseJSON, writeStorage } from '../src/utils/storage';
import {
  buildAtlasShareUrl,
  hasAtlasParams,
  parseAtlasUrlParams,
  resolveEntityDefaultCamera,
} from '../src/utils/urlState';
import { executeShareDeepLink } from '../src/components/TopBar';
import { AIR_OPERATIONS, BATTLE_EVENTS, NAVAL_ROUTES } from '../src/data/operations';
import { COUNTRIES } from '../src/data/countries';
import { FORTIFICATIONS } from '../src/data/fortifications';
import { POSTWAR_ZONES } from '../src/data/frontlines';
import { MILITARY_UNITS } from '../src/data/units';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { TACTICAL_LANDMARKS } from '../src/data/terrainAndTactical';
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

  it('catches SecurityError from throwing window.localStorage getter and rejects undefined/oversized writes', () => {
    const prevWindow = (globalThis as Record<string, unknown>).window;
    try {
      const restrictedWindow = {};
      Object.defineProperty(restrictedWindow, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Access is denied for this document.', 'SecurityError');
        },
      });
      (globalThis as Record<string, unknown>).window = restrictedWindow;

      assert.deepEqual(readStorage('pref', { ok: true }), { ok: true });
      assert.equal(writeStorage('pref', { ok: false }), false);
      assert.doesNotThrow(() => removeStorage('pref'));

      const backing = new Map<string, string>();
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: (k: string) => backing.get(k) ?? null,
          setItem: (k: string, v: string) => backing.set(k, v),
          removeItem: (k: string) => backing.delete(k),
        },
      };
      assert.equal(writeStorage('undef', undefined), false);
      assert.equal(backing.size, 0);
      assert.equal(writeStorage('huge', 'x'.repeat(600_000)), false);
      assert.equal(backing.size, 0);
      assert.equal(writeStorage('ok', { count: 3 }), true);
      assert.deepEqual(readStorage('ok', { count: 0 }), { count: 3 });
      removeStorage('ok');
      assert.deepEqual(readStorage('ok', { count: 0 }), { count: 0 });
    } finally {
      if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = prevWindow;
    }
  });
});

describe('URL state parsing & serialization', () => {
  it('parses valid share parameters accurately', () => {
    const parsed = parseAtlasUrlParams('?date=1944-06-06&cam=west-uk&peak=1&stats=1&palette=colorblind');
    assert.equal(parsed.day, parseDateToDay('1944-06-06'));
    assert.equal(parsed.cam?.id, 'west-uk');
    assert.equal(parsed.peak, true);
    assert.equal(parsed.ghostBenchmark, 'peak-1942');
    assert.equal(parsed.stats, true);
    assert.equal(parsed.palette, 'colorblind');

    const parsedGhost = parseAtlasUrlParams('?date=1945-04-01&ghost=dday-1944');
    assert.equal(parsedGhost.peak, true);
    assert.equal(parsedGhost.ghostBenchmark, 'dday-1944');
  });

  it('rejects malicious, malformed, or out-of-range inputs safely', () => {
    const parsed = parseAtlasUrlParams(
      '?date=<script>alert(1)</script>&cam=../../etc/passwd&peak=yes&stats=true&lon=9999&lat=NaN&z=-5&entity=battle:../evil&palette=hack'
    );
    assert.equal(parsed.day, MIN_DAY);
    assert.equal(parsed.cam, null);
    assert.equal(parsed.viewport, null);
    assert.equal(parsed.peak, false);
    assert.equal(parsed.stats, false);
    assert.equal(parsed.palette, null);
    assert.equal(parsed.entity, null);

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

  it('round-trips custom lon/lat/zoom framing and deep-linked entities', () => {
    const battle = BATTLE_EVENTS.find((b) => b.id === 'ev-midway')!;
    const url = buildAtlasShareUrl('https://bellum.example/?cam=custom', {
      day: parseDateToDay('1942-06-04'),
      activeCameraId: 'custom',
      viewport: { center: [182.63, 28.21], zoom: 3.45 },
      showAxisPeak: false,
      showTelemetry: true,
      palette: 'colorblind',
      selected: { kind: 'battle', data: battle },
    });
    const u = new URL(url);
    assert.equal(u.searchParams.get('cam'), null);
    assert.equal(u.searchParams.get('lon'), '182.63');
    assert.equal(u.searchParams.get('lat'), '28.21');
    assert.equal(u.searchParams.get('z'), '3.45');
    assert.equal(u.searchParams.get('entity'), 'battle:ev-midway');
    assert.equal(u.searchParams.get('palette'), 'colorblind');

    const parsed = parseAtlasUrlParams(u.search);
    assert.deepEqual(parsed.viewport, { center: [182.63, 28.21], zoom: 3.45 });
    assert.equal(parsed.entity?.kind, 'battle');
    assert.equal(parsed.entity?.kind === 'battle' ? parsed.entity.data.id : null, 'ev-midway');
    assert.equal(parsed.palette, 'colorblind');

    // Verify island and landmark deep links resolve too
    const islParsed = parseAtlasUrlParams(`?entity=island:${PACIFIC_ISLAND_NODES[0].id}`);
    assert.equal(islParsed.entity?.kind, 'island');
    const lmParsed = parseAtlasUrlParams(`?entity=landmark:${TACTICAL_LANDMARKS[0].id}`);
    assert.equal(lmParsed.entity?.kind, 'landmark');
  });

  it('drops custom/unknown camera IDs when no viewport is provided', () => {
    const url = buildAtlasShareUrl('https://bellum.example/?cam=custom', {
      day: parseDateToDay('1942-11-18'),
      activeCameraId: 'custom',
      showAxisPeak: false,
      showTelemetry: false,
    });
    assert.equal(new URL(url).searchParams.get('cam'), null);
  });

  it('round-trips fortification, air, naval, postwar_zone entities plus theme and spotlight', () => {
    const cases = [
      { kind: 'fortification' as const, data: FORTIFICATIONS[0] },
      { kind: 'air' as const, data: AIR_OPERATIONS[0] },
      { kind: 'naval' as const, data: NAVAL_ROUTES[0] },
      { kind: 'postwar_zone' as const, data: POSTWAR_ZONES[0] },
    ];
    for (const sel of cases) {
      const url = buildAtlasShareUrl('https://bellum.example/', {
        day: parseDateToDay('1944-06-06'),
        activeCameraId: 'custom',
        viewport: { center: [2.5, 49.3], zoom: 4.5 },
        showAxisPeak: false,
        showTelemetry: false,
        mapTheme: 'parchment',
        factionSpotlight: 'western_allies',
        selected: sel,
      });
      const parsed = parseAtlasUrlParams(new URL(url).search);
      assert.equal(parsed.entity?.kind, sel.kind);
      assert.equal(parsed.entity?.data.id, sel.data.id);
      assert.equal(parsed.theme, 'parchment');
      assert.equal(parsed.spotlight, 'western_allies');
      assert.deepEqual(parsed.viewport, { center: [2.5, 49.3], zoom: 4.5 });
    }
    // Reject invalid theme/spotlight payloads safely
    const bad = parseAtlasUrlParams('?theme=__proto__&spotlight=hacked');
    assert.equal(bad.theme, null);
    assert.equal(bad.spotlight, null);
  });

  it('reports honest Share Deep-Link outcomes across clipboard success, rejection, absence, SecurityError, and empty URLs (REL-2)', async () => {
    const sampleUrl = 'https://bellum.example/?date=1944-06-06&cam=west-uk';

    // 1. Working HTTPS clipboard + replaceState -> 'copied'
    let replaced = '';
    let copied = '';
    const okRes = await executeShareDeepLink(sampleUrl, {
      replaceState: (u) => {
        replaced = u;
      },
      writeClipboard: async (t) => {
        copied = t;
      },
    });
    assert.equal(okRes, 'copied');
    assert.equal(replaced, sampleUrl);
    assert.equal(copied, sampleUrl);

    // 2. Rejected clipboard + working replaceState -> 'address_bar_only'
    const rejectedRes = await executeShareDeepLink(sampleUrl, {
      replaceState: () => {},
      writeClipboard: async () => {
        throw new Error('NotAllowedError');
      },
    });
    assert.equal(rejectedRes, 'address_bar_only');

    // 3. Unavailable clipboard (HTTP LAN / iframe) + working replaceState -> 'address_bar_only'
    const noClipRes = await executeShareDeepLink(sampleUrl, {
      replaceState: () => {},
    });
    assert.equal(noClipRes, 'address_bar_only');

    // 4. replaceState SecurityError with working clipboard vs failing clipboard
    const secClipOk = await executeShareDeepLink(sampleUrl, {
      replaceState: () => {
        throw new Error('SecurityError');
      },
      writeClipboard: async () => {},
    });
    assert.equal(secClipOk, 'copied');

    const secClipFail = await executeShareDeepLink(sampleUrl, {
      replaceState: () => {
        throw new Error('SecurityError');
      },
      writeClipboard: async () => {
        throw new Error('NotAllowedError');
      },
    });
    assert.equal(secClipFail, 'unavailable');

    // 5. Empty URL (e.g. file:// origin) never calls replaceState('') or writeClipboard('')
    const emptyUrl = buildAtlasShareUrl('file:///Users/teacher/bellum/index.html', {
      day: parseDateToDay('1944-06-06'),
      activeCameraId: 'west-uk',
      showAxisPeak: false,
      showTelemetry: false,
    });
    assert.equal(emptyUrl, '');
    let replaceCalled = false;
    let clipCalled = false;
    const emptyRes = await executeShareDeepLink(emptyUrl, {
      replaceState: () => {
        replaceCalled = true;
      },
      writeClipboard: async () => {
        clipCalled = true;
      },
    });
    assert.equal(emptyRes, 'unavailable');
    assert.equal(replaceCalled, false);
    assert.equal(clipCalled, false);
  });

  it('rejects whitespace-only URL coordinates and distinguishes atlas params from utm tracking params (SEC-2)', () => {
    const ws = parseAtlasUrlParams('?lon=%20%20&lat=%20&z=2.5');
    assert.equal(ws.viewport, null, 'Whitespace-only lon/lat must not coerce to 0');

    // Tracking params must not suppress QuickStartTour
    assert.equal(hasAtlasParams('?utm_source=classroom&fbclid=12345'), false);
    assert.equal(hasAtlasParams(''), false);
    assert.equal(hasAtlasParams('?'), false);
    // Negative control: real atlas deep-link params return true
    assert.equal(hasAtlasParams('?date=1944-06-06'), true);
    assert.equal(hasAtlasParams('?utm_source=lms&cam=west-uk'), true);
  });

  it('auto-frames all 9 deep-linked entity kinds when URL omits cam/lon/lat/z while preserving explicit camera priority (Loop 185)', () => {
    const dday = parseDateToDay('1944-06-06');
    const samples = [
      { kind: 'battle' as const, data: BATTLE_EVENTS[0] },
      { kind: 'unit' as const, data: MILITARY_UNITS[0] },
      { kind: 'country' as const, data: COUNTRIES[0] },
      { kind: 'island' as const, data: PACIFIC_ISLAND_NODES[0] },
      { kind: 'landmark' as const, data: TACTICAL_LANDMARKS[0] },
      { kind: 'fortification' as const, data: FORTIFICATIONS[0] },
      { kind: 'air' as const, data: AIR_OPERATIONS[0] },
      { kind: 'naval' as const, data: NAVAL_ROUTES[0] },
      { kind: 'postwar_zone' as const, data: POSTWAR_ZONES[0] },
    ];
    for (const entity of samples) {
      const cam = resolveEntityDefaultCamera(entity, dday);
      assert.ok(cam, `Expected default framing camera for entity kind ${entity.kind}`);
      assert.ok(Number.isFinite(cam.center[0]) && Number.isFinite(cam.center[1]));
      assert.ok(cam.zoom >= 2.0 && cam.zoom <= 10);
    }
    // Negative control: null entity returns null
    assert.equal(resolveEntityDefaultCamera(null, dday), null);

    // App.tsx only applies entity auto-framing when both initialParams.cam and initialParams.viewport are absent
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /!initialParams\.cam && !initialParams\.viewport && initialParams\.entity/);
    assert.match(appSrc, /resolveEntityDefaultCamera\(initialParams\.entity, initialParams\.day\)/);
    assert.match(appSrc, /ensureLayerForEntity\(DEFAULT_LAYERS, initialParams\.entity\)/);
  });
});
