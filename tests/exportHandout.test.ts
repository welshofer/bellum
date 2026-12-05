import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSROOM_CHAPTERS } from '../src/data/operations';
import { getPrimarySourceForChapter } from '../src/data/primarySources';
import {
  buildChapterHandoutHtml,
  escapeHtml,
  getBattlesForChapter,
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
  });
});
