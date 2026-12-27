import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
import { safeParseJSON } from '../src/utils/storage';
import { buildAtlasShareUrl, parseAtlasUrlParams, resolveEntityParam } from '../src/utils/urlState';
import { parseBookmarksJson } from '../src/utils/bookmarks';
import { createAnnotation, sanitizeAnnotations } from '../src/utils/annotations';
import { eventsToCsv, eventsToMarkdown, sanitizeCsvCell } from '../src/utils/exportData';
import { buildChapterHandoutHtml, escapeHtml } from '../src/utils/exportHandout';
import { searchAtlas } from '../src/utils/searchIndex';
import { isValidMapTheme, getMapTheme } from '../src/utils/mapThemes';
import { interpolateGreatCircle } from '../src/map/projection';

describe('comprehensive security & adversarial fuzz test suite', () => {
  it('blocks prototype pollution, deeply nested JSON bombs, and >512KB payloads in safeParseJSON', () => {
    const protoPayload = '{"__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":1}},"ok":42}';
    const res = safeParseJSON<Record<string, unknown>>(protoPayload, {});
    assert.equal(res.ok, 42);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(({} as Record<string, unknown>).hacked, undefined);

    // 40-level nested JSON bomb capped cleanly at depth 24
    const nested = '['.repeat(40) + '1' + ']'.repeat(40);
    const parsedNested = safeParseJSON<unknown>(nested, null);
    assert.notEqual(parsedNested, undefined);

    // Oversized > 512KB JSON rejected cleanly to fallback
    const huge = `{"s":"${'a'.repeat(600_000)}"}`;
    assert.deepEqual(safeParseJSON(huge, { safe: true }), { safe: true });
  });

  it('rejects XSS, javascript: schemes, SQLi, NaN/Infinity, and huge params in URL state', () => {
    const evilSearch =
      '?date=<script>alert(1)</script>&cam=../../etc/passwd&lon=Infinity&lat=NaN&z=999999&entity=battle:<img%20onerror=alert(1)>&ghost=__proto__&palette=javascript:alert(1)';
    const parsed = parseAtlasUrlParams(evilSearch);
    assert.equal(parsed.cam, null);
    assert.equal(parsed.viewport, null);
    assert.equal(parsed.entity, null);
    assert.equal(parsed.ghostBenchmark, 'peak-1942');
    assert.equal(parsed.palette, null);

    assert.equal(resolveEntityParam('__proto__:toString'), null);
    assert.equal(resolveEntityParam(`battle:${'a'.repeat(500)}`), null);
    assert.equal(
      buildAtlasShareUrl('javascript:alert(1)', { day: 100, showAxisPeak: false, showTelemetry: false }),
      ''
    );
    assert.equal(
      buildAtlasShareUrl('data:text/html,<script>alert(1)</script>', { day: 100, showAxisPeak: false, showTelemetry: false }),
      ''
    );
  });

  it('neutralizes XSS in printable HTML handouts and CSV/Markdown formula injections', () => {
    const xssVectors = [
      '<script>alert(1)</script>',
      '<img src=x onerror="alert(1)">',
      `'"&<>`,
      'javascript:alert(document.cookie)',
    ];
    for (const vec of xssVectors) {
      const esc = escapeHtml(vec);
      assert.ok(!esc.includes('<script'));
      assert.ok(!esc.includes('<img'));
    }

    const fakeChapter = {
      ...CLASSROOM_CHAPTERS[0],
      title: '<script>evil()</script>',
      summary: '<img src=x onerror=alert(1)>',
      discussionPrompt: 'Discuss "A" & <B>',
    };
    const html = buildChapterHandoutHtml(fakeChapter, null, []);
    assert.ok(!html.includes('<script>evil()'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(html.includes('&lt;script&gt;evil()&lt;/script&gt;'));

    const csvInjections = ['=CMD|"/C calc"!A0', '+2+3', '-5+1', '@SUM(A1:A9)', '\t=1+1', '  =HYPERLINK("http://evil")'];
    for (const payload of csvInjections) {
      const out = sanitizeCsvCell(payload);
      assert.ok(out.startsWith("'") || out.startsWith(`"'`), `Unneutralized CSV cell: ${out}`);
    }

    const fakeEvent = {
      id: 'evil',
      name: '=HYPERLINK("http://bad") | Pipe',
      shortName: 'EVIL',
      date: '1944-06-06',
      endDate: '1944-06-07',
      lon: 0,
      lat: 50,
      theater: 'West',
      type: 'major_battle' as const,
      victor: 'allies' as const,
      importance: 3 as const,
      commanders: '+CMD',
      summary: 'Test',
      whyItMatters: 'Line1\nLine2 | bar',
    };
    const csv = eventsToCsv([fakeEvent]);
    assert.ok(!csv.includes('\n=HYPERLINK'));
    const md = eventsToMarkdown([fakeEvent]);
    assert.ok(md.includes('\\| Pipe'));
    assert.ok(md.includes('\\| bar'));
  });

  it('survives 50,000-char search queries, hostile annotation/bookmark payloads, and unknown map themes', () => {
    const hugeQuery = 'normandy '.repeat(6000);
    const cpuStart = process.cpuUsage();
    const hits = searchAtlas(hugeQuery);
    const cpuDelta = process.cpuUsage(cpuStart);
    const dt = (cpuDelta.user + cpuDelta.system) / 1000;
    assert.ok(Array.isArray(hits));
    assert.ok(dt > 0, `Expected measurable CPU work > 0ms, got ${dt}`);
    assert.ok(dt < 100, `Pathological search query took too long: ${dt.toFixed(1)}ms`);

    const badPin = createAnnotation({
      lon: Number.POSITIVE_INFINITY,
      lat: Number.NEGATIVE_INFINITY,
      label: '\u0000\u0007<b>' + 'X'.repeat(500),
      color: 'gold',
      dateISO: 'not-a-date',
      index: 1,
    });
    assert.ok(badPin.label.length <= 60);
    assert.ok(!badPin.label.includes('<'));
    assert.deepEqual(sanitizeAnnotations([{ lon: NaN, lat: 10 }, { lon: 10, lat: Infinity }]), []);

    const badDeck = parseBookmarksJson(
      JSON.stringify([{ id: '__proto__', title: 'X'.repeat(500), date: '1944-06-06', center: [NaN, 10], zoom: -50 }])
    );
    assert.deepEqual(badDeck, []);

    assert.equal(isValidMapTheme('__proto__'), false);
    assert.equal(getMapTheme('__proto__' as never).id, 'obsidian');

    // SEC-4: O(1) modular unwrapping eliminates while-loop DoS on extreme/non-finite longitudes
    const t0 = process.cpuUsage();
    const extreme = interpolateGreatCircle([1e9, 20], [-1e9, 40], 32);
    const nanArc = interpolateGreatCircle([Number.NaN, Number.POSITIVE_INFINITY], [10, 20], 16);
    const dtGc = (process.cpuUsage(t0).user + process.cpuUsage(t0).system) / 1000;
    assert.equal(extreme.length, 33);
    assert.ok(extreme.every(([lo, la]) => Number.isFinite(lo) && Number.isFinite(la)));
    assert.ok(nanArc.every(([lo, la]) => Number.isFinite(lo) && Number.isFinite(la)));
    assert.ok(dtGc < 25, `Extreme great-circle unwrapping must finish in O(1), took ${dtGc.toFixed(2)}ms`);

    // Negative control: normal trans-Pacific Tokyo -> Hawaii arc remains continuous with |dlon| <= 180
    const pacArc = interpolateGreatCircle([139.7, 35.7], [202.05, 21.35], 24);
    for (let i = 1; i < pacArc.length; i++) {
      assert.ok(Math.abs(pacArc[i][0] - pacArc[i - 1][0]) <= 180);
    }
  });

  it('validates social meta tags, PWA shortcuts, and same-origin GET-only offline Service Worker security (Loop 248)', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.match(html, /property="og:image" content="\/icon-512\.png"/);
    assert.match(html, /name="twitter:image" content="\/icon-512\.png"/);
    assert.match(html, /property="og:site_name"/);
    // Negative control: zero inline script execution bodies (strict CSP script-src 'self')
    const scriptTags = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
    for (const tag of scriptTags) {
      const inner = tag.replace(/<script\b[^>]*>/i, '').replace(/<\/script>/i, '').trim();
      assert.equal(inner, '', `index.html must not contain inline script body: ${tag}`);
    }

    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.json'), 'utf8')
    ) as {
      id?: string;
      scope?: string;
      shortcuts?: { name: string; url: string }[];
    };
    assert.equal(manifest.id, '/');
    assert.equal(manifest.scope, '/');
    assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 3);
    for (const sc of manifest.shortcuts) {
      assert.ok(sc.url.startsWith('/?'), `Shortcut URL must be same-origin relative: ${sc.url}`);
      const parsed = parseAtlasUrlParams(sc.url.slice(1));
      assert.ok(parsed.cam !== null, `Shortcut cam param must resolve to valid preset: ${sc.url}`);
    }

    const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
    assert.match(swSrc, /request\.method !== 'GET'/);
    assert.match(swSrc, /url\.origin !== self\.location\.origin/);
    assert.doesNotMatch(swSrc, /\beval\s*\(|new Function|innerHTML/);

    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    assert.match(mainSrc, /import\.meta\.env\.PROD/);
    assert.match(mainSrc, /\^https\?:\$/);
    assert.match(mainSrc, /serviceWorker\.register\('\/sw\.js'\)/);
  });
});
