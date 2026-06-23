// A short human label for the current device, stamped onto activity-log
// entries so a synced log makes it clear where each action happened
// ("Added passport.pdf · Windows desktop").

import { isTauri } from "./env";

const DEVICE_KEY = "fv_device_label";

/** Pure so it can be unit-tested without a real navigator. */
export function formatDeviceLabel(userAgent: string, tauri: boolean): string {
  const ua = userAgent.toLowerCase();
  // Order matters: iOS UAs contain "mac os x", and Android UAs contain "linux"
  const os =
    /windows/.test(ua)              ? "Windows" :
    /iphone|ipad|ipod/.test(ua)     ? "iOS" :
    /android/.test(ua)              ? "Android" :
    /mac os|macintosh/.test(ua)     ? "Mac" :
    /linux/.test(ua)                ? "Linux" :
    "";
  const kind = tauri ? "desktop" : "browser";
  return os ? `${os} ${kind}` : (tauri ? "Desktop app" : "Web browser");
}

/** Stable per-install label, persisted so it doesn't change between sessions. */
export function deviceLabel(): string {
  const saved = localStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const label = formatDeviceLabel(navigator.userAgent, isTauri);
  localStorage.setItem(DEVICE_KEY, label);
  return label;
}
