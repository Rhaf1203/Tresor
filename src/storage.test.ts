import { describe, it, expect, beforeEach } from "vitest";
import {
  loadProfiles, addProfile, updateProfile, deleteProfile,
  loadDocuments, addDocument, updateDocument, deleteDocument, deleteDocumentsByFolder,
  loadFolders, addFolder, deleteFolder,
} from "./storage";
import type { Profile, Document, Folder } from "./types";

const profile: Profile = { id: "p1", name: "Lorenzo", avatar: "", color: "#E8A020" };

const folder: Folder = { id: "f1", name: "Passport" };

const doc: Document = {
  id: "d1", name: "My Passport", folderId: "f1",
  tags: ["travel"], notes: "Keep safe",
  filePath: "/data/d1.pdf", originalName: "passport.pdf",
  dateAdded: "2025-01-01T00:00:00.000Z",
  fileType: "pdf", fileSize: 2048, encrypted: false,
};

// ── Profiles ──────────────────────────────────────────────────

describe("Profile storage", () => {
  beforeEach(() => localStorage.clear());

  it("returns empty array when no profiles stored", () => {
    expect(loadProfiles()).toEqual([]);
  });

  it("adds a profile and persists it", () => {
    const result = addProfile(profile);
    expect(result).toEqual([profile]);
    expect(loadProfiles()).toEqual([profile]);
  });

  it("updates an existing profile", () => {
    addProfile(profile);
    const updated = { ...profile, name: "Enzo" };
    const result = updateProfile(updated);
    expect(result[0].name).toBe("Enzo");
    expect(loadProfiles()[0].name).toBe("Enzo");
  });

  it("does not affect other profiles when updating", () => {
    const p2: Profile = { id: "p2", name: "Other", avatar: "", color: "#fff" };
    addProfile(profile);
    addProfile(p2);
    updateProfile({ ...profile, name: "Changed" });
    const loaded = loadProfiles();
    expect(loaded.find(p => p.id === "p2")?.name).toBe("Other");
  });

  it("deletes a profile and its data", () => {
    addProfile(profile);
    addDocument(doc, profile.id);
    addFolder(folder, profile.id);
    deleteProfile(profile.id);
    expect(loadProfiles()).toEqual([]);
    expect(loadDocuments(profile.id)).toEqual([]);
    expect(loadFolders(profile.id)).toEqual([]);
  });

  it("ignores invalid data in localStorage", () => {
    localStorage.setItem("fv_profiles", "not-json");
    expect(loadProfiles()).toEqual([]);
  });
});

// ── Documents ─────────────────────────────────────────────────

describe("Document storage", () => {
  const pid = "profile1";
  beforeEach(() => localStorage.clear());

  it("returns empty array when no documents stored", () => {
    expect(loadDocuments(pid)).toEqual([]);
  });

  it("adds a document at the front of the list", () => {
    const doc2 = { ...doc, id: "d2", name: "Second" };
    addDocument(doc, pid);
    addDocument(doc2, pid);
    const docs = loadDocuments(pid);
    expect(docs[0].id).toBe("d2");
  });

  it("updates a document", () => {
    addDocument(doc, pid);
    const updated = { ...doc, name: "Renewed Passport", tags: ["travel", "2026"] };
    updateDocument(updated, pid);
    const loaded = loadDocuments(pid);
    expect(loaded[0].name).toBe("Renewed Passport");
    expect(loaded[0].tags).toEqual(["travel", "2026"]);
  });

  it("deletes a document by id", () => {
    addDocument(doc, pid);
    deleteDocument(doc.id, pid);
    expect(loadDocuments(pid)).toEqual([]);
  });

  it("deletes all documents in a folder", () => {
    addDocument(doc, pid);
    addDocument({ ...doc, id: "d2", folderId: "f2" }, pid);
    deleteDocumentsByFolder("f1", pid);
    const remaining = loadDocuments(pid);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].folderId).toBe("f2");
  });

  it("preserves storagePath when set", () => {
    const webDoc = { ...doc, filePath: "", storagePath: "user1/p1/d1.pdf" };
    addDocument(webDoc, pid);
    expect(loadDocuments(pid)[0].storagePath).toBe("user1/p1/d1.pdf");
  });

  it("ignores corrupted localStorage entries", () => {
    localStorage.setItem("fv_docs_profile1", "[{bad json}]");
    expect(loadDocuments(pid)).toEqual([]);
  });
});

// ── Folders ───────────────────────────────────────────────────

describe("Folder storage", () => {
  const pid = "profile1";
  beforeEach(() => localStorage.clear());

  it("returns empty array when no folders stored", () => {
    expect(loadFolders(pid)).toEqual([]);
  });

  it("adds a folder", () => {
    expect(addFolder(folder, pid)).toEqual([folder]);
    expect(loadFolders(pid)).toEqual([folder]);
  });

  it("adds multiple folders in order", () => {
    const f2: Folder = { id: "f2", name: "Driver's License" };
    addFolder(folder, pid);
    addFolder(f2, pid);
    const loaded = loadFolders(pid);
    expect(loaded).toHaveLength(2);
    expect(loaded[1].id).toBe("f2");
  });

  it("deletes a folder", () => {
    addFolder(folder, pid);
    deleteFolder(folder.id, pid);
    expect(loadFolders(pid)).toEqual([]);
  });

  it("does not delete other folders when deleting one", () => {
    const f2: Folder = { id: "f2", name: "Other" };
    addFolder(folder, pid);
    addFolder(f2, pid);
    deleteFolder(folder.id, pid);
    expect(loadFolders(pid)).toEqual([f2]);
  });
});
