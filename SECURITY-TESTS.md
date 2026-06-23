# Security Test Battery

Adversarial tests that probe Tresor's trust boundaries the way a pentester would.
Run them after any change that touches crypto, auth, sync, or the Tauri/Supabase
configuration.

```bash
npm run test:security     # automated attack suites (crypto + credentials)
npm test                  # full suite, includes the security tests
npm audit --audit-level=high
npm run pentest:rls       # live cross-tenant attack (needs two test accounts)
```

## Threat model

| Asset | Boundary that protects it | Primary threat |
|-------|---------------------------|----------------|
| Document files at rest in the cloud | Client-side AES-256-GCM (encrypted profiles) + private bucket | Supabase breach / malicious admin reads blobs |
| One user's data vs. another's | Postgres Row Level Security + storage policies | Cross-tenant access (IDOR) |
| Profile passwords | PBKDF2-SHA256, 600k iterations, per-hash salt | Offline cracking of an exfiltrated `profiles` table |
| The local machine | Tauri capability allow-list, CSP, path guards | Malicious file, path traversal, renderer XSS |
| The update channel | Minisign signature, pinned public key | Malicious update artifact |

## Automated attack suites

### `src/security/encryption.attack.test.ts` — file encryption
Models an attacker holding stolen ciphertext but not the password.
- **Key forgery** — empty, wrong-length, non-hex, 128-bit keys are rejected at the boundary (fixed in `crypto.ts`; previously a `match(...)!` accepted malformed input).
- **Authentication tampering** — flipping any single byte (nonce, ciphertext, or GCM tag) fails decryption; no malleable region exists.
- **Truncation / length-extension** — chopped tags and appended bytes are rejected.
- **Nonce splicing** — file B's ciphertext on file A's nonce is rejected.
- **Confidentiality** — wrong key fails; repetitive plaintext produces no ECB-style repeating blocks; empty plaintext still round-trips and stays tamper-evident.
- **Per-profile key isolation** — the same password yields a different key per profile, so one stolen password cannot open another profile's files.

### `src/security/credentials.attack.test.ts` — password storage
Models an attacker holding the exfiltrated `profiles` table.
- **Irreversibility** — the stored hash never contains the password.
- **Work factor** — every new hash embeds ≥ 600,000 PBKDF2 iterations.
- **Rainbow tables** — unique salts; a digest grafted onto another salt does not verify.
- **Downgrade** — forged low-iteration hashes don't authenticate; weak/legacy hashes are flagged by `needsRehash` for upgrade on next login.
- **Malformed input** — garbage hashes can never bypass `verifyPassword`.

### `src/security/smoke.test.ts` — end-to-end pipeline
A fast sanity check of the whole security-critical path in one test:
set password → verify → derive key → validate file → encrypt → decrypt. It
asserts the happy path works *and* that the security properties hold on it (no
plaintext at rest, wrong key fails). Wired as `npm run smoke` (typecheck + this
test) for a quick CI gate.

### `src/security/bruteforce.attack.test.ts` — password guessing
- **Offline dictionary attack** — a mini "rockyou" list plus case/off-by-one
  near-misses never crack a strong password; only the real one verifies.
- **Work factor** — measures real per-guess cost and asserts the 600k-iteration
  PBKDF2 floor holds. Measured locally: **~85 ms/guess (~12 guesses/sec/core)**,
  i.e. an 8-char lowercase keyspace is ~563 CPU-core-years. (GPU clusters cut
  this sharply, so profile-password *length* remains the real lever.)
- **Online attack** — verifies Supabase's rate-limit response is surfaced to the
  user as plain language.

> **Finding (closed):** the local profile-unlock UI now applies an **escalating
> lockout** after repeated wrong passwords — 5 attempts → 30 s, then 2 m, then
> 5 m, persisted per profile so a restart can't reset it (`src/lib/lockout.ts`,
> tested in `src/lib/lockout.test.ts`). This is defence-in-depth against manual
> guessing; the KDF work factor remains the real defence against an offline
> attack on a stolen hash.

## Live cross-tenant pentest — `scripts/security/rls-pentest.mjs`

RLS and the storage policies are the **real** authorization boundary and live in
the database, so unit tests can't reach them. This script signs in as two real
users and has user B attempt eight attacks against user A's rows and files —
read, unfiltered scan, forged-owner insert, update, delete, storage upload,
download, and folder enumeration. Every one must be denied.

It also runs **API-injection** payloads: a SQL-injection string in an `.eq()`
filter (proving values are parameterised, not interpolated — the table survives
and matches nothing), a `' OR '1'='1` tautology, and a `..` path-traversal key
against storage. All are denied or treated as literals.

It is **opt-in** and skips cleanly (exit 0) when credentials are absent, so it
never breaks CI. To run it against a staging project:

```bash
PENTEST_A_EMAIL=a@example.com PENTEST_A_PASSWORD=... \
PENTEST_B_EMAIL=b@example.com PENTEST_B_PASSWORD=... \
npm run pentest:rls
```

## Native (Rust) command tests — `src-tauri/src/lib.rs`

Run with `cargo test` inside `src-tauri/`.
- `safe_file_name` strips `..` / absolute-path traversal from decrypt-to-temp names.
- `safe_file_name` neutralises injection payloads — traversal stripped, shell
  metacharacters (`$()`, backticks, `;`) survive only as an inert literal name
  (the IPC layer never invokes a shell, so command injection is not possible).
- `delete_file` refuses any path outside the preview directory (no arbitrary deletes).
- Encrypt/decrypt round-trips; wrong key fails cleanly.

## Per-platform posture

| Platform | CSP / headers | Encryption at rest | Session token | Notes |
|----------|---------------|--------------------|---------------|-------|
| **Desktop (Tauri)** | Tight CSP in `tauri.conf.json`; no remote content | AES-256-GCM (Rust), local files | webview localStorage, but no remote XSS surface | Signed auto-update (minisign), path-guarded IPC, capability allow-list |
| **Web / PWA** | Headers set in `vercel.json` (HSTS, nosniff, frame-deny, Referrer/Permissions-Policy); **CSP is Report-Only** pending live verification | AES-256-GCM (Web Crypto), Supabase bucket | supabase-js stores JWT in `localStorage` → CSP matters most here | OCR loads from the tesseract CDN, so the web CSP must allow `cdn.jsdelivr.net` + `tessdata.projectnaptha.com` |
| **Cloud (Supabase)** | n/a | server stores whatever bytes the client uploads (ciphertext for encrypted profiles) | — | RLS + storage policies are the authorization boundary (see pentest script) |

**Web CSP rollout:** the policy ships as `Content-Security-Policy-Report-Only`
so it cannot break the live site. After deploying, exercise login, sync,
preview, and OCR, confirm the browser console shows no CSP violations, then
rename the header to `Content-Security-Policy` to enforce it.

## Known gaps (tracked, not yet closed)

These are design-level items the test battery deliberately documents rather than
papering over:

1. **Encryption is opt-in.** Documents in profiles without a password are stored
   as plaintext in the bucket (RLS-protected, but readable by a Supabase admin).
   Consider encrypt-by-default or a clear "stored in clear" indicator.
2. **File-key work factor is frozen at 100k iterations** with a non-secret salt
   (`profileId`) for backward compatibility. Raising it / moving to a per-file
   random salt requires a key-rotation migration.
3. **Broad filesystem capability.** `fs:read-all` / `fs:write-all` are currently
   required because import/export read and write arbitrary user-picked paths.
   Routing that I/O through Rust commands would let the allow-list shrink to
   appdata + temp.
