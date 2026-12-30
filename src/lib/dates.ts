// Single source of truth for expiry math and date display. Everything that
// reasons about document dates calls these, so badges, reminders and the
// timeline can never disagree.
//
// Expiry works in whole local calendar days: a document is valid through its
// expiration date and expired from the next day on.

export const MS_PER_DAY = 86_400_000;

/** "YYYY-MM-DD" means that day where the user is — `new Date()` would read it as UTC. */
function parseDate(date: string | Date): Date {
  if (typeof date !== "string") return date;
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(date);
}

const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY;

/** Calendar days until `date`: 0 today, negative once past, NaN if unparseable. */
export function daysUntil(date: string | Date, now: Date = new Date()): number {
  return dayNumber(parseDate(date)) - dayNumber(now);
}

/** True from the day after `date`. */
export function isExpired(date: string | Date, now: Date = new Date()): boolean {
  return daysUntil(date, now) < 0;
}

/** True when `date` is today or no more than `days` away. */
export function isExpiringWithin(date: string | Date, days: number, now: Date = new Date()): boolean {
  const left = daysUntil(date, now);
  return left >= 0 && left <= days;
}

/** Format a date as an en-US string; pass Intl options for a specific shape. */
export function formatDate(date: string | Date, opts?: Intl.DateTimeFormatOptions): string {
  return parseDate(date).toLocaleDateString("en-US", opts);
}

/** "Jun 12" — compact, no year. */
export const formatShortDate = (date: string | Date) =>
  formatDate(date, { month: "short", day: "numeric" });

/** "Jun 12, 2026" — compact with year. */
export const formatMediumDate = (date: string | Date) =>
  formatDate(date, { month: "short", day: "numeric", year: "numeric" });

/** "June 12, 2026" — full month name. */
export const formatLongDate = (date: string | Date) =>
  formatDate(date, { year: "numeric", month: "long", day: "numeric" });

/** "Jun 12, 2026, 09:30 AM" — date with time of day. */
export const formatDateTime = (date: string | Date) =>
  formatDate(date, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
