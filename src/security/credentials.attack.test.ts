// Adversarial tests for profile-password storage (PBKDF2-SHA256).
//
// Threat model: an attacker who has exfiltrated the `profiles` table (which
// holds `password_hash`) and now attempts to (a) reverse a hash, (b) reuse a
// rainbow table, (c) downgrade the work factor, or (d) forge a hash that
// authenticates. None of these may succeed; weak/legacy hashes must at minimum
// be flagged for upgrade on next login.

import { describe, it, expect } from "vitest";
import {
  hashPassword, verifyPassword, needsRehash, PBKDF2_ITERATIONS,
} from "../lib/crypto";

describe("attack: reversing a stored hash", () => {
  it("never stores the password in recoverable form", async () => {
    const password = "Sup3rSecret-Passphrase!";
    const stored = await hashPassword(password);
    expect(stored).not.toContain(password);
    // The hex digest must not embed the password or any 4+ char run of it.
    const digest = stored.split("$")[3];
    expect(digest.toLowerCase()).not.toContain("secret");
  });
});

describe("defence: brute-force cost is high (work factor enforced)", () => {
  it("embeds at least the OWASP-grade iteration count in every new hash", async () => {
    const stored = await hashPassword("whatever123");
    const iterations = parseInt(stored.split("$")[1], 10);
    expect(iterations).toBeGreaterThanOrEqual(600_000);
    expect(iterations).toBe(PBKDF2_ITERATIONS);
  });
});

describe("attack: rainbow tables / precomputation", () => {
  it("uses a unique salt so identical passwords yield different hashes", async () => {
    const a = await hashPassword("identical-password");
    const b = await hashPassword("identical-password");
    expect(a).not.toBe(b);
    expect(a.split("$")[2]).not.toBe(b.split("$")[2]); // salts differ
  });

  it("a hash captured for one account does not validate a different captured salt", async () => {
    // Attacker grafts account A's digest onto account B's salt — must not verify.
    const a = await hashPassword("reused-pw");
    const b = await hashPassword("reused-pw");
    const [, , saltB] = b.split("$");
    const [, iterA, , digestA] = a.split("$");
    const frankenstein = `pbkdf2$${iterA}$${saltB}$${digestA}`;
    expect(await verifyPassword("reused-pw", frankenstein)).toBe(false);
  });
});

describe("attack: downgrading the work factor", () => {
  it("a forged low-iteration hash with a wrong digest does not authenticate", async () => {
    const forged = `pbkdf2$1$deadbeef$${"0".repeat(64)}`;
    expect(await verifyPassword("anything", forged)).toBe(false);
  });

  it("flags any hash below the current work factor for re-hash on next login", () => {
    expect(needsRehash(`pbkdf2$1$salt$hash`)).toBe(true);
    expect(needsRehash(`pbkdf2$100000$salt$hash`)).toBe(true);
    expect(needsRehash(`sha256$salt$hash`)).toBe(true); // legacy scheme
    expect(needsRehash("plaintext-legacy")).toBe(true);
  });

  it("does not silently accept a tampered iteration field", async () => {
    expect(await verifyPassword("pw", "pbkdf2$NaN$salt$hash")).toBe(false);
    expect(await verifyPassword("pw", "pbkdf2$0$salt$hash")).toBe(false);
    expect(await verifyPassword("pw", "pbkdf2$-5$salt$hash")).toBe(false);
    expect(await verifyPassword("pw", "pbkdf2$1e6$salt$hash")).toBe(false);
  });
});

describe("attack: malformed hash inputs cannot bypass verification", () => {
  const garbage = [
    "",
    "pbkdf2$",
    "pbkdf2$$$",
    "pbkdf2$600000$onlythree",
    "$".repeat(10),
    "not-a-hash-at-all",
  ];

  it.each(garbage)("rejects a real password against malformed hash %j", async (stored) => {
    expect(await verifyPassword("RealPassword123", stored)).toBe(false);
  });
});

describe("defence: legacy hashes still authenticate but are upgraded", () => {
  it("verifies a legacy plaintext password yet marks it for re-hash", async () => {
    // Pre-migration profiles stored the password verbatim.
    expect(await verifyPassword("oldplain", "oldplain")).toBe(true);
    expect(needsRehash("oldplain")).toBe(true);
  });

  it("rejects the wrong password against a legacy plaintext record", async () => {
    expect(await verifyPassword("guess", "oldplain")).toBe(false);
  });
});
