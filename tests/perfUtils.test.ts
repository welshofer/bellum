import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildStaticFrameSignature, buildUnitSampleCacheKey } from '../src/utils/perfUtils';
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
});
