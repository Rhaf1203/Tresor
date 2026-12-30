import { useEffect, useRef } from "react";
import { ACTIVITY_EVENTS, shouldAutoLock } from "./autoLock";

/**
 * Locks the active profile after `lockMinutes` of user inactivity by calling
 * `onIdle`. Any of {@link ACTIVITY_EVENTS} restarts the clock — unless time
 * already ran out while the device slept, when the first touch must lock
 * instead of silently extending the session. 0 disables auto-lock.
 */
export function useAutoLock(lockMinutes: number, onIdle: () => void): void {
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    if (lockMinutes === 0) return;
    const lockIfIdle = () => {
      const idle = shouldAutoLock(lastActivityRef.current, lockMinutes, Date.now());
      if (idle) onIdle();
      return idle;
    };
    const onActivity = () => { if (!lockIfIdle()) lastActivityRef.current = Date.now(); };

    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, onActivity, { passive: true });
    document.addEventListener("visibilitychange", lockIfIdle);
    const interval = setInterval(lockIfIdle, 30_000);
    return () => {
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, onActivity);
      document.removeEventListener("visibilitychange", lockIfIdle);
      clearInterval(interval);
    };
  }, [lockMinutes, onIdle]);
}
