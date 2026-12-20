import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_DATE_STR,
  MAX_DATE_STR,
  MIN_DAY,
  MAX_DAY,
  TOTAL_DAYS,
  parseDateToDay,
  parseStrictISODateToDay,
  dayToDate,
  formatDayISO,
  formatDayLong,
  formatDayShort,
  clamp,
  lerp,
  smoothstep,
  getWarPhase,
} from '../src/utils/time';

describe('time utilities', () => {
  it('round-trips ISO dates cleanly including leap days', () => {
    const samples = [
      '1931-09-01',
      '1932-02-29',
      '1939-09-01',
      '1940-02-29',
      '1941-12-07',
      '1944-02-29',
      '1944-06-06',
      '1945-05-08',
      '1945-09-02',
      '1946-12-31',
    ];
    for (const s of samples) {
      const day = parseDateToDay(s);
      assert.equal(formatDayISO(day), s, `Failed ISO roundtrip for ${s}`);
      assert.ok(Number.isFinite(day));
    }
  });

  it('defines consistent global timeline boundaries', () => {
    assert.equal(MIN_DATE_STR, '1931-09-01');
    assert.equal(MAX_DATE_STR, '1946-12-31');
    assert.equal(TOTAL_DAYS, MAX_DAY - MIN_DAY);
    assert.ok(TOTAL_DAYS > 5500 && TOTAL_DAYS < 5700);
  });

  it('formats long and short human dates accurately', () => {
    const dDay = parseDateToDay('1944-06-06');
    assert.equal(formatDayLong(dDay), 'June 6, 1944');
    assert.equal(formatDayShort(dDay), 'Jun 6, 1944');
    assert.equal(dayToDate(dDay).getUTCFullYear(), 1944);
  });

  it('clamps, lerps, and smoothsteps within bounds', () => {
    assert.equal(clamp(-5, 0, 10), 0);
    assert.equal(clamp(15, 0, 10), 10);
    assert.equal(clamp(4, 0, 10), 4);
    assert.equal(lerp(10, 20, 0.25), 12.5);
    assert.equal(smoothstep(-1), 0);
    assert.equal(smoothstep(0), 0);
    assert.equal(smoothstep(0.5), 0.5);
    assert.equal(smoothstep(1), 1);
    assert.equal(smoothstep(2), 1);
  });

  it('returns distinct historical war phases across 1931-1946', () => {
    const dates = [
      '1932-01-01',
      '1938-10-01',
      '1940-06-14',
      '1942-11-18',
      '1943-07-12',
      '1945-04-30',
      '1946-06-01',
    ];
    const labels = dates.map((d) => getWarPhase(parseDateToDay(d)).label);
    assert.equal(new Set(labels).size, dates.length, 'Expected 7 distinct war phases');
  });

  it('rejects impossible calendar dates and malformed strings in parseStrictISODateToDay', () => {
    assert.equal(parseStrictISODateToDay('1944-02-29'), parseDateToDay('1944-02-29'));
    assert.equal(parseStrictISODateToDay('1943-02-29'), null);
    assert.equal(parseStrictISODateToDay('1944-02-31'), null);
    assert.equal(parseStrictISODateToDay('1944-04-31'), null);
    assert.equal(parseStrictISODateToDay('1944-13-01'), null);
    assert.equal(parseStrictISODateToDay('not-a-date'), null);
    // Negative control: raw parseDateToDay overflows Feb 31 into Mar 2
    assert.equal(formatDayISO(parseDateToDay('1944-02-31')), '1944-03-02');
  });

  it('floors negative fractional playback days consistently and falls back cleanly on NaN (FUNC-2)', () => {
    const dDay = parseDateToDay('1944-06-06');
    assert.ok(dDay < 0, 'WWII Unix epoch day indices are negative');
    // 65% and 99% through June 6 must remain June 6 (not round up to June 7)
    assert.equal(formatDayISO(dDay + 0.65), '1944-06-06');
    assert.equal(formatDayLong(dDay + 0.99), 'June 6, 1944');
    assert.equal(formatDayShort(dDay + 0.51), 'Jun 6, 1944');
    assert.equal(formatDayISO(dDay + 0.01), '1944-06-06');
    // Non-finite inputs must fall back safely instead of emitting NaN strings
    assert.equal(formatDayISO(Number.NaN), MIN_DATE_STR);
    assert.equal(formatDayLong(Number.POSITIVE_INFINITY), 'September 1, 1931');
    assert.equal(getWarPhase(Number.NaN).label, 'MANCHURIA & RISE OF AXIS');
  });

  it('recovers safely to min when clamp receives NaN while preserving finite & infinite bounds (STAB-12)', () => {
    assert.equal(clamp(Number.NaN, -100, 100), -100);
    assert.equal(clamp(Number.NaN, MIN_DAY, MAX_DAY), MIN_DAY);
    assert.equal(clamp(Number.NEGATIVE_INFINITY, 0, 10), 0);
    assert.equal(clamp(Number.POSITIVE_INFINITY, 0, 10), 10);
    assert.equal(clamp(5, 0, 10), 5);
  });
});
