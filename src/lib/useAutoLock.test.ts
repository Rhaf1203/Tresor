import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useAutoLock } from "./useAutoLock";

describe("useAutoLock", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("does not arm a timer when lockMinutes is 0", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(0, onIdle));
    vi.advanceTimersByTime(60 * 60_000);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it("locks after the inactivity window elapses", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(5, onIdle));
    vi.advanceTimersByTime(6 * 60_000);
    expect(onIdle).toHaveBeenCalled();
  });

  it("does not lock before the window elapses", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(5, onIdle));
    vi.advanceTimersByTime(4 * 60_000);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it("resets the timer on user activity", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(5, onIdle));
    // 4 minutes in, the user moves the mouse — the clock should restart
    vi.advanceTimersByTime(4 * 60_000);
    window.dispatchEvent(new Event("mousemove"));
    vi.advanceTimersByTime(4 * 60_000);
    expect(onIdle).not.toHaveBeenCalled();
    // ...and lock once a full window passes without activity
    vi.advanceTimersByTime(2 * 60_000);
    expect(onIdle).toHaveBeenCalled();
  });

  it("locks on the first touch after the device slept past the limit", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(5, onIdle));
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000); // asleep: no timers ran
    window.dispatchEvent(new Event("touchstart"));
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("locks as soon as the app is shown again after the limit", () => {
    const onIdle = vi.fn();
    renderHook(() => useAutoLock(5, onIdle));
    vi.setSystemTime(Date.now() + 6 * 60_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("removes listeners on unmount", () => {
    const onIdle = vi.fn();
    const { unmount } = renderHook(() => useAutoLock(5, onIdle));
    unmount();
    vi.advanceTimersByTime(10 * 60_000);
    expect(onIdle).not.toHaveBeenCalled();
  });
});
