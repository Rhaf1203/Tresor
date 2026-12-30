import { supabase } from "./supabase";
import { isTauri } from "./env";
import type { Profile, Document, Folder, Kit, LogEntry } from "../types";

const BUCKET = "tresor-files";

function storagePath(userId: string, profileId: string, docId: string, ext: string): string {
  return `${userId}/${profileId}/${docId}${ext ? "." + ext : ""}`;
}

/** Supabase reports failures via `{ error }` instead of rejecting — surface them. */
function assertOk(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`${action} failed: ${error.message}`);
}

export async function ensureFilesDir(): Promise<string> {
  const { appDataDir, join } = await import("@tauri-apps/api/path");
  const { mkdir, exists } = await import("@tauri-apps/plugin-fs");
  const dataDir = await appDataDir();
  const filesDir = await join(dataDir, "files");
  if (!(await exists(filesDir))) await mkdir(filesDir, { recursive: true });
  return filesDir;
}

// ── Push ────────────────────────────────────────────────────

export async function pushProfile(profile: Profile, userId: string): Promise<void> {
  const { error } = await supabase.from("profiles").upsert({
    id: profile.id,
    user_id: userId,
    name: profile.name,
    avatar: profile.avatar ?? "",
    color: profile.color,
    password_hash: profile.password ?? null,
    auto_lock_minutes: profile.autoLockMinutes ?? 5,
    updated_at: new Date().toISOString(),
  });
  assertOk(error, "Profile sync");
}

export async function pushDocument(doc: Document, profileId: string, userId: string): Promise<void> {
  // Use storagePath already set (e.g. from web upload), or generate and upload on Tauri
  let sp: string | null = doc.storagePath ?? null;

  // Unencrypted files (profiles with no password) never leave the device —
  // there's no secret to protect them with once they're in cloud storage.
  if (isTauri && doc.encrypted) {
    const { readFile, exists } = await import("@tauri-apps/plugin-fs");
    // A missing local file is not an error (metadata-only doc); a failed upload is.
    if (await exists(doc.filePath)) {
      const bytes = await readFile(doc.filePath);
      sp = storagePath(userId, profileId, doc.id, doc.fileType);
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(sp, bytes, { upsert: true });
      assertOk(uploadError, "File upload");
    }
  }

  const { error } = await supabase.from("documents").upsert({
    id: doc.id,
    profile_id: profileId,
    user_id: userId,
    name: doc.name,
    folder_id: doc.folderId,
    tags: doc.tags,
    notes: doc.notes,
    original_name: doc.originalName,
    date_added: doc.dateAdded,
    file_type: doc.fileType,
    file_size: doc.fileSize,
    expiration_date: doc.expirationDate ?? null,
    encrypted: doc.encrypted ?? false,
    doc_number: doc.docNumber ?? null,
    storage_path: sp,
    updated_at: new Date().toISOString(),
  });
  assertOk(error, "Document sync");
}

export async function pushDocumentMeta(doc: Document, profileId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("documents").upsert({
    id: doc.id,
    profile_id: profileId,
    user_id: userId,
    name: doc.name,
    folder_id: doc.folderId,
    tags: doc.tags,
    notes: doc.notes,
    original_name: doc.originalName,
    date_added: doc.dateAdded,
    file_type: doc.fileType,
    file_size: doc.fileSize,
    expiration_date: doc.expirationDate ?? null,
    encrypted: doc.encrypted ?? false,
    doc_number: doc.docNumber ?? null,
    updated_at: new Date().toISOString(),
  });
  assertOk(error, "Document sync");
}

export async function removeDocument(docId: string, profileId: string, userId: string, fileType: string): Promise<void> {
  const sp = storagePath(userId, profileId, docId, fileType);
  const { error: storageError } = await supabase.storage.from(BUCKET).remove([sp]);
  assertOk(storageError, "Cloud file removal");
  const { error } = await supabase.from("documents").delete().eq("id", docId);
  assertOk(error, "Document removal");
}

export async function pushFolder(folder: Folder, profileId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("folders").upsert({
    id: folder.id,
    profile_id: profileId,
    user_id: userId,
    name: folder.name,
    updated_at: new Date().toISOString(),
  });
  assertOk(error, "Folder sync");
}

export async function removeFolder(folderId: string, profileId: string, userId: string): Promise<void> {
  const { data: docs, error: selectError } = await supabase.from("documents").select("id, file_type").eq("folder_id", folderId).eq("profile_id", profileId);
  assertOk(selectError, "Folder lookup");
  if (docs && docs.length > 0) {
    const paths = docs.map(d => storagePath(userId, profileId, d.id, d.file_type));
    const { error: storageError } = await supabase.storage.from(BUCKET).remove(paths);
    assertOk(storageError, "Cloud file removal");
    const { error: docsError } = await supabase.from("documents").delete().eq("folder_id", folderId).eq("profile_id", profileId);
    assertOk(docsError, "Document removal");
  }
  const { error } = await supabase.from("folders").delete().eq("id", folderId);
  assertOk(error, "Folder removal");
}

