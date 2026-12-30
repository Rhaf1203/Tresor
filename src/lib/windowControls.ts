import { getCurrentWindow } from "@tauri-apps/api/window";

// Custom title-bar buttons, shared by every screen that draws its own frame.

export async function minimizeWindow(): Promise<void> {
  try { await getCurrentWindow().minimize(); } catch { /* window already gone */ }
}

/** Hides to the tray (see onCloseRequested in App) so expiry reminders keep running. */
export async function closeWindow(): Promise<void> {
  try { await getCurrentWindow().close(); } catch { /* window already gone */ }
}
