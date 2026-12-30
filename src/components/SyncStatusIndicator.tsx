import { useEffect, useState } from "react";
import { CloudOff, UploadCloud } from "lucide-react";
import { subscribeSync, SyncQueueState } from "../lib/syncQueue";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Cloud-push status — visible whenever changes are in flight or waiting to
 * retry. Focusable so keyboard users can reach the explanation too.
 */
export default function SyncStatusIndicator() {
  const [sync, setSync] = useState<SyncQueueState>({ status: "idle", pending: 0 });
  useEffect(() => subscribeSync(setSync), []);
  if (sync.status === "idle") return null;

  const label = sync.status === "syncing"
    ? "Syncing changes…"
    : `${sync.pending} change${sync.pending !== 1 ? "s" : ""} waiting to sync — retrying automatically`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="status"
          aria-label={label}
          className="w-7 h-7 touch:w-[44px] touch:h-[44px] flex items-center justify-center rounded-md outline-none focus-visible:ring-1 focus-visible:ring-primary"
        >
          {sync.status === "syncing"
            ? <UploadCloud size={14} className="text-primary animate-pulse" />
            : <CloudOff size={14} className="text-yellow-800 dark:text-yellow-400" />}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
