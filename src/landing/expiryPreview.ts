import { daysUntil, formatMediumDate } from "@/lib/dates";
import { docStatus } from "@/lib/docStatus";
import { EXPIRY_WARNING_DAYS } from "@/lib/expiry";

const days = (n: number) => `${n.toLocaleString("en")} day${n === 1 ? "" : "s"}`;

/**
 * What Tresor would do with this expiry date ("YYYY-MM-DD"), using the app's own
 * rules. Null while the date is empty or the year is still being typed.
 */
export function previewExpiry(date: string, now: Date = new Date()): string | null {
  const [y, m, d] = date.split("-").map(Number);
  if (!d || y < 1990 || y > 2099) return null;

  const left = daysUntil(date, now);
  switch (docStatus(date, now.getTime())) {
    case "archive": return `It expired ${days(-left)} ago. Tresor would mark it Expired.`;
    case "warning": return left === 0
      ? "It expires today. Tresor would already be warning you."
      : `${days(left)} left. Tresor would already be warning you.`;
    default: {
      const firstWarning = new Date(y, m - 1, d - EXPIRY_WARNING_DAYS);
      return `${days(left)} left. Tresor would start warning you on ${formatMediumDate(firstWarning)}.`;
    }
  }
}
