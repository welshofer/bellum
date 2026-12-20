import { BattleEvent } from '../types/ww2';

const FORMULA_LEAD_RE = /^[\s]*[=+\-@\t\r]/;
const DISALLOWED_C0_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
export const UTF8_BOM = '\uFEFF';

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) after stripping C0/DEL control bytes
 * and applies strict RFC 4180 CSV quoting.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(DISALLOWED_C0_RE, '');
  const safe = FORMULA_LEAD_RE.test(str) ? `'${str}` : str;
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Escapes Markdown table cell metacharacters, raw HTML angle brackets, and control/newline characters.
 */
export function escapeMarkdownCell(raw: unknown): string {
  return String(raw ?? '')
    .replace(DISALLOWED_C0_RE, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/[|<>*_`[\]]/g, (ch) => `\\${ch}`)
    .trim();
}

export function sanitizeMarkdownHeading(heading: string): string {
  return String(heading ?? '')
    .replace(DISALLOWED_C0_RE, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .trim();
}

export function eventsToCsv(events: BattleEvent[]): string {
  const header = [
    'Date',
    'End Date',
    'Event',
    'Theater',
    'Importance',
    'Commanders',
    'Casualties / Impact',
    'Why It Matters',
  ];
  const rows = events.map((b) =>
    [
      b.date,
      b.endDate,
      b.name,
      b.theater,
      b.importance,
      b.commanders,
      b.casualties || '',
      b.whyItMatters,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function eventsToMarkdown(
  events: BattleEvent[],
  heading = 'BELLUM — WWII Chronological Event Export (1931–1946)'
): string {
  const safeHeading = sanitizeMarkdownHeading(heading) || 'BELLUM Export';
  const lines: string[] = [
    `# ${safeHeading}`,
    '',
    `Exported ${events.length} historical events.`,
    '',
    '| Date | Event | Theater | Commanders | Why It Matters |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const b of events) {
    lines.push(
      `| ${escapeMarkdownCell(b.date)} | **${escapeMarkdownCell(b.name)}** | ${escapeMarkdownCell(b.theater)} | ${escapeMarkdownCell(b.commanders)} | ${escapeMarkdownCell(b.whyItMatters)} |`
    );
  }
  return lines.join('\n');
}

/**
 * Strips path traversal, control characters, and unsafe filesystem characters from download filenames.
 */
export function sanitizeDownloadFilename(raw: string, fallback = 'bellum-export.txt'): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+/, '')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime: string,
  revokeDelayMs = 5_000
): void {
  const payload =
    mime.toLowerCase().includes('text/csv') && !content.startsWith(UTF8_BOM)
      ? `${UTF8_BOM}${content}`
      : content;
  const blob = new Blob([payload], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeDownloadFilename(filename);
  const delay = Math.max(250, revokeDelayMs);
  let clickedOk = false;
  try {
    link.click();
    clickedOk = true;
  } finally {
    if (clickedOk) {
      window.setTimeout(() => URL.revokeObjectURL(url), delay);
    } else {
      URL.revokeObjectURL(url);
    }
  }
}
