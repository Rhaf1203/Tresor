import { useState } from "react";
import { Document, Folder } from "../types";
import { isTauri } from "../lib/env";
import { supabase } from "../lib/supabase";
import { downloadFileWeb } from "../lib/download";
import { discardPreview, freeDownloadPath } from "../lib/desktopFiles";
import { updateDocument } from "../storage";
import { appendLog } from "../lib/log";
import { daysUntil, formatMediumDate, formatLongDate, formatDateTime } from "../lib/dates";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import PreviewModal from "./PreviewModal";
import ConfirmModal from "./ConfirmModal";
import { Eye, Copy, Check, X, Download } from "lucide-react";

interface Props {
  doc: Document;
  folders: Folder[];
  profileId: string;
  encKey: string | null;
  /** Open straight into the edit form. */
  startEditing?: boolean;
  onClose: () => void;
  onUpdate: (doc: Document) => void;
  onDelete: (id: string) => void;
}

const TYPE_LABELS: Record<string, string> = {
  pdf: "PDF", jpg: "IMG", jpeg: "IMG", png: "IMG",
  docx: "DOC", doc: "DOC", xlsx: "XLS", xls: "XLS", txt: "TXT",
};

function expiryInfo(dateStr?: string): { label: string; cls: string } | null {
  if (!dateStr) return null;
  const days = daysUntil(dateStr);
  if (days < 0) return { label: `Expired ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""} ago`, cls: "text-red-800 dark:text-red-400 bg-red-500/10 border-red-500/30" };
  if (days === 0) return { label: "Expires today!", cls: "text-red-800 dark:text-red-400 bg-red-500/10 border-red-500/30" };
  if (days <= 30) return { label: `Expires in ${days} day${days !== 1 ? "s" : ""}`, cls: "text-yellow-800 dark:text-yellow-400 bg-yellow-500/10 border-yellow-500/30" };
  return { label: `Expires ${formatMediumDate(dateStr)}`, cls: "text-muted-foreground bg-secondary border-border" };
}

