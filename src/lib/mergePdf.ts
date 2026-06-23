import { PDFDocument } from "pdf-lib";
import { readFile } from "@tauri-apps/plugin-fs";
import { invoke } from "@tauri-apps/api/core";
import { Document } from "../types";

const MERGEABLE = new Set(["pdf", "jpg", "jpeg", "png"]);

export function canMerge(doc: Document): boolean {
  return MERGEABLE.has(doc.fileType.toLowerCase());
}

export async function mergeDocumentsToPdf(
  docs: Document[],
  encKey: string | null
): Promise<Uint8Array> {
  const merged = await PDFDocument.create();

  for (const doc of docs) {
    const ext = doc.fileType.toLowerCase();
    if (!MERGEABLE.has(ext)) continue;

    let bytes: Uint8Array;
    if (doc.encrypted && encKey) {
      const b64 = await invoke<string>("decrypt_to_base64", {
        srcPath: doc.filePath,
        keyHex: encKey,
      });
      bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    } else {
      bytes = await readFile(doc.filePath);
    }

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
