import { loadProfiles, loadDocuments } from "../storage";
import { isTauri } from "./env";
import { daysUntilExact } from "./dates";

// ── Expiry digest notifications ───────────────────────────────────────────
// The in-app warnings only help if the vault is open. The desktop app lives
// in the tray, so a daily OS-level digest across all profiles catches
// expiring documents the user would otherwise miss.

export const EXPIRY_WARNING_DAYS = 30;
const LAST_NOTIFIED_KEY = "fv_expiry_last_notified";

export interface ExpiryDigest {
  expired: string[];
  expiring: string[];
}

/** Collect expired / soon-expiring documents across every profile. */
export function buildExpiryDigest(now: Date = new Date()): ExpiryDigest {
  const expired: string[] = [];
  const expiring: string[] = [];
  for (const profile of loadProfiles()) {
    for (const doc of loadDocuments(profile.id)) {
      if (!doc.expirationDate) continue;
      const days = daysUntilExact(doc.expirationDate, now);
      if (Number.isNaN(days)) continue;
      const label = `${doc.name} (${profile.name})`;
      if (days < 0) expired.push(label);
      else if (days <= EXPIRY_WARNING_DAYS) expiring.push(label);
    }
  }
  return { expired, expiring };
}

/**
 * Show an OS notification. Returns true when one was actually shown.
 * `prompt` controls whether missing permission triggers a permission request —
 * only pass true from a user-initiated flow; browsers ignore unsolicited prompts.
 */
export async function sendAppNotification(
  title: string,
  body: string,
  { prompt = false } = {},
): Promise<boolean> {
  if (isTauri) {
    const { isPermissionGranted, requestPermission, sendNotification } =
      await import("@tauri-apps/plugin-notification");
    let granted = await isPermissionGranted();
    if (!granted && prompt) granted = (await requestPermission()) === "granted";
    if (!granted) return false;
    sendNotification({ title, body });
    return true;
  }

  if (!("Notification" in window)) return false;
  if (Notification.permission === "default" && prompt) {
    await Notification.requestPermission();
  }
  if (Notification.permission !== "granted") return false;
  new Notification(title, { body });
  return true;
}

function summarize(names: string[]): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}

/**
 * Send the daily expiry digest. At most one per calendar day, and only when
 * something is actually expired or expiring. Returns true when sent.
 */
export async function notifyExpiringDocuments(now: Date = new Date()): Promise<boolean> {
  const today = now.toISOString().slice(0, 10);
  if (localStorage.getItem(LAST_NOTIFIED_KEY) === today) return false;

  const { expired, expiring } = buildExpiryDigest(now);
  if (expired.length === 0 && expiring.length === 0) return false;

  const parts: string[] = [];
  if (expired.length > 0)  parts.push(`Expired: ${summarize(expired)}.`);
  if (expiring.length > 0) parts.push(`Expiring within ${EXPIRY_WARNING_DAYS} days: ${summarize(expiring)}.`);

  const sent = await sendAppNotification("Tresor — document expiry check", parts.join(" "));
  // Only mark the day once a notification was actually shown — if permission
  // arrives later today, the next check can still deliver it.
  if (sent) localStorage.setItem(LAST_NOTIFIED_KEY, today);
  return sent;
}
