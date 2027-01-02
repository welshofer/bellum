import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BATTLE_EVENTS } from '../src/data/operations';
import {
  DEFAULT_EVENTS_EXPORT_HEADING,
  UTF8_BOM,
  buildEventsExportFilename,
  buildEventsExportHeading,
  downloadTextFile,
  escapeMarkdownCell,
  eventsToCsv,
  eventsToMarkdown,
  sanitizeCsvCell,
  sanitizeDownloadFilename,
  sanitizeMarkdownHeading,
  triggerBlobDownload,
} from '../src/utils/exportData';

describe('CSV and Markdown war-diary timeline exporter', () => {
  it('neutralizes CSV formula injection payloads and applies RFC 4180 quoting', () => {
    assert.equal(sanitizeCsvCell('=CMD|\' /C calc\'!A0'), `"'=CMD|' /C calc'!A0"`.replace(/"/g, '') );
    assert.ok(sanitizeCsvCell('=SUM(A1:A5)').startsWith("'="));
    assert.ok(sanitizeCsvCell('+1+1').startsWith("'+"));
    assert.ok(sanitizeCsvCell('-2+3').startsWith("'-"));
    assert.ok(sanitizeCsvCell('@HYPERLINK("x")').startsWith(`"'@`));
    assert.ok(sanitizeCsvCell('  =1+1').startsWith("'  ="));
    assert.equal(sanitizeCsvCell('Normandy, "D-Day"'), '"Normandy, ""D-Day"""');
  });

  it('exports valid CSV and Markdown tables for filtered WWII battle events', () => {
    const sample = BATTLE_EVENTS.slice(0, 5);
    const csv = eventsToCsv(sample);
    const csvLines = csv.split('\n');
    assert.equal(csvLines.length, 6);
    assert.ok(csvLines[0].startsWith('Date,End Date,Event,Theater'));

    const md = eventsToMarkdown(sample);
    assert.ok(md.includes('# BELLUM'));
    assert.ok(md.includes('| Date | Event | Theater |'));
    assert.ok(md.includes(sample[0].date));
  });

  it('sanitizes unsafe download filenames and defers blob URL revocation past click()', () => {
    assert.equal(sanitizeDownloadFilename('../../evil/deck:1?.json'), 'evil-deck-1-.json');
    assert.equal(sanitizeDownloadFilename('bellum-lesson-deck-1944-06-06.json'), 'bellum-lesson-deck-1944-06-06.json');
    assert.equal(sanitizeDownloadFilename('   '), 'bellum-export.txt');

    // Verify downloadTextFile does NOT synchronously revoke object URL before deferred timer runs
    const origUrl = globalThis.URL;
    const origDoc = (globalThis as Record<string, unknown>).document;
    const origWin = (globalThis as Record<string, unknown>).window;
    let clicked = false;
    let revokedSync = false;
    let scheduledDelay = 0;
    const scheduled: (() => void)[] = [];
    try {
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          download: '',
          click: () => {
            clicked = true;
          },
        }),
      };
      (globalThis as Record<string, unknown>).window = {
        setTimeout: (cb: () => void, ms: number) => {
          scheduledDelay = ms;
          scheduled.push(cb);
          return 1;
        },
      };
      const origCreate = origUrl.createObjectURL;
      const origRevoke = origUrl.revokeObjectURL;
      origUrl.createObjectURL = () => 'blob:bellum-test';
      origUrl.revokeObjectURL = () => {
        revokedSync = true;
      };
      try {
        downloadTextFile('{"ok":true}', 'deck.json', 'application/json');
        assert.equal(clicked, true);
        assert.equal(revokedSync, false, 'object URL must not be revoked synchronously after click()');
        assert.ok(scheduledDelay >= 250);
        assert.equal(scheduled.length, 1);
        scheduled[0]();
        assert.equal(revokedSync, true, 'deferred cleanup must revoke object URL');
      } finally {
        origUrl.createObjectURL = origCreate;
        origUrl.revokeObjectURL = origRevoke;
      }
    } finally {
      (globalThis as Record<string, unknown>).document = origDoc;
      (globalThis as Record<string, unknown>).window = origWin;
    }
  });

  it('strips C0 control bytes before CSV formula neutralization, escapes Markdown/HTML injection, and prepends UTF-8 BOM on CSV downloads (SEC-1)', async () => {
    assert.equal(sanitizeCsvCell('\u0000=CMD|\'calc\''), "'=CMD|'calc'");
    assert.equal(sanitizeCsvCell('\u000b+1+1'), "'+1+1");
    assert.equal(sanitizeCsvCell('\u001f-2+3'), "'-2+3");
    assert.equal(sanitizeCsvCell('\u007f@SUM(A1)'), "'@SUM(A1)");

    const escaped = escapeMarkdownCell('A\\B | <script>alert(1)</script> *bold* `code`\rNext');
    assert.ok(!escaped.includes('<script>'));
    assert.ok(!escaped.includes('\r'));
    assert.ok(escaped.includes('\\\\'));
    assert.ok(escaped.includes('\\|'));
    assert.ok(escaped.includes('\\*bold\\*'));
    assert.ok(escaped.includes('\\`code\\`'));

    const safeHeading = sanitizeMarkdownHeading('Title\n## Injected <img src=x>');
    assert.ok(!safeHeading.includes('\n'));
    assert.ok(!safeHeading.includes('<img'));

    const md = eventsToMarkdown(BATTLE_EVENTS.slice(0, 1), 'Head\n<script>x</script>');
    assert.ok(!md.includes('<script>'));
    assert.equal(md.split('\n')[0].startsWith('# Head'), true);

    // Verify CSV download prepends UTF-8 BOM for Excel Unicode compatibility
    const origUrl = globalThis.URL;
    const origDoc = (globalThis as Record<string, unknown>).document;
    const origWin = (globalThis as Record<string, unknown>).window;
    let capturedBlob: Blob | null = null;
    try {
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({ href: '', download: '', click: () => {} }),
      };
      (globalThis as Record<string, unknown>).window = { setTimeout: () => 1 };
      const origCreate = origUrl.createObjectURL;
      origUrl.createObjectURL = ((b: Blob) => {
        capturedBlob = b;
        return 'blob:csv-bom-test';
      }) as typeof origUrl.createObjectURL;
      try {
        downloadTextFile('Date,Event\n1944-06-06,D-Day — Normandy', 'events.csv', 'text/csv;charset=utf-8');
        assert.ok(capturedBlob);
        const bytes = new Uint8Array(await (capturedBlob as Blob).arrayBuffer());
        assert.deepEqual(
          Array.from(bytes.slice(0, 3)),
          [0xef, 0xbb, 0xbf],
          'CSV download blob must begin with UTF-8 BOM bytes (EF BB BF)'
        );
      } finally {
        origUrl.createObjectURL = origCreate;
      }
    } finally {
      (globalThis as Record<string, unknown>).document = origDoc;
      (globalThis as Record<string, unknown>).window = origWin;
    }
  });

  it('revokes Blob URL immediately in finally when link.click() throws inside downloadTextFile (REL-8)', () => {
    const origUrl = globalThis.URL;
    const origDoc = (globalThis as Record<string, unknown>).document;
    const origWin = (globalThis as Record<string, unknown>).window;
    const origCreate = origUrl.createObjectURL;
    const origRevoke = origUrl.revokeObjectURL;
    const revoked: string[] = [];
    try {
      (globalThis as Record<string, unknown>).document = {
        createElement: () => ({
          href: '',
          download: '',
          click: () => {
            throw new Error('Simulated click failure');
          },
        }),
      };
      (globalThis as Record<string, unknown>).window = { setTimeout: () => 1 };
      origUrl.createObjectURL = () => 'blob:rel8-export-data';
      origUrl.revokeObjectURL = (u: string) => {
        revoked.push(u);
      };
      assert.throws(() => downloadTextFile('a,b', 'fail.csv', 'text/csv'), /Simulated click failure/);
      assert.deepEqual(revoked, ['blob:rel8-export-data']);
    } finally {
      origUrl.createObjectURL = origCreate;
      origUrl.revokeObjectURL = origRevoke;
      (globalThis as Record<string, unknown>).document = origDoc;
      (globalThis as Record<string, unknown>).window = origWin;
    }
  });

  it('attaches anchor to document.body before click, detaches in finally even on throw, and builds descriptive event filenames (Loop 208)', () => {
    assert.equal(
      buildEventsExportFilename({
        theater: 'pacific',
        query: 'Midway / Coral Sea!',
        count: 14,
        dateISO: '1942-06-04',
        ext: 'csv',
      }),
      'bellum-ww2-events-pacific-midway-coral-sea-1942-06-04-14.csv'
    );
    assert.equal(
      buildEventsExportFilename({
        theater: 'all',
        query: '',
        count: 77,
        dateISO: '1944-06-01',
        ext: 'md',
      }),
      'bellum-ww2-events-all-1944-06-01-77.md'
    );

    const origUrl = globalThis.URL;
    const origDoc = (globalThis as Record<string, unknown>).document;
    const origWin = (globalThis as Record<string, unknown>).window;
    const origCreate = origUrl.createObjectURL;
    const origRevoke = origUrl.revokeObjectURL;
    const events: string[] = [];
    try {
      const makeDoc = (shouldThrow: boolean) => ({
        body: {
          appendChild: () => events.push('append'),
          removeChild: () => events.push('removeChild'),
        },
        createElement: () => ({
          href: '',
          download: '',
          style: { display: '' },
          click: () => {
            events.push('click');
            if (shouldThrow) throw new Error('blocked');
          },
          remove: () => events.push('remove'),
        }),
      });
      (globalThis as Record<string, unknown>).window = { setTimeout: () => 1 };
      origUrl.createObjectURL = () => 'blob:loop-208-attach';
      origUrl.revokeObjectURL = () => events.push('revoke');

      (globalThis as Record<string, unknown>).document = makeDoc(false);
      triggerBlobDownload(new Blob(['hi']), 'test.txt');
      assert.deepEqual(events, ['append', 'click', 'remove']);

      // Negative control: throwing click still detaches anchor AND revokes URL synchronously
      events.length = 0;
      (globalThis as Record<string, unknown>).document = makeDoc(true);
      assert.throws(() => triggerBlobDownload(new Blob(['hi']), 'test.txt'), /blocked/);
      assert.deepEqual(events, ['append', 'click', 'remove', 'revoke']);
    } finally {
      origUrl.createObjectURL = origCreate;
      origUrl.revokeObjectURL = origRevoke;
      (globalThis as Record<string, unknown>).document = origDoc;
      (globalThis as Record<string, unknown>).window = origWin;
    }
  });

  it('builds contextual Markdown headings for active event filters and trims trailing hyphens on sliced filename slugs (Loop 301)', () => {
    // Negative control: unfiltered options return the exact default heading
    assert.equal(buildEventsExportHeading({}), DEFAULT_EVENTS_EXPORT_HEADING);
    assert.equal(
      buildEventsExportHeading({ theaterLabel: 'All', query: '   ', turningPointsOnly: false }),
      DEFAULT_EVENTS_EXPORT_HEADING
    );

    // Filtered heading captures theater, Turning Points, and sanitized search query
    const heading = buildEventsExportHeading({
      theaterLabel: 'Pacific',
      query: 'Midway\n<script>x</script>',
      turningPointsOnly: true,
    });
    assert.ok(heading.includes('Pacific'));
    assert.ok(heading.includes('Turning Points'));
    assert.ok(heading.includes('Search: "Midway'));
    assert.ok(!heading.includes('\n') && !heading.includes('<script>'));

    const md = eventsToMarkdown(BATTLE_EVENTS.slice(0, 2), heading);
    assert.equal(md.split('\n')[0], `# ${heading}`);

    // Long query whose 28th slug char lands on a word-boundary hyphen must NOT leave '--'
    const slug28Boundary = buildEventsExportFilename({
      theater: 'europe',
      query: 'operation overlord normandy beaches',
      count: 6,
      dateISO: '1944-06-06',
      ext: 'csv',
    });
    assert.equal(
      slug28Boundary,
      'bellum-ww2-events-europe-operation-overlord-normandy-1944-06-06-6.csv'
    );
    assert.ok(!slug28Boundary.includes('--'), `Filename must not contain double hyphen: ${slug28Boundary}`);

    const sidebarSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ClassroomSidebar.tsx'),
      'utf8'
    );
    assert.match(sidebarSrc, /buildEventsExportHeading\(\{[\s\S]*?theaterLabel,[\s\S]*?query:\s*eventQuery,[\s\S]*?turningPointsOnly:\s*onlyMajorEvents/);
    assert.match(sidebarSrc, /eventsToMarkdown\(list, heading\)/);
  });
});
