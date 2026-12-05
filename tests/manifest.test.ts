import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('PWA manifest and static asset integrity', () => {
  it('provides a valid public/manifest.json and matching SVG app icon', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/manifest.json');
    const iconPath = path.resolve(process.cwd(), 'public/icon.svg');
    assert.ok(fs.existsSync(manifestPath), 'Expected public/manifest.json to exist');
    assert.ok(fs.existsSync(iconPath), 'Expected public/icon.svg to exist');

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    assert.equal(typeof manifest.name, 'string');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#0a1017');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);

    const svg = fs.readFileSync(iconPath, 'utf8');
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
  });
});
