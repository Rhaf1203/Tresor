import type { Document } from "../types";
import { isTauri } from "./env";

// Files the desktop app keeps on disk: the vault itself, and the readable
// temp copies made when an encrypted file is opened in another program.

const PREVIEW_RETRY_MS = 60_000;

/** Deletes the on-disk copies of these documents. No-op on web. */
export async function removeLocalFiles(docs: Document[]): Promise<void> {
  if (!isTauri) return;
  const { remove } = await import("@tauri-apps/plugin-fs");
  await Promise.all(docs.filter(d => d.filePath).map(d =>
    remove(d.filePath).catch(() => { /* already gone */ })));
}

/** Deletes a readable temp copy, retrying while another program holds it open. */
export async function discardPreview(path: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  try { await invoke("delete_file", { path }); }
  catch { setTimeout(() => { void discardPreview(path); }, PREVIEW_RETRY_MS); }
}

/** Wipes every readable temp copy that isn't open elsewhere. No-op on web. */
export async function clearPreviews(): Promise<void> {
  if (!isTauri) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("clear_previews").catch(() => { /* retried on quit and next launch */ });
}

/** A path in Downloads that doesn't overwrite an existing file: "a.pdf", "a (1).pdf", … */
export async function freeDownloadPath(fileName: string): Promise<string> {
  const { downloadDir, join } = await import("@tauri-apps/api/path");
  const { exists } = await import("@tauri-apps/plugin-fs");
  const dir = await downloadDir();
  const [, stem, ext] = /^(.*?)(\.[^.]*)?$/.exec(fileName)!;
  let path = await join(dir, fileName);
  for (let n = 1; await exists(path); n++) path = await join(dir, `${stem} (${n})${ext ?? ""}`);
  return path;
}