function InfoRow({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="bg-secondary border border-border px-3 py-2 rounded-md">
      <p className="text-[11px] font-medium text-muted-foreground mb-1">{label}</p>
      <p className={`text-xs [overflow-wrap:anywhere] ${valueClass ?? "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default function DocumentDetailModal({ doc, folders, profileId, encKey, startEditing = false, onClose, onUpdate, onDelete }: Props) {
  const [editing, setEditing]   = useState(startEditing);
  const [name, setName]         = useState(doc.name);
  const [folderId, setFolderId] = useState(doc.folderId);
  const [tags, setTags]         = useState(doc.tags.join(", "));
  const [notes, setNotes]       = useState(doc.notes);
  const [docNumber, setDocNumber] = useState(doc.docNumber ?? "");
  const [expirationDate, setExpirationDate] = useState(doc.expirationDate ?? "");
  const [showPreview, setShowPreview] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [opening, setOpening]       = useState(false);
  const [openError, setOpenError]   = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded]   = useState(false);
  const [copied, setCopied]         = useState(false);

  const folder    = folders.find((f) => f.id === doc.folderId);
  const typeLabel = TYPE_LABELS[doc.fileType.toLowerCase()] ?? doc.fileType.toUpperCase();
  const isImage    = ["jpg", "jpeg", "png"].includes(doc.fileType.toLowerCase());
  const expiry    = expiryInfo(doc.expirationDate);

  /** Encrypted bytes are useless elsewhere — never hand them to another app. */
  function blockedByPassword(): boolean {
    if (!doc.encrypted || encKey) return false;
    setOpenError("This file is encrypted with a password this profile no longer has. Set that same password again to open it.");
    return true;
  }

  async function handleOpen() {
    setOpenError("");
    if (blockedByPassword()) return;
    setOpening(true);
    try {
      if (isTauri) {
        const { exists, writeFile } = await import("@tauri-apps/plugin-fs");
        const { openPath } = await import("@tauri-apps/plugin-opener");
        const { invoke } = await import("@tauri-apps/api/core");

        // If file is missing locally, try to download from cloud first
        if (!(await exists(doc.filePath))) {
          if (doc.storagePath) {
            const { data: blob } = await supabase.storage.from("tresor-files").download(doc.storagePath);
            if (!blob) { setOpenError("File not found in cloud storage."); return; }
            await writeFile(doc.filePath, new Uint8Array(await blob.arrayBuffer()));
          } else {
            setOpenError("File not found — it may have been moved or deleted outside the app.");
            return;
          }
        }

        if (doc.encrypted && encKey) {
          const tmpPath = await invoke<string>("decrypt_to_temp", {
            srcPath: doc.filePath, keyHex: encKey, fileName: doc.originalName,
          });
          await openPath(tmpPath);
          setTimeout(() => { void discardPreview(tmpPath); }, 60_000);
        } else {
          await openPath(doc.filePath);
        }
      } else {
        // Web/PWA: previewable types open in the in-app viewer. Installed PWAs
        // run in standalone mode where window.open() of a blob URL is blocked,
        // so the old "open in new tab" path silently failed there.
        if (!doc.storagePath) {
          setOpenError("This file hasn't synced to cloud yet. Open it from the desktop app.");
          return;
        }
        if (["pdf", "jpg", "jpeg", "png"].includes(doc.fileType.toLowerCase())) {
          setShowPreview(true);
        } else {
          // Non-previewable types (docx, xlsx, txt) have no in-app viewer —
          // hand them to the device as a download instead.
          await downloadFileWeb(doc, encKey);
        }
      }
      appendLog(profileId, "opened", doc.name);
    } catch {
      setOpenError("Could not open the file. It may be in use by another application.");
    } finally {
      setOpening(false);
    }
  }

  function handleCopyDocNumber() {
    if (!doc.docNumber) return;
    navigator.clipboard.writeText(doc.docNumber).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  async function handleDownload() {
    setOpenError("");
    if (blockedByPassword()) return;
    setDownloading(true);
    try {
      if (isTauri) {
        const { copyFile, writeFile, exists } = await import("@tauri-apps/plugin-fs");
        const { invoke } = await import("@tauri-apps/api/core");

        // Restore local file from cloud if it's missing
        if (!(await exists(doc.filePath))) {
          if (doc.storagePath) {
            const { data: blob } = await supabase.storage.from("tresor-files").download(doc.storagePath);
            if (!blob) { setOpenError("File not found in cloud storage."); return; }
            await writeFile(doc.filePath, new Uint8Array(await blob.arrayBuffer()));
          } else {
            setOpenError("File not found — it may have been moved or deleted outside the app.");
            return;
          }
        }

        const dest = await freeDownloadPath(doc.originalName);

        if (doc.encrypted && encKey) {
          const tmpPath = await invoke<string>("decrypt_to_temp", {
            srcPath: doc.filePath, keyHex: encKey, fileName: doc.originalName,
          });
          try { await copyFile(tmpPath, dest); } finally { void discardPreview(tmpPath); }
        } else {
          await copyFile(doc.filePath, dest);
        }
      } else {
        try {
          await downloadFileWeb(doc, encKey);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (msg === "no-storage-path") setOpenError("This file hasn't synced to cloud yet. Download it from the desktop app.");
          else setOpenError("Could not download the file. Check your connection and try again.");
          return;
        }
      }

      appendLog(profileId, "downloaded", doc.name);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2_000);
    } catch {
      setOpenError("Could not download the file. It may be missing or corrupted.");
    } finally {
      setDownloading(false);
    }
  }

  function handleSave() {
    const updated: Document = {
      ...doc,
      name: name.trim() || doc.name,
      folderId,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      notes: notes.trim(),
      expirationDate: expirationDate || undefined,
      docNumber: docNumber.trim() || undefined,
    };
    updateDocument(updated, profileId);
    appendLog(profileId, "edited", updated.name);
    onUpdate(updated);
    setEditing(false);
  }

  function handleDelete() {
    setShowDeleteConfirm(true);
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="w-[380px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border flex flex-col max-h-[88dvh]">
          <DialogHeader className="pl-4 pr-12 py-3 border-b border-border shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant="outline" className="text-[10px] text-primary border-primary/30 bg-primary/10 shrink-0 px-1.5 py-0.5 rounded-md">
                {typeLabel}
              </Badge>
              {doc.encrypted && (
                <Badge variant="outline" className="text-[9px] text-primary border-primary/20 bg-primary/5 shrink-0 px-1.5 py-0.5 rounded-md">
                  🔒
                </Badge>
              )}
              <DialogTitle className="min-w-0 text-left text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere]">
                {doc.name}
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4">
            {editing ? (
              <div className="flex flex-col gap-3">
                {[
                  {
                    label: "Name",
                    node: <Input value={name} onChange={(e) => setName(e.target.value)}
                      className="h-8 text-xs bg-secondary border-border" />,
                  },
                  {
                    label: "Folder",
                    node: (
                      <Select value={folderId} onValueChange={setFolderId}>
                        <SelectTrigger aria-label="Folder" className="h-8 text-xs bg-secondary border-border">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border">
                          {folders.map((f) => (
                            <SelectItem key={f.id} value={f.id} className="text-xs">{f.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ),
                  },
                  {
                    label: "Expiration Date",
                    node: <Input type="date" value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)}
                      className="h-8 text-xs bg-secondary border-border" />,
                  },
                  {
                    label: "Document Number",
                    node: <Input value={docNumber} onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="TIN / PhilHealth / Passport No."
                      className="h-8 text-xs bg-secondary border-border font-mono" />,
                  },
                  {
                    label: "Tags",
                    node: <Input value={tags} onChange={(e) => setTags(e.target.value)}
                      className="h-8 text-xs bg-secondary border-border" />,
                  },
                  {
                    label: "Notes",
                    node: <Textarea value={notes} onChange={(e) => setNotes(e.target.value)}
                      rows={4} className="text-xs bg-secondary border-border resize-none" />,
                  },
                ].map(({ label, node }) => (
                  <label key={label} className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
                    {node}
                  </label>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {expiry && (
                  <div className={`text-xs font-medium px-3 py-2 rounded-md border ${expiry.cls}`}>
                    {expiry.label}
                  </div>
                )}
                <InfoRow label="Folder" value={folder?.name ?? "—"} />
                <InfoRow label="Type" value={`.${doc.fileType}`} />
                <InfoRow label="Added" value={formatDateTime(doc.dateAdded)} />
                <InfoRow label="Original Name" value={doc.originalName} />
                {doc.docNumber && (
                  <div className="bg-secondary border border-border px-3 py-2 rounded-md">
                    <p className="text-[11px] font-medium text-muted-foreground mb-1">Document Number</p>
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-xs text-foreground font-mono tracking-wider [overflow-wrap:anywhere]">{doc.docNumber}</span>
                      <button
                        onClick={handleCopyDocNumber}
                        title="Copy to clipboard"
                        aria-label="Copy document number to clipboard"
                        className="relative tap shrink-0 w-[26px] h-[26px] flex items-center justify-center rounded border border-border/60 text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors bg-transparent cursor-pointer"
                      >
                        {copied ? <Check size={11} className="text-green-800 dark:text-green-400" /> : <Copy size={11} />}
                      </button>
                    </div>
                  </div>
                )}
                {doc.expirationDate && (
                  <InfoRow
                    label="Expires"
                    value={formatLongDate(doc.expirationDate)}
                  />
                )}

                {doc.tags.length > 0 && (
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground mb-2">Tags</p>
                    <div className="flex flex-wrap gap-1.5">
                      {doc.tags.map((tag) => (
                        <Badge key={tag} variant="outline"
                          className="text-[10px] text-primary border-primary/30 bg-primary/10 rounded-md">
                          #{tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {doc.notes && (
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground mb-2">Notes</p>
                    <div className="bg-secondary border border-border px-3 py-2 rounded-md">
                      <p className="text-xs text-foreground leading-relaxed">{doc.notes}</p>
                    </div>
                  </div>
                )}

                {openError && (
                  <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
                    <span className="flex-1">{openError}</span>
                    <button onClick={() => setOpenError("")} aria-label="Dismiss error" className="relative tap shrink-0 text-destructive hover:text-destructive bg-transparent border-none cursor-pointer p-0 flex items-center mt-px">
                      <X size={11} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-3 flex max-sm:flex-wrap gap-2">
            {editing ? (
              <>
                <Button variant="outline" size="sm" className="flex-1 text-xs border-border"
                  onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button size="sm" className="flex-1 text-xs" onClick={handleSave}>
                  Save
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" className="text-xs border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={handleDelete}>
                  Delete
                </Button>
                {isImage && (
                  <Button variant="outline" size="sm" className="text-xs border-border"
                    onClick={() => { setShowPreview(true); appendLog(profileId, "previewed", doc.name); }}>
                    <Eye size={13} className="mr-1" /> Preview
                  </Button>
                )}
                <Button variant="outline" size="sm" className="flex-1 text-xs border-border"
                  onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button
                  variant="outline" size="sm"
                  className="text-xs border-border shrink-0 touch:w-[44px]"
                  onClick={handleDownload}
                  disabled={downloading}
                  title="Download to device"
                  aria-label="Download to device"
                >
                  {downloaded
                    ? <Check size={13} className="text-green-800 dark:text-green-400" />
                    : <Download size={13} className={downloading ? "animate-pulse" : ""} />
                  }
                </Button>
                <Button size="sm" className="flex-1 max-sm:order-first max-sm:basis-full max-sm:h-[48px] max-sm:text-[15px] text-xs" onClick={handleOpen} disabled={opening}>
                  {opening ? "Opening…" : "Open →"}
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {showPreview && (
        <PreviewModal
          doc={doc}
          encKey={encKey}
          onClose={() => setShowPreview(false)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmModal
          title="Delete Document"
          body={`Delete "${doc.name}"? You can undo for a few seconds.`}
          onConfirm={() => { onDelete(doc.id); onClose(); }}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </>
  );
}
