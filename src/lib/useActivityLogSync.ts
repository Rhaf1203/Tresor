import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { LogEntry } from "../types";
import { supabase } from "./supabase";
import { pullLog } from "./sync";
import { pendingLogIds } from "./syncQueue";
import { loadLog, saveLog, mergeLog } from "./log";

/**
 * Keeps the activity log in sync across devices. The cloud is the source of
 * truth, merged with any local entries not yet pushed, so a "Clear log" on one
 * device propagates while unsynced local actions are preserved. Falls back to
 * the local log when offline.
 */
export function useActivityLogSync(
  userId: string,
  pid: string,
  setLogEntries: Dispatch<SetStateAction<LogEntry[]>>,
): void {
  useEffect(() => {
    let cancelled = false;
    const syncLog = () =>
      pullLog(userId, pid)
        .then(remote => {
          if (cancelled) return;
          const pending = pendingLogIds();
          const unsynced = loadLog(pid).filter(e => pending.has(e.id));
          const merged = mergeLog(remote, unsynced);
          saveLog(pid, merged);
          setLogEntries(merged);
        })
        .catch(() => { /* offline — keep the local log */ });

    syncLog();
    const ch = supabase
      .channel(`tresor-activity-${pid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "activity_log", filter: `profile_id=eq.${pid}` }, syncLog)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [pid, userId]);
}
