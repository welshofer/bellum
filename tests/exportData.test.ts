import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_EVENTS } from '../src/data/operations';
import {
  downloadTextFile,
  eventsToCsv,
  eventsToMarkdown,
  sanitizeCsvCell,
  sanitizeDownloadFilename,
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
});
