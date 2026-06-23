import { describe, it, expect } from "vitest";
import {
  sanitizeName, hashPassword, verifyPassword, isHashed, needsRehash,
  encryptBytes, decryptBytes, deriveEncryptionKey,
  MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH, PBKDF2_ITERATIONS,
} from "./crypto";

// Helper: builds a hash in the pre-versioned format (pbkdf2$salt$hash, 100k iterations)
async function legacyPbkdf2Hash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100_000, hash: "SHA-256" },
    keyMaterial, 256,
  );
  const hex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2$${salt}$${hex}`;
}


// ── sanitizeName ──────────────────────────────────────────────

describe("sanitizeName", () => {
  it("trims leading and trailing whitespace", () => {
    expect(sanitizeName("  Lorenzo  ")).toBe("Lorenzo");
  });

  it("returns empty string for blank input", () => {
    expect(sanitizeName("   ")).toBe("");
  });

  it("enforces MAX_NAME_LENGTH", () => {
    const long = "a".repeat(MAX_NAME_LENGTH + 20);
    expect(sanitizeName(long)).toHaveLength(MAX_NAME_LENGTH);
  });

  it("does not modify a normal name", () => {
    expect(sanitizeName("Lorenzo Cardenio")).toBe("Lorenzo Cardenio");
  });

  it("allows exactly MAX_NAME_LENGTH characters", () => {
    const exact = "b".repeat(MAX_NAME_LENGTH);
    expect(sanitizeName(exact)).toBe(exact);
  });
});

// ── hashPassword / verifyPassword ─────────────────────────────

describe("hashPassword", () => {
  it("produces a pbkdf2$ prefixed string", async () => {
    const hash = await hashPassword("secret123");
    expect(hash).toMatch(/^pbkdf2\$/);
  });

  it("embeds the iteration count: pbkdf2$<iterations>$<salt>$<hash>", async () => {
    const hash = await hashPassword("secret123");
    const parts = hash.split("$");
    expect(parts).toHaveLength(4);
    expect(parseInt(parts[1], 10)).toBe(PBKDF2_ITERATIONS);
  });

  it("produces different hashes for the same password (random salt)", async () => {
    const h1 = await hashPassword("same");
    const h2 = await hashPassword("same");
    expect(h1).not.toBe(h2);
  });
});

describe("verifyPassword", () => {
  it("verifies the correct password", async () => {
    const hash = await hashPassword("correct");
    expect(await verifyPassword("correct", hash)).toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword("correct");
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("rejects empty string against a real hash", async () => {
    const hash = await hashPassword("notempty");
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("handles legacy plaintext passwords", async () => {
    expect(await verifyPassword("plaintext", "plaintext")).toBe(true);
    expect(await verifyPassword("other", "plaintext")).toBe(false);
  });

  it("handles malformed pbkdf2$ hash gracefully", async () => {
    expect(await verifyPassword("pw", "pbkdf2$onlytwoparts")).toBe(false);
  });

  it("verifies hashes created before the iteration count was embedded", async () => {
    const legacy = await legacyPbkdf2Hash("oldpassword", "abc123salt");
    expect(await verifyPassword("oldpassword", legacy)).toBe(true);
    expect(await verifyPassword("wrong", legacy)).toBe(false);
  });

  it("rejects a versioned hash with a non-numeric iteration count", async () => {
    expect(await verifyPassword("pw", "pbkdf2$abc$salt$hash")).toBe(false);
    expect(await verifyPassword("pw", "pbkdf2$-1$salt$hash")).toBe(false);
  });
});

// ── needsRehash ──────────────────────────────────────────────

describe("needsRehash", () => {
  it("returns false for a current-format hash", async () => {
    expect(needsRehash(await hashPassword("pw123456"))).toBe(false);
  });

  it("returns true for pre-versioned pbkdf2 hashes", async () => {
    expect(needsRehash(await legacyPbkdf2Hash("pw", "salt"))).toBe(true);
  });

  it("returns true for sha256 and plaintext", () => {
    expect(needsRehash("sha256$salt$hash")).toBe(true);
    expect(needsRehash("plaintext")).toBe(true);
  });

  it("returns true when the stored iteration count is below the current one", () => {
    expect(needsRehash(`pbkdf2$${PBKDF2_ITERATIONS - 1}$salt$hash`)).toBe(true);
  });
});

// ── isHashed ──────────────────────────────────────────────────

describe("isHashed", () => {
  it("returns true for pbkdf2$ prefix", () => {
    expect(isHashed("pbkdf2$salt$hash")).toBe(true);
  });

  it("returns true for sha256$ prefix", () => {
    expect(isHashed("sha256$salt$hash")).toBe(true);
  });

  it("returns false for plaintext", () => {
    expect(isHashed("mypassword")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(isHashed("")).toBe(false);
  });
});

// ── decryptBytes ─────────────────────────────────────────────

describe("decryptBytes", () => {
  it("decrypts data encrypted with the same key", async () => {
    const key = await deriveEncryptionKey("password", "profile-id");
    const plaintext = new TextEncoder().encode("Hello, Tresor!");
    const encrypted = await encryptBytes(plaintext, key);
    const decrypted = await decryptBytes(encrypted, key);
    expect(new TextDecoder().decode(decrypted)).toBe("Hello, Tresor!");
  });

  it("decrypts a binary file (PDF-like bytes)", async () => {
    const key = await deriveEncryptionKey("mypassword", "pid-1");
    const fakeBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF header
    const encrypted = await encryptBytes(fakeBytes, key);
    const decrypted = await decryptBytes(encrypted, key);
    expect(decrypted).toEqual(fakeBytes);
  });

  it("throws when file is too short", async () => {
    const key = await deriveEncryptionKey("pw", "pid");
    await expect(decryptBytes(new Uint8Array(5), key)).rejects.toThrow();
  });

  it("throws on tampered ciphertext (GCM authentication fails)", async () => {
    const key = await deriveEncryptionKey("pw", "pid");
    const encrypted = await encryptBytes(new TextEncoder().encode("secret"), key);
    encrypted[20] ^= 0xFF; // Corrupt a byte in the ciphertext
    await expect(decryptBytes(encrypted, key)).rejects.toThrow();
  });

  it("throws with wrong key", async () => {
    const key1 = await deriveEncryptionKey("correct", "pid");
    const key2 = await deriveEncryptionKey("wrong", "pid");
    const encrypted = await encryptBytes(new TextEncoder().encode("data"), key1);
    await expect(decryptBytes(encrypted, key2)).rejects.toThrow();
  });
});

// ── encryptBytes ─────────────────────────────────────────────

describe("encryptBytes", () => {
  it("produces the Rust-compatible layout: 12-byte nonce + ciphertext + 16-byte tag", async () => {
    const key = await deriveEncryptionKey("pw", "pid");
    const plaintext = new TextEncoder().encode("hello");
    const encrypted = await encryptBytes(plaintext, key);
    expect(encrypted.length).toBe(12 + plaintext.length + 16);
  });

  it("never reuses a nonce and never repeats ciphertext for the same input", async () => {
    const key = await deriveEncryptionKey("pw", "pid");
    const plaintext = new TextEncoder().encode("same input");
    const a = await encryptBytes(plaintext, key);
    const b = await encryptBytes(plaintext, key);
    expect(a.slice(0, 12)).not.toEqual(b.slice(0, 12));
    expect(a).not.toEqual(b);
  });

  it("output contains no plaintext", async () => {
    const key = await deriveEncryptionKey("pw", "pid");
    const marker = "TOP-SECRET-MARKER";
    const encrypted = await encryptBytes(new TextEncoder().encode(marker), key);
    expect(new TextDecoder("utf-8", { fatal: false }).decode(encrypted)).not.toContain(marker);
  });
});

// ── constants ─────────────────────────────────────────────────

describe("constants", () => {
  it("MIN_PASSWORD_LENGTH is 8", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });

  it("MAX_NAME_LENGTH is 60", () => {
    expect(MAX_NAME_LENGTH).toBe(60);
  });
});