export async function pushKit(kit: Kit, profileId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("kits").upsert({
    id: kit.id,
    profile_id: profileId,
    user_id: userId,
    name: kit.name,
    doc_ids: kit.docIds,
    updated_at: new Date().toISOString(),
  });
  assertOk(error, "Kit sync");
}

export async function removeKit(kitId: string): Promise<void> {
  const { error } = await supabase.from("kits").delete().eq("id", kitId);
  assertOk(error, "Kit removal");
}

export async function pushLogEntry(entry: LogEntry, profileId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("activity_log").upsert({
    id: entry.id,
    profile_id: profileId,
    user_id: userId,
    action: entry.action,
    doc_name: entry.docName,
    device: entry.device ?? "",
    timestamp: entry.timestamp,
  });
  assertOk(error, "Activity sync");
}

export async function clearLogCloud(profileId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("activity_log").delete().eq("profile_id", profileId).eq("user_id", userId);
  assertOk(error, "Activity clear");
}

export async function pullLog(userId: string, profileId: string): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from("activity_log")
    .select("*")
    .eq("profile_id", profileId)
    .eq("user_id", userId)
    .order("timestamp", { ascending: false })
    .limit(200);
  assertOk(error, "Activity fetch");
  return (data ?? []).map(row => ({
    id: row.id,
    action: row.action,
    docName: row.doc_name,
    timestamp: row.timestamp,
    device: row.device ?? "",
  }));
}

/** Deletes every file under a storage prefix. Listing is paged, so repeat until empty. */
async function emptyStorageFolder(prefix: string): Promise<void> {
  const bucket = supabase.storage.from(BUCKET);
  for (;;) {
    const { data: files, error: listError } = await bucket.list(prefix, { limit: 100 });
    assertOk(listError, "Cloud file lookup");
    if (!files?.length) return;
    const { data: removed, error } = await bucket.remove(files.map(f => `${prefix}/${f.name}`));
    assertOk(error, "Cloud file removal");
    // A blocked delete reports success with nothing removed — don't loop on it
    if (!removed?.length) throw new Error("Cloud file removal failed: no files were removed");
  }
}

export async function removeProfile(profileId: string, userId: string): Promise<void> {
  await emptyStorageFolder(`${userId}/${profileId}`);
  const { error } = await supabase.from("profiles").delete().eq("id", profileId);
  assertOk(error, "Profile removal");
}

// ── Targeted re-fetch helpers (used by realtime callbacks) ──

export async function pullProfiles(userId: string): Promise<Profile[]> {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", userId);
  assertOk(error, "Profile fetch");
  return (data ?? []).map(row => ({
    id: row.id,
    name: row.name,
    avatar: row.avatar ?? "",
    color: row.color,
    password: row.password_hash ?? undefined,
    autoLockMinutes: row.auto_lock_minutes ?? 5,
  }));
}

export async function pullProfileData(
  userId: string,
  profileId: string,
): Promise<{ documents: Document[]; folders: Folder[]; kits: Kit[] }> {
  const [docsRes, foldersRes, kitsRes] = await Promise.all([
    supabase.from("documents").select("*").eq("profile_id", profileId).eq("user_id", userId),
    supabase.from("folders").select("*").eq("profile_id", profileId).eq("user_id", userId),
    supabase.from("kits").select("*").eq("profile_id", profileId).eq("user_id", userId),
  ]);
  assertOk(docsRes.error, "Document fetch");
  assertOk(foldersRes.error, "Folder fetch");
  assertOk(kitsRes.error, "Kit fetch");

  const folders: Folder[] = (foldersRes.data ?? []).map(row => ({ id: row.id, name: row.name }));
  const kits: Kit[]   = (kitsRes.data ?? []).map(row => ({ id: row.id, name: row.name, docIds: row.doc_ids ?? [] }));

  let filesDir = "";
  if (isTauri) filesDir = await ensureFilesDir();

  const documents: Document[] = [];
  for (const row of docsRes.data ?? []) {
    let localPath = "";
    if (isTauri && filesDir) {
      const { join } = await import("@tauri-apps/api/path");
      localPath = await join(filesDir, `${row.id}${row.file_type ? "." + row.file_type : ""}`);
    }
    documents.push({
      id: row.id, name: row.name, folderId: row.folder_id,
      tags: row.tags ?? [], notes: row.notes ?? "",
      filePath: localPath,
      storagePath: (row.storage_path as string | null) ?? undefined,
      originalName: row.original_name, dateAdded: row.date_added,
      fileType: row.file_type, fileSize: row.file_size ?? 0,
      expirationDate: (row.expiration_date as string | null) ?? undefined,
      encrypted: row.encrypted ?? false,
      docNumber: (row.doc_number as string | null) ?? undefined,
    });
  }

  return { documents, folders, kits };
}

