import { LogAction, LogEntry } from "../types";

const MAX_ENTRIES = 200;
const logKey = (pid: string) => `fv_log_${pid}`;

export function loadLog(pid: string): LogEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(logKey(pid)) ?? "[]");
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

export function saveLog(pid: string, entries: LogEntry[]): void {
  localStorage.setItem(logKey(pid), JSON.stringify(entries.slice(0, MAX_ENTRIES)));
}

/**
 * Records an action locally and returns the entry so the caller can sync it
 * to the cloud. `device` is stamped on so a synced log shows where each
 * action happened.
 */
export function appendLog(pid: string, action: LogAction, docName: string, device = ""): LogEntry {
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    action,
    docName,
    timestamp: new Date().toISOString(),
    device,
  };
  saveLog(pid, [entry, ...loadLog(pid)]);
  return entry;
}

/**
 * Merges two sets of entries (local + cloud) into one newest-first list,
 * de-duplicated by id and capped. Pure, so the merge rules are testable.
 */
export function mergeLog(a: LogEntry[], b: LogEntry[]): LogEntry[] {
  const byId = new Map<string, LogEntry>();
  for (const e of [...a, ...b]) if (!byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()]
    .sort((x, y) => y.timestamp.localeCompare(x.timestamp))
    .slice(0, MAX_ENTRIES);
}

export function clearLog(pid: string): void {
  localStorage.removeItem(logKey(pid));
}
