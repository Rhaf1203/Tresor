import { EXPIRY_WARNING_DAYS } from "./expiry";
import { daysUntilExact } from "./dates";

// Expiry buckets for the timeline layout — the vault sorted by urgency
// instead of by category. "soon" matches the warning window used everywhere
// else so the timeline never disagrees with the status badges.

export type ExpiryBucket = "expired" | "soon" | "upcoming" | "later" | "none";

export const BUCKET_ORDER: readonly ExpiryBucket[] = ["expired", "soon", "upcoming", "later", "none"];

export const BUCKET_LABELS: Record<ExpiryBucket, string> = {
  expired:  "Expired",
  soon:     `Expiring within ${EXPIRY_WARNING_DAYS} days`,
  upcoming: "Within 90 days",
  later:    "Later",
  none:     "No expiration date",
};

const UPCOMING_DAYS = 90;

export function expiryBucket(expirationDate: string | undefined, nowMs: number = Date.now()): ExpiryBucket {
  if (!expirationDate) return "none";
  const days = daysUntilExact(expirationDate, new Date(nowMs));
  if (Number.isNaN(days)) return "none";
  if (days < 0) return "expired";
  if (days <= EXPIRY_WARNING_DAYS) return "soon";
  if (days <= UPCOMING_DAYS) return "upcoming";
  return "later";
}

export interface ExpiryGroup<T> {
  bucket: ExpiryBucket;
  docs: T[];
}

/**
 * Groups documents into non-empty buckets in urgency order. Dated buckets are
 * sorted soonest-first; "none" keeps the caller's order.
 */
export function groupByExpiry<T extends { expirationDate?: string }>(
  docs: readonly T[],
  nowMs: number = Date.now(),
): ExpiryGroup<T>[] {
  const byBucket = new Map<ExpiryBucket, T[]>();
  for (const doc of docs) {
    const bucket = expiryBucket(doc.expirationDate, nowMs);
    const list = byBucket.get(bucket);
    if (list) { list.push(doc); } else { byBucket.set(bucket, [doc]); }
  }
  const expiryTime = (d: T) => new Date(d.expirationDate!).getTime();
  return BUCKET_ORDER
    .filter(bucket => byBucket.has(bucket))
    .map(bucket => {
      const list = byBucket.get(bucket)!;
      if (bucket !== "none") list.sort((a, b) => expiryTime(a) - expiryTime(b));
      return { bucket, docs: list };
    });
}
