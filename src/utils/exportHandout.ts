import { BattleEvent, ClassroomChapter } from '../types/ww2';
import { BATTLE_EVENTS } from '../data/operations';
import { PrimarySourceQuote, getPrimarySourceForChapter } from '../data/primarySources';
import { sanitizeDownloadFilename } from './exportData';
import { parseDateToDay } from './time';

export const HANDOUT_CSP_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none';";

/**
 * Escapes all HTML-significant characters so untrusted or punctuation-rich
 * strings can never inject markup or script into generated print documents.
 */
export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getBattlesForChapter(chapter: ClassroomChapter, limit = 10): BattleEvent[] {
  const startDay = parseDateToDay(chapter.startDate);
  const endDay = parseDateToDay(chapter.endDate);
  return BATTLE_EVENTS.filter((b) => {
    const bd = parseDateToDay(b.date);
    return bd >= startDay && bd <= endDay;
  })
    .sort((a, b) => b.importance - a.importance || parseDateToDay(a.date) - parseDateToDay(b.date))
    .slice(0, limit)
    .sort((a, b) => parseDateToDay(a.date) - parseDateToDay(b.date));
}

export function buildChapterHandoutHtml(
  chapter: ClassroomChapter,
  quote: PrimarySourceQuote | null,
  battles: BattleEvent[]
): string {
  const safeNumber = escapeHtml(String(chapter.number));
  const safeTitle = escapeHtml(chapter.title);
  const safeEra = escapeHtml(chapter.eraTag);
  const safeDateRange = escapeHtml(chapter.dateRange);
  const safeSummary = escapeHtml(chapter.summary);
  const safePrompt = escapeHtml(chapter.discussionPrompt);

  const takeawaysHtml = chapter.keyTakeaways
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('\n');

  const quoteHtml = quote
    ? `<section class="quote-box">
        <div class="section-label">PRIMARY SOURCE · ${escapeHtml(quote.date)}</div>
        <blockquote>“${escapeHtml(quote.quote)}”</blockquote>
        <div class="quote-attr">— <strong>${escapeHtml(quote.speaker)}</strong>, ${escapeHtml(quote.role)} (${escapeHtml(quote.source)})</div>
      </section>`
    : '';

  const battlesRows = battles
    .map(
      (b) => `<tr>
        <td class="mono">${escapeHtml(b.date)}</td>
        <td><strong>${escapeHtml(b.name)}</strong><div class="sub">${escapeHtml(b.whyItMatters)}</div></td>
        <td>${escapeHtml(b.theater)}</td>
      </tr>`
    )
    .join('\n');

  const battlesTableHtml =
    battles.length > 0
      ? `<section>
          <div class="section-label">KEY BATTLES &amp; TURNING POINTS</div>
          <table>
            <thead>
              <tr><th>Date</th><th>Event &amp; Historical Significance</th><th>Theater</th></tr>
            </thead>
            <tbody>${battlesRows}</tbody>
          </table>
        </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${HANDOUT_CSP_POLICY}" />
<title>BELLUM Lesson Handout — Chapter ${safeNumber}: ${safeTitle}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #1a1f29;
    background: #ffffff;
    margin: 0;
    padding: 28px 36px;
    line-height: 1.5;
    max-width: 820px;
    margin-inline: auto;
  }
  header {
    border-bottom: 2px solid #232a36;
    padding-bottom: 12px;
    margin-bottom: 18px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
  }
  .brand { font-family: system-ui, sans-serif; font-size: 11px; letter-spacing: 0.18em; font-weight: 700; color: #7c5c1f; text-transform: uppercase; }
  h1 { margin: 4px 0 2px; font-size: 22px; line-height: 1.2; color: #11161f; }
  .meta { font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: #4a5568; }
  .student-fields { font-family: system-ui, sans-serif; font-size: 11px; color: #3a4454; text-align: right; line-height: 1.9; white-space: nowrap; }
  .section-label { font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #7c5c1f; margin-bottom: 6px; }
  section { margin-bottom: 18px; }
  p { margin: 0 0 8px; font-size: 13.5px; }
  ul { margin: 4px 0 0; padding-left: 20px; font-size: 13px; }
  li { margin-bottom: 5px; }
  .quote-box { background: #faf7f0; border-left: 3px solid #9c7426; padding: 10px 14px; border-radius: 0 6px 6px 0; }
  blockquote { margin: 0 0 6px; font-style: italic; font-size: 14px; color: #1a202c; }
  .quote-attr { font-family: system-ui, sans-serif; font-size: 11px; color: #4a5568; }
  .discussion { border: 1.5px solid #9c7426; background: #fffdf7; border-radius: 6px; padding: 10px 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; font-family: system-ui, sans-serif; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1.5px solid #2d3748; padding: 5px 6px; color: #2d3748; }
  td { border-bottom: 1px solid #e2e8f0; padding: 6px; vertical-align: top; }
  .mono { font-family: ui-monospace, Menlo, monospace; font-size: 11px; white-space: nowrap; color: #4a5568; }
  .sub { font-size: 11px; color: #4a5568; margin-top: 2px; }
  .notes-lines { border-top: 1px dashed #cbd5e0; margin-top: 10px; }
  .note-line { height: 26px; border-bottom: 1px solid #cbd5e0; }
  .print-bar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-bottom: 16px; }
  .print-hint { font-family: system-ui, sans-serif; font-size: 12px; color: #334155; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 6px; }
  .print-hint kbd { font-family: ui-monospace, Menlo, monospace; font-size: 11px; background: #ffffff; border: 1px solid #94a3b8; border-radius: 4px; padding: 1px 5px; color: #0f172a; }
  @media print {
    body { padding: 0; }
    .print-bar { display: none; }
    header, .quote-box, .discussion, tr { break-inside: avoid; page-break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="print-bar" role="note">
    <div class="print-hint">Press <kbd>Ctrl+P</kbd> or <kbd>⌘P</kbd> to Print / Save as PDF</div>
  </div>
  <header>
    <div>
      <div class="brand">BELLUM · Global Atlas of WWII (1931–1946) · Chapter ${safeNumber}</div>
      <h1>${safeTitle}</h1>
      <div class="meta">${safeEra} · ${safeDateRange}</div>
    </div>
    <div class="student-fields">
      Name: _______________________<br/>
      Class / Date: _________________
    </div>
  </header>

  <section>
    <div class="section-label">HISTORICAL OVERVIEW</div>
    <p>${safeSummary}</p>
  </section>

  ${quoteHtml}

  <section>
    <div class="section-label">MAP OBSERVATION CHECKLIST</div>
    <ul>${takeawaysHtml}</ul>
  </section>

  ${battlesTableHtml}

  <section class="discussion">
    <div class="section-label">DISCUSSION &amp; ESSAY PROMPT</div>
    <p><em>“${safePrompt}”</em></p>
    <div class="notes-lines">
      <div class="note-line"></div>
      <div class="note-line"></div>
      <div class="note-line"></div>
      <div class="note-line"></div>
    </div>
  </section>
</body>
</html>`;
}

