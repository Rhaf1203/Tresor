import { useState } from "react";
import { BackupError, createBackup, restoreBackup } from "../lib/backup";
import { isTauri } from "../lib/env";
import { BACKUP_FILE, saveFile } from "../lib/saveFile";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Archive, Upload, X } from "lucide-react";
import ConfirmModal from "./ConfirmModal";

interface Props {
  userId: string;
  onClose: () => void;
}

export default function BackupModal({ userId, onClose }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy]     = useState(false);
  const [error, setError]   = useState("");
  const [pendingImportPath, setPendingImportPath] = useState<string | null>(null);

  async function handleExport() {
    setBusy(true); setStatus(""); setError("");
    try {
      const { bytes, missing } = await createBackup(setStatus);
      const dateTag = new Date().toISOString().slice(0, 10);
      const savedTo = await saveFile(bytes, `tresor-backup-${dateTag}.zip`, BACKUP_FILE);
      if (!savedTo) { setStatus("Cancelled."); return; }
      setStatus(`Backup saved to ${savedTo}.`);
      if (missing.length > 0) {
        setError(`${missing.length} file${missing.length !== 1 ? "s are" : " is"} not in this backup because ${missing.length !== 1 ? "they" : "it"} couldn't be read: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}. ${isTauri
          ? "Open the file from the vault to fetch it again, then export once more."
          : "Check your connection and try again. Files without a password stay on the computer they were added on — export those from the desktop app."}`);
      }
    } catch {
      setStatus("");
      setError(isTauri
        ? "The backup couldn't be saved. Choose a folder you can write to and try again."
        : "The backup couldn't be created. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setStatus(""); setError("");
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        multiple: false,
        filters: [{ name: BACKUP_FILE.name, extensions: [BACKUP_FILE.extension] }],
      });
      if (typeof selected === "string") setPendingImportPath(selected);
      else setStatus("Cancelled.");
    } catch {
      setError("The file picker didn't open. Try again.");
    }
  }

  async function doImport(path: string) {
    setPendingImportPath(null);
    setBusy(true); setStatus(""); setError("");
    try {
      const { readFile } = await import("@tauri-apps/plugin-fs");
      await restoreBackup(await readFile(path), userId, setStatus);
      setStatus("Restore complete! Reloading app…");
      setTimeout(() => window.location.reload(), 1500);
    } catch (e) {
      setStatus(""); setBusy(false);
      setError(e instanceof BackupError ? e.message : "The restore didn't finish. Check that your disk has free space, then try again.");
    }
  }

  return (
    <>
    {pendingImportPath && (
      <ConfirmModal
        title="Restore from Backup"
        body="Items in the backup will overwrite your current versions on every synced device. Anything that is not in the backup is kept. This cannot be undone."
        confirmLabel="Restore"
        onConfirm={() => doImport(pendingImportPath)}
        onCancel={() => { setPendingImportPath(null); setStatus("Cancelled."); }}
      />
    )}
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="w-[360px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border">
        <DialogHeader className="pl-4 pr-12 py-3 border-b border-border">
          <DialogTitle className="text-sm font-semibold text-foreground">Backup & Restore</DialogTitle>
        </DialogHeader>

        <div className="p-4 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Export saves all profiles, documents, and files into a single ZIP. Restore brings them back, overwriting newer versions of the same items. Names, notes, and document numbers in the ZIP are not encrypted, so keep it somewhere safe.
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
              disabled={busy || !isTauri}
              title={isTauri ? undefined : "Restore works in the desktop app"}
            >
              <Upload size={14} />
              Restore from Backup
            </Button>
            {!isTauri && (
              <p className="text-[11px] text-muted-foreground">To restore, open the desktop app. Restored files then sync here.</p>
            )}
          </div>

          {status && (
            <p className="text-xs text-muted-foreground bg-secondary border border-border px-3 py-2 rounded-md leading-relaxed">
              {status}
            </p>
          )}
          {error && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
              <span className="flex-1 leading-relaxed">{error}</span>
              <button onClick={() => setError("")} aria-label="Dismiss error" className="relative tap shrink-0 text-destructive hover:text-destructive bg-transparent border-none cursor-pointer p-0 flex items-center mt-px">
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
