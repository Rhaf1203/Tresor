import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Document, Folder, Profile } from "../types";

// All sync functions are mocked — the queue's job is ordering, persistence,
// and retry, not talking to Supabase.
vi.mock("./sync", () => ({
  pushProfile:      vi.fn().mockResolvedValue(undefined),
  removeProfile:    vi.fn().mockResolvedValue(undefined),
  pushDocument:     vi.fn().mockResolvedValue(undefined),
  pushDocumentMeta: vi.fn().mockResolvedValue(undefined),
  removeDocument:   vi.fn().mockResolvedValue(undefined),
  pushFolder:       vi.fn().mockResolvedValue(undefined),
  removeFolder:     vi.fn().mockResolvedValue(undefined),
  pushKit:          vi.fn().mockResolvedValue(undefined),
  removeKit:        vi.fn().mockResolvedValue(undefined),
}));

import {
  enqueueSync, pullKeepingUnsynced, startSyncQueue, getSyncState, subscribeSync,
  _resetSyncQueueForTests,
} from "./syncQueue";
import * as sync from "./sync";

const folder = (id: string): Folder => ({ id, name: `Folder ${id}` });

function folderOp(id: string) {
  return { kind: "pushFolder" as const, folder: folder(id), profileId: "p1", userId: "u1" };
}

/** Let queued microtasks run (the queue processes asynchronously). */
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  _resetSyncQueueForTests();
  vi.clearAllMocks();
  // clearAllMocks keeps custom implementations — restore the default success
  // behaviour so one test's failure scenario can't leak into the next
  for (const fn of Object.values(sync)) {
    (fn as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
  }
});

afterEach(() => {
  _resetSyncQueueForTests();
  vi.useRealTimers();
});

describe("enqueueSync", () => {
  it("executes the op and empties the queue on success", async () => {
    enqueueSync(folderOp("f1"));
    await flush();

    expect(sync.pushFolder).toHaveBeenCalledWith(folder("f1"), "p1", "u1");
    expect(getSyncState()).toEqual({ status: "idle", pending: 0 });
  });

  it("processes ops in FIFO order", async () => {
    const order: string[] = [];
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementation(async (f: Folder) => { order.push(f.id); });
    (sync.pushKit as ReturnType<typeof vi.fn>).mockImplementation(async () => { order.push("kit"); });

    enqueueSync(folderOp("f1"));
    enqueueSync({ kind: "pushKit", kit: { id: "k1", name: "Travel", docIds: [] }, profileId: "p1", userId: "u1" });
    enqueueSync(folderOp("f2"));
    await flush();

    expect(order).toEqual(["f1", "kit", "f2"]);
  });

  it("replaces a queued op for the same entity instead of duplicating it", async () => {
    // Block the first op so later enqueues stack up behind it
    let release!: () => void;
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise<void>(r => { release = r; }),
    );

    enqueueSync(folderOp("f1"));
    enqueueSync(folderOp("f2"));
    enqueueSync(folderOp("f2")); // same entity — must collapse
    expect(getSyncState().pending).toBe(2);

    release();
    await flush();
    expect(sync.pushFolder).toHaveBeenCalledTimes(2);
  });

  it("keeps the file upload when a metadata edit follows a queued pushDocument", async () => {
    let release!: () => void;
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise<void>(r => { release = r; }),
    );
    const doc = { id: "d1", name: "Doc", folderId: "f1", tags: [], notes: "", filePath: "", originalName: "d.pdf", dateAdded: "", fileType: "pdf", fileSize: 1 };

    enqueueSync(folderOp("f1"));
    enqueueSync({ kind: "pushDocument", doc, profileId: "p1", userId: "u1" });
    enqueueSync({ kind: "pushDocumentMeta", doc: { ...doc, name: "Renamed" }, profileId: "p1", userId: "u1" });
    expect(getSyncState().pending).toBe(2);

    release();
    await flush();
    expect(sync.pushDocumentMeta).not.toHaveBeenCalled();
    expect(sync.pushDocument).toHaveBeenCalledTimes(1);
    expect(sync.pushDocument).toHaveBeenCalledWith(expect.objectContaining({ name: "Renamed" }), "p1", "u1");
  });

  it("still sends an edit made while the same entity is being pushed", async () => {
    let release!: () => void;
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise<void>(r => { release = r; }),
    );
    enqueueSync({ kind: "pushFolder", folder: { id: "f1", name: "Old" }, profileId: "p1", userId: "u1" });
    await flush();
    enqueueSync({ kind: "pushFolder", folder: { id: "f1", name: "New" }, profileId: "p1", userId: "u1" });

    release();
    await flush();
    expect(sync.pushFolder).toHaveBeenLastCalledWith({ id: "f1", name: "New" }, "p1", "u1");
    expect(getSyncState().pending).toBe(0);
  });
});

