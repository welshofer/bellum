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

export const DEFAULT_EVENTS_EXPORT_HEADING =
  'BELLUM — WWII Chronological Event Export (1931–1946)';

/**
 * Builds a contextual Markdown heading reflecting active theater, Turning Points,
 * and search filters, returning DEFAULT_EVENTS_EXPORT_HEADING when unfiltered.
 */
export function buildEventsExportHeading(opts: {
  theaterLabel?: string;
  query?: string;
  turningPointsOnly?: boolean;
}): string {
  const parts: string[] = [];
  const theater = (opts.theaterLabel || '').trim();
  if (theater && theater.toLowerCase() !== 'all') {
    parts.push(theater);
  }
  if (opts.turningPointsOnly) {
    parts.push('Turning Points');
  }
  const query = (opts.query || '').trim();
  if (query) {
    const clipped = query.length > 48 ? `${query.slice(0, 47)}…` : query;
    parts.push(`Search: "${clipped}"`);
  }
  if (parts.length === 0) return DEFAULT_EVENTS_EXPORT_HEADING;
  return (
    sanitizeMarkdownHeading(`BELLUM — WWII Events (${parts.join(' · ')})`) ||
    DEFAULT_EVENTS_EXPORT_HEADING
  );
}

export function eventsToMarkdown(
  events: BattleEvent[],
  heading = DEFAULT_EVENTS_EXPORT_HEADING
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

/**
 * Builds a descriptive, sanitized filename for filtered WWII event exports
 * encoding theater filter, optional search query slug, chapter/timeline date, and row count.
 */
export function buildEventsExportFilename(opts: {
  theater?: string;
  query?: string;
  count: number;
  dateISO?: string;
  ext: 'csv' | 'md';
}): string {
  const safeTheater = (opts.theater || 'all')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'all';
  const querySlug = (opts.query || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
    .replace(/-+$/, '');
  const safeDate =
    opts.dateISO && /^\d{4}-\d{2}-\d{2}$/.test(opts.dateISO) ? opts.dateISO : '';
  const safeCount = Number.isFinite(opts.count) && opts.count >= 0 ? Math.floor(opts.count) : 0;
  const parts = ['bellum-ww2-events', safeTheater];
  if (querySlug) parts.push(querySlug);
  if (safeDate) parts.push(safeDate);
  parts.push(String(safeCount));
  return sanitizeDownloadFilename(
    `${parts.join('-')}.${opts.ext}`,
    `bellum-ww2-events.${opts.ext}`
  );
}

/**
 * Triggers a browser file download from an existing object URL by temporarily
 * attaching a hidden anchor element to document.body (for Firefox/Safari reliability),
 * detaching it in finally, and revoking the URL immediately on throw or after revokeDelayMs.
 */
export function triggerObjectUrlDownload(
  url: string,
  filename: string,
  revokeDelayMs = 5_000
): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeDownloadFilename(filename);
  if (link.style) {
    link.style.display = 'none';
  }
  const body = document.body;
  const delay = Math.max(250, revokeDelayMs);
  let attached = false;
  let clickedOk = false;
  try {
    if (body && typeof body.appendChild === 'function') {
      body.appendChild(link);
      attached = true;
    }
    link.click();
    clickedOk = true;
  } finally {
    if (attached) {
      if (typeof link.remove === 'function') {
        link.remove();
      } else if (body && typeof body.removeChild === 'function') {
        body.removeChild(link);
      }
    }
    if (clickedOk) {
      window.setTimeout(() => URL.revokeObjectURL(url), delay);
    } else {
      URL.revokeObjectURL(url);
    }
  }
}

export function triggerBlobDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 5_000
): void {
  const url = URL.createObjectURL(blob);
  triggerObjectUrlDownload(url, filename, revokeDelayMs);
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
  triggerBlobDownload(blob, filename, revokeDelayMs);
}
