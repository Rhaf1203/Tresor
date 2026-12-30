import { Document } from "../types";
import { supabase } from "./supabase";
import { decryptBytes } from "./crypto";

export const MIME_MAP: Record<string, string> = {
  pdf:  "application/pdf",
  jpg:  "image/jpeg",
  jpeg: "image/jpeg",
  png:  "image/png",
  doc:  "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls:  "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt:  "text/plain",
};

export function triggerBrowserSave(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** The file exactly as stored in the cloud — still encrypted if it was uploaded that way. */
export async function fetchStoredFile(doc: Document): Promise<Uint8Array> {
  if (!doc.storagePath) throw new Error("no-storage-path");
  const { data: blob, error } = await supabase.storage
    .from("tresor-files").download(doc.storagePath);
  if (error || !blob) throw new Error("fetch-failed");
  return new Uint8Array(await blob.arrayBuffer());
}

/** The readable contents of a cloud document. */
export async function fetchDocumentWeb(doc: Document, encKey: string | null): Promise<Uint8Array> {
  if (!doc.storagePath) throw new Error("no-storage-path");
  if (doc.encrypted && !encKey) throw new Error("needs-password");
  const bytes = await fetchStoredFile(doc);
  return doc.encrypted && encKey ? decryptBytes(bytes, encKey) : bytes;
}

/**
 * Downloads a document on web/PWA platforms.
 * triggerSave is injectable so tests can verify calls without touching the DOM.
 */
export async function downloadFileWeb(
  doc: Document,
  encKey: string | null,
  triggerSave: (bytes: Uint8Array, name: string, mimeType: string) => void = triggerBrowserSave,
): Promise<void> {
  const bytes = await fetchDocumentWeb(doc, encKey);
  triggerSave(bytes, doc.originalName, MIME_MAP[doc.fileType.toLowerCase()] ?? "application/octet-stream");
}
