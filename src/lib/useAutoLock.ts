import { useCallback, useEffect, useRef } from "react";
import { ACTIVITY_EVENTS, shouldAutoLock } from "./autoLock";

/**
 * Locks the active profile after `lockMinutes` of user inactivity by calling
 * `onIdle`. Any of {@link ACTIVITY_EVENTS} resets the timer. A value of 0
 * disables auto-lock. The idle check runs every 30s.
 */
export function useAutoLock(lockMinutes: number, onIdle: () => void): void {
  const lastActivityRef = useRef(Date.now());
  const resetActivity = useCallback(() => { lastActivityRef.current = Date.now(); }, []);

  useEffect(() => {
    if (lockMinutes === 0) return;
    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, resetActivity, { passive: true });
    const interval = setInterval(() => {
      if (shouldAutoLock(lastActivityRef.current, lockMinutes, Date.now())) onIdle();
    }, 30_000);
    return () => {
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, resetActivity);
      clearInterval(interval);
    };
  }, [lockMinutes, resetActivity, onIdle]);
}
