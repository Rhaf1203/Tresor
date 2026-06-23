// Idle detection for auto-lock. pointerdown/touchstart are load-bearing:
// touch scrolling fires neither mousemove nor click, so without them a phone
// user reading their documents would be locked out mid-use.

export const ACTIVITY_EVENTS = ["mousemove", "keydown", "pointerdown", "touchstart"] as const;

export function shouldAutoLock(lastActivityMs: number, lockMinutes: number, nowMs: number): boolean {
  return lockMinutes > 0 && nowMs - lastActivityMs > lockMinutes * 60_000;
}
