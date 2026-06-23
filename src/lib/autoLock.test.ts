import { describe, it, expect } from "vitest";
import { ACTIVITY_EVENTS, shouldAutoLock } from "./autoLock";

describe("ACTIVITY_EVENTS", () => {
  it("covers touch interaction — touch scrolling fires neither mousemove nor click", () => {
    expect(ACTIVITY_EVENTS).toContain("pointerdown");
    expect(ACTIVITY_EVENTS).toContain("touchstart");
  });

  it("covers mouse and keyboard interaction", () => {
    expect(ACTIVITY_EVENTS).toContain("mousemove");
    expect(ACTIVITY_EVENTS).toContain("keydown");
  });
});

describe("shouldAutoLock", () => {
  const NOW = 10 * 60_000;

  it("locks once idle time exceeds the limit", () => {
    expect(shouldAutoLock(NOW - 5 * 60_000 - 1, 5, NOW)).toBe(true);
  });

  it("does not lock at or before the limit", () => {
    expect(shouldAutoLock(NOW - 5 * 60_000, 5, NOW)).toBe(false);
    expect(shouldAutoLock(NOW - 1_000, 5, NOW)).toBe(false);
  });

  it("never locks when auto-lock is disabled (0 minutes)", () => {
    expect(shouldAutoLock(0, 0, NOW)).toBe(false);
  });
});
