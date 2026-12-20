import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createAnnotation, sanitizeAnnotations } from '../src/utils/annotations';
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
});
