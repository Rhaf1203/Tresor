// Smoke test: a fast end-to-end sanity check of the security-critical pipeline
//   set password → verify → derive key → validate file → encrypt → decrypt.
// If any link in the chain is broken, this fails fast and loudly before the
// deeper attack suites run. It asserts the happy path works AND that the
// security properties hold on that path (no plaintext at rest, wrong key fails).

import { describe, it, expect } from "vitest";
import {
  hashPassword, verifyPassword, deriveEncryptionKey, encryptBytes, decryptBytes,
} from "../lib/crypto";
import { assertFileContentMatches, FileValidationError } from "../lib/fileType";

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]); // MZ

describe("smoke: security-critical pipeline works end to end", () => {
  it("runs lock → validate → encrypt → unlock → decrypt", async () => {
    const password = "correct horse battery staple";
    const profileId = "smoke-profile";

    // 1. Set and verify the profile password.
    const stored = await hashPassword(password);
    expect(await verifyPassword(password, stored)).toBe(true);
    expect(await verifyPassword("wrong", stored)).toBe(false);

    // 2. Derive the file-encryption key from the verified password.
    const key = await deriveEncryptionKey(password, profileId);
    expect(key).toMatch(/^[0-9a-f]{64}$/); // 256-bit key as hex

    // 3. Validate an incoming file before it enters the vault.
    expect(() => assertFileContentMatches(PDF, "passport.pdf", "pdf")).not.toThrow();
    expect(() => assertFileContentMatches(EXE, "malware.pdf", "pdf")).toThrow(FileValidationError);

    // 4. Encrypt at rest …
    const blob = await encryptBytes(PDF, key);
    expect(blob.length).toBe(PDF.length + 12 + 16); // nonce + ciphertext + tag
    expect(new TextDecoder("utf-8", { fatal: false }).decode(blob)).not.toContain("%PDF");

    // 5. … and decrypt exactly on unlock.
    const out = await decryptBytes(blob, key);
    expect(new TextDecoder().decode(out)).toBe(new TextDecoder().decode(PDF));
  });

  it("a wrong password cannot open the vault", async () => {
    const right = await deriveEncryptionKey("right-password", "p1");
    const wrong = await deriveEncryptionKey("wrong-password", "p1");
    const blob = await encryptBytes(new TextEncoder().encode("vault secret"), right);
    await expect(decryptBytes(blob, wrong)).rejects.toThrow();
  });
});
