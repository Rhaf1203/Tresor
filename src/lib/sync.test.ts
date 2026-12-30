import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Supabase mock ────────────────────────────────────────────
// Builds a chainable query object that resolves with the given data.
function makeQuery(data: unknown[]) {
  const q: Record<string, unknown> = {};
  const resolve = { data, error: null };
  q.select  = vi.fn(() => q);
  q.eq      = vi.fn(() => q);
  q.upsert  = vi.fn(() => Promise.resolve({ error: null }));
  q.delete  = vi.fn(() => q);
  q.not     = vi.fn(() => q);
  q.then    = (cb: (v: unknown) => unknown) => Promise.resolve(resolve).then(cb);
  q.catch   = (cb: (e: unknown) => unknown) => Promise.resolve(resolve).catch(cb);
  return q;
}

vi.mock("./supabase", () => ({ supabase: { from: vi.fn(), storage: { from: vi.fn() } } }));
vi.mock("../lib/env", () => ({ isTauri: false }));

// ── pullProfiles ──────────────────────────────────────────────

describe("pullProfiles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps DB rows to Profile shape", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(
      makeQuery([{
        id: "p1", name: "Lorenzo", avatar: "data:image/png;base64,abc",
        color: "#E8A020", password_hash: null, auto_lock_minutes: 10,
      }]),
    );

    const { pullProfiles } = await import("./sync");
    const profiles = await pullProfiles("user1");

    expect(profiles).toEqual([{
      id: "p1", name: "Lorenzo", avatar: "data:image/png;base64,abc",
      color: "#E8A020", password: undefined, autoLockMinutes: 10,
    }]);
  });

  it("returns empty array when no profiles exist", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeQuery([]));

    const { pullProfiles } = await import("./sync");
    expect(await pullProfiles("user1")).toEqual([]);
  });

  it("maps password_hash to password field", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(
      makeQuery([{
        id: "p1", name: "Secured", avatar: "", color: "#fff",
        password_hash: "pbkdf2$salt$hash", auto_lock_minutes: 5,
      }]),
    );

    const { pullProfiles } = await import("./sync");
    const [p] = await pullProfiles("user1");
    expect(p.password).toBe("pbkdf2$salt$hash");
  });

  it("falls back to autoLockMinutes=5 when null in DB", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(
      makeQuery([{ id: "p1", name: "X", avatar: "", color: "#fff", password_hash: null, auto_lock_minutes: null }]),
    );

    const { pullProfiles } = await import("./sync");
    const [p] = await pullProfiles("user1");
    expect(p.autoLockMinutes).toBe(5);
  });
});

// ── pullProfileData ───────────────────────────────────────────

describe("pullProfileData", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps document rows to Document shape", async () => {
    const { supabase } = await import("./supabase");
    const docRows = [{
      id: "d1", name: "Passport", folder_id: "f1",
      tags: ["travel"], notes: "Keep safe",
      storage_path: "user1/p1/d1.pdf",
      original_name: "passport.pdf",
      date_added: "2025-01-01T00:00:00.000Z",
      file_type: "pdf", file_size: 2048, encrypted: false,
      expiration_date: "2030-01-01", doc_number: "A123456",
    }];
    const folderRows = [{ id: "f1", name: "Passport" }];
    const kitRows: unknown[] = [];

    let call = 0;
    (supabase.from as ReturnType<typeof vi.fn>).mockImplementation(() => {
      const datasets = [docRows, folderRows, kitRows];
      return makeQuery(datasets[call++ % 3]);
    });

    const { pullProfileData } = await import("./sync");
    const { documents, folders, kits } = await pullProfileData("user1", "p1");

    expect(documents).toHaveLength(1);
    expect(documents[0]).toMatchObject({
      id: "d1", name: "Passport", folderId: "f1",
      storagePath: "user1/p1/d1.pdf",
      fileType: "pdf", encrypted: false,
      expirationDate: "2030-01-01", docNumber: "A123456",
    });
    expect(folders).toEqual([{ id: "f1", name: "Passport" }]);
    expect(kits).toEqual([]);
  });

  it("handles null optional fields gracefully", async () => {
    const { supabase } = await import("./supabase");
    const docRow = {
      id: "d2", name: "Doc", folder_id: "f1",
      tags: null, notes: null,
      storage_path: null, original_name: "doc.txt",
      date_added: "2025-06-01T00:00:00.000Z",
      file_type: "txt", file_size: null, encrypted: null,
      expiration_date: null, doc_number: null,
    };

    let call = 0;
    (supabase.from as ReturnType<typeof vi.fn>).mockImplementation(() =>
      makeQuery(call++ === 0 ? [docRow] : []),
    );

    const { pullProfileData } = await import("./sync");
    const { documents } = await pullProfileData("user1", "p1");

    expect(documents[0].tags).toEqual([]);
    expect(documents[0].notes).toBe("");
    expect(documents[0].storagePath).toBeUndefined();
    expect(documents[0].expirationDate).toBeUndefined();
    expect(documents[0].docNumber).toBeUndefined();
    expect(documents[0].encrypted).toBe(false);
    expect(documents[0].fileSize).toBe(0);
  });
});

// ── storagePath helper (via pushDocument shape) ───────────────

