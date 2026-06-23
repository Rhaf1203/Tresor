import { useState } from "react";
import { Kit, Document } from "../types";
import { addKit, updateKit, deleteKit } from "../lib/kits";
import { enqueueSync } from "../lib/syncQueue";
import { canMerge, mergeDocumentsToPdf } from "../lib/mergePdf";
import { appendLog } from "../lib/log";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Plus, Trash2, FileDown, ChevronDown, Package, X } from "lucide-react";
import ConfirmModal from "./ConfirmModal";

interface Props {
  profileId: string;
  userId: string;
  kits: Kit[];
  documents: Document[];
  encKey: string | null;
  onKitsChange: (kits: Kit[]) => void;
  onClose: () => void;
}

export default function KitsModal({ profileId, userId, kits, documents, encKey, onKitsChange, onClose }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingKitId, setEditingKitId] = useState<string | null>(null);
  const [pickingDocsFor, setPickingDocsFor] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState("");

  function handleCreate() {
    const name = newName.trim();
    if (!name) return;
    const kit: Kit = { id: crypto.randomUUID(), name, docIds: [] };
    onKitsChange(addKit(kit, profileId));
    enqueueSync({ kind: "pushKit", kit, profileId, userId });
    setNewName(""); setCreating(false);
    setExpandedId(kit.id); setPickingDocsFor(kit.id);
  }

  function handleDelete(id: string) {
    setDeleteTargetId(id);
  }

  function confirmDelete() {
    if (!deleteTargetId) return;
    onKitsChange(deleteKit(deleteTargetId, profileId));
    enqueueSync({ kind: "removeKit", kitId: deleteTargetId, userId });
    if (expandedId === deleteTargetId) setExpandedId(null);
    setDeleteTargetId(null);
  }

  function toggleDoc(kit: Kit, docId: string) {
    const docIds = kit.docIds.includes(docId)
      ? kit.docIds.filter((d) => d !== docId)
      : [...kit.docIds, docId];
    const updated = { ...kit, docIds };
    onKitsChange(updateKit(updated, profileId));
    enqueueSync({ kind: "pushKit", kit: updated, profileId, userId });
  }

  async function handleExport(kit: Kit) {
    const docs = kit.docIds
      .map((id) => documents.find((d) => d.id === id))
      .filter((d): d is Document => !!d && canMerge(d));

    if (docs.length === 0) {
      setExportError("No PDF/image documents in this kit to export."); return;
    }

    setExporting(kit.id); setExportError("");
    try {
      const bytes = await mergeDocumentsToPdf(docs, encKey);
      const dest = await save({
        defaultPath: `${kit.name}.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!dest) return;
      await writeFile(dest, bytes);
      appendLog(profileId, "exported", kit.name);
    } catch {
      setExportError("Export failed. Make sure all selected files are still accessible.");
    } finally {
      setExporting(null);
    }
  }

  const allDocs = documents.filter(canMerge);

  return (
  <>
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[400px] max-w-[400px] p-0 gap-0 bg-card border-border flex flex-col max-h-[88vh]">
        <DialogHeader className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Package size={14} className="text-primary shrink-0" />
            <DialogTitle className="text-sm font-medium text-foreground">Document Kits</DialogTitle>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
          {kits.length === 0 && !creating && (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <Package size={28} className="text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground">No kits yet. Create a kit to group documents together.</p>
            </div>
          )}

          {kits.map((kit) => {
            const kitDocs = kit.docIds.map((id) => documents.find((d) => d.id === id)).filter(Boolean) as Document[];
            const isOpen  = expandedId === kit.id;
            const isPicking = pickingDocsFor === kit.id;

            return (
              <div key={kit.id} className="rounded-xl border border-border/50 overflow-hidden">
                <div className="flex items-center gap-2.5 px-3 py-2.5 bg-secondary/30">
                  {editingKitId === kit.id ? (
                    <Input
                      autoFocus
                      defaultValue={kit.name}
                      className="h-7 text-xs bg-background border-border flex-1"
                      onBlur={(e) => {
                        const name = e.target.value.trim();
                        if (name && name !== kit.name) onKitsChange(updateKit({ ...kit, name }, profileId));
                        setEditingKitId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") setEditingKitId(null);
                      }}
                    />
                  ) : (
                    <button
                      className="flex-1 text-sm font-medium text-foreground text-left hover:text-primary transition-colors truncate"
                      onClick={() => setExpandedId(isOpen ? null : kit.id)}
                      onDoubleClick={() => setEditingKitId(kit.id)}
                    >
                      {kit.name}
                    </button>
                  )}

                  <Badge variant="outline" className="text-[10px] border-border/50 text-muted-foreground shrink-0">
                    {kitDocs.length} file{kitDocs.length !== 1 ? "s" : ""}
                  </Badge>

                  <button
                    onClick={() => handleExport(kit)}
                    disabled={!!exporting}
                    title={exporting ? "Exporting…" : "Export to PDF"}
                    aria-label={exporting === kit.id ? "Exporting…" : `Export ${kit.name} to PDF`}
                    className="w-6 h-6 flex items-center justify-center rounded text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer border-none bg-transparent disabled:opacity-40"
                  >
                    {exporting === kit.id ? <span className="text-[9px]">…</span> : <FileDown size={13} />}
                  </button>
                  <button
                    onClick={() => handleDelete(kit.id)}
                    title="Delete kit"
                    aria-label={`Delete kit ${kit.name}`}
                    className="w-6 h-6 flex items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer border-none bg-transparent"
                  >
                    <Trash2 size={12} />
                  </button>
                  <button
                    onClick={() => setExpandedId(isOpen ? null : kit.id)}
                    aria-label={isOpen ? `Collapse ${kit.name}` : `Expand ${kit.name}`}
                    aria-expanded={isOpen}
                    className="w-6 h-6 flex items-center justify-center rounded text-muted-foreground hover:bg-secondary transition-colors cursor-pointer border-none bg-transparent"
                  >
                    <ChevronDown size={13} className={cn("transition-transform", isOpen && "rotate-180")} />
                  </button>
                </div>

                {isOpen && (
                  <div className="border-t border-border/40 p-2.5 flex flex-col gap-1.5">
                    {kitDocs.length === 0 && !isPicking && (
                      <p className="text-[11px] text-muted-foreground px-1">No documents yet.</p>
                    )}

                    {kitDocs.map((doc) => (
                      <div key={doc.id} className="flex items-center gap-2 px-2 py-1 rounded-md bg-secondary/40 text-xs text-foreground">
                        <span className="flex-1 truncate">{doc.name}</span>
                        <button
                          onClick={() => toggleDoc(kit, doc.id)}
                          aria-label={`Remove ${doc.name} from kit`}
                          title="Remove from kit"
                          className="text-muted-foreground hover:text-destructive cursor-pointer border-none bg-transparent p-0"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}

                    {/* Doc picker */}
                    {isPicking && (
                      <div className="mt-1 flex flex-col gap-1">
                        <p className="text-[10px] text-muted-foreground font-medium px-1 pb-0.5">Add documents (PDF/images only):</p>
                        {allDocs.filter((d) => !kit.docIds.includes(d.id)).map((doc) => (
                          <button
                            key={doc.id}
                            onClick={() => toggleDoc(kit, doc.id)}
                            className="flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-foreground hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer border border-border/30 text-left w-full bg-transparent"
                          >
                            <Plus size={10} className="shrink-0 text-muted-foreground" />
                            <span className="truncate">{doc.name}</span>
                          </button>
                        ))}
                        {allDocs.filter((d) => !kit.docIds.includes(d.id)).length === 0 && (
                          <p className="text-[11px] text-muted-foreground px-1">All compatible documents are already in this kit.</p>
                        )}
                      </div>
                    )}

                    <button
                      onClick={() => setPickingDocsFor(isPicking ? null : kit.id)}
                      className="mt-1 flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] text-primary hover:bg-primary/10 transition-colors cursor-pointer border-none bg-transparent w-fit"
                    >
                      <Plus size={11} /> {isPicking ? "Done adding" : "Add documents"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {creating ? (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-primary/40 bg-primary/5">
              <Input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") { setCreating(false); setNewName(""); } }}
                placeholder="Kit name…"
                className="h-7 text-xs bg-background border-border flex-1"
              />
              <Button size="sm" className="h-7 text-xs" onClick={handleCreate}>Create</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs border-border" onClick={() => { setCreating(false); setNewName(""); }}>Cancel</Button>
            </div>
          ) : (
            <button
              onClick={() => setCreating(true)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border/50 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer w-full bg-transparent"
            >
              <Plus size={13} /> New kit…
            </button>
          )}

          {exportError && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
              <span className="flex-1">{exportError}</span>
              <button onClick={() => setExportError("")} aria-label="Dismiss error" className="shrink-0 text-destructive/60 hover:text-destructive bg-transparent border-none cursor-pointer p-0 flex items-center mt-px">
                <X size={11} />
              </button>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3">
          <Button variant="outline" size="sm" className="w-full text-xs border-border" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    {deleteTargetId && (
      <ConfirmModal
        title="Delete Kit"
        body="Delete this kit? This cannot be undone."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    )}
  </>
  );
}
