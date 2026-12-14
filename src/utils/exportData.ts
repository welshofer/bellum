import { BattleEvent } from '../types/ww2';

const FORMULA_LEAD_RE = /^[\s]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and applies strict RFC 4180 CSV quoting.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const safe = FORMULA_LEAD_RE.test(str) ? `'${str}` : str;
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeMarkdownCell(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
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
  const lines: string[] = [
    `# ${heading}`,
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
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeDownloadFilename(filename);
  link.click();
  const delay = Math.max(250, revokeDelayMs);
  window.setTimeout(() => URL.revokeObjectURL(url), delay);
}
