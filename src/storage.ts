import { Document, Folder, Profile } from "./types";
import { clearKits } from "./lib/kits";
import { clearLog } from "./lib/log";

const PROFILES_KEY = "fv_profiles";
const docsKey = (pid: string) => `fv_docs_${pid}`;
const foldersKey = (pid: string) => `fv_folders_${pid}`;

// ── Profiles ────────────────────────────────────────────
export function loadProfiles(): Profile[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILES_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((p): p is Profile =>
      typeof p?.id === "string" && p.id.length > 0 &&
      typeof p?.name === "string" && p.name.length > 0 &&
      typeof p?.color === "string"
    );
  } catch { return []; }
}
export function saveProfiles(p: Profile[]) { localStorage.setItem(PROFILES_KEY, JSON.stringify(p)); }

export function addProfile(p: Profile): Profile[] {
  const list = [...loadProfiles(), p]; saveProfiles(list); return list;
}
export function updateProfile(p: Profile): Profile[] {
  const list = loadProfiles().map((x) => (x.id === p.id ? p : x)); saveProfiles(list); return list;
}
export function deleteProfile(id: string): Profile[] {
  localStorage.removeItem(docsKey(id));
  localStorage.removeItem(foldersKey(id));
  clearKits(id);
  clearLog(id);
  const list = loadProfiles().filter((p) => p.id !== id); saveProfiles(list); return list;
}

// ── Documents ────────────────────────────────────────────
export function loadDocuments(pid: string): Document[] {
  try {
    const raw = JSON.parse(localStorage.getItem(docsKey(pid)) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is Document =>
      typeof d?.id === "string" && typeof d?.folderId === "string" &&
      typeof d?.filePath === "string" && typeof d?.name === "string"
    );
  } catch { return []; }
}
export function saveDocs(docs: Document[], pid: string) { localStorage.setItem(docsKey(pid), JSON.stringify(docs)); }

export function addDocument(doc: Document, pid: string): Document[] {
  const docs = [doc, ...loadDocuments(pid)]; saveDocs(docs, pid); return docs;
}
export function updateDocument(updated: Document, pid: string): Document[] {
  const docs = loadDocuments(pid).map((d) => (d.id === updated.id ? updated : d));
  saveDocs(docs, pid); return docs;
}
export function deleteDocument(id: string, pid: string): Document[] {
  const docs = loadDocuments(pid).filter((d) => d.id !== id); saveDocs(docs, pid); return docs;
}
export function deleteDocumentsByFolder(fid: string, pid: string): Document[] {
  const docs = loadDocuments(pid).filter((d) => d.folderId !== fid); saveDocs(docs, pid); return docs;
}

// ── Folders ────────────────────────────────────────────
export function loadFolders(pid: string): Folder[] {
  try {
    const raw = JSON.parse(localStorage.getItem(foldersKey(pid)) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((f): f is Folder =>
      typeof f?.id === "string" && typeof f?.name === "string" && f.name.length > 0
    );
  } catch { return []; }
}
export function saveFolders(f: Folder[], pid: string) { localStorage.setItem(foldersKey(pid), JSON.stringify(f)); }

export function addFolder(f: Folder, pid: string): Folder[] {
  const list = [...loadFolders(pid), f]; saveFolders(list, pid); return list;
}
export function renameFolder(id: string, name: string, pid: string): Folder[] {
  const list = loadFolders(pid).map((f) => (f.id === id ? { ...f, name } : f));
  saveFolders(list, pid); return list;
}
export function deleteFolder(id: string, pid: string): Folder[] {
  const list = loadFolders(pid).filter((f) => f.id !== id); saveFolders(list, pid); return list;
}
