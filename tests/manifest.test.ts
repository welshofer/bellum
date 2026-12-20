import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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
});
