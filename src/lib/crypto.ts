// ── Password hashing (profile auth) ──────────────────────────────────────

// OWASP-recommended work factor for PBKDF2-SHA256. Stored hashes embed their
// iteration count (`pbkdf2$<iterations>$<salt>$<hash>`), so this can be raised
// again later without breaking existing profiles.
export const PBKDF2_ITERATIONS = 600_000;
const LEGACY_PBKDF2_ITERATIONS = 100_000;

function generateSalt(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function pbkdf2Hash(password: string, salt: string, iterations: number): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations, hash: "SHA-256" },
    keyMaterial, 256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Kept for verifying legacy sha256$ hashes during migration
async function sha256Hash(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(salt + password);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = generateSalt();
  const hash = await pbkdf2Hash(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${hash}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith("pbkdf2$")) {
    const parts = stored.split("$");
    // Current format embeds the iteration count; 3-part hashes predate it.
    if (parts.length === 4) {
      const [, iterStr, salt, hash] = parts;
      const iterations = parseInt(iterStr, 10);
      if (!Number.isInteger(iterations) || iterations <= 0) return false;
      return (await pbkdf2Hash(password, salt, iterations)) === hash;
    }
    if (parts.length === 3) {
      const [, salt, hash] = parts;
      return (await pbkdf2Hash(password, salt, LEGACY_PBKDF2_ITERATIONS)) === hash;
    }
    return false;
  }
  if (stored.startsWith("sha256$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return false;
    const [, salt, hash] = parts;
    return (await sha256Hash(password, salt)) === hash;
  }
  // Legacy plaintext — migrated on first login
  return password === stored;
}

export function isHashed(stored: string): boolean {
  return stored.startsWith("pbkdf2$") || stored.startsWith("sha256$");
}

/** True when a stored hash uses an outdated scheme and should be re-hashed on successful login. */
export function needsRehash(stored: string): boolean {
  if (!stored.startsWith("pbkdf2$")) return true;
  const parts = stored.split("$");
  return parts.length !== 4 || parseInt(parts[1], 10) < PBKDF2_ITERATIONS;
}

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NAME_LENGTH = 60;

export function sanitizeName(value: string): string {
  return value.trim().slice(0, MAX_NAME_LENGTH);
}

// ── Web-side AES-256-GCM encryption / decryption ─────────────────────────
// Matches the Rust format: [12-byte nonce][ciphertext + 16-byte GCM tag],
// so files encrypted on either platform decrypt on the other.

const NONCE_BYTES = 12;
const GCM_TAG_BYTES = 16;

// AES-256-GCM keys are exactly 32 bytes (64 hex chars). Validate at the boundary
// so a malformed or wrong-length key fails loudly here instead of silently
// importing an undersized key (or crashing on a null `.match`).
function hexKeyToBytes(keyHex: string): Uint8Array {
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error("Invalid encryption key: expected 64 hex characters (256-bit AES key).");
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = parseInt(keyHex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export async function encryptBytes(plaintext: Uint8Array, keyHex: string): Promise<Uint8Array> {
  const keyBytes = hexKeyToBytes(keyHex);
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, plaintext);
  const out = new Uint8Array(NONCE_BYTES + ciphertext.byteLength);
  out.set(nonce, 0);
  out.set(new Uint8Array(ciphertext), NONCE_BYTES);
  return out;
}

export async function decryptBytes(encrypted: Uint8Array, keyHex: string): Promise<Uint8Array> {
  // A valid payload is at minimum a nonce plus a GCM tag (empty plaintext).
  if (encrypted.length < NONCE_BYTES + GCM_TAG_BYTES) {
    throw new Error("File too short to be a valid encrypted file.");
  }
  const keyBytes = hexKeyToBytes(keyHex);
  const nonce = encrypted.slice(0, 12);
  const ciphertext = encrypted.slice(12);
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ciphertext);
  return new Uint8Array(plaintext);
}

// ── File encryption key derivation (for password-protected profiles) ──────
// Uses PBKDF2-SHA256 with the profile ID as salt → 256-bit AES-GCM key.
// The returned hex string is passed to the Rust `encrypt_file` / `decrypt_*` commands.
// NOTE: the iteration count here is frozen at 100k — existing files were
// encrypted with keys derived this way, so raising it would make them
// undecryptable. Changing it requires a key-rotation migration.

export async function deriveEncryptionKey(
  password: string,
  profileId: string,
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(profileId),
      iterations: 100_000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const raw = await crypto.subtle.exportKey("raw", key);
  return Array.from(new Uint8Array(raw))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
