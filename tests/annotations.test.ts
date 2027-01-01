import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_ANNOTATIONS,
  createAnnotation,
  sanitizeAnnotations,
  saveAnnotations,
  updateAnnotationDetails,
} from '../src/utils/annotations';
import { parseBookmarksJson } from '../src/utils/bookmarks';
import { parseDirectDateQuery } from '../src/utils/searchIndex';
import { parseAtlasUrlParams } from '../src/utils/urlState';
import { MIN_DAY } from '../src/utils/time';

describe('classroom custom map annotations & pins', () => {
  it('creates validated annotations with clamped coordinates and stripped control/HTML chars', () => {
    const pin = createAnnotation({
      lon: 420,
      lat: -90,
      label: '  <script>alert(1)</script> Ardennes Gap  ',
      color: 'crimson',
      dateISO: '1940-05-14',
      index: 1,
    });
    assert.equal(pin.lon, 360);
    assert.equal(pin.lat, -62);
    assert.equal(pin.color, 'crimson');
    assert.ok(!pin.label.includes('<') && !pin.label.includes('>'));
    assert.equal(pin.dateISO, '1940-05-14');
  });

  it('sanitizes corrupt arrays, unknown colors, duplicate IDs, and caps max pins at 30', () => {
    assert.deepEqual(sanitizeAnnotations(null), []);
    const many = Array.from({ length: 40 }, (_, i) => ({
      id: `p-${i}`,
      lon: 10 + i * 0.1,
      lat: 45,
      label: `Note ${i}`,
      color: i % 2 === 0 ? 'gold' : 'invalid_color',
      dateISO: '1944-06-06',
    }));
    const cleaned = sanitizeAnnotations([
      { lon: Number.NaN, lat: 10 },
      ...many,
    ]);
    assert.equal(cleaned.length, 30);
    assert.equal(cleaned[1].color, 'gold');
  });

  it('recovers cleanly from malformed or impossible calendar dates across annotations, bookmarks, search, and URLs', () => {
    const recovered = sanitizeAnnotations([
      { id: 'bad-1', lon: 2.35, lat: 48.86, label: 'Paris', color: 'gold', dateISO: 'corrupt-date' },
      { id: 'bad-2', lon: 13.4, lat: 52.5, label: 'Berlin', color: 'crimson', dateISO: '1944-02-31' },
    ]);
    assert.equal(recovered.length, 2);
    assert.equal(recovered[0].dateISO, '1942-11-01');
    assert.equal(recovered[1].dateISO, '1942-11-01');
    assert.ok(!recovered[0].dateISO.includes('NaN'));

    assert.equal(parseDirectDateQuery('1944-02-31'), null);
    assert.equal(parseDirectDateQuery('1944-13'), null);
    assert.equal(parseDirectDateQuery('1944-02-29'), '1944-02-29');

    assert.equal(parseAtlasUrlParams('?date=1944-02-31').day, MIN_DAY);
    assert.deepEqual(
      parseBookmarksJson(
        JSON.stringify([{ id: 'x', title: 'Bad date', date: '1944-02-31', center: [0, 0], zoom: 2 }])
      ),
      []
    );
  });

  it('uses loaded IBM Plex Mono in drawAnnotations and invalidates Canvas font caches on document.fonts load (ATTR-7)', () => {
    const annDrawSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    assert.doesNotMatch(annDrawSrc, /JetBrains Mono/i);
    assert.match(annDrawSrc, /"IBM Plex Mono"/);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(mapSrc, /document\.fonts\.ready\.then\(flushFontCaches\)/);
    assert.match(mapSrc, /addEventListener\?\.\('loadingdone', flushFontCaches\)/);
    assert.match(mapSrc, /textWidthCacheRef\.current\.clear\(\)/);
    assert.match(mapSrc, /lastStaticSigRef\.current = ''/);
  });

  it('rejects dangerous annotation IDs, preserves colliding fallback pins, returns save status, and frees offscreen canvases on unmount (STAB-7)', () => {
    assert.equal(MAX_ANNOTATIONS, 30);

    // Dangerous prototype-polluting IDs & control-char IDs are replaced with safe IDs; fallback collisions do not drop valid pins
    const sanitized = sanitizeAnnotations([
      { id: 'pin-2', lon: 2.35, lat: 48.86, label: 'Paris', color: 'gold', dateISO: '1944-06-06' },
      { lon: 13.4, lat: 52.5, label: 'Missing ID collides with pin-2', color: 'crimson', dateISO: '1945-05-08' },
      { id: '__proto__', lon: 37.6, lat: 55.7, label: 'Moscow', color: 'emerald', dateISO: '1941-12-05' },
      { id: 'constructor', lon: 139.7, lat: 35.7, label: 'Tokyo', color: 'cyan', dateISO: '1945-09-02' },
    ]);
    assert.equal(sanitized.length, 4, 'All 4 valid pins must be preserved without dropping fallback collisions');
    assert.ok(!sanitized.some((p) => p.id === '__proto__' || p.id === 'constructor' || p.id === 'prototype'));
    assert.equal(new Set(sanitized.map((p) => p.id)).size, 4);

    // saveAnnotations returns boolean (false when storage unavailable in Node)
    assert.equal(typeof saveAnnotations(sanitized), 'boolean');

    // EuropeMap caps rulerPoints & annotations, zeroes offscreen canvases on unmount, and bounds null 2D context retries
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(mapSrc, /prev\.length >= MAX_RULER_POINTS/);
    assert.match(mapSrc, /if \(existing\.length >= MAX_ANNOTATIONS\) return;/);
    assert.match(mapSrc, /releaseCanvas\(oceanCanvasRef\)/);
    assert.match(mapSrc, /releaseCanvas\(worldBaseCanvasRef\)/);
    assert.match(mapSrc, /releaseCanvas\(frontCanvasRef\)/);
    assert.match(mapSrc, /consecutiveNullCtx < 5/);
    assert.match(appSrc, /const saved = saveAnnotations\(capped\)/);
  });

  it('mints strictly unique monotonic annotation IDs even under Date.now/Math.random collisions and syncs sanitization in App (STAB-12)', () => {
    const origNow = Date.now;
    const origRand = Math.random;
    try {
      Date.now = () => 1700000000000;
      Math.random = () => 0.123456;
      const ids = new Set<string>();
      for (let i = 0; i < 100; i++) {
        ids.add(createAnnotation({ lon: 2, lat: 49, dateISO: '1944-06-06', index: i + 1 }).id);
      }
      assert.equal(ids.size, 100, 'Monotonic annotationIdSeq must prevent same-ms random collisions');
    } finally {
      Date.now = origNow;
      Math.random = origRand;
    }

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /const capped = sanitizeAnnotations\(next\);/);

    // SEC-4: dynamic label cull margin and pill deconfliction in drawAnnotations
    const annDrawSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    assert.match(annDrawSrc, /tryPlaceScreenLabelBox\(/);
    assert.match(annDrawSrc, /Math\.max\(120, Math\.ceil\(pw \/ 2\) \+ 20\)/);
  });

  it('supports inline annotation edits, canvas hover hit targets, dateISO display, and Clear-All confirmation/undo (Loop 170)', () => {
    const p1 = createAnnotation({ lon: 2.35, lat: 48.86, label: 'Normandy', color: 'gold', dateISO: '1944-06-06', index: 1 });
    const p2 = createAnnotation({ lon: 44.5, lat: 48.7, label: 'Stalingrad', color: 'crimson', dateISO: '1942-11-19', index: 2 });

    const updated = updateAnnotationDetails([p1, p2], p1.id, {
      label: '<b>Omaha</b> Sector',
      color: 'cyan',
    });
    assert.equal(updated[0].label, 'bOmaha/b Sector');
    assert.equal(updated[0].color, 'cyan');
    assert.equal(updated[0].dateISO, '1944-06-06');
    assert.equal(updated[0].lon, p1.lon);
    assert.deepEqual(updated[1], p2);

    // Negative control: whitespace-only label preserves previous label rather than blanking
    const kept = updateAnnotationDetails(updated, p1.id, { label: '   ' });
    assert.equal(kept[0].label, 'bOmaha/b Sector');

    const annDrawSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/map/drawAnnotations.ts'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EuropeMap.tsx'), 'utf8');
    assert.match(annDrawSrc, /kind: 'annotation'/);
    assert.match(annDrawSrc, /pin\.dateISO/);
    assert.match(mapSrc, /confirmClearPins/);
    assert.match(mapSrc, /Undo Clear/);
    assert.match(mapSrc, /updateAnnotationDetails\(/);
  });
});
