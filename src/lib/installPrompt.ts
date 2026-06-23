// Captures the browser's beforeinstallprompt event at module level.
// The event often fires before the lazy-loaded landing page mounts its
// listeners — main.tsx imports this module eagerly so it is never missed.

export type InstallPromptEvent = Event & { prompt: () => Promise<void> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<(e: InstallPromptEvent | null) => void>();

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
  listeners.forEach(cb => cb(deferred));
});

export function getInstallPrompt(): InstallPromptEvent | null {
  return deferred;
}

/** Subscribe to availability changes; fires immediately with the current state. */
export function subscribeInstallPrompt(cb: (e: InstallPromptEvent | null) => void): () => void {
  listeners.add(cb);
  cb(deferred);
  return () => { listeners.delete(cb); };
}

export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  await deferred.prompt();
  deferred = null;
  listeners.forEach(cb => cb(null));
}
