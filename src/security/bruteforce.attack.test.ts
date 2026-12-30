// Brute-force resistance tests.
//
// Two attack surfaces for password guessing:
//   1. OFFLINE — an attacker who stole the `profiles` table guesses against a
//      hash on their own hardware. Defence: PBKDF2 work factor (cost per guess).
//   2. ONLINE  — an attacker hammers the cloud login. Defence: Supabase's
//      server-side rate limiting, surfaced to the user.
//
// NOTE (documented finding): the *local* profile-unlock UI has no lockout or
// backoff after repeated wrong passwords (see ProfilePicker.handlePwSubmit).
// On a desktop app an attacker with the device can attack the stored hash
// offline regardless, so the KDF cost below is the real defence — but a UI
// backoff would add defence-in-depth. Tracked in SECURITY-TESTS.md.

import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, PBKDF2_ITERATIONS } from "../lib/crypto";
import { friendlyAuthError } from "../lib/authErrors";

// A mini "rockyou" — the guesses an attacker tries first.
const DICTIONARY = [
  "123456", "password", "123456789", "12345678", "qwerty", "abc123",
  "password1", "111111", "letmein", "admin", "welcome", "monkey",
  "iloveyou", "000000", "hunter2", "dragon", "sunshine", "princess",
];

describe("brute force (offline): dictionary attack on a stolen hash", () => {
  // 20 full-cost hashes: well past the 5 s default on a CI runner
  it("does not crack a strong password with common guesses", { timeout: 60_000 }, async () => {
    const real = "Tr3sor-Vault-2026!xQ";
    const stored = await hashPassword(real);

    for (const guess of DICTIONARY) {
      expect(await verifyPassword(guess, stored)).toBe(false);
    }
    // Only the real password opens it — proves no guess bypasses verification.
    expect(await verifyPassword(real, stored)).toBe(true);
  });

  it("near-miss guesses (case / off-by-one) are still rejected", { timeout: 30_000 }, async () => {
    const stored = await hashPassword("CorrectHorse9");
    for (const guess of ["correcthorse9", "CorrectHorse8", "CorrectHorse9 ", "CorrectHorse"]) {
      expect(await verifyPassword(guess, stored)).toBe(false);
    }
  });
});

describe("brute force (offline): work factor makes guessing expensive", () => {
  it("costs real time per guess and keeps the OWASP iteration count", { timeout: 60_000 }, async () => {
    const stored = await hashPassword("benchmark-target");

    const GUESSES = 10;
    const start = performance.now();
    for (let i = 0; i < GUESSES; i++) await verifyPassword(`wrong-${i}`, stored);
    const perGuess = (performance.now() - start) / GUESSES;

    // 600k PBKDF2-SHA256 rounds cost well over 10 ms/guess on any real CPU
    // (typically 30–200 ms). A weakened/removed work factor would crater this.
    expect(perGuess).toBeGreaterThan(10);
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000);
  });
});

describe("brute force (online): cloud login is rate limited", () => {
  it("maps Supabase's throttle response to a plain-language message", () => {
    expect(friendlyAuthError("Request rate limit reached")).toMatch(/too many/i);
    expect(friendlyAuthError("Too many requests")).toMatch(/too many/i);
  });
});
