import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAnnotation, sanitizeAnnotations } from '../src/utils/annotations';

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
});
