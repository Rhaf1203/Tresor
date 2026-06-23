import { describe, it, expect, beforeEach } from "vitest";
import {
  remainingLockMs, attemptsRemaining, recordFailedAttempt, clearLockout,
  formatLockCountdown, MAX_ATTEMPTS,
} from "./lockout";

const PID = "profile-1";

beforeEach(() => localStorage.clear());

describe("recordFailedAttempt / remainingLockMs", () => {
  it("does not lock before MAX_ATTEMPTS failures", () => {
    const now = 1_000_000;
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) {
      expect(recordFailedAttempt(PID, now)).toBe(0);
    }
    expect(remainingLockMs(PID, now)).toBe(0);
    expect(attemptsRemaining(PID)).toBe(1);
  });

  it("locks for 30s on the 5th failure", () => {
    const now = 1_000_000;
    let lockMs = 0;
    for (let i = 0; i < MAX_ATTEMPTS; i++) lockMs = recordFailedAttempt(PID, now);
    expect(lockMs).toBe(30_000);
    expect(remainingLockMs(PID, now)).toBe(30_000);
    expect(remainingLockMs(PID, now + 10_000)).toBe(20_000);
    expect(remainingLockMs(PID, now + 30_000)).toBe(0);
  });

  it("escalates the cool-off on each subsequent block (30s → 2m → 5m → 5m)", () => {
    const expected = [30_000, 120_000, 300_000, 300_000];
    let now = 0;
    for (const want of expected) {
      let lockMs = 0;
      for (let i = 0; i < MAX_ATTEMPTS; i++) lockMs = recordFailedAttempt(PID, now);
      expect(lockMs).toBe(want);
      now += want; // wait out the lock before the next block
    }
  });

  it("counter resets to a fresh block after a lock fires", () => {
    const now = 5_000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordFailedAttempt(PID, now);
    // After the lock, attempts are replenished for the next block.
    expect(attemptsRemaining(PID)).toBe(MAX_ATTEMPTS);
  });
});

describe("clearLockout", () => {
  it("wipes attempts and any active lock on success", () => {
    const now = 2_000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordFailedAttempt(PID, now);
    expect(remainingLockMs(PID, now)).toBeGreaterThan(0);

    clearLockout(PID);
    expect(remainingLockMs(PID, now)).toBe(0);
    expect(attemptsRemaining(PID)).toBe(MAX_ATTEMPTS);
  });
});

describe("per-profile isolation", () => {
  it("locking one profile does not affect another", () => {
    const now = 0;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordFailedAttempt("a", now);
    expect(remainingLockMs("a", now)).toBeGreaterThan(0);
    expect(remainingLockMs("b", now)).toBe(0);
    expect(attemptsRemaining("b")).toBe(MAX_ATTEMPTS);
  });
});

describe("persistence", () => {
  it("survives a 'restart' (state read straight from storage)", () => {
    const now = 0;
    for (let i = 0; i < MAX_ATTEMPTS; i++) recordFailedAttempt(PID, now);
    // Simulate a fresh module/app load: the data is already in localStorage,
    // so a brand-new read still sees the lock.
    expect(remainingLockMs(PID, now + 5_000)).toBe(25_000);
  });

  it("tolerates corrupt stored state by treating the profile as unlocked", () => {
    localStorage.setItem("fv_lockout_" + PID, "{not valid json");
    expect(remainingLockMs(PID)).toBe(0);
    expect(attemptsRemaining(PID)).toBe(MAX_ATTEMPTS);
  });
});

describe("formatLockCountdown", () => {
  it("formats remaining time as M:SS, rounding up", () => {
    expect(formatLockCountdown(30_000)).toBe("0:30");
    expect(formatLockCountdown(29_100)).toBe("0:30");
    expect(formatLockCountdown(9_000)).toBe("0:09");
    expect(formatLockCountdown(120_000)).toBe("2:00");
    expect(formatLockCountdown(0)).toBe("0:00");
  });
});
