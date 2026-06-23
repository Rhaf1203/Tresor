import { useState } from "react";
import JSZip from "jszip";
import { readFile, writeFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { appDataDir, join, basename } from "@tauri-apps/api/path";
import { save, open } from "@tauri-apps/plugin-dialog";
import { loadDocuments, loadFolders, loadProfiles } from "../storage";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Archive, Upload, X } from "lucide-react";
import ConfirmModal from "./ConfirmModal";

interface Props {
  onClose: () => void;
}

export default function BackupModal({ onClose }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy]     = useState(false);
  const [error, setError]   = useState("");
  const [pendingImportPath, setPendingImportPath] = useState<string | null>(null);

  async function handleExport() {
    setBusy(true); setStatus(""); setError("");
    try {
      const zip = new JSZip();

      // Collect all metadata
      const allProfiles = loadProfiles();
      const allDocs:    Record<string, ReturnType<typeof loadDocuments>>  = {};
      const allFolders: Record<string, ReturnType<typeof loadFolders>>   = {};
      const hiddenKeys: Record<string, string> = {};

      for (const p of allProfiles) {
        allDocs[p.id]    = loadDocuments(p.id);
        allFolders[p.id] = loadFolders(p.id);
        const hidden = localStorage.getItem(`fv_hidden_${p.id}`);
        if (hidden) hiddenKeys[p.id] = hidden;
      }

      zip.file("metadata.json", JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        profiles: allProfiles,
        documents: allDocs,
        folders: allFolders,
        hidden: hiddenKeys,
      }, null, 2));

      // Collect all unique file paths
      const allDocList = Object.values(allDocs).flat();
      const filesFolder = zip.folder("files")!;

      setStatus(`Packing ${allDocList.length} files…`);
      for (const doc of allDocList) {
        try {
          if (!(await exists(doc.filePath))) continue;
          const bytes = await readFile(doc.filePath);
          const name  = await basename(doc.filePath);
          filesFolder.file(name, bytes);
        } catch {
          // skip missing files
        }
      }

      setStatus("Generating ZIP…");
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const arrayBuffer = await blob.arrayBuffer();
      const outBytes = new Uint8Array(arrayBuffer);

      const dateTag = new Date().toISOString().slice(0, 10);
      const outPath = await save({
        defaultPath: `tresor-backup-${dateTag}.zip`,
        filters: [{ name: "Tresor Backup", extensions: ["zip"] }],
      });

      if (!outPath) { setStatus("Cancelled."); return; }
      await writeFile(outPath, outBytes);
      setStatus(`Backup saved to ${outPath}`);
    } catch {
      setError("Export failed. Make sure you have permission to write to the selected location.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true); setStatus(""); setError("");
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Tresor Backup", extensions: ["zip"] }],
      });
      if (!selected || typeof selected !== "string") { setStatus("Cancelled."); setBusy(false); return; }
      setPendingImportPath(selected);
      setBusy(false);
    } catch {
      setError("Could not open file picker.");
      setBusy(false);
    }
  }

  async function doImport(path: string) {
    setPendingImportPath(null);
    setBusy(true); setStatus(""); setError("");
    try {
      setStatus("Reading backup…");
      const bytes = await readFile(path);
      const zip   = await JSZip.loadAsync(bytes);

      const metaFile = zip.file("metadata.json");
      if (!metaFile) throw new Error("Invalid backup: missing metadata.json");
      const meta = JSON.parse(await metaFile.async("string"));

      if (!meta.version || !meta.profiles || !meta.documents || !meta.folders) {
        throw new Error("Invalid backup format.");
      }

      // Prepare the files directory on this machine
      const dataDir  = await appDataDir();
      const filesDir = await join(dataDir, "files");
      if (!(await exists(filesDir))) await mkdir(filesDir, { recursive: true });

      // Extract all files
      const fileEntries = zip.folder("files");
      if (fileEntries) {
        const names: string[] = [];
        fileEntries.forEach((relativePath) => { names.push(relativePath); });
        setStatus(`Restoring ${names.length} files…`);
        for (const name of names) {
          const entry = fileEntries.file(name);
          if (!entry) continue;
          const data = await entry.async("uint8array");
          const dest = await join(filesDir, name);
          await writeFile(dest, data);
        }
      }

      // Update file paths in documents to match this machine's appDataDir
      for (const pid of Object.keys(meta.documents)) {
        for (const doc of meta.documents[pid]) {
          const name = await basename(doc.filePath);
          doc.filePath = await join(filesDir, name);
        }
      }

      // Write profiles to localStorage
      localStorage.setItem("fv_profiles", JSON.stringify(meta.profiles));

      // Write documents and folders
      for (const pid of Object.keys(meta.documents)) {
        localStorage.setItem(`fv_docs_${pid}`, JSON.stringify(meta.documents[pid]));
      }
      for (const pid of Object.keys(meta.folders)) {
        localStorage.setItem(`fv_folders_${pid}`, JSON.stringify(meta.folders[pid]));
      }
      // Restore hidden predefined keys
      if (meta.hidden) {
        for (const pid of Object.keys(meta.hidden)) {
          localStorage.setItem(`fv_hidden_${pid}`, meta.hidden[pid]);
        }
      }

      setStatus("Restore complete! Reloading app…");
      setTimeout(() => window.location.reload(), 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Restore failed. The file may be corrupted or incompatible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    {pendingImportPath && (
      <ConfirmModal
        title="Restore from Backup"
        body="This will replace all current profiles, documents, and files with the backup. This cannot be undone."
        confirmLabel="Restore"
        onConfirm={() => doImport(pendingImportPath)}
        onCancel={() => { setPendingImportPath(null); setStatus("Cancelled."); }}
      />
    )}
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[360px] max-w-[360px] p-0 gap-0 bg-card border-border">
        <DialogHeader className="px-4 py-3 border-b border-border">
          <DialogTitle className="text-sm font-semibold text-foreground">Backup & Restore</DialogTitle>
        </DialogHeader>

        <div className="p-4 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Export saves all profiles, documents, and files into a single ZIP. Import replaces the current vault — existing data will be overwritten.
          </p>

          <div className="flex flex-col gap-2">
            <Button
              className="w-full gap-2"
              onClick={handleExport}
              disabled={busy}
            >
              <Archive size={14} />
              Export Backup
            </Button>
            <Button
              variant="outline"
              className="w-full gap-2 border-border"
              onClick={handleImport}
              disabled={busy}
            >
              <Upload size={14} />
              Restore from Backup
            </Button>
          </div>

          {status && (
            <p className="text-xs text-muted-foreground bg-secondary border border-border px-3 py-2 rounded-md leading-relaxed">
              {status}
            </p>
          )}
          {error && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
              <span className="flex-1 leading-relaxed">{error}</span>
              <button onClick={() => setError("")} aria-label="Dismiss error" className="shrink-0 text-destructive/60 hover:text-destructive bg-transparent border-none cursor-pointer p-0 flex items-center mt-px">
                <X size={11} />
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
