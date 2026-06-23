// Adversarial tests for the file-encryption layer (AES-256-GCM).
//
// These complement src/lib/crypto.test.ts (which covers the happy path + basic
// tamper) by modelling concrete attacker actions against ciphertext at rest in
// the cloud bucket: forging keys, flipping authentication bits, truncating,
// splicing nonces between files, and probing for confidentiality leaks.
//
// The threat model: an attacker who has obtained a user's encrypted blobs from
// Supabase storage (breach / malicious admin) but NOT the profile password.
// Every test below must end in rejection or an indistinguishable-from-random
// outcome — never recovered plaintext.

import { describe, it, expect } from "vitest";
import { encryptBytes, decryptBytes, deriveEncryptionKey } from "../lib/crypto";

const KEY_A = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
const KEY_B = "ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100";

const secret = () => new TextEncoder().encode("PASSPORT-No-X1234567-TOP-SECRET");

describe("attack: forged / malformed encryption keys are rejected at the boundary", () => {
  const badKeys = [
    ["empty string", ""],
    ["too short (63 hex)", "0".repeat(63)],
    ["too long (65 hex)", "0".repeat(65)],
    ["128-bit key (32 hex)", "0".repeat(32)],
    ["non-hex characters", "z".repeat(64)],
    ["whitespace padded", " ".repeat(2) + "0".repeat(62)],
    ["0x-prefixed", "0x" + "0".repeat(62)],
  ] as const;

  it.each(badKeys)("encryptBytes rejects %s", async (_label, key) => {
    await expect(encryptBytes(secret(), key)).rejects.toThrow(/Invalid encryption key/);
  });

  it.each(badKeys)("decryptBytes rejects %s", async (_label, key) => {
    // Use a well-formed-length payload so the key check is what trips.
    const blob = await encryptBytes(secret(), KEY_A);
    await expect(decryptBytes(blob, key)).rejects.toThrow(/Invalid encryption key/);
  });

  it("accepts a valid uppercase-hex key (round-trips)", async () => {
    const upper = KEY_A.toUpperCase();
    const blob = await encryptBytes(secret(), upper);
    const decrypted = new TextDecoder().decode(await decryptBytes(blob, upper));
    expect(decrypted).toBe(new TextDecoder().decode(secret()));
  });
});

describe("attack: tampering with the GCM authentication tag or nonce", () => {
  it("rejects a single bit flipped in the GCM tag (last 16 bytes)", async () => {
    const blob = await encryptBytes(secret(), KEY_A);
    blob[blob.length - 1] ^= 0x01; // tag lives in the final 16 bytes
    await expect(decryptBytes(blob, KEY_A)).rejects.toThrow();
  });

  it("rejects a single bit flipped in the nonce (first 12 bytes)", async () => {
    const blob = await encryptBytes(secret(), KEY_A);
    blob[0] ^= 0x01;
    await expect(decryptBytes(blob, KEY_A)).rejects.toThrow();
  });

  it("rejects every byte position when flipped (no malleable region exists)", async () => {
    const original = await encryptBytes(new TextEncoder().encode("malleability probe"), KEY_A);
    for (let i = 0; i < original.length; i++) {
      const blob = original.slice();
      blob[i] ^= 0xff;
      await expect(decryptBytes(blob, KEY_A)).rejects.toThrow();
    }
  });
});

describe("attack: truncation and length-extension", () => {
  it("rejects a payload truncated below nonce+tag minimum", async () => {
    await expect(decryptBytes(new Uint8Array(27), KEY_A)).rejects.toThrow(/too short/i);
  });

  it("rejects a payload with the GCM tag chopped off", async () => {
    const blob = await encryptBytes(secret(), KEY_A);
    await expect(decryptBytes(blob.slice(0, blob.length - 1), KEY_A)).rejects.toThrow();
  });

  it("rejects bytes appended after a valid ciphertext", async () => {
    const blob = await encryptBytes(secret(), KEY_A);
    const extended = new Uint8Array(blob.length + 4);
    extended.set(blob, 0);
    extended.set([0xde, 0xad, 0xbe, 0xef], blob.length);
    await expect(decryptBytes(extended, KEY_A)).rejects.toThrow();
  });
});

describe("attack: splicing nonces and ciphertexts between files", () => {
  it("rejects file B's ciphertext bolted onto file A's nonce", async () => {
    const a = await encryptBytes(new TextEncoder().encode("file A contents"), KEY_A);
    const b = await encryptBytes(new TextEncoder().encode("file B contents"), KEY_A);
    const spliced = new Uint8Array(b.length);
    spliced.set(a.slice(0, 12), 0); // A's nonce
    spliced.set(b.slice(12), 12); // B's ciphertext + tag
    await expect(decryptBytes(spliced, KEY_A)).rejects.toThrow();
  });
});

describe("attack: confidentiality leaks (key isolation + pattern analysis)", () => {
  it("cannot be decrypted with a different valid key", async () => {
    const blob = await encryptBytes(secret(), KEY_A);
    await expect(decryptBytes(blob, KEY_B)).rejects.toThrow();
  });

  it("does not leak ECB-style structure for highly repetitive plaintext", async () => {
    // 1 KiB of a single repeated byte. A pattern-revealing cipher (e.g. ECB)
    // would emit repeating 16-byte blocks; GCM (CTR-based) must not.
    const repetitive = new Uint8Array(1024).fill(0x41);
    const blob = await encryptBytes(repetitive, KEY_A);
    const body = blob.slice(12, blob.length - 16); // drop nonce + tag
    const blocks = new Set<string>();
    for (let i = 0; i + 16 <= body.length; i += 16) {
      blocks.add(body.slice(i, i + 16).join(","));
    }
    // 64 blocks of identical plaintext → effectively 64 distinct ciphertext blocks.
    expect(blocks.size).toBeGreaterThan(60);
  });

  it("empty plaintext still round-trips but remains tamper-evident", async () => {
    const blob = await encryptBytes(new Uint8Array(0), KEY_A);
    expect(blob.length).toBe(12 + 16); // nonce + tag only
    expect(new Uint8Array(await decryptBytes(blob, KEY_A))).toEqual(new Uint8Array(0));
    blob[15] ^= 0x01;
    await expect(decryptBytes(blob, KEY_A)).rejects.toThrow();
  });
});

describe("defence: per-profile key isolation (one stolen password ≠ all vaults)", () => {
  it("derives a different key per profile id, so a shared password does not cross profiles", async () => {
    const keyP1 = await deriveEncryptionKey("hunter2", "profile-1");
    const keyP2 = await deriveEncryptionKey("hunter2", "profile-2");
    expect(keyP1).not.toBe(keyP2);

    const blob = await encryptBytes(secret(), keyP1);
    // Same password, different profile → cannot open profile-1's file.
    await expect(decryptBytes(blob, keyP2)).rejects.toThrow();
  });

  it("is deterministic for the same (password, profile) so legitimate decryption works", async () => {
    const k1 = await deriveEncryptionKey("hunter2", "profile-1");
    const k2 = await deriveEncryptionKey("hunter2", "profile-1");
    expect(k1).toBe(k2);
  });

  it("derives a different key when the password changes", async () => {
    const right = await deriveEncryptionKey("hunter2", "profile-1");
    const wrong = await deriveEncryptionKey("hunter3", "profile-1");
    expect(right).not.toBe(wrong);
  });
});
