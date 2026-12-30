import { useState } from "react";
import { LogEntry } from "../types";
import { clearLog } from "../lib/log";
import { enqueueSync } from "../lib/syncQueue";
import { formatShortDate } from "../lib/dates";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Activity, FilePlus, Eye, Pencil, Trash2, FileDown, ExternalLink, FolderInput } from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmModal from "./ConfirmModal";

interface Props {
  profileId: string;
  userId: string;
  entries: LogEntry[];
  onEntriesChange: (entries: LogEntry[]) => void;
  onClose: () => void;
}

const ACTION_META: Record<string, { icon: React.ReactNode; label: string; cls: string }> = {
  added:    { icon: <FilePlus size={11} />,    label: "Added",    cls: "text-green-800 dark:text-green-400 bg-green-500/10" },
  opened:   { icon: <ExternalLink size={11} />, label: "Opened",   cls: "text-blue-800 dark:text-blue-400 bg-blue-500/10" },
  previewed:{ icon: <Eye size={11} />,         label: "Previewed",cls: "text-purple-800 dark:text-purple-400 bg-purple-500/10" },
  edited:   { icon: <Pencil size={11} />,      label: "Edited",   cls: "text-yellow-800 dark:text-yellow-400 bg-yellow-500/10" },
  moved:    { icon: <FolderInput size={11} />, label: "Moved",    cls: "text-cyan-500 bg-cyan-500/10" },
  deleted:  { icon: <Trash2 size={11} />,      label: "Deleted",  cls: "text-red-800 dark:text-red-400 bg-red-500/10" },
  exported: { icon: <FileDown size={11} />,    label: "Exported", cls: "text-primary bg-primary/10" },
};

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7)  return `${d}d ago`;
  return formatShortDate(iso);
}

export default function ActivityLogModal({ profileId, userId, entries, onEntriesChange, onClose }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);

  function handleClear() {
    clearLog(profileId);
    onEntriesChange([]);
    // Propagate the clear to the cloud (and so to the user's other devices)
    enqueueSync({ kind: "clearLog", profileId, userId });
    setConfirmClear(false);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[380px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border flex flex-col max-h-[88dvh]">
        <DialogHeader className="pl-4 pr-12 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Activity size={14} className="text-primary shrink-0" />
            <DialogTitle className="text-sm font-medium text-foreground">Activity Log</DialogTitle>
            <span className="ml-auto mr-6 text-[11px] text-muted-foreground shrink-0">{entries.length} entr{entries.length !== 1 ? "ies" : "y"}</span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-0.5">Synced across every device on your account</p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 px-6 text-center">
              <Activity size={28} className="text-muted-foreground" />
              <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
              <p className="text-[11px] text-muted-foreground">Adding, editing, moving, or deleting documents — on any device — will show up here.</p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-border/30">
              {entries.map((entry) => {
                const meta = ACTION_META[entry.action] ?? {
                  icon: <Activity size={11} />, label: entry.action, cls: "text-muted-foreground bg-secondary",
                };
                return (
                  <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-secondary/30 transition-colors">
                    <span className={cn("w-[26px] h-[26px] rounded-md flex items-center justify-center shrink-0", meta.cls)}>
                      {meta.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-foreground truncate">{entry.docName}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {meta.label}{entry.device ? ` · ${entry.device}` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">{formatRelative(entry.timestamp)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3 flex gap-2">
          <Button
            variant="outline" size="sm"
            className="text-xs border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive h-7"
            onClick={() => setConfirmClear(true)}
            disabled={entries.length === 0}
            title={entries.length === 0 ? "The log is already empty" : undefined}
          >
            Clear log
          </Button>
          <Button variant="outline" size="sm" className="flex-1 text-xs border-border h-7" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>

      {confirmClear && (
        <ConfirmModal
          title="Clear Activity Log"
          body={`Delete all ${entries.length} log entr${entries.length !== 1 ? "ies" : "y"}? This cannot be undone.`}
          confirmLabel="Clear log"
          onConfirm={handleClear}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </Dialog>
  );
}