describe("push functions call supabase.upsert with correct shape", () => {
  beforeEach(() => vi.clearAllMocks());

  it("pushProfile sends all required fields", async () => {
    const { supabase } = await import("./supabase");
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({ upsert: upsertMock });

    const { pushProfile } = await import("./sync");
    await pushProfile({ id: "p1", name: "Lorenzo", avatar: "", color: "#E8A020" }, "user1");

    expect(upsertMock).toHaveBeenCalledOnce();
    const payload = upsertMock.mock.calls[0][0];
    expect(payload).toMatchObject({ id: "p1", user_id: "user1", name: "Lorenzo", color: "#E8A020" });
  });

  it("pushFolder sends id, profile_id, user_id, name", async () => {
    const { supabase } = await import("./supabase");
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({ upsert: upsertMock });

    const { pushFolder } = await import("./sync");
    await pushFolder({ id: "f1", name: "Passport" }, "p1", "user1");

    const payload = upsertMock.mock.calls[0][0];
    expect(payload).toMatchObject({ id: "f1", profile_id: "p1", user_id: "user1", name: "Passport" });
  });
});

// ── Error propagation ─────────────────────────────────────────
// Supabase reports failures as `{ error }` without rejecting. These tests pin
// the contract that sync functions surface those as thrown errors — callers
// (the sync queue) rely on this to retry.

function makeFailingQuery(message: string) {
  const q: Record<string, unknown> = {};
  const resolve = { data: null, error: { message } };
  q.select = vi.fn(() => q);
  q.eq     = vi.fn(() => q);
  q.upsert = vi.fn(() => Promise.resolve({ error: { message } }));
  q.delete = vi.fn(() => q);
  q.not    = vi.fn(() => q);
  q.then   = (cb: (v: unknown) => unknown) => Promise.resolve(resolve).then(cb);
  return q;
}

describe("sync functions throw when supabase reports an error", () => {
  beforeEach(() => vi.clearAllMocks());

  it("pushProfile throws on upsert error", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("network down"));

    const { pushProfile } = await import("./sync");
    await expect(pushProfile({ id: "p1", name: "X", avatar: "", color: "#fff" }, "user1"))
      .rejects.toThrow(/Profile sync failed.*network down/);
  });

  it("pushFolder throws on upsert error", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("RLS violation"));

    const { pushFolder } = await import("./sync");
    await expect(pushFolder({ id: "f1", name: "Docs" }, "p1", "user1"))
      .rejects.toThrow(/Folder sync failed/);
  });

  it("pushKit throws on upsert error", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("offline"));

    const { pushKit } = await import("./sync");
    await expect(pushKit({ id: "k1", name: "Travel", docIds: [] }, "p1", "user1"))
      .rejects.toThrow(/Kit sync failed/);
  });

  it("removeKit throws on delete error", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("offline"));

    const { removeKit } = await import("./sync");
    await expect(removeKit("k1")).rejects.toThrow(/Kit removal failed/);
  });

  it("pullProfiles throws instead of returning [] on fetch error", async () => {
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("timeout"));

    const { pullProfiles } = await import("./sync");
    await expect(pullProfiles("user1")).rejects.toThrow(/Profile fetch failed/);
  });

  it("pullAllData throws on fetch error so callers keep local data", async () => {
    // A failed pull must NOT resolve to an empty dataset — App.tsx persists the
    // result, so an empty resolve would wipe the local cache.
    const { supabase } = await import("./supabase");
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeFailingQuery("timeout"));

    const { pullAllData } = await import("./sync");
    await expect(pullAllData("user1")).rejects.toThrow(/fetch failed/);
  });
});

// ── Storage cleanup ───────────────────────────────────────────

describe("deleting cloud files", () => {
  /** In-memory bucket that pages its listing at 100, like Supabase. */
  function fakeBucket(paths: string[], canDelete = true) {
    const files = new Set(paths);
    return {
      files,
      list: vi.fn(async (prefix: string, { limit = 100 } = {}) => {
        const names = new Set([...files].filter(p => p.startsWith(prefix + "/")).map(p => p.slice(prefix.length + 1).split("/")[0]));
        return { data: [...names].slice(0, limit).map(name => ({ name })), error: null };
      }),
      remove: vi.fn(async (gone: string[]) => {
        if (!canDelete) return { data: [], error: null };
        gone.forEach(p => files.delete(p));
        return { data: gone.map(name => ({ name })), error: null };
      }),
    };
  }
  const paths = (profile: string, n: number) => Array.from({ length: n }, (_, i) => `u1/${profile}/${i}.pdf`);

  async function setup(bucket: ReturnType<typeof fakeBucket>) {
    const { supabase } = await import("./supabase");
    (supabase.storage.from as ReturnType<typeof vi.fn>).mockReturnValue(bucket);
    (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue(makeQuery([]));
    Object.assign(supabase, { rpc: vi.fn().mockResolvedValue({ error: null }) });
    return { supabase, ...(await import("./sync")) };
  }

  it("removes all of a profile's files, past the first page, and no one else's", async () => {
    const bucket = fakeBucket([...paths("p1", 250), ...paths("p2", 3)]);
    const { removeProfile } = await setup(bucket);
    await removeProfile("p1", "u1");
    expect([...bucket.files]).toEqual(paths("p2", 3));
  });

  it("removes files from every profile when the account is deleted", async () => {
    const bucket = fakeBucket([...paths("p1", 150), ...paths("p2", 3)]);
    const { deleteAllUserData, supabase } = await setup(bucket);
    await deleteAllUserData("u1");
    expect(bucket.files.size).toBe(0);
    expect((supabase as unknown as { rpc: unknown }).rpc).toHaveBeenCalledWith("delete_own_account");
  });

  it("fails instead of looping when the server refuses to delete", async () => {
    const { removeProfile } = await setup(fakeBucket(paths("p1", 2), false));
    await expect(removeProfile("p1", "u1")).rejects.toThrow(/no files were removed/);
  });
});
