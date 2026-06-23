import { describe, it, expect, vi, beforeEach } from "vitest";
import { MIME_MAP } from "./download";
import type { Document } from "../types";

// ── Mocks ────────────────────────────────────────────────────────

vi.mock("./supabase", () => ({
  supabase: { storage: { from: vi.fn() } },
}));

vi.mock("./crypto", () => ({
  decryptBytes: vi.fn(async (bytes: Uint8Array, _key: string) => {
    // Simulate decryption by XOR-ing every byte with 0x01
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ 0x01;
    return out;
  }),
}));

// ── Helpers ──────────────────────────────────────────────────────

function makeDoc(overrides: Partial<Document> = {}): Document {
  return {
    id: "d1", name: "Passport", folderId: "f1",
    tags: [], notes: "", filePath: "",
    originalName: "passport.pdf", dateAdded: "2025-01-01T00:00:00.000Z",
    fileType: "pdf", fileSize: 2048, encrypted: false,
    storagePath: "user1/p1/d1.pdf",
    ...overrides,
  };
}

async function mockStorage(bytes: Uint8Array | null, error: unknown = null) {
  const { supabase } = await import("./supabase");
  const blob = bytes ? new Blob([bytes]) : null;
  (supabase.storage.from as ReturnType<typeof vi.fn>).mockReturnValue({
    download: vi.fn().mockResolvedValue({ data: blob, error }),
  });
}

// ── downloadFileWeb ──────────────────────────────────────────────

describe("downloadFileWeb", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches blob and passes correct bytes, filename, and MIME to triggerSave", async () => {
    const rawBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    await mockStorage(rawBytes);

    const { downloadFileWeb } = await import("./download");
    const triggerSave = vi.fn();
    await downloadFileWeb(makeDoc(), null, triggerSave);

    expect(triggerSave).toHaveBeenCalledOnce();
    const [bytes, name, mime] = triggerSave.mock.calls[0] as [Uint8Array, string, string];
    expect(bytes).toEqual(rawBytes);
    expect(name).toBe("passport.pdf");
    expect(mime).toBe("application/pdf");
  });

  it("decrypts before saving when doc is encrypted and encKey is provided", async () => {
    const rawBytes = new Uint8Array([0x01, 0x02, 0x03]);
    await mockStorage(rawBytes);
    const { decryptBytes } = await import("./crypto");

    const { downloadFileWeb } = await import("./download");
    const triggerSave = vi.fn();
    await downloadFileWeb(makeDoc({ encrypted: true }), "deadbeef", triggerSave);

    expect(decryptBytes).toHaveBeenCalledWith(expect.any(Uint8Array), "deadbeef");
    // Mock XORs every byte with 0x01 — verify transformation was applied
    const [bytes] = triggerSave.mock.calls[0] as [Uint8Array, string, string];
    expect(bytes).toEqual(new Uint8Array([0x00, 0x03, 0x02]));
  });

  it("does not call decryptBytes when doc is not encrypted", async () => {
    await mockStorage(new Uint8Array([0x01]));
    const { decryptBytes } = await import("./crypto");

    const { downloadFileWeb } = await import("./download");
    await downloadFileWeb(makeDoc({ encrypted: false }), "somekey", vi.fn());

    expect(decryptBytes).not.toHaveBeenCalled();
  });

  it("does not call decryptBytes when encrypted but encKey is null", async () => {
    // This path is blocked by the early throw, but verify the guard works
    const { downloadFileWeb } = await import("./download");
    await expect(downloadFileWeb(makeDoc({ encrypted: true }), null, vi.fn()))
      .rejects.toThrow("needs-password");

    const { decryptBytes } = await import("./crypto");
    expect(decryptBytes).not.toHaveBeenCalled();
  });

  it("throws 'no-storage-path' when storagePath is missing", async () => {
    const { downloadFileWeb } = await import("./download");
    await expect(downloadFileWeb(makeDoc({ storagePath: undefined }), null, vi.fn()))
      .rejects.toThrow("no-storage-path");
  });

  it("throws 'needs-password' when encrypted and encKey is null", async () => {
    const { downloadFileWeb } = await import("./download");
    await expect(downloadFileWeb(makeDoc({ encrypted: true }), null, vi.fn()))
      .rejects.toThrow("needs-password");
  });

  it("throws 'fetch-failed' when Supabase returns an error", async () => {
    await mockStorage(null, new Error("network error"));

    const { downloadFileWeb } = await import("./download");
    await expect(downloadFileWeb(makeDoc(), null, vi.fn()))
      .rejects.toThrow("fetch-failed");
  });

  it("throws 'fetch-failed' when Supabase returns null blob without an error", async () => {
    await mockStorage(null, null);

    const { downloadFileWeb } = await import("./download");
    await expect(downloadFileWeb(makeDoc(), null, vi.fn()))
      .rejects.toThrow("fetch-failed");
  });

  it("uses octet-stream MIME for unknown file extension", async () => {
    await mockStorage(new Uint8Array([0x00]));

    const { downloadFileWeb } = await import("./download");
    const triggerSave = vi.fn();
    await downloadFileWeb(makeDoc({ fileType: "xyz", originalName: "data.xyz" }), null, triggerSave);

    const [, , mime] = triggerSave.mock.calls[0] as [Uint8Array, string, string];
    expect(mime).toBe("application/octet-stream");
  });
});

// ── MIME_MAP ──────────────────────────────────────────────────────

describe("MIME_MAP", () => {
  it.each([
    ["pdf",  "application/pdf"],
    ["jpg",  "image/jpeg"],
    ["jpeg", "image/jpeg"],
    ["png",  "image/png"],
    ["doc",  "application/msword"],
    ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["xls",  "application/vnd.ms-excel"],
    ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["txt",  "text/plain"],
  ])("maps .%s → %s", (ext, expected) => {
    expect(MIME_MAP[ext]).toBe(expected);
  });
});
