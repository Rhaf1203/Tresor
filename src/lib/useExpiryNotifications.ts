import { useEffect } from "react";
import type { Document } from "../types";
import { isExpired, isExpiringWithin } from "./dates";
import { sendAppNotification, EXPIRY_WARNING_DAYS } from "./expiry";

/**
 * Surfaces expired / soon-to-expire documents as a notification when a profile
 * is opened. Fires once per profile (keyed on `pid`), not on every document
 * edit — opening a profile is a deliberate user action, so prompting for
 * notification permission here is appropriate.
 */
export function useExpiryNotifications(pid: string, documents: Document[]): void {
  useEffect(() => {
    const expired  = documents.filter(d => d.expirationDate && isExpired(d.expirationDate));
    const expiring = documents.filter(d => d.expirationDate && isExpiringWithin(d.expirationDate, EXPIRY_WARNING_DAYS));
    if (expired.length)  void sendAppNotification("Tresor — Expired", `${expired.map(d => d.name).join(", ")} has expired.`, { prompt: true });
    if (expiring.length) void sendAppNotification("Tresor — Expiring Soon", `${expiring.map(d => d.name).join(", ")} expires within ${EXPIRY_WARNING_DAYS} days.`, { prompt: true });
    // Intentionally keyed on pid only: notify on profile open, not every edit.
  }, [pid]);
}
