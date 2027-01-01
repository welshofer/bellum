import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 24, `PNG file too small: ${filePath}`);
  assert.ok(buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG signature in ${filePath}`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('PWA manifest, PNG/maskable icons, and security headers', () => {
  it('provides a valid public/manifest.json with separated any & maskable SVG/PNG icons', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/manifest.json');
    const iconPath = path.resolve(process.cwd(), 'public/icon.svg');
    const maskableSvgPath = path.resolve(process.cwd(), 'public/icon-maskable.svg');
    const icon192Path = path.resolve(process.cwd(), 'public/icon-192.png');
    const icon512Path = path.resolve(process.cwd(), 'public/icon-512.png');
    const maskable512Path = path.resolve(process.cwd(), 'public/icon-maskable-512.png');

    for (const p of [manifestPath, iconPath, maskableSvgPath, icon192Path, icon512Path, maskable512Path]) {
      assert.ok(fs.existsSync(p), `Expected asset to exist: ${p}`);
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      display: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };
    assert.equal(typeof manifest.name, 'string');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#0a1017');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 5);

    // Negative control: never combine 'any maskable' on a single icon entry
    for (const ic of manifest.icons) {
      assert.notEqual(ic.purpose, 'any maskable', `Icon ${ic.src} must separate any vs maskable purpose`);
    }
    assert.ok(manifest.icons.some((ic) => ic.src === '/icon-192.png' && ic.purpose === 'any'));
    assert.ok(manifest.icons.some((ic) => ic.src === '/icon-512.png' && ic.purpose === 'any'));
    assert.ok(manifest.icons.some((ic) => ic.src === '/icon-maskable-512.png' && ic.purpose === 'maskable'));

    // Verify genuine PNG magic bytes and IHDR dimensions
    assert.deepEqual(readPngDimensions(icon192Path), { width: 192, height: 192 });
    assert.deepEqual(readPngDimensions(icon512Path), { width: 512, height: 512 });
    assert.deepEqual(readPngDimensions(maskable512Path), { width: 512, height: 512 });

    const svg = fs.readFileSync(iconPath, 'utf8');
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
    const maskableSvg = fs.readFileSync(maskableSvgPath, 'utf8');
    assert.ok(maskableSvg.includes('<svg') && !maskableSvg.includes('rx="112"'));
  });

  it('links PNG apple-touch-icon in index.html and enforces Content-Security-Policy in vite.config.ts (SEC-3)', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.match(html, /rel="apple-touch-icon"[^>]*href="\/icon-192\.png"/);

    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    assert.match(viteCfg, /'Content-Security-Policy': PREVIEW_CSP/);
    assert.match(viteCfg, /'Content-Security-Policy': DEV_CSP/);
    assert.match(viteCfg, /frame-ancestors 'none'/);
    assert.match(viteCfg, /object-src 'none'/);
    // Negative control: production preview CSP must not permit unsafe-inline scripts
    const previewMatch = viteCfg.match(/const PREVIEW_CSP = \[([\s\S]*?)\]\.join/);
    assert.ok(previewMatch);
    assert.match(previewMatch[1], /"script-src 'self'"/);
  });

  it('registers synchronous event.waitUntil for cache writes, returns valid Response on offline misses, and survives partial shell precache failures (Loop 268)', async () => {
    const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
    const listeners = new Map<string, (ev: unknown) => void>();
    const cacheEntries = new Map<string, unknown>();
    let releasePut: (() => void) | null = null;
    let putCompleted = false;
    let fetchImpl: (req: unknown) => Promise<unknown> = async () => {
      throw new Error('offline');
    };

    const mockCache = {
      add: async (asset: string) => {
        if (asset === '/icon-512.png') throw new Error('transient icon error');
        cacheEntries.set(asset, { ok: true, type: 'basic', url: asset, clone: () => ({ url: asset }) });
      },
      put: async (key: unknown, val: unknown) => {
        await new Promise<void>((resolve) => {
          releasePut = () => {
            cacheEntries.set(typeof key === 'string' ? key : (key as { url: string }).url, val);
            putCompleted = true;
            resolve();
          };
        });
      },
    };

    const mockCaches = {
      open: async () => mockCache,
      match: async (key: unknown) =>
        cacheEntries.get(typeof key === 'string' ? key : (key as { url: string }).url),
      keys: async () => ['bellum-atlas-v1'],
      delete: async () => true,
    };

    class MockResponse {
      ok: boolean;
      type: string;
      status: number;
      body: string;
      constructor(body = '', init?: { status?: number; type?: string; ok?: boolean }) {
        this.body = body;
        this.status = init?.status ?? 200;
        this.type = init?.type ?? 'basic';
        this.ok = init?.ok ?? (this.status >= 200 && this.status < 300);
      }
      clone() {
        return new MockResponse(this.body, { status: this.status, type: this.type, ok: this.ok });
      }
      static error() {
        return new MockResponse('', { status: 0, type: 'error', ok: false });
      }
    }

    const selfObj = {
      location: { origin: 'https://bellum.example' },
      addEventListener: (name: string, fn: (ev: unknown) => void) => listeners.set(name, fn),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };

    vm.runInNewContext(swSrc, {
      self: selfObj,
      caches: mockCaches,
      fetch: (req: unknown) => fetchImpl(req),
      URL,
      Response: MockResponse,
      Promise,
    });

    // 1. Install caches surviving shell assets even when one icon fails transiently
    let installWait: Promise<unknown> | null = null;
    listeners.get('install')?.({ waitUntil: (p: Promise<unknown>) => (installWait = p) });
    assert.ok(installWait);
    await installWait;
    assert.ok(cacheEntries.has('/'), 'Root shell must still be cached after single icon failure');
    assert.ok(cacheEntries.has('/index.html'));
    assert.ok(cacheEntries.has('/manifest.json'));
    assert.equal(cacheEntries.has('/icon-512.png'), false);

    const flushMicrotasks = async () => {
      for (let i = 0; i < 8; i++) await Promise.resolve();
    };

    // 2. Navigate request registers waitUntil synchronously and stays pending until cache.put finishes
    putCompleted = false;
    releasePut = null;
    fetchImpl = async () => new MockResponse('<html>fresh</html>', { status: 200, type: 'basic' });
    let navResp: Promise<unknown> | null = null;
    let navWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'navigate', url: 'https://bellum.example/?date=1944-06-06' },
      respondWith: (p: Promise<unknown>) => (navResp = p),
      waitUntil: (p: Promise<unknown>) => (navWait = p),
    });
    assert.ok(navWait, 'navigate fetch must call event.waitUntil synchronously');
    const resolvedNav = (await navResp) as MockResponse;
    assert.equal(resolvedNav.body, '<html>fresh</html>');
    await flushMicrotasks();
    assert.equal(putCompleted, false);
    assert.ok(releasePut, 'background cache.put should be in flight');
    (releasePut as () => void)();
    await navWait;
    assert.equal(putCompleted, true);

    // 3. Cached static asset returns cached immediately AND keeps SW alive via waitUntil until revalidation writes
    putCompleted = false;
    releasePut = null;
    const assetUrl = 'https://bellum.example/assets/chunk.js';
    const staleAsset = new MockResponse('stale', { status: 200, type: 'basic' });
    cacheEntries.set(assetUrl, staleAsset);
    fetchImpl = async () => new MockResponse('fresh-chunk', { status: 200, type: 'basic' });
    let assetResp: Promise<unknown> | null = null;
    let assetWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'cors', url: assetUrl },
      respondWith: (p: Promise<unknown>) => (assetResp = p),
      waitUntil: (p: Promise<unknown>) => (assetWait = p),
    });
    assert.ok(assetWait, 'stale-while-revalidate asset fetch must call event.waitUntil synchronously');
    assert.equal(await assetResp, staleAsset);
    await flushMicrotasks();
    assert.ok(releasePut, 'background revalidation cache.put should run while waitUntil holds SW open');
    (releasePut as () => void)();
    await assetWait;
    assert.equal((cacheEntries.get(assetUrl) as MockResponse).body, 'fresh-chunk');

    // 4. Offline uncached asset resolves to an error Response (never undefined)
    fetchImpl = async () => {
      throw new Error('offline');
    };
    let missResp: Promise<unknown> | null = null;
    let missWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'cors', url: 'https://bellum.example/assets/uncached.js' },
      respondWith: (p: Promise<unknown>) => (missResp = p),
      waitUntil: (p: Promise<unknown>) => (missWait = p),
    });
    const offlineAsset = (await missResp) as MockResponse;
    await missWait;
    assert.ok(offlineAsset instanceof MockResponse, 'Offline cache miss must resolve to Response, never undefined');
    assert.equal(offlineAsset.type, 'error');

    // 4b. Offline navigate full cache miss (no /index.html or / cached) returns error Response and settles waitUntil
    cacheEntries.clear();
    let offlineNavResp: Promise<unknown> | null = null;
    let offlineNavWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'navigate', url: 'https://bellum.example/' },
      respondWith: (p: Promise<unknown>) => (offlineNavResp = p),
      waitUntil: (p: Promise<unknown>) => (offlineNavWait = p),
    });
    const resolvedOfflineNav = (await offlineNavResp) as MockResponse;
    await offlineNavWait;
    assert.ok(resolvedOfflineNav instanceof MockResponse);
    assert.equal(resolvedOfflineNav.type, 'error');

    // 4c. Synchronous fetch() throw settles waitUntil and preserves cached static asset (and offline nav fallback)
    cacheEntries.set(assetUrl, staleAsset);
    fetchImpl = () => {
      throw new Error('sync fetch throw');
    };
    let syncAssetResp: Promise<unknown> | null = null;
    let syncAssetWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'cors', url: assetUrl },
      respondWith: (p: Promise<unknown>) => (syncAssetResp = p),
      waitUntil: (p: Promise<unknown>) => (syncAssetWait = p),
    });
    assert.equal(await syncAssetResp, staleAsset);
    await syncAssetWait;

    let syncNavResp: Promise<unknown> | null = null;
    let syncNavWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'navigate', url: 'https://bellum.example/' },
      respondWith: (p: Promise<unknown>) => (syncNavResp = p),
      waitUntil: (p: Promise<unknown>) => (syncNavWait = p),
    });
    const resolvedSyncNav = (await syncNavResp) as MockResponse;
    await syncNavWait;
    assert.ok(resolvedSyncNav instanceof MockResponse);
    assert.equal(resolvedSyncNav.type, 'error');

    // 4d. Synchronous response.clone() throw still returns the live 200 response and settles waitUntil
    const unclonableLive = new MockResponse('<html>live-200</html>', { status: 200, type: 'basic' });
    unclonableLive.clone = () => {
      throw new Error('body already disturbed');
    };
    fetchImpl = async () => unclonableLive;
    let cloneNavResp: Promise<unknown> | null = null;
    let cloneNavWait: Promise<unknown> | null = null;
    listeners.get('fetch')?.({
      request: { method: 'GET', mode: 'navigate', url: 'https://bellum.example/' },
      respondWith: (p: Promise<unknown>) => (cloneNavResp = p),
      waitUntil: (p: Promise<unknown>) => (cloneNavWait = p),
    });
    assert.equal(await cloneNavResp, unclonableLive, 'clone() throw must preserve live 200 response');
    await cloneNavWait;

    // 5. Negative controls: POST and cross-origin GET bypass both respondWith and waitUntil
    for (const req of [
      { method: 'POST', mode: 'cors', url: 'https://bellum.example/api' },
      { method: 'GET', mode: 'cors', url: 'https://fonts.gstatic.com/font.woff2' },
    ]) {
      let called = false;
      listeners.get('fetch')?.({
        request: req,
        respondWith: () => (called = true),
        waitUntil: () => (called = true),
      });
      assert.equal(called, false, `Expected bypass for ${req.method} ${req.url}`);
    }
  });
});
