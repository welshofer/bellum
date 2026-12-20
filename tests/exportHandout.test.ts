import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_EVENTS, CLASSROOM_CHAPTERS } from '../src/data/operations';
import { getPrimarySourceForChapter } from '../src/data/primarySources';
import {
  HANDOUT_CSP_POLICY,
  buildChapterHandoutHtml,
  escapeHtml,
  getBattlesForChapter,
  openPrintableChapterHandout,
} from '../src/utils/exportHandout';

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
      assert.equal(scheduledRevokeMs, 60_000);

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
  });
});
