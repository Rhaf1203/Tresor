// Single source of truth for expiry math and date display. The same
// "days until a date" calculation and the same en-US date formats were being
// hand-written in App.tsx, DocumentDetailModal, ActivityLogModal, timeline.ts
// and expiry.ts — so a change to how expiry is judged or shown meant editing
// every copy. Everything that reasons about document dates now calls these.

export const MS_PER_DAY = 86_400_000;

function timeOf(date: string | Date): number {
  return (typeof date === "string" ? new Date(date) : date).getTime();
}

/** Fractional days from `now` until `date`; negative when `date` is past. */
export function daysUntilExact(date: string | Date, now: Date = new Date()): number {
  return (timeOf(date) - now.getTime()) / MS_PER_DAY;
}

/** Whole days until `date`, rounded up — how a person counts "N days left". */
export function daysUntil(date: string | Date, now: Date = new Date()): number {
  return Math.ceil(daysUntilExact(date, now));
}

/** True once `date` is in the past. */
export function isExpired(date: string | Date, now: Date = new Date()): boolean {
  return timeOf(date) < now.getTime();
}

/** True when `date` is still in the future but no more than `days` away. */
export function isExpiringWithin(date: string | Date, days: number, now: Date = new Date()): boolean {
  const diff = timeOf(date) - now.getTime();
  return diff > 0 && diff <= days * MS_PER_DAY;
}

/** Format a date as an en-US string; pass Intl options for a specific shape. */
export function formatDate(date: string | Date, opts?: Intl.DateTimeFormatOptions): string {
  return (typeof date === "string" ? new Date(date) : date).toLocaleDateString("en-US", opts);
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