// ── Pull ────────────────────────────────────────────────────

export interface CloudData {
  profiles: Profile[];
  documents: Record<string, Document[]>;
  folders: Record<string, Folder[]>;
  kits: Record<string, Kit[]>;
}

export async function pullAllData(
  userId: string,
  onProgress?: (current: number, total: number) => void,
): Promise<CloudData> {
  const result: CloudData = { profiles: [], documents: {}, folders: {}, kits: {} };

  const [profilesRes, docsRes, foldersRes, kitsRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", userId),
    supabase.from("documents").select("*").eq("user_id", userId),
    supabase.from("folders").select("*").eq("user_id", userId),
    supabase.from("kits").select("*").eq("user_id", userId),
  ]);
  // Throwing here matters: callers fall back to local data. Returning an empty
  // result on a failed fetch would overwrite the local cache with nothing.
  assertOk(profilesRes.error, "Profile fetch");
  assertOk(docsRes.error, "Document fetch");
  assertOk(foldersRes.error, "Folder fetch");
  assertOk(kitsRes.error, "Kit fetch");

  if (!profilesRes.data) return result;

  result.profiles = profilesRes.data.map(row => ({
    id: row.id,
    name: row.name,
    avatar: row.avatar ?? "",
    color: row.color,
    password: row.password_hash ?? undefined,
    autoLockMinutes: row.auto_lock_minutes ?? 5,
  }));

  for (const row of foldersRes.data ?? []) {
    if (!result.folders[row.profile_id]) result.folders[row.profile_id] = [];
    result.folders[row.profile_id].push({ id: row.id, name: row.name });
  }

  for (const row of kitsRes.data ?? []) {
    if (!result.kits[row.profile_id]) result.kits[row.profile_id] = [];
    result.kits[row.profile_id].push({ id: row.id, name: row.name, docIds: row.doc_ids ?? [] });
  }

  const docRows = docsRes.data ?? [];
  const total = docRows.length;
  let current = 0;

  // On Tauri: download files to local FS. On web: store storage path for on-demand fetch.
  let filesDir = "";
  if (isTauri) {
    filesDir = await ensureFilesDir();
  }

  for (const row of docRows) {
    let localPath = "";
    const sp = row.storage_path as string | null;

    if (isTauri && filesDir) {
      const { join } = await import("@tauri-apps/api/path");
      const { exists, writeFile } = await import("@tauri-apps/plugin-fs");
      localPath = await join(filesDir, `${row.id}${row.file_type ? "." + row.file_type : ""}`);

      if (sp && !(await exists(localPath))) {
        try {
          const { data: fileData } = await supabase.storage.from(BUCKET).download(sp);
          if (fileData) {
            const bytes = new Uint8Array(await fileData.arrayBuffer());
            await writeFile(localPath, bytes);
          }
        } catch { /* non-fatal */ }
      }
    }

    current++;
    onProgress?.(current, total);

    const doc: Document = {
      id: row.id,
      name: row.name,
      folderId: row.folder_id,
      tags: row.tags ?? [],
      notes: row.notes ?? "",
      filePath: localPath,
      storagePath: sp ?? undefined,
      originalName: row.original_name,
      dateAdded: row.date_added,
      fileType: row.file_type,
      fileSize: row.file_size ?? 0,
      expirationDate: row.expiration_date ?? undefined,
      encrypted: row.encrypted ?? false,
      docNumber: row.doc_number ?? undefined,
    };

    if (!result.documents[row.profile_id]) result.documents[row.profile_id] = [];
    result.documents[row.profile_id].push(doc);
  }

  return result;
}

// ── Account deletion ─────────────────────────────────────────

export async function deleteAllUserData(userId: string): Promise<void> {
  // Walk the storage folders rather than the documents table, so files whose
  // row is already gone are deleted too.
  const { data: profileDirs, error: listError } = await supabase.storage.from(BUCKET).list(userId, { limit: 1000 });
  assertOk(listError, "Cloud file lookup");
  for (const dir of profileDirs ?? []) await emptyStorageFolder(`${userId}/${dir.name}`);

  const { error } = await supabase.rpc("delete_own_account");
  assertOk(error, "Account deletion");
}
