import type { Document, Folder, Kit, Profile, LogEntry } from "../types";
import {
  pushProfile, removeProfile, pushDocument, pushDocumentMeta, removeDocument,
  pushFolder, removeFolder, pushKit, removeKit, pushLogEntry, clearLogCloud,
} from "./sync";
import type { CloudData } from "./sync";

// ── Offline-safe sync queue ───────────────────────────────────────────────
// Cloud pushes used to be fire-and-forget; a network drop or RLS error meant
// the change silently never reached Supabase. Every mutation now goes through
// this queue: persisted to localStorage, retried with backoff, status exposed
// to the UI.

export type SyncOp =
  | { kind: "pushProfile"; profile: Profile; userId: string }
  | { kind: "removeProfile"; profileId: string; userId: string }
  | { kind: "pushDocument"; doc: Document; profileId: string; userId: string }
  | { kind: "pushDocumentMeta"; doc: Document; profileId: string; userId: string }
  | { kind: "removeDocument"; docId: string; profileId: string; userId: string; fileType: string }
  | { kind: "pushFolder"; folder: Folder; profileId: string; userId: string }
  | { kind: "removeFolder"; folderId: string; profileId: string; userId: string }
  | { kind: "pushKit"; kit: Kit; profileId: string; userId: string }
  | { kind: "removeKit"; kitId: string; userId: string }
  | { kind: "pushLog"; entry: LogEntry; profileId: string; userId: string }
  | { kind: "clearLog"; profileId: string; userId: string };

export type SyncStatus = "idle" | "syncing" | "pending";
export interface SyncQueueState { status: SyncStatus; pending: number }

interface QueuedOp { id: string; attempts: number; op: SyncOp }

const STORAGE_KEY = "fv_sync_queue";
const BACKOFF_MS = [5_000, 15_000, 60_000];
// After this many consecutive failures, a stuck op moves to the back of the
// queue so later (independent) changes still sync.
const ROTATE_AFTER = 3;

let queue: QueuedOp[] = loadQueue();
let running = false;
let started = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let consecutiveFailures = 0;
const listeners = new Set<(s: SyncQueueState) => void>();

function entityId(op: SyncOp): string {
  switch (op.kind) {
    case "pushProfile":      return op.profile.id;
    case "removeProfile":    return op.profileId;
    case "pushDocument":
    case "pushDocumentMeta": return op.doc.id;
    case "removeDocument":   return op.docId;
    case "pushFolder":       return op.folder.id;
    case "removeFolder":     return op.folderId;
    case "pushKit":          return op.kit.id;
    case "removeKit":        return op.kitId;
    case "pushLog":          return op.entry.id;
    case "clearLog":         return op.profileId;
  }
}

function opId(op: SyncOp): string {
  // pushDocument and pushDocumentMeta share an id, keeping one op per doc
  // (see mergeOps for which kind wins).
  const kind = op.kind === "pushDocumentMeta" ? "pushDocument" : op.kind;
  return `${kind}:${entityId(op)}`;
}

function loadQueue(): QueuedOp[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((q): q is QueuedOp =>
      typeof q?.id === "string" && typeof q?.op?.kind === "string");
  } catch { return []; }
}

function persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify(queue)); }

export function getSyncState(): SyncQueueState {
  return {
    status: running ? "syncing" : queue.length > 0 ? "pending" : "idle",
    pending: queue.length,
  };
}

function emit() {
  const s = getSyncState();
  listeners.forEach(cb => cb(s));
}

/** Ids of activity-log entries still waiting to push — kept locally until synced. */
export function pendingLogIds(): Set<string> {
  const ids = new Set<string>();
  for (const q of queue) if (q.op.kind === "pushLog") ids.add(q.op.entry.id);
  return ids;
}

function upsertById<T extends { id: string }>(list: T[] = [], item: T): T[] {
  return list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? item : x)) : [...list, item];
}

const withoutId = <T extends { id: string }>(list: T[] = [], id: string) => list.filter(x => x.id !== id);

/** Re-applies unsynced local changes on top of a cloud copy. */
export function applyOps(cloud: CloudData, ops: SyncOp[]): CloudData {
  const data = { ...cloud, documents: { ...cloud.documents }, folders: { ...cloud.folders }, kits: { ...cloud.kits } };
  for (const op of ops) {
    switch (op.kind) {
      case "pushProfile":   data.profiles = upsertById(data.profiles, op.profile); break;
      case "removeProfile": data.profiles = withoutId(data.profiles, op.profileId); break;
      case "pushDocument":
      case "pushDocumentMeta": {
        // The upload path is only known to the cloud until the next pull
        const known = data.documents[op.profileId]?.find(d => d.id === op.doc.id);
        const doc = { ...op.doc, storagePath: op.doc.storagePath ?? known?.storagePath };
        data.documents[op.profileId] = upsertById(data.documents[op.profileId], doc);
        break;
      }
      case "removeDocument": data.documents[op.profileId] = withoutId(data.documents[op.profileId], op.docId); break;
      case "pushFolder":     data.folders[op.profileId] = upsertById(data.folders[op.profileId], op.folder); break;
      case "removeFolder":
        data.folders[op.profileId] = withoutId(data.folders[op.profileId], op.folderId);
        data.documents[op.profileId] = (data.documents[op.profileId] ?? []).filter(d => d.folderId !== op.folderId);
        break;
      case "pushKit":   data.kits[op.profileId] = upsertById(data.kits[op.profileId], op.kit); break;
      case "removeKit":
        for (const pid of Object.keys(data.kits)) data.kits[pid] = withoutId(data.kits[pid], op.kitId);
        break;
    }
  }
  return data;
}

