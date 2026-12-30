import { PDFDocument } from "pdf-lib";
import { Document } from "../types";
import { fetchDocumentWeb } from "./download";
import { isTauri } from "./env";

const MERGEABLE = new Set(["pdf", "jpg", "jpeg", "png"]);

export function canMerge(doc: Document): boolean {
  return MERGEABLE.has(doc.fileType.toLowerCase());
}

async function documentBytes(doc: Document, encKey: string | null): Promise<Uint8Array> {
  if (!isTauri) return fetchDocumentWeb(doc, encKey);
  if (doc.encrypted && encKey) {
    const { invoke } = await import("@tauri-apps/api/core");
    const b64 = await invoke<string>("decrypt_to_base64", { srcPath: doc.filePath, keyHex: encKey });
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  }
  const { readFile } = await import("@tauri-apps/plugin-fs");
  return readFile(doc.filePath);
}

export async function mergeDocumentsToPdf(
  docs: Document[],
  encKey: string | null
): Promise<Uint8Array> {
  const merged = await PDFDocument.create();

  for (const doc of docs) {
    const ext = doc.fileType.toLowerCase();
    if (!MERGEABLE.has(ext)) continue;

    const bytes = await documentBytes(doc, encKey);

    if (ext === "pdf") {
      const src = await PDFDocument.load(bytes);
      const pages = await merged.copyPages(src, src.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    } else if (["jpg", "jpeg"].includes(ext)) {
      const img = await merged.embedJpg(bytes);
      const page = merged.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    } else if (ext === "png") {
      const img = await merged.embedPng(bytes);
      const page = merged.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
  }

  return merged.save();
}
