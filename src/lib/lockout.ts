// Per-profile unlock throttling.
//
// After MAX_ATTEMPTS wrong passwords a profile is locked for an escalating
// cool-off, and the state is persisted so closing/reopening the app does not
// reset it. This deters someone manually guessing at the unlock screen — the
// PBKDF2 work factor in crypto.ts remains the real defence against an attacker
// who pulls the stored hash and cracks it offline.

const KEY_PREFIX = "fv_lockout_";

export const MAX_ATTEMPTS = 5;

// Cool-off applied each time a block of MAX_ATTEMPTS failures is reached. The
// tier advances per lock so repeated hammering gets steadily more expensive;
// the last value is reused once the highest tier is reached.
const LOCK_DURATIONS_MS = [30_000, 120_000, 300_000]; // 30s → 2m → 5m

interface LockoutState {
  fails: number;     // failures in the current block (resets when a lock fires)
  tier: number;      // locks applied so far — drives the escalation
  lockUntil: number; // epoch ms the profile stays locked until (0 = open)
}

const EMPTY: LockoutState = { fails: 0, tier: 0, lockUntil: 0 };

function storageKey(profileId: string): string {
  return `${KEY_PREFIX}${profileId}`;
}

function read(profileId: string): LockoutState {
  try {
    const raw = localStorage.getItem(storageKey(profileId));
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      fails: Number(parsed.fails) || 0,
      tier: Number(parsed.tier) || 0,
      lockUntil: Number(parsed.lockUntil) || 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(profileId: string, state: LockoutState): void {
  // Fail open if storage is unavailable — the KDF cost still throttles guessing.
  try {
    localStorage.setItem(storageKey(profileId), JSON.stringify(state));
  } catch { /* ignore */ }
}

/** Milliseconds the profile stays locked, or 0 if it can be tried right now. */
export function remainingLockMs(profileId: string, now: number = Date.now()): number {
  return Math.max(0, read(profileId).lockUntil - now);
}

/** Attempts left before the next lock fires (for messaging). */
export function attemptsRemaining(profileId: string): number {
  return Math.max(0, MAX_ATTEMPTS - read(profileId).fails);
}

/**
 * Record a wrong password. Returns the lock duration (ms) if this failure
 * tripped a lock, otherwise 0.
 */
export function recordFailedAttempt(profileId: string, now: number = Date.now()): number {
  const state = read(profileId);
  state.fails += 1;

  if (state.fails >= MAX_ATTEMPTS) {
    const duration = LOCK_DURATIONS_MS[Math.min(state.tier, LOCK_DURATIONS_MS.length - 1)];
    write(profileId, { fails: 0, tier: state.tier + 1, lockUntil: now + duration });
    return duration;
  }

  write(profileId, state);
  return 0;
}

/** Clear all lockout state for a profile — call on a successful unlock. */
export function clearLockout(profileId: string): void {
  try {
    localStorage.removeItem(storageKey(profileId));
  } catch { /* ignore */ }
}

/** Format a remaining-lock duration as M:SS for the countdown UI. */
export function formatLockCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
