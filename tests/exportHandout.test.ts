import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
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
});
