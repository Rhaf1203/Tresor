import { clearSyncQueue } from "./syncQueue";

const OWNER_KEY = "fv_owner";
// Preferences and unlock cool-offs are left alone: signing out must not reset
// the password-guess limit.
const VAULT_KEY = /^fv_(profiles$|docs_|folders_|kits_|log_)/;

/** Removes the signed-in user's cached vault from this device. */
export function clearLocalVault(): void {
  for (const key of Object.keys(localStorage)) {
    if (VAULT_KEY.test(key)) localStorage.removeItem(key);
  }
  clearSyncQueue();
}

/** Call on sign-in: drops a cache left behind by a different account. */
export function claimLocalVault(userId: string): void {
  const owner = localStorage.getItem(OWNER_KEY);
  if (owner && owner !== userId) clearLocalVault();
  localStorage.setItem(OWNER_KEY, userId);
}
