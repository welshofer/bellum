import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE_EVENTS } from '../src/data/operations';
import { eventsToCsv, eventsToMarkdown, sanitizeCsvCell } from '../src/utils/exportData';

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
});