describe("pullKeepingUnsynced", () => {
  const profile: Profile = { id: "p1", name: "Maria", avatar: "", color: "#fff" };
  const doc: Document = {
    id: "d1", name: "Passport", folderId: "f1", tags: [], notes: "", filePath: "",
    originalName: "p.pdf", dateAdded: "", fileType: "pdf", fileSize: 1, storagePath: "u1/p1/d1.pdf",
  };
  const ids = { profileId: "p1", userId: "u1" };
  // Offline: everything enqueued stays queued
  beforeEach(() => {
    for (const push of Object.values(sync)) (push as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("offline"));
  });
  afterEach(() => {
    for (const push of Object.values(sync)) (push as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
  });

  it("keeps an unsynced password over a stale cloud copy", async () => {
    enqueueSync({ kind: "pushProfile", profile: { ...profile, password: "hash" }, userId: "u1" });
    const vault = await pullKeepingUnsynced(async () => ({ profiles: [profile] }));
    expect(vault.profiles).toEqual([{ ...profile, password: "hash" }]);
  });

  it("keeps changes queued while the fetch was running", async () => {
    const vault = await pullKeepingUnsynced(async () => {
      enqueueSync({ kind: "pushProfile", profile: { ...profile, id: "p2" }, userId: "u1" });
      return { profiles: [profile] };
    });
    expect(vault.profiles.map(p => p.id)).toEqual(["p1", "p2"]);
  });

  it("keeps unsynced document edits without losing the cloud file path", async () => {
    enqueueSync({ kind: "pushDocumentMeta", doc: { ...doc, name: "Renamed", storagePath: undefined }, ...ids });
    const vault = await pullKeepingUnsynced(async () => ({ documents: { p1: [doc] } }));
    expect(vault.documents.p1).toEqual([{ ...doc, name: "Renamed" }]);
  });

  it("keeps restored items the cloud has never seen", async () => {
    enqueueSync({ kind: "pushFolder", folder: folder("f1"), ...ids });
    enqueueSync({ kind: "pushDocument", doc, ...ids });
    enqueueSync({ kind: "pushKit", kit: { id: "k1", name: "Travel", docIds: ["d1"] }, ...ids });
    const vault = await pullKeepingUnsynced(async () => ({}));
    expect([vault.folders.p1, vault.documents.p1, vault.kits.p1].map(l => l.length)).toEqual([1, 1, 1]);
  });

  it("does not bring back items deleted offline", async () => {
    enqueueSync({ kind: "removeFolder", folderId: "f1", ...ids });
    enqueueSync({ kind: "removeDocument", docId: "d2", fileType: "pdf", ...ids });
    enqueueSync({ kind: "removeKit", kitId: "k1", userId: "u1" });
    const vault = await pullKeepingUnsynced(async () => ({
      folders: { p1: [folder("f1")] },
      documents: { p1: [doc, { ...doc, id: "d2", folderId: "f2" }] },
      kits: { p1: [{ id: "k1", name: "Travel", docIds: [] }] },
    }));
    expect([vault.folders.p1, vault.documents.p1, vault.kits.p1]).toEqual([[], [], []]);
  });
});

describe("retry behaviour", () => {
  it("keeps a failed op queued and reports pending", async () => {
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("offline"));

    enqueueSync(folderOp("f1"));
    await flush();

    expect(getSyncState()).toEqual({ status: "pending", pending: 1 });
  });

  it("retries after the backoff delay and succeeds", async () => {
    vi.useFakeTimers();
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("offline"));

    enqueueSync(folderOp("f1"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getSyncState().pending).toBe(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(sync.pushFolder).toHaveBeenCalledTimes(2);
    expect(getSyncState()).toEqual({ status: "idle", pending: 0 });
  });

  it("rotates a repeatedly failing op so later ops still sync", async () => {
    vi.useFakeTimers();
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementation(async (f: Folder) => {
      if (f.id === "stuck") throw new Error("permanent");
    });

    enqueueSync(folderOp("stuck"));
    enqueueSync(folderOp("healthy"));
    await vi.advanceTimersByTimeAsync(0);

    // After enough backoff cycles the stuck op moves back and "healthy" syncs
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    const syncedIds = (sync.pushFolder as ReturnType<typeof vi.fn>).mock.calls.map(c => (c[0] as Folder).id);
    expect(syncedIds).toContain("healthy");
    expect(getSyncState().pending).toBe(1); // only the stuck op remains
  });

  it("an 'online' event triggers an immediate retry", async () => {
    vi.useFakeTimers();
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("offline"));

    startSyncQueue("u1");
    enqueueSync(folderOp("f1"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getSyncState().pending).toBe(1);

    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(sync.pushFolder).toHaveBeenCalledTimes(2);
    expect(getSyncState().pending).toBe(0);
  });
});

describe("persistence", () => {
  it("persists queued ops to localStorage", async () => {
    let release!: () => void;
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => new Promise<void>(r => { release = r; }),
    );
    enqueueSync(folderOp("f1"));

    const stored = JSON.parse(localStorage.getItem("fv_sync_queue") ?? "[]");
    expect(stored).toHaveLength(1);
    expect(stored[0].op).toMatchObject({ kind: "pushFolder" });

    release();
    await flush();
    expect(JSON.parse(localStorage.getItem("fv_sync_queue") ?? "[]")).toHaveLength(0);
  });

  it("startSyncQueue drops ops queued by a different account", async () => {
    let release!: () => void;
    (sync.pushFolder as ReturnType<typeof vi.fn>).mockImplementation(
      () => new Promise<void>(r => { release = r; }),
    );
    enqueueSync(folderOp("f1")); // userId u1, held in-flight
    enqueueSync({ ...folderOp("f2"), userId: "intruder" });

    startSyncQueue("u1");
    expect(getSyncState().pending).toBe(1);

    release();
    await flush();
  });
});

describe("subscribeSync", () => {
  it("fires immediately with the current state and on every change", async () => {
    const states: string[] = [];
    const unsubscribe = subscribeSync(s => states.push(s.status));
    expect(states).toEqual(["idle"]);

    enqueueSync(folderOp("f1"));
    await flush();

    expect(states).toContain("syncing");
    expect(states[states.length - 1]).toBe("idle");
    unsubscribe();
  });
});