/**
 * Fetches from the cloud without losing changes that haven't been uploaded:
 * ops queued before or during the fetch may be missing from its result.
 */
export async function pullKeepingUnsynced(pull: () => Promise<Partial<CloudData>>): Promise<CloudData> {
  const before = queue.map(q => q.op);
  const cloud = await pull();
  return applyOps(
    { profiles: [], documents: {}, folders: {}, kits: {}, ...cloud },
    [...before, ...queue.map(q => q.op)],
  );
}

/** Subscribe to queue state; fires immediately with the current state. */
export function subscribeSync(cb: (s: SyncQueueState) => void): () => void {
  listeners.add(cb);
  cb(getSyncState());
  return () => { listeners.delete(cb); };
}

/** A metadata edit must not replace a queued full push, or the file never uploads. */
function mergeOps(queued: SyncOp, next: SyncOp): SyncOp {
  return queued.kind === "pushDocument" && next.kind === "pushDocumentMeta"
    ? { ...next, kind: "pushDocument" }
    : next;
}

/** Queue a cloud mutation. Supersedes any queued op for the same entity. */
export function enqueueSync(op: SyncOp): void {
  const id = opId(op);
  const existing = queue.findIndex(q => q.id === id);
  if (existing >= 0) queue[existing] = { id, attempts: 0, op: mergeOps(queue[existing].op, op) };
  else queue.push({ id, attempts: 0, op });
  persist();
  emit();
  void processQueue();
}

async function execute(op: SyncOp): Promise<void> {
  switch (op.kind) {
    case "pushProfile":      return pushProfile(op.profile, op.userId);
    case "removeProfile":    return removeProfile(op.profileId, op.userId);
    case "pushDocument":     return pushDocument(op.doc, op.profileId, op.userId);
    case "pushDocumentMeta": return pushDocumentMeta(op.doc, op.profileId, op.userId);
    case "removeDocument":   return removeDocument(op.docId, op.profileId, op.userId, op.fileType);
    case "pushFolder":       return pushFolder(op.folder, op.profileId, op.userId);
    case "removeFolder":     return removeFolder(op.folderId, op.profileId, op.userId);
    case "pushKit":          return pushKit(op.kit, op.profileId, op.userId);
    case "removeKit":        return removeKit(op.kitId);
    case "pushLog":          return pushLogEntry(op.entry, op.profileId, op.userId);
    case "clearLog":         return clearLogCloud(op.profileId, op.userId);
  }
}

export async function processQueue(): Promise<void> {
  if (running || queue.length === 0) return;
  running = true;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  emit();

  while (queue.length > 0) {
    const item = queue[0];
    try {
      await execute(item.op);
      // By identity: the entry may have been superseded by a newer edit while
      // this one was in flight, and that edit still has to be sent.
      queue = queue.filter(q => q !== item);
      persist();
      consecutiveFailures = 0;
      emit();
    } catch {
      item.attempts += 1;
      if (item.attempts % ROTATE_AFTER === 0 && queue.length > 1 && queue[0] === item) {
        queue.push(queue.shift()!);
      }
      persist();
      consecutiveFailures += 1;
      scheduleRetry();
      break;
    }
  }

  running = false;
  emit();
}

function scheduleRetry(): void {
  if (retryTimer) return;
  const delay = BACKOFF_MS[Math.min(consecutiveFailures, BACKOFF_MS.length - 1)];
  retryTimer = setTimeout(() => { retryTimer = null; void processQueue(); }, delay);
}

/**
 * Resume the queue after login. Ops queued by a different account are dropped:
 * RLS would reject them forever and block the queue.
 */
export function startSyncQueue(userId: string): void {
  queue = queue.filter(q => q.op.userId === userId);
  persist();
  emit();
  if (!started) {
    started = true;
    window.addEventListener("online", () => {
      consecutiveFailures = 0;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      void processQueue();
    });
  }
  void processQueue();
}

/** Drop everything still queued — the user signed out. */
export function clearSyncQueue(): void {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  queue = [];
  consecutiveFailures = 0;
  persist();
  emit();
}

/** Test-only: reset module state between test cases. */
export function _resetSyncQueueForTests(): void {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  queue = [];
  running = false;
  started = false;
  consecutiveFailures = 0;
  listeners.clear();
  localStorage.removeItem(STORAGE_KEY);
}