/**
 * Opens a self-contained printable study guide for the active WWII chapter
 * (falls back cleanly to downloading an .html study guide if popups are blocked).
 */
export function openPrintableChapterHandout(
  chapter: ClassroomChapter,
  preopenedWindow?: Window | null
): 'printed' | 'downloaded' {
  const quote = getPrimarySourceForChapter(chapter.id);
  const battles = getBattlesForChapter(chapter, 8);
  const html = buildChapterHandoutHtml(chapter, quote, battles);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  let win: Window | null = preopenedWindow ?? null;
  if (preopenedWindow === undefined) {
    try {
      // Open without 'noopener' feature string because WHATWG HTML returns null even on success
      // when 'noopener' is set; immediately sever win.opener before navigating to the CSP-hardened blob.
      win = window.open('', '_blank');
    } catch {
      win = null;
    }
  }
  if (win && !win.closed && win.location) {
    try {
      win.opener = null;
    } catch {
      // Ignore read-only opener implementations in restricted frames
    }
    try {
      if (typeof win.location.replace === 'function') {
        win.location.replace(blobUrl);
      } else {
        win.location.href = blobUrl;
      }
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return 'printed';
    } catch {
      try {
        win.close?.();
      } catch {
        // Ignore close errors in sandboxed frames
      }
    }
  }

  // Fallback if popup blocker or sandboxed frame prevents opening a new tab
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = sanitizeDownloadFilename(
    `bellum-chapter-${String(chapter.number).padStart(2, '0')}-handout.html`,
    'bellum-handout.html'
  );
  let clickedOk = false;
  try {
    link.click();
    clickedOk = true;
  } finally {
    if (clickedOk) {
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5_000);
    } else {
      URL.revokeObjectURL(blobUrl);
    }
  }
  return 'downloaded';
}
