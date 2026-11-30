// utils/format.ts
// Duration formatting, date helpers, and misc utilities

/**
 * Format seconds into a human-readable duration string.
 * e.g. 3 → "3s", 90 → "1m 30s", 3720 → "1h 2m"
 */
export function formatDuration(seconds: number): string {
  if (seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (m > 0) {
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  return `${s}s`;
}

/**
 * Format seconds into a compact label suitable for chart axes.
 * e.g. 3600 → "1h", 1800 → "30m"
 */
export function formatDurationCompact(seconds: number): string {
  if (seconds >= 3600) return `${Math.round(seconds / 3600)}h`;
  if (seconds >= 60)   return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds)}s`;
}

/**
 * Format a Date (or ISO string) as "Mon, Nov 28" style label.
 */
export function formatDateLabel(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format a Date as "YYYY-MM-DD" for API requests.
 */
export function toISODateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse "YYYY-MM-DD" into a local Date (midnight).
 */
export function fromISODateString(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Returns today's date as "YYYY-MM-DD".
 */
export function todayISO(): string {
  return toISODateString(new Date());
}

/**
 * Returns true if the date string is today.
 */
export function isToday(dateStr: string): boolean {
  return dateStr === todayISO();
}

/**
 * Capitalize the first letter of a string.
 */
export function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Extract a user's first name from a full name or email.
 */
export function getFirstName(nameOrEmail: string): string {
  if (!nameOrEmail) return 'there';
  const name = nameOrEmail.includes('@')
    ? nameOrEmail.split('@')[0]
    : nameOrEmail;
  return capitalize(name.split(/[\s._-]/)[0]);
}

/**
 * Returns a greeting based on current hour.
 */
export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Clamp a number between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Returns the percentage of part over total, clamped 0–100.
 */
export function percentage(part: number, total: number): number {
  if (total === 0) return 0;
  return clamp((part / total) * 100, 0, 100);
}

/**
 * Strip protocol from a domain for display (e.g. "https://www.google.com" → "google.com").
 */
export function cleanDomain(domain: string): string {
  return domain
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
}

/**
 * Format a timestamp (ms or ISO string) to "h:mm a" (e.g. "2:34 PM").
 */
export function formatTime(ts: number | string): string {
  const d = typeof ts === 'string' ? new Date(ts) : new Date(ts);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
