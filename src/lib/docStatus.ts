import { EXPIRY_WARNING_DAYS } from "./expiry";

// Document validity derived from the expiration date. "archive" is the
// internal id (kept for stored-filter compatibility); users see "Expired".

export type DocStatus = "active" | "warning" | "archive";

const MS_PER_DAY = 86_400_000;

export function docStatus(expirationDate?: string, nowMs: number = Date.now()): DocStatus | null {
  if (!expirationDate) return null;
  const expiry = new Date(expirationDate).getTime();
  if (Number.isNaN(expiry)) return null;
  const days = (expiry - nowMs) / MS_PER_DAY;
  if (days < 0) return "archive";
  if (days <= EXPIRY_WARNING_DAYS) return "warning";
  return "active";
}

export const STATUS_BADGE: Record<DocStatus, { label: string; cls: string }> = {
  active:  { label: "Active",   cls: "text-green-600 dark:text-green-400 bg-green-500/10 border-green-500/20" },
  warning: { label: "Expiring", cls: "text-yellow-600 dark:text-yellow-400 bg-yellow-500/10 border-yellow-500/20" },
  archive: { label: "Expired",  cls: "text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/20" },
};
