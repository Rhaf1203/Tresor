import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import type { Document } from "../types";
import { loadDocuments, loadProfiles, saveDocs, saveFolders, saveProfiles } from "../storage";
import { loadKits, saveKits } from "./kits";

const disk = vi.hoisted(() => new Map<string, Uint8Array>());
vi.mock("./env", () => ({ isTauri: true }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readFile: async (p: string) => { const b = disk.get(p); if (!b) throw new Error("missing"); return b; },
  writeFile: async (p: string, b: Uint8Array) => { disk.set(p, b); },
  exists: async () => true,
  mkdir: async () => {},
}));
vi.mock("@tauri-apps/api/path", () => ({
  appDataDir: async () => "C:\\new", join: async (...parts: string[]) => parts.join("\\"),
}));
vi.mock("./supabase", () => ({ supabase: {} }));
const enqueueSync = vi.hoisted(() => vi.fn());
vi.mock("./syncQueue", () => ({ enqueueSync }));

import { BackupError, createBackup, restoreBackup } from "./backup";

const doc = (id: string, dir = "C:\\old"): Document => ({
  id, name: `Doc ${id}`, folderId: "f1", tags: [], notes: "", filePath: `${dir}\\${id}.pdf`,
  originalName: `${id}.pdf`, dateAdded: "", fileType: "pdf", fileSize: 1, encrypted: true,
});
const profile = { id: "p1", name: "Maria", avatar: "", color: "#fff", password: "hash" };
const noop = () => {};

beforeEach(() => { localStorage.clear(); disk.clear(); enqueueSync.mockClear(); });

async function backupOf(docs: Document[]) {
  saveProfiles([profile]);
  saveFolders([{ id: "f1", name: "Passport" }], "p1");
  saveDocs(docs, "p1");
  saveKits([{ id: "k1", name: "Travel", docIds: ["d1"] }], "p1");
  return createBackup(noop);
}

describe("backup and restore", () => {
  it("round-trips the vault to a new computer and queues it all for upload, parents first", async () => {
    disk.set("C:\\old\\d1.pdf", new Uint8Array([1, 2, 3]));
    const { bytes, missing } = await backupOf([doc("d1")]);
    expect(missing).toEqual([]);

    localStorage.clear(); disk.clear();
    await restoreBackup(bytes, "u1", noop);

    expect([...disk.get("C:\\new\\files\\d1.pdf")!]).toEqual([1, 2, 3]);
    expect(loadProfiles()).toEqual([profile]);
    expect(loadDocuments("p1")).toEqual([doc("d1", "C:\\new\\files")]);
    expect(loadKits("p1")).toHaveLength(1);
    expect(enqueueSync.mock.calls.map(([op]) => op.kind)).toEqual(["pushProfile", "pushFolder", "pushDocument", "pushKit"]);
  });

  it("keeps items added after the backup was made", async () => {
    disk.set("C:\\old\\d1.pdf", new Uint8Array([1]));
    const { bytes } = await backupOf([doc("d1")]);
    saveDocs([doc("d1"), doc("d2")], "p1");
    await restoreBackup(bytes, "u1", noop);
    expect(loadDocuments("p1").map(d => d.id)).toEqual(["d1", "d2"]);
  });

  it("reports files it could not include", async () => {
    expect((await backupOf([doc("d1")])).missing).toEqual(["Doc d1"]);
  });

  it("refuses files that aren't a backup, leaving the vault alone", async () => {
    saveProfiles([profile]);
    const other = await new JSZip().file("hello.txt", "hi").generateAsync({ type: "uint8array" });
    await expect(restoreBackup(other, "u1", noop)).rejects.toThrow(BackupError);
    await expect(restoreBackup(new Uint8Array([1, 2]), "u1", noop)).rejects.toThrow(BackupError);
    expect(loadProfiles()).toEqual([profile]);
    expect(enqueueSync).not.toHaveBeenCalled();
  });
});
