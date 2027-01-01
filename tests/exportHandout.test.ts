import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../src/data/operations';
import { getPrimarySourceForChapter } from '../src/data/primarySources';
import {
  HANDOUT_CSP_POLICY,
  HANDOUT_TAB_REVOKE_DELAY_MS,
  buildChapterHandoutHtml,
  escapeHtml,
  getBattlesForChapter,
  openPrintableChapterHandout,
} from '../src/utils/exportHandout';
import { PACIFIC_ISLAND_NODES } from '../src/data/pacificIslands';
import { formatGeoCoordinates, preopenBlankTabSafely } from '../src/components/InspectorPanel';

describe('printable classroom lesson handout generator', () => {
  it('escapes HTML injection payloads completely', () => {
    const escaped = escapeHtml(`<script>alert("x" & 'y')</script>`);
    assert.ok(!escaped.includes('<script>'));
    assert.ok(escaped.includes('&lt;script&gt;'));
    assert.ok(escaped.includes('&quot;x&quot;'));
    assert.ok(escaped.includes('&#39;y&#39;'));
    assert.ok(escaped.includes('&amp;'));
  });

  it('builds a complete self-contained print study guide with primary source and events', () => {
    const ddayChapter = CLASSROOM_CHAPTERS.find((c) => c.id === 'ch-10-imphal-saipan-dday');
    assert.ok(ddayChapter);
    const quote = getPrimarySourceForChapter(ddayChapter.id);
    const battles = getBattlesForChapter(ddayChapter, 8);
    assert.ok(battles.length >= 2);
    const html = buildChapterHandoutHtml(ddayChapter, quote, battles);
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('BELLUM'));
    assert.ok(html.includes('Eisenhower'));
    assert.ok(html.includes('@media print'));
    assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${HANDOUT_CSP_POLICY}" />`));
    assert.doesNotMatch(html, /\bonclick\s*=/i);
    assert.doesNotMatch(html, /<script\b/i);
  });

  it('escapes untrusted chapter.number values and emits zero inline scripts (SEC-1)', () => {
    const poisoned = {
      ...CLASSROOM_CHAPTERS[0],
      number: '1"><script>alert(1)</script>' as unknown as number,
    };
    const html = buildChapterHandoutHtml(poisoned, null, []);
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.doesNotMatch(html, /\bon[a-z]+\s*=/i);
  });

  it('falls back cleanly to sanitized download when window.open throws SecurityError (SEC-1)', () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDocument = (globalThis as Record<string, unknown>).document;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    let downloadedName = '';
    let clicked = false;
    let scheduledRevokeMs = 0;

    try {
      (globalThis as Record<string, unknown>).window = {
        open: () => {
          throw new Error('SecurityError: blocked in sandbox');
        },
        setTimeout: (_fn: () => void, ms: number) => {
          scheduledRevokeMs = ms;
          return 1;
        },
      };
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          set download(val: string) {
            downloadedName = val;
          },
          get download() {
            return downloadedName;
          },
          click: () => {
            clicked = true;
          },
        }),
      };
      URL.createObjectURL = () => 'blob:mock-handout';
      URL.revokeObjectURL = () => {};

      const mode = openPrintableChapterHandout({
        ...CLASSROOM_CHAPTERS[0],
        number: '../../evil' as unknown as number,
      });
      assert.equal(mode, 'downloaded');
      assert.equal(clicked, true);
      assert.equal(scheduledRevokeMs, 5000);
      assert.ok(!downloadedName.includes('..'));
      assert.ok(!downloadedName.includes('/'));
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).document = origDocument;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('opens printable tab with opener severed and avoids duplicate download in standards-compliant browsers (REL-1)', () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDocument = (globalThis as Record<string, unknown>).document;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    const events: string[] = [];
    let downloadClicked = false;
    let scheduledRevokeMs = 0;
    let openFeatures: string | undefined;

    try {
      const childWin: {
        opener: unknown;
        location: { href: string; replace: (u: string) => void };
        close: () => void;
      } = {
        opener: { secret: true },
        location: {
          href: '',
          replace: (u: string) => {
            events.push(`replace:${childWin.opener === null ? 'no-opener' : 'has-opener'}:${u}`);
            childWin.location.href = u;
          },
        },
        close: () => events.push('close'),
      };

      (globalThis as Record<string, unknown>).window = {
        open: (_url?: string, _target?: string, features?: string) => {
          openFeatures = features;
          // Negative control: standards-compliant browsers always return null when noopener is passed
          if (features && /\b(noopener|noreferrer)\b/i.test(features)) {
            return null;
          }
          return childWin;
        },
        setTimeout: (_fn: () => void, ms: number) => {
          scheduledRevokeMs = ms;
          return 1;
        },
      };
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          download: '',
          click: () => {
            downloadClicked = true;
          },
        }),
      };
      URL.createObjectURL = () => 'blob:mock-handout-rel1';
      URL.revokeObjectURL = () => {};

      const mode = openPrintableChapterHandout(CLASSROOM_CHAPTERS[0]);
      assert.equal(mode, 'printed');
      assert.equal(openFeatures, undefined);
      assert.equal(childWin.opener, null);
      assert.deepEqual(events, ['replace:no-opener:blob:mock-handout-rel1']);
      assert.equal(downloadClicked, false);
      assert.equal(scheduledRevokeMs, HANDOUT_TAB_REVOKE_DELAY_MS);
      assert.ok(HANDOUT_TAB_REVOKE_DELAY_MS >= 600_000, 'Handout tab Blob URL must stay valid for >=10 minutes for reload/re-print resilience');

      // Genuine popup blocker (window.open returns null) still falls back cleanly to download
      (globalThis as Record<string, unknown>).window = {
        open: () => null,
        setTimeout: (_fn: () => void, ms: number) => {
          scheduledRevokeMs = ms;
          return 2;
        },
      };
      const blockedMode = openPrintableChapterHandout(CLASSROOM_CHAPTERS[0]);
      assert.equal(blockedMode, 'downloaded');
      assert.equal(downloadClicked, true);
      assert.equal(scheduledRevokeMs, 5_000);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).document = origDocument;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('covers all 77 BATTLE_EVENTS across chapter [startDate, endDate] ranges (FUNC-2)', () => {
    const coveredIds = new Set<string>();
    const byChapter = new Map<string, Set<string>>();
    for (const ch of CLASSROOM_CHAPTERS) {
      const battles = getBattlesForChapter(ch, 100);
      const ids = new Set(battles.map((b) => b.id));
      byChapter.set(ch.id, ids);
      for (const id of ids) coveredIds.add(id);
    }

    const uncovered = BATTLE_EVENTS.filter((b) => !coveredIds.has(b.id)).map((b) => `${b.id}@${b.date}`);
    assert.deepEqual(uncovered, [], `Uncovered battles: ${uncovered.join(', ')}`);
    assert.equal(coveredIds.size, BATTLE_EVENTS.length);

    // Previously omitted turning points now land in their proper chapters
    assert.ok(byChapter.get('ch-04-blitzkrieg-britain')?.has('ev-narvik'));
    assert.ok(byChapter.get('ch-10-imphal-saipan-dday')?.has('ev-imphal-kohima'));
    assert.ok(byChapter.get('ch-11-leyte-bulge')?.has('ev-market-garden'));
    assert.ok(byChapter.get('ch-12-iwo-okinawa-berlin')?.has('ev-yalta-1945'));
    assert.ok(byChapter.get('ch-13-atomic-manchuria-vj')?.has('ev-trinity-test-1945'));
    assert.ok(byChapter.get('ch-13-atomic-manchuria-vj')?.has('ev-potsdam'));
    assert.ok(byChapter.get('ch-14-postwar-global')?.has('ev-nuremberg'));

    // Zero duplicate battles across chapters and no North Africa battles in Ch 7 Pacific handout (FUNC-6)
    let totalAcrossChapters = 0;
    for (const ids of byChapter.values()) totalAcrossChapters += ids.size;
    assert.equal(totalAcrossChapters, BATTLE_EVENTS.length, 'Each battle should appear in exactly one chapter');
    assert.equal(byChapter.get('ch-07-midway-guadalcanal')?.has('ev-el-alamein'), false);
    assert.equal(byChapter.get('ch-07-midway-guadalcanal')?.has('ev-torch'), false);
    assert.ok(byChapter.get('ch-08-alamein-stalingrad-torch')?.has('ev-el-alamein'));
    assert.ok(byChapter.get('ch-08-alamein-stalingrad-torch')?.has('ev-torch'));

    // New canonical battles land in their exact historical chapters (ATTR-12)
    assert.ok(byChapter.get('ch-05-north-africa-barbarossa')?.has('ev-leningrad'));
    assert.ok(byChapter.get('ch-05-north-africa-barbarossa')?.has('ev-kiev-1941'));
    assert.ok(byChapter.get('ch-07-midway-guadalcanal')?.has('ev-kokoda-1942'));
    assert.ok(byChapter.get('ch-08-alamein-stalingrad-torch')?.has('ev-tunisia-1943'));
    assert.ok(byChapter.get('ch-10-imphal-saipan-dday')?.has('ev-ichigo-1944'));
    assert.ok(byChapter.get('ch-10-imphal-saipan-dday')?.has('ev-paris-1944'));
    assert.ok(byChapter.get('ch-12-iwo-okinawa-berlin')?.has('ev-tokyo-firebombing-1945'));
  });

  it('uses preopened synchronous tab, detects closed windows, and handles async export errors (REL-3)', () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDocument = (globalThis as Record<string, unknown>).document;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    let windowOpenCalls = 0;
    let downloadClicks = 0;
    let navigatedUrl = '';
    try {
      (globalThis as Record<string, unknown>).window = {
        open: () => {
          windowOpenCalls++;
          return null;
        },
        setTimeout: () => 1,
      };
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          download: '',
          click: () => {
            downloadClicks++;
          },
        }),
      };
      URL.createObjectURL = () => 'blob:preopened-handout';
      URL.revokeObjectURL = () => {};

      // 1. Open preopened tab is navigated directly without a second window.open call
      const openTab = {
        closed: false,
        opener: null,
        location: {
          href: '',
          replace: (u: string) => {
            navigatedUrl = u;
          },
        },
        close: () => {},
      } as unknown as Window;
      assert.equal(openPrintableChapterHandout(CLASSROOM_CHAPTERS[0], openTab), 'printed');
      assert.equal(windowOpenCalls, 0);
      assert.equal(navigatedUrl, 'blob:preopened-handout');
      assert.equal(downloadClicks, 0);

      // 2. Already-closed preopened tab falls back cleanly to sanitized download
      const closedTab = {
        closed: true,
        opener: null,
        location: { href: '', replace: () => {} },
        close: () => {},
      } as unknown as Window;
      assert.equal(openPrintableChapterHandout(CLASSROOM_CHAPTERS[0], closedTab), 'downloaded');
      assert.equal(downloadClicks, 1);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).document = origDocument;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }

    // Verify synchronous pre-open + .catch() error handling in InspectorPanel and ClassroomSidebar
    const inspectorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'), 'utf8');
    assert.match(inspectorSrc, /preWin = window\.open\('', '_blank'\)/);
    assert.match(inspectorSrc, /openPrintableChapterHandout\(activeChapter, preWin\)/);
    assert.match(inspectorSrc, /preWin\?\.close\(\)/);
    assert.match(sidebarSrc, /CSV export failed/);
    assert.match(sidebarSrc, /Markdown export failed/);
  });

  it('skips duplicate window.open on explicit null preopenedWindow, adds break-inside print CSS, and revokes Blob URLs on click throws (REL-8)', () => {
    const html = buildChapterHandoutHtml(CLASSROOM_CHAPTERS[0], getPrimarySourceForChapter(CLASSROOM_CHAPTERS[0].id), []);
    assert.match(html, /break-inside:\s*avoid/);

    const origWindow = (globalThis as Record<string, unknown>).window;
    const origDocument = (globalThis as Record<string, unknown>).document;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    let windowOpenCalls = 0;
    const revokedUrls: string[] = [];
    try {
      (globalThis as Record<string, unknown>).window = {
        open: () => {
          windowOpenCalls++;
          return {
            closed: false,
            opener: null,
            location: { href: '', replace: () => {} },
            close: () => {},
          };
        },
        setTimeout: () => 1,
      };
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({ href: '', download: '', click: () => {} }),
      };
      URL.createObjectURL = () => 'blob:rel8-null-test';
      URL.revokeObjectURL = (u: string) => {
        revokedUrls.push(u);
      };

      // Explicit null means caller already tried synchronously and was blocked -> 0 window.open calls
      assert.equal(openPrintableChapterHandout(CLASSROOM_CHAPTERS[0], null), 'downloaded');
      assert.equal(windowOpenCalls, 0);

      // Negative control: omitted (undefined) preopenedWindow DOES call window.open once and prints
      assert.equal(openPrintableChapterHandout(CLASSROOM_CHAPTERS[0]), 'printed');
      assert.equal(windowOpenCalls, 1);

      // Throwing link.click() still revokes Blob URL immediately in finally
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          download: '',
          click: () => {
            throw new Error('Blocked click');
          },
        }),
      };
      assert.throws(() => openPrintableChapterHandout(CLASSROOM_CHAPTERS[0], null), /Blocked click/);
      assert.deepEqual(revokedUrls, ['blob:rel8-null-test']);
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).document = origDocument;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('formats southern-hemisphere Pacific island coordinates without double negatives and isolates preWin.opener errors (Loop 274)', () => {
    // Southern hemisphere islands must never render double-negated "-9.43°S"
    const guadalcanal = PACIFIC_ISLAND_NODES.find((n) => n.id === 'isl-guadalcanal');
    assert.ok(guadalcanal && guadalcanal.lat < 0, 'Expected Guadalcanal southern-hemisphere fixture');
    const formatted = formatGeoCoordinates(guadalcanal.lat, guadalcanal.lon, 2);
    assert.ok(!formatted.includes('-'), `Coordinates must not contain leading minus sign: ${formatted}`);
    assert.match(formatted, /^\d+\.\d{2}°S, \d+\.\d{2}°E$/);

    // Unwrapped Pacific >180° longitude normalizes to West, northern hemisphere stays N
    assert.equal(formatGeoCoordinates(21.35, 202.05, 2), '21.35°N, 157.95°W');
    assert.equal(formatGeoCoordinates(-12.46, 130.84, 2), '12.46°S, 130.84°E');
    assert.equal(formatGeoCoordinates(0, 0, 2), '0.00°N, 0.00°E');

    // Every southern Pacific island in the dataset formats without a minus sign
    for (const isl of PACIFIC_ISLAND_NODES) {
      const coords = formatGeoCoordinates(isl.lat, isl.lon, 2);
      assert.ok(!coords.includes('-'), `${isl.name} coordinates should not contain '-': ${coords}`);
    }

    // Read-only opener throwing must NOT discard preWin or orphan the opened tab
    const readonlyOpenerTab = {
      closed: false,
      get opener() {
        return {};
      },
      set opener(_v: unknown) {
        throw new TypeError('Cannot assign to read-only property opener');
      },
    } as unknown as Window;
    const retained = preopenBlankTabSafely(() => readonlyOpenerTab);
    assert.equal(retained, readonlyOpenerTab, 'preopenBlankTabSafely must retain opened tab if setting opener throws');

    // Normal writable opener is severed to null
    const normalTab = { closed: false, opener: { secret: 1 } as unknown } as unknown as Window;
    assert.equal(preopenBlankTabSafely(() => normalTab), normalTab);
    assert.equal((normalTab as unknown as { opener: unknown }).opener, null);

    // Negative control: if window.open itself throws, returns null cleanly
    assert.equal(
      preopenBlankTabSafely(() => {
        throw new Error('SecurityError');
      }),
      null
    );

    const inspectorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/InspectorPanel.tsx'), 'utf8');
    assert.match(inspectorSrc, /formatGeoCoordinates\(isl\.lat, isl\.lon, 2\)/);
    assert.doesNotMatch(inspectorSrc, /\{isl\.lat\.toFixed\(2\)\}°/);
    assert.match(inspectorSrc, /const preWin = preopenBlankTabSafely\(\);/);
  });
});
