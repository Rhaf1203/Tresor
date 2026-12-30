import JSZip from "jszip";
import type { Document, Folder, Kit, Profile } from "../types";
import {
  loadDocuments, loadFolders, loadProfiles, saveDocs, saveFolders, saveProfiles,
} from "../storage";
import { fetchStoredFile } from "./download";
import { isTauri } from "./env";
import { loadKits, saveKits } from "./kits";
import { ensureFilesDir } from "./sync";
import { enqueueSync } from "./syncQueue";

// One ZIP holding metadata.json plus every stored file exactly as stored —
// encrypted files stay encrypted, so a backup is as safe as the vault.

interface BackupMeta {
  version: number;
  profiles: Profile[];
  documents: Record<string, Document[]>;
  folders: Record<string, Folder[]>;
  kits?: Record<string, Kit[]>; // absent in older backups
  hidden?: Record<string, string>;
}

/** Problems with the chosen file carry a user-facing message. */
export class BackupError extends Error {}

const hiddenKey = (pid: string) => `fv_hidden_${pid}`;

function backupFileName(doc: Document): string {
  return doc.filePath.split(/[\\/]/).pop() || `${doc.id}${doc.fileType ? "." + doc.fileType : ""}`;
}

async function storedBytes(doc: Document): Promise<Uint8Array> {
  if (!isTauri) return fetchStoredFile(doc);
  const { readFile } = await import("@tauri-apps/plugin-fs");
  return readFile(doc.filePath);
}

/** Packs the whole vault. `missing` names files that could not be included. */
export async function createBackup(
  onProgress: (message: string) => void,
): Promise<{ bytes: Uint8Array; missing: string[] }> {
  const profiles = loadProfiles();
  const perProfile = <T>(load: (pid: string) => T) =>
    Object.fromEntries(profiles.map(p => [p.id, load(p.id)]));
  const documents = perProfile(loadDocuments);
  const meta: BackupMeta & { exportedAt: string } = {
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles,
    documents,
    folders: perProfile(loadFolders),
    kits: perProfile(loadKits),
    hidden: Object.fromEntries(profiles.flatMap(p => {
      const hidden = localStorage.getItem(hiddenKey(p.id));
      return hidden ? [[p.id, hidden]] : [];
    })),
  };

  const zip = new JSZip();
  zip.file("metadata.json", JSON.stringify(meta, null, 2));

  const docs = Object.values(documents).flat();
  const missing: string[] = [];
  for (const [i, doc] of docs.entries()) {
    onProgress(`Packing file ${i + 1} of ${docs.length}…`);
    try { zip.file(`files/${backupFileName(doc)}`, await storedBytes(doc)); }
    catch { missing.push(doc.name); }
  }

  onProgress("Creating the ZIP…");
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { bytes, missing };
}

async function readMeta(zip: JSZip): Promise<BackupMeta> {
  const invalid = new BackupError("This file isn't a Tresor backup. Choose a ZIP made with Export Backup.");
  const file = zip.file("metadata.json");
  if (!file) throw invalid;
  let meta: BackupMeta;
  try { meta = JSON.parse(await file.async("string")); } catch { throw invalid; }
  if (!meta?.version || !Array.isArray(meta.profiles) || !meta.documents || !meta.folders) throw invalid;
  return meta;
}

/** Restored items win; anything the backup doesn't know about is kept. */
function mergeById<T extends { id: string }>(current: T[], restored: T[]): T[] {
  const ids = new Set(restored.map(x => x.id));
  return [...restored, ...current.filter(x => !ids.has(x.id))];
}

/**
 * Restores a backup on desktop and queues everything for upload — otherwise
 * the next cloud sync would overwrite what was just restored.
 */
export async function restoreBackup(
  bytes: Uint8Array,
  userId: string,
  onProgress: (message: string) => void,
): Promise<void> {
  onProgress("Reading backup…");
  const zip = await JSZip.loadAsync(bytes).catch(() => {
    throw new BackupError("This file can't be read. It may be damaged — try another backup.");
  });
  const meta = await readMeta(zip);

  const { writeFile } = await import("@tauri-apps/plugin-fs");
  const { join } = await import("@tauri-apps/api/path");
  const filesDir = await ensureFilesDir();
  const entries = zip.file(/^files\/[^/\\]+$/);
  for (const [i, entry] of entries.entries()) {
    onProgress(`Restoring file ${i + 1} of ${entries.length}…`);
    await writeFile(await join(filesDir, entry.name.slice("files/".length)), await entry.async("uint8array"));
  }

  saveProfiles(mergeById(loadProfiles(), meta.profiles));
  for (const profile of meta.profiles) {
    const pid = profile.id;
    const folders = meta.folders[pid] ?? [];
    const kits = meta.kits?.[pid] ?? [];
    const docs = await Promise.all((meta.documents[pid] ?? []).map(async doc => (
      { ...doc, filePath: await join(filesDir, backupFileName(doc)) }
    )));

    saveFolders(mergeById(loadFolders(pid), folders), pid);
    saveDocs(mergeById(loadDocuments(pid), docs), pid);
    saveKits(mergeById(loadKits(pid), kits), pid);
    if (meta.hidden?.[pid]) localStorage.setItem(hiddenKey(pid), meta.hidden[pid]);

    // Parents first: the cloud rejects rows whose profile or folder is missing
    enqueueSync({ kind: "pushProfile", profile, userId });
    for (const folder of folders) enqueueSync({ kind: "pushFolder", folder, profileId: pid, userId });
    for (const doc of docs) enqueueSync({ kind: "pushDocument", doc, profileId: pid, userId });
    for (const kit of kits) enqueueSync({ kind: "pushKit", kit, profileId: pid, userId });
  }
}
