import { isTauri } from "./env";
import { triggerBrowserSave } from "./download";

/**
 * Hands bytes to the user as a file: a save dialog on desktop, a browser
 * download on web. Returns where it went, or null if the user cancelled.
 */
export async function saveFile(
  bytes: Uint8Array,
  fileName: string,
  type: { name: string; extension: string; mime: string },
): Promise<string | null> {
  if (!isTauri) {
    triggerBrowserSave(bytes, fileName, type.mime);
    return "your downloads";
  }
  const { save } = await import("@tauri-apps/plugin-dialog");
  const { writeFile } = await import("@tauri-apps/plugin-fs");
  const dest = await save({ defaultPath: fileName, filters: [{ name: type.name, extensions: [type.extension] }] });
  if (dest) await writeFile(dest, bytes);
  return dest;
}

export const PDF_FILE = { name: "PDF", extension: "pdf", mime: "application/pdf" };
export const BACKUP_FILE = { name: "Tresor Backup", extension: "zip", mime: "application/zip" };
