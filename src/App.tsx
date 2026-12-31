import React, {
  useState, useMemo, useRef, useEffect, useCallback,
} from "react";
import type { User } from "@supabase/supabase-js";
import { Document, Folder, Profile, Kit, LogEntry } from "./types";
import {
  loadDocuments, addDocument, deleteDocument, updateDocument,
  loadFolders, addFolder, deleteFolder, deleteDocumentsByFolder,
  loadProfiles, updateProfile, saveProfiles, saveDocs, saveFolders,
} from "./storage";
import { saveKits } from "./lib/kits";
import { supabase } from "./lib/supabase";
import { pullAllData, pullProfiles } from "./lib/sync";
import { enqueueSync, getSyncState, pullKeepingUnsynced, startSyncQueue } from "./lib/syncQueue";
import { claimLocalVault, clearLocalVault } from "./lib/localVault";
import { clearPreviews, removeLocalFiles } from "./lib/desktopFiles";
import { closeWindow, minimizeWindow } from "./lib/windowControls";
import { PDF_FILE, saveFile } from "./lib/saveFile";
import SyncStatusIndicator from "./components/SyncStatusIndicator";
import { checkForUpdate } from "./lib/updater";
import { notifyExpiringDocuments, sendAppNotification } from "./lib/expiry";
import { formatMediumDate, isExpiringWithin } from "./lib/dates";
import { Theme, LIGHT_THEMES, DARK_THEMES } from "./lib/themes";
import { useDismiss } from "./lib/useDismiss";
import { ThemeSwatch, ThemePicker } from "./components/ThemePicker";
import PhoneTabBar from "./components/PhoneTabBar";
import AuthModal from "./components/AuthModal";
import AccountModal from "./components/AccountModal";
import PrivacyModal from "./components/PrivacyModal";
import AddDocumentModal from "./components/AddDocumentModal";
import DocumentDetailModal from "./components/DocumentDetailModal";
import PreviewModal from "./components/PreviewModal";
import ProfilePicker from "./components/ProfilePicker";
import SplashScreen from "./components/SplashScreen";
import WalkthroughOverlay, { shouldShowTour } from "./components/WalkthroughOverlay";
import BackupModal from "./components/BackupModal";
import KitsModal from "./components/KitsModal";
import ActivityLogModal from "./components/ActivityLogModal";
import ContextMenu, { ContextMenuItem } from "./components/ContextMenu";
import ConfirmModal from "./components/ConfirmModal";
import { FileTypeIcon, fileLabel, truncateMiddle } from "./lib/fileDisplay";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  Search, X, Minus, Plus, ChevronRight, ChevronDown as ChevronDownLucide, Check, LogOut, Maximize2, Minimize2,
  FolderOpen, FolderPlus, Trash2, LayoutGrid, Layers, List, CheckCircle2,
  Archive, CheckSquare, Square, UploadCloud, Eye, Pencil, ExternalLink,
  Package, History, FileDown, AlertTriangle, Cloud, ArrowUpDown, ArrowUp, ArrowDown, WifiOff,
  Table, CalendarClock, Settings, ChevronLeft, MoreVertical,
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger,
} from "@/components/ui/select";
import TresorIcon from "./components/TresorIcon";
import { sanitizeName, MAX_NAME_LENGTH, deriveEncryptionKey } from "./lib/crypto";
import { initials, dragTitle, PREVIEWABLE } from "./lib/shared";
import { loadKits } from "./lib/kits";
import { loadLog, appendLog } from "./lib/log";
import { deviceLabel } from "./lib/device";
import { canMerge, mergeDocumentsToPdf } from "./lib/mergePdf";
import {
  DocSort, SortField, DOC_SORTS, compareDocs, nextDocSort, docSortLabel,
  parseSort, serializeSort, sameSort, toggleSort, DEFAULT_SORT,
} from "./lib/sortDocs";
import { VaultLayout, LAYOUTS, loadLayout, saveLayout } from "./lib/layout";
import { loadZoom, saveZoom, nextZoom, zoomLabel, ZOOM_MIN, ZOOM_MAX } from "./lib/zoom";
import { groupByExpiry, BUCKET_LABELS, ExpiryBucket } from "./lib/timeline";
import { accentFromImage } from "./lib/avatarColor";
import { CUSTOM_CATEGORY_HUE, PERSONAL_DOCS, hueStyle } from "./lib/categories";
import { resolveShortcut } from "./lib/shortcuts";
import { useAutoLock } from "./lib/useAutoLock";
import { fadeToTheme, loadTheme } from "./lib/theme";
import { useIsPhone } from "./lib/useIsPhone";
import { useRealtimeVault } from "./lib/useRealtimeVault";
import { useActivityLogSync } from "./lib/useActivityLogSync";
import { useWindowChrome } from "./lib/useWindowChrome";
import { useFileDragDetection } from "./lib/useFileDragDetection";
import { useExpiryNotifications } from "./lib/useExpiryNotifications";
import { useDocumentArrowNav } from "./lib/useDocumentArrowNav";
import { useLongPress } from "./lib/useLongPress";
import { docStatus, STATUS_BADGE, DocStatus } from "./lib/docStatus";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { LogicalSize } from "@tauri-apps/api/dpi";

const CARD_WIDTH = 190, CARD_GAP = 8;
const CARD_GRID = { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${CARD_WIDTH}px), 1fr))` };
/** Just wide enough for its cards, so small categories sit side by side. */
const cardSectionWidth = (cards: number) => ({ width: cards * CARD_WIDTH + (cards - 1) * CARD_GAP, maxWidth: "100%" });


const isTauri = "__TAURI_INTERNALS__" in window;

// ── Layout system ─────────────────────────────────────────
const LAYOUT_ICONS: Record<VaultLayout, React.ElementType> = {
  cards:    LayoutGrid,
  list:     List,
  table:    Table,
  timeline: CalendarClock,
  classic:  Layers,
};

// Timeline section markers — red/yellow match the status badges; cooler
// colors mean "safe for now"
const BUCKET_DOT: Record<ExpiryBucket, string> = {
  expired:  "bg-red-500",
  soon:     "bg-yellow-500",
  upcoming: "bg-blue-500",
  later:    "bg-green-500",
  none:     "bg-muted-foreground/50",
};

// ── Root ──────────────────────────────────────────────────
export default function App() {
  const [splash, setSplash]   = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [encKey, setEncKey] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(loadTheme);

  // undefined = session check in progress, null = not logged in, User = logged in
  const [authUser, setAuthUser] = useState<User | null | undefined>(undefined);
  // True while the user is completing a "forgot password" email link — they have
  // a recovery session but must set a new password before reaching the vault.
  const [recovery, setRecovery] = useState(false);
  const [syncing, setSyncing]   = useState(false);
  const [syncProgress, setSyncProgress] = useState({ current: 0, total: 0 });
  // Why signing out needs the user's attention, if it does
  const [signOutPrompt, setSignOutPrompt] = useState<"unsynced" | "failed" | null>(null);

  // Hide to tray on window close. The first time, tell the user the app is
  // still running so closing the window doesn't look like a quit / lost session.
  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | undefined;
    getCurrentWindow().onCloseRequested((event) => {
      event.preventDefault();
      getCurrentWindow().hide().catch(() => {});
      if (!localStorage.getItem("fv_tray_notified")) {
        localStorage.setItem("fv_tray_notified", "1");
        void sendAppNotification(
          "Tresor is still running",
          "Closing the window keeps Tresor in your system tray. Right-click the tray icon to quit.",
          { prompt: true },
        );
      }
    }).then((fn) => { unlisten = fn; }).catch(() => {});
    return () => { unlisten?.(); };
  }, []);

  // Check for updates on startup, then every 4 hours (tray app stays open for days)
  useEffect(() => {
    if (!isTauri) return;
    void checkForUpdate();
    const id = setInterval(() => { void checkForUpdate(); }, 4 * 60 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Keep window at 360×460, locked, during pre-auth flow (session check, syncing)
  useEffect(() => {
    if (!isTauri) return;
    if (authUser === undefined || syncing) {
      const win = getCurrentWindow();
      win.setResizable(false).catch(() => {});
      win.setMaximizable(false).catch(() => {});
      win.setSize(new LogicalSize(360, 460)).then(() => win.center().catch(() => {})).catch(() => {});
    }
  }, [authUser, syncing]);

  // Check Supabase session on mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuthUser(session?.user ?? null);
    }).catch(() => setAuthUser(null));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setAuthUser(session?.user ?? null);
      if (!session) {
        setProfiles([]);
        setActiveProfileId(null);
        setEncKey(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Resume any pushes that didn't reach the cloud last session
  useEffect(() => {
    if (authUser) startSyncQueue(authUser.id);
  }, [authUser?.id]);

  // Daily expiry digest across all profiles. The desktop app lives in the
  // tray, so re-check periodically — the digest itself fires at most once
  // per calendar day.
  useEffect(() => {
    if (!authUser || syncing) return;
    void notifyExpiringDocuments();
    if (!isTauri) return;
    const id = setInterval(() => { void notifyExpiringDocuments(); }, 6 * 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [authUser, syncing]);

  // Pull all cloud data after login. Keyed on the id: Supabase re-emits
  // SIGNED_IN with a new user object on every tab refocus, and re-syncing then
  // would unmount the vault and discard whatever the user was typing.
  useEffect(() => {
    if (!authUser) return;
    claimLocalVault(authUser.id);
    setSyncing(true);
    setSyncProgress({ current: 0, total: 0 });
    pullKeepingUnsynced(() => pullAllData(authUser.id, (current, total) => setSyncProgress({ current, total })))
      .then(vault => {
        saveProfiles(vault.profiles);
        for (const { id } of vault.profiles) {
          saveDocs(vault.documents[id] ?? [], id);
          saveFolders(vault.folders[id] ?? [], id);
          saveKits(vault.kits[id] ?? [], id);
        }
        setProfiles(vault.profiles);
      })
      .catch(() => { setProfiles(loadProfiles()); })
      .finally(() => setSyncing(false));
  }, [authUser?.id]);

  // Realtime: keep profiles in sync across devices
  useEffect(() => {
    if (!authUser) return;
    const uid = authUser.id;
    const ch = supabase
      .channel(`tresor-profiles-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `user_id=eq.${uid}` }, () => {
        pullKeepingUnsynced(async () => ({ profiles: await pullProfiles(uid) }))
          .then(({ profiles: updated }) => { saveProfiles(updated); setProfiles(updated); })
          .catch(console.error);
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [authUser?.id]);

  function handleThemeChange(t: Theme) { fadeToTheme(t, () => setTheme(t)); }

  async function handleSelectProfile(id: string, password?: string) {
    setActiveProfileId(id);
    if (password) {
      const key = await deriveEncryptionKey(password, id);
      setEncKey(key);
    } else {
      setEncKey(null);
    }
  }

  // Stable identity: the auto-lock timer re-arms whenever this changes
  const handleLock = useCallback(() => {
    setActiveProfileId(null);
    setEncKey(null);
    void clearPreviews();
  }, []);

  async function signOut() {
    setSignOutPrompt(null);
    handleLock();
    const { error } = await supabase.auth.signOut();
    if (error) { setSignOutPrompt("failed"); return; }
    clearLocalVault();
  }

  function handleLogout() {
    if (getSyncState().pending > 0) setSignOutPrompt("unsynced");
    else void signOut();
  }

  async function handleAccountDeleted() {
    await removeLocalFiles(loadProfiles().flatMap(p => loadDocuments(p.id)));
    handleLock();
    await supabase.auth.signOut();
    clearLocalVault();
    setAuthUser(null);
  }

  if (splash) return <SplashScreen onDone={() => setSplash(false)} />;

  // Completing a password reset — takes priority over the normal auth flow
  if (recovery) {
    return <AuthModal recovery onAuth={(u) => { setRecovery(false); setAuthUser(u); }} />;
  }

  // Checking session
  if (authUser === undefined) {
    return (
      <div className={cn("bg-background flex items-center justify-center", isTauri ? "h-[460px]" : "h-dvh")}>
        <Cloud size={28} className="text-primary animate-pulse" />
      </div>
    );
  }

  if (!authUser) return <AuthModal onAuth={setAuthUser} />;

  // Syncing data from cloud
  if (syncing) {
    return (
      <div className={cn("bg-background flex flex-col items-center justify-center gap-3 text-[13px]", isTauri ? "h-[460px]" : "h-dvh")}>
        <Cloud size={28} className="text-primary animate-pulse" />
        <p className="text-foreground font-medium">Syncing your vault…</p>
        {syncProgress.total > 0 && (
          <p className="text-xs text-muted-foreground">
            {syncProgress.current} / {syncProgress.total} files
          </p>
        )}
      </div>
    );
  }

  if (!activeProfileId) {
    return (
      <div className="vault-fade-in">
        <ProfilePicker
          profiles={profiles}
          onSelect={handleSelectProfile}
          onProfilesChange={setProfiles}
          onLogout={handleLogout}
          onAccountDeleted={handleAccountDeleted}
          userId={authUser.id}
          userEmail={authUser.email ?? ""}
        />
        {signOutPrompt && (
          <ConfirmModal
            title="Sign Out"
            body={signOutPrompt === "unsynced"
              ? "Some changes haven't reached the cloud yet. If you sign out now they will be lost. This cannot be undone. Connect to the internet and wait for syncing to finish to keep them."
              : "You're still signed in because the server couldn't be reached. Check your connection and try again."}
            confirmLabel={signOutPrompt === "unsynced" ? "Sign out anyway" : "Try again"}
            cancelLabel="Stay signed in"
            onConfirm={() => void signOut()}
            onCancel={() => setSignOutPrompt(null)}
          />
        )}
      </div>
    );
  }

  const profile = profiles.find((p) => p.id === activeProfileId);
  if (!profile) { handleLock(); return null; }

  return (
    <div className="vault-fade-in">
      <MainApp
        profile={profile}
        encKey={encKey}
        userId={authUser.id}
        userEmail={authUser.email ?? ""}
        tourSeen={!!authUser.user_metadata?.tour_done}
        onTourComplete={() => {
          // Remembered on the account so the tour never reappears on any device
          supabase.auth.updateUser({ data: { tour_done: true } }).catch(() => {});
        }}
        onSwitchProfile={handleLock}
        onAccountDeleted={handleAccountDeleted}
        onProfileUpdate={(p) => {
          setProfiles(updateProfile(p));
          enqueueSync({ kind: "pushProfile", profile: p, userId: authUser.id });
        }}
        theme={theme}
        onThemeChange={handleThemeChange}
      />
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────
interface MainAppProps {
  profile: Profile;
  encKey: string | null;
  userId: string;
  userEmail: string;
  tourSeen: boolean;
  onTourComplete: () => void;
  onSwitchProfile: () => void;
  onAccountDeleted: () => void;
  onProfileUpdate: (p: Profile) => void;
  theme: Theme;
  onThemeChange: (t: Theme) => void;
}

function MainApp({ profile, encKey, userId, userEmail, tourSeen, onTourComplete, onSwitchProfile, onAccountDeleted, onProfileUpdate, theme, onThemeChange }: MainAppProps) {
  const pid = profile.id;
  const [documents, setDocuments] = useState<Document[]>(() => loadDocuments(pid));
  const [folders, setFolders]     = useState<Folder[]>(() => loadFolders(pid));
  // Layout preference — two-pane shapes (cards/list/table/timeline) or classic
  const [layout, setLayout] = useState<VaultLayout>(() => loadLayout());
  useEffect(() => { saveLayout(layout); }, [layout]);
  // View scaling. Desktop uses the native webview zoom, which reflows content
  // inside the frame. Web applies a size-compensated CSS zoom on the shell (see
  // the root element below) — zooming <html> directly leaves the 100vh shell
  // oversized, so it overflows the window and hides the Tools & Settings row.
  const [zoom, setZoom] = useState<number>(() => loadZoom());
  useEffect(() => {
    saveZoom(zoom);
    if (isTauri) getCurrentWebview().setZoom(zoom).catch(() => {});
  }, [zoom]);
  // Reset native webview scaling when leaving the vault so the compact lock/auth
  // window fits. (Web zoom lives on the shell and unmounts with it.)
  useEffect(() => () => {
    if (isTauri) getCurrentWebview().setZoom(1).catch(() => {});
  }, []);
  // "all" = every category, otherwise a folder id selected in the sidebar (cards/list)
  const [view, setView]           = useState<string>("all");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Open accordion folders (classic layout)
  const [expanded, setExpanded]   = useState<Set<string>>(new Set());
  const [activeDoc, setActiveDoc] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [addToFolder, setAddToFolder]   = useState<string | null>(null);
  const [preloadedFiles, setPreloadedFiles] = useState<{ path: string; name: string; file?: File }[] | null>(null);
  const [viewDoc, setViewDoc]           = useState<Document | null>(null);
  const [startEditing, setStartEditing] = useState(false);
  const openDoc = (doc: Document, editing = false) => {
    setActiveDoc(doc.id); setStartEditing(editing); setViewDoc(doc);
  };
  const [peekDoc, setPeekDoc]           = useState<Document | null>(null);
  const [showBackup, setShowBackup]     = useState(false);
  const [showKits, setShowKits]         = useState(false);
  const [showLog, setShowLog]           = useState(false);
  const [showAccount, setShowAccount]   = useState(false);
  const [showPrivacy, setShowPrivacy]   = useState(false);
  const [kits, setKits]                 = useState<Kit[]>(() => loadKits(pid));
  const [logEntries, setLogEntries]     = useState<LogEntry[]>(() => loadLog(pid));
  const [statusFilter, setStatusFilter] = useState<DocStatus | null>(null);

  // Batch selection
  const [batchMode, setBatchMode]   = useState(false);
  const [selected, setSelected]     = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Context menu — right-click on desktop, long-press on touch
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; doc: Document } | null>(null);
  const longPressFor = useLongPress<Document>((doc, x, y) => setCtxMenu({ x, y, doc }));

  // Confirm dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string; body: string; confirmLabel: string; onConfirm: () => void;
  } | null>(null);

  // Window maximize state — managed by the native window-chrome hook below

  // First-time walkthrough — also triggered when a new profile is created
  const [showTour, setShowTour] = useState(() => shouldShowTour(tourSeen));

  // Global file drag state
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const dragOverFolderIdRef = useRef<string | null>(null);

  // Document sort order — persisted across sessions
  const [docSort, setDocSort] = useState<DocSort>(() => parseSort(localStorage.getItem("fv_doc_sort")));
  useEffect(() => { localStorage.setItem("fv_doc_sort", serializeSort(docSort)); }, [docSort]);

  // Pending deletion — files (and optionally their category) are only removed
  // from disk/cloud after the undo window closes, so "Undo" restores losslessly.
  interface PendingDelete { docs: Document[]; folder: Folder | null; wasPredefined: boolean }
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingDeleteRef = useRef<{ data: PendingDelete; timer: ReturnType<typeof setTimeout> } | null>(null);

  const commitPendingDelete = useCallback(() => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingDeleteRef.current = null;
    void removeLocalFiles(pending.data.docs);
    for (const doc of pending.data.docs) {
      enqueueSync({ kind: "removeDocument", docId: doc.id, profileId: pid, userId, fileType: doc.fileType });
    }
    if (pending.data.folder) {
      enqueueSync({ kind: "removeFolder", folderId: pending.data.folder.id, profileId: pid, userId });
    }
    setPendingDelete(null);
  }, [pid, userId]);

  const schedulePendingDelete = useCallback(
    (docs: Document[], folder: Folder | null = null, wasPredefined = false) => {
      commitPendingDelete(); // only one undo window at a time
      const data: PendingDelete = { docs, folder, wasPredefined };
      const timer = setTimeout(() => commitPendingDelete(), 8000);
      pendingDeleteRef.current = { data, timer };
      setPendingDelete(data);
    }, [commitPendingDelete]);

  function undoPendingDelete() {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingDeleteRef.current = null;
    const { docs, folder, wasPredefined } = pending.data;
    if (folder) {
      setFolders(addFolder(folder, pid));
      enqueueSync({ kind: "pushFolder", folder, profileId: pid, userId });
      if (wasPredefined) {
        const next = new Set(hiddenPredefined); next.delete(folder.name);
        setHiddenPredefined(next);
        localStorage.setItem(hiddenPredefinedKey, JSON.stringify([...next]));
      }
    }
    for (const doc of docs) addDocument(doc, pid);
    setDocuments(loadDocuments(pid));
    setPendingDelete(null);
  }

  // Locking or closing the profile mid-undo finalizes the deletion
  useEffect(() => commitPendingDelete, [commitPendingDelete]);

  const attached = useMemo(
    () => folders.filter(f => documents.some(d => d.folderId === f.id)).length,
    [folders, documents],
  );

  const pct = useMemo(() => {
    const total = folders.length;
    return total > 0 ? Math.round((attached / total) * 100) : 0;
  }, [folders, attached]);

  const expiringCount = useMemo(
    () => documents.filter(d => docStatus(d.expirationDate) === "warning").length,
    [documents],
  );
  const expiredCount = useMemo(
    () => documents.filter(d => docStatus(d.expirationDate) === "archive").length,
    [documents],
  );
  const missingCount = useMemo(
    () => folders.filter(f => !documents.some(d => d.folderId === f.id)).length,
    [folders, documents],
  );
  const urgentDocs = useMemo(
    () => documents.filter(d => d.expirationDate && isExpiringWithin(d.expirationDate, 7)),
    [documents],
  );

  const [urgentBannerDismissed, setUrgentBannerDismissed] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput]     = useState(profile.name);
  const avatarRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const newCategoryRef = useRef<HTMLInputElement>(null);

  const hiddenPredefinedKey = `fv_hidden_${pid}`;
  const [hiddenPredefined, setHiddenPredefined] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(hiddenPredefinedKey) ?? "[]")); }
    catch { return new Set(); }
  });

  // ── Auto-lock ──
  useAutoLock(profile.autoLockMinutes ?? 5, onSwitchProfile);

  // ── Keyboard shortcuts ──
  // Tracked in a ref so the listener can be registered once: when any modal is
  // open, the modal owns the keyboard (Esc must not silently clear filters).
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showAddModal || !!viewDoc || !!peekDoc || showBackup || showKits || showLog
    || showAccount || showPrivacy || !!confirmDialog || showTour || !!ctxMenu;

  // Current view in a ref so the once-registered shortcut listener stays fresh
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      const action = resolveShortcut(e, {
        modalOpen: modalOpenRef.current,
        inEditableField: tag === "INPUT" || tag === "TEXTAREA",
      });
      if (!action) return;
      e.preventDefault();
      switch (action) {
        case "focus-search": searchRef.current?.focus(); break;
        case "open-add":
          setAddToFolder(viewRef.current !== "all" ? viewRef.current : null);
          setShowAddModal(true);
          break;
        case "toggle-batch": setBatchMode(b => !b); setSelected(new Set()); break;
        case "clear-filters":
          setSearchQuery(""); setStatusFilter(null);
          setBatchMode(false); setSelected(new Set());
          break;
        case "zoom-in":    setZoom(z => nextZoom(z, 1));  break;
        case "zoom-out":   setZoom(z => nextZoom(z, -1)); break;
        case "zoom-reset": setZoom(1); break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── Native window frame: size restore/persist + maximize state ──
  const isMaximized = useWindowChrome(layout);

  // ── Realtime: keep vault data in sync across devices ──
  useRealtimeVault(userId, pid, { setDocuments, setFolders, setKits, setViewDoc });

  // ── Activity log: cloud is the source of truth, plus unsynced local entries ──
  useActivityLogSync(userId, pid, setLogEntries);

  // ── Global OS file drag detection (visual only) ──
  const clearDropTarget = useCallback(() => {
    setDragOverFolderId(null);
    dragOverFolderIdRef.current = null;
  }, []);
  useFileDragDetection(setIsFileDragging, clearDropTarget);

  // ── Expiration notifications (active profile, on open) ──
  useExpiryNotifications(pid, documents);

  useEffect(() => {
    const existing = new Set(folders.map(f => f.name));
    const missing  = PERSONAL_DOCS.filter(d => !existing.has(d.name) && !hiddenPredefined.has(d.name));
    if (!missing.length) return;
    let current = folders;
    for (const { name } of missing) {
      const f: Folder = { id: crypto.randomUUID(), name };
      current = addFolder(f, pid);
      enqueueSync({ kind: "pushFolder", folder: f, profileId: pid, userId });
    }
    setFolders(current);
  }, []);

  useEffect(() => { if (showNewCategory) newCategoryRef.current?.focus(); }, [showNewCategory]);

  function handleCreateCategory() {
    const name = sanitizeName(newCategoryName);
    if (name) {
      const f: Folder = { id: crypto.randomUUID(), name };
      setFolders(addFolder(f, pid));
      setView(f.id);
      setExpanded(p => new Set([...p, f.id]));
      enqueueSync({ kind: "pushFolder", folder: f, profileId: pid, userId });
    }
    setShowNewCategory(false); setNewCategoryName("");
  }

  function handleDeleteFolder(folderId: string, folderName: string, docCount: number) {
    const isPredefined = PERSONAL_DOCS.some(d => d.name === folderName);
    const folder = folders.find(f => f.id === folderId) ?? null;
    const body = docCount > 0
      ? `Delete "${folderName}" and ${docCount} file${docCount !== 1 ? "s" : ""}? You can undo for a few seconds.`
      : `Delete "${folderName}"? You can undo for a few seconds.`;
    setConfirmDialog({
      title: "Delete Category",
      body,
      confirmLabel: "Delete",
      onConfirm: () => {
        const removedDocs = documents.filter(d => d.folderId === folderId);
        setFolders(deleteFolder(folderId, pid));
        setDocuments(deleteDocumentsByFolder(folderId, pid));
        setView(v => v === folderId ? "all" : v);
        setExpanded(p => { const n = new Set(p); n.delete(folderId); return n; });
        if (isPredefined) {
          const next = new Set(hiddenPredefined).add(folderName);
          setHiddenPredefined(next);
          localStorage.setItem(hiddenPredefinedKey, JSON.stringify([...next]));
        }
        // Folder + its files are restored together if the user undoes
        schedulePendingDelete(removedDocs, folder, isPredefined);
      },
    });
  }

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const avatar = reader.result as string;
      // Blend the profile accent with the photo's dominant color so the
      // header gradient and progress ring match the picture
      const accent = await accentFromImage(avatar);
      onProfileUpdate({ ...profile, avatar, color: accent ?? profile.color });
    };
    reader.readAsDataURL(file);
  }

  function handleNameSave() {
    onProfileUpdate({ ...profile, name: nameInput.trim() || profile.name });
    setEditingName(false);
  }

  async function toggleMaximize()   { try { isMaximized ? await getCurrentWindow().unmaximize() : await getCurrentWindow().maximize(); } catch { /* ignore */ } }

  function log(action: Parameters<typeof appendLog>[1], docName: string) {
    const entry = appendLog(pid, action, docName, deviceLabel());
    setLogEntries(loadLog(pid));
    enqueueSync({ kind: "pushLog", entry, profileId: pid, userId });
  }

  function toggle(id: string) {
    setExpanded(p => { const n = new Set(p); if (n.has(id)) { n.delete(id); } else { n.add(id); } return n; });
  }

  function handleAdd(doc: Document) {
    setDocuments(addDocument(doc, pid));
    setView(doc.folderId);
    setExpanded(p => new Set([...p, doc.folderId]));
    setActiveDoc(doc.id);
    log("added", doc.name);
    enqueueSync({ kind: "pushDocument", doc, profileId: pid, userId });
  }

  function handleDelete(id: string) {
    const doc = documents.find(d => d.id === id);
    if (!doc) return;
    log("deleted", doc.name);
    setDocuments(deleteDocument(id, pid));
    setSelected(s => { const n = new Set(s); n.delete(id); return n; });
    schedulePendingDelete([doc]);
  }

  // ── Arrow-key navigation over documents (desktop file-manager feel) ──
  useDocumentArrowNav(modalOpenRef, setActiveDoc);

  /** Per-tile keyboard handling: Enter opens, Space peeks (previewable only), Delete removes. */
  function handleDocKeyDown(e: React.KeyboardEvent, doc: Document) {
    if (e.key === "Enter") { e.preventDefault(); handleDocActivate(doc, e); }
    else if (e.key === " ") {
      e.preventDefault();
      if (batchMode) { toggleDocSelect(doc.id); }
      else if (PREVIEWABLE.has(doc.fileType.toLowerCase())) { setActiveDoc(doc.id); setPeekDoc(doc); }
      else { openDoc(doc); }
    }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); handleDelete(doc.id); }
  }

  async function handleBatchDelete() {
    if (!selected.size) return;
    setConfirmDialog({
      title: "Delete Files",
      body: `Delete ${selected.size} file${selected.size !== 1 ? "s" : ""}? You can undo for a few seconds.`,
      confirmLabel: "Delete",
      onConfirm: () => {
        setIsDeleting(true);
        try {
          const docs: Document[] = [];
          for (const id of selected) {
            const doc = documents.find(d => d.id === id);
            if (doc) docs.push(doc);
            deleteDocument(id, pid);
          }
          setDocuments(loadDocuments(pid));
          setSelected(new Set()); setBatchMode(false);
          log("deleted", `${docs.length} files`);
          schedulePendingDelete(docs);
        } finally {
          setIsDeleting(false);
        }
      },
    });
  }

  async function handleBatchExport() {
    const docs = [...selected]
      .map(id => documents.find(d => d.id === id))
      .filter((d): d is Document => !!d && canMerge(d));
    setExportError(null);
    setIsExporting(true);
    try {
      const bytes = await mergeDocumentsToPdf(docs, encKey);
      if (!(await saveFile(bytes, "export.pdf", PDF_FILE))) return;
      log("exported", `${docs.length} files`);
    } catch {
      setExportError("Export failed. Make sure all selected files are still accessible.");
    } finally {
      setIsExporting(false);
    }
  }

  function handleUpdate(updated: Document) {
    setDocuments(updateDocument(updated, pid)); setViewDoc(updated);
    log("edited", updated.name);
    enqueueSync({ kind: "pushDocumentMeta", doc: updated, profileId: pid, userId });
  }

  function toggleDocSelect(id: string) {
    setSelected(s => { const n = new Set(s); if (n.has(id)) { n.delete(id); } else { n.add(id); } return n; });
  }

  // Anchor for Shift-click range selection
  const selectAnchorRef = useRef<string | null>(null);

  /** Document IDs in the order they're currently painted — the source of truth for range and arrow nav. */
  function visibleDocIds(): string[] {
    return Array.from(document.querySelectorAll<HTMLElement>("[data-doc-id]")).map(el => el.dataset.docId!);
  }

  function selectRangeTo(id: string) {
    const ids = visibleDocIds();
    const a = selectAnchorRef.current ? ids.indexOf(selectAnchorRef.current) : -1;
    const b = ids.indexOf(id);
    if (a < 0 || b < 0) { toggleDocSelect(id); return; }
    const [lo, hi] = a < b ? [a, b] : [b, a];
    if (!batchMode) setBatchMode(true);
    setSelected(prev => new Set([...prev, ...ids.slice(lo, hi + 1)]));
  }

  /**
   * Single entry point for clicking/activating a document. Ctrl/Cmd-click
   * toggles selection (entering select mode), Shift-click extends a range,
   * a plain click opens it — matching desktop file-manager conventions.
   */
  function handleDocActivate(doc: Document, e: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }) {
    if (e.shiftKey && selectAnchorRef.current) { selectRangeTo(doc.id); return; }
    if (e.metaKey || e.ctrlKey) {
      if (!batchMode) setBatchMode(true);
      toggleDocSelect(doc.id);
      selectAnchorRef.current = doc.id;
      return;
    }
    if (batchMode) { toggleDocSelect(doc.id); selectAnchorRef.current = doc.id; return; }
    openDoc(doc);
  }

  // ── Drag a document onto a category to refile it ──
  const DOC_DRAG_TYPE = "application/x-tresor-doc";
  const draggedDocRef = useRef<string | null>(null);

  function startDocDrag(e: React.DragEvent, doc: Document) {
    e.dataTransfer.setData(DOC_DRAG_TYPE, doc.id);
    e.dataTransfer.effectAllowed = "move";
    draggedDocRef.current = doc.id;
  }
  function endDocDrag() { draggedDocRef.current = null; }

  /** True while an in-app document is being dragged (vs. an OS file from Explorer). */
  function isDocDrag(e: React.DragEvent) {
    return e.dataTransfer.types.includes(DOC_DRAG_TYPE);
  }

  function moveDocToFolder(docId: string, folderId: string) {
    const doc = documents.find(d => d.id === docId);
    if (!doc || doc.folderId === folderId) return;
    const updated = { ...doc, folderId };
    setDocuments(updateDocument(updated, pid));
    enqueueSync({ kind: "pushDocumentMeta", doc: updated, profileId: pid, userId });
    log("moved", doc.name);
  }

  function openAddForFolder(folderId: string) {
    setAddToFolder(folderId); setPreloadedFiles(null); setShowAddModal(true);
  }

  function handleFolderDrop(e: React.DragEvent, folderId: string) {
    e.preventDefault();
    const docId = e.dataTransfer.getData(DOC_DRAG_TYPE) || draggedDocRef.current;
    const osFiles = Array.from(e.dataTransfer.files ?? []);
    if (docId) {
      // In-app drag → refile the document into this category.
      moveDocToFolder(docId, folderId);
    } else if (osFiles.length) {
      // Files dragged in from the OS → open the add flow pre-filled for this
      // category. All dropped files are carried through, not just the first.
      setPreloadedFiles(osFiles.map(f => ({ path: "", name: f.name, file: f })));
      setAddToFolder(folderId);
      setShowAddModal(true);
    }
    draggedDocRef.current = null;
    setDragOverFolderId(null);
    dragOverFolderIdRef.current = null;
  }

  function buildCtxItems(doc: Document): ContextMenuItem[] {
    return [
      {
        label: "Open",
        icon: <ExternalLink size={11} />,
        action: () => openDoc(doc),
      },
      ...(PREVIEWABLE.has(doc.fileType.toLowerCase()) ? [{
        label: "Preview",
        icon: <Eye size={11} />,
        action: () => { setActiveDoc(doc.id); setPeekDoc(doc); },
      }] : []),
      {
        label: "Edit",
        icon: <Pencil size={11} />,
        action: () => openDoc(doc, true),
      },
      { label: "", action: () => {}, separator: true },
      {
        label: "Delete",
        icon: <Trash2 size={11} />,
        danger: true,
        action: () => handleDelete(doc.id),
      },
    ];
  }

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let pool = documents;
    if (statusFilter) pool = pool.filter(d => docStatus(d.expirationDate) === statusFilter);
    if (!q) return statusFilter ? [...pool].sort(compareDocs(docSort)) : [];
    return pool.filter(d =>
      d.name.toLowerCase().includes(q) ||
      d.originalName.toLowerCase().includes(q) ||
      d.tags.some(t => t.toLowerCase().includes(q)) ||
      d.notes.toLowerCase().includes(q) ||
      (d.docNumber ?? "").toLowerCase().includes(q)
    ).sort(compareDocs(docSort));
  }, [documents, searchQuery, statusFilter, docSort]);

  const isSearching = searchQuery.trim().length > 0 || statusFilter !== null;

  const mergeableCount = useMemo(
    () => [...selected].filter(id => { const d = documents.find(x => x.id === id); return d ? canMerge(d) : false; }).length,
    [selected, documents],
  );

  // Category rows for sidebar + content — predefined first (canonical order), then custom
  const categories = useMemo(() => {
    const predefined = PERSONAL_DOCS
      .map(({ name, Icon, hue }) => {
        const folder = folders.find(f => f.name === name);
        return folder ? { folder, hue, Icon: Icon as React.ElementType } : null;
      })
      .filter((c): c is { folder: Folder; hue: number; Icon: React.ElementType } => c !== null);
    const predefinedNames = new Set<string>(PERSONAL_DOCS.map(d => d.name));
    const custom = folders
      .filter(f => !predefinedNames.has(f.name))
      .map(folder => ({ folder, hue: CUSTOM_CATEGORY_HUE, Icon: FolderOpen as React.ElementType }));
    return [...predefined, ...custom].map(({ folder, hue, Icon }) => ({
      folder, hue, Icon,
      docs: documents.filter(d => d.folderId === folder.id).sort(compareDocs(docSort)),
    }));
  }, [folders, documents, docSort]);

  const activeCount = useMemo(
    () => documents.filter(d => docStatus(d.expirationDate) === "active").length,
    [documents],
  );

  // Falls back to "All Documents" automatically if the folder was deleted elsewhere
  const activeCategory = view === "all" ? null : categories.find(c => c.folder.id === view) ?? null;

  const isPhone   = useIsPhone();
  const phoneList = isPhone && layout === "cards";
  const [showMore, setShowMore] = useState(false);

  /** Open the add-document modal, pre-targeting the category in view (if any). */
  function openAdd() {
    setAddToFolder(activeCategory?.folder.id ?? null);
    setPreloadedFiles(null);
    setShowAddModal(true);
  }

  // Flat, sorted vault — the table and timeline layouts don't group by category
  const allDocs = useMemo(() => [...documents].sort(compareDocs(docSort)), [documents, docSort]);

  /** Gmail-style actions that appear when hovering a document (hidden in select mode). */
  function docQuickActions(doc: Document) {
    if (batchMode) return null;
    return (
      <span className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
        <button
          onClick={e => { e.stopPropagation(); openDoc(doc, true); }}
          aria-label={`Edit ${doc.name}`} title="Edit"
          className="w-[26px] h-[26px] rounded flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 bg-transparent border-none cursor-pointer"
        >
          <Pencil size={12} />
        </button>
        <button
          onClick={e => { e.stopPropagation(); handleDelete(doc.id); }}
          aria-label={`Delete ${doc.name}`} title="Delete — undo available for 8 seconds"
          className="w-[26px] h-[26px] rounded flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 bg-transparent border-none cursor-pointer"
        >
          <Trash2 size={12} />
        </button>
      </span>
    );
  }

  /** What every clickable document shares, whichever way it is drawn. */
  function docItemProps(doc: Document) {
    return {
      "data-doc-id": doc.id,
      draggable: !batchMode,
      onDragStart: (e: React.DragEvent) => startDocDrag(e, doc),
      onDragEnd: endDocDrag,
      onClick: (e: React.MouseEvent) => handleDocActivate(doc, e),
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, doc }); },
      ...longPressFor(doc),
      onKeyDown: (e: React.KeyboardEvent) => handleDocKeyDown(e, doc),
      tabIndex: 0,
      role: "button",
      "aria-label": doc.name,
    };
  }

  /** Phones: one full-width list. Cards leave half of every row empty there. */
  function renderPhoneList(docs: Document[], withCategory: boolean) {
    return (
      <ul className="m-0 list-none p-0 rounded-[16px] border border-border/60 bg-card overflow-hidden divide-y divide-border/60">
        {docs.map(doc => {
          const category = categories.find(c => c.folder.id === doc.folderId);
          const Icon   = category?.Icon ?? FolderOpen;
          const status = docStatus(doc.expirationDate);
          const needsAttention = status !== null && status !== "active";
          const isSel  = batchMode && selected.has(doc.id);
          const detail = doc.expirationDate ? expiryCaption(doc.expirationDate) : fileLabel(doc.fileType);
          return (
            <li key={doc.id} className={cn("flex items-center", isSel && "bg-primary/15")}>
              <div {...docItemProps(doc)} aria-label={undefined /* read out the whole row, expiry included */} aria-pressed={batchMode ? isSel : undefined}
                className="flex min-h-[68px] min-w-0 flex-1 items-center gap-[12px] py-[10px] pl-[14px] select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                {batchMode
                  ? <span className="flex w-[40px] justify-center"><SelectBox checked={isSel} /></span>
                  : <span aria-hidden="true" style={hueStyle(category?.hue ?? CUSTOM_CATEGORY_HUE)} className="cat-ink cat-tint flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px]"><Icon size={19} /></span>}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 [overflow-wrap:anywhere] text-[16px] font-medium leading-[1.3] text-foreground">{doc.name}</span>
                  <span className="mt-[3px] flex items-center justify-between gap-[8px] text-[13px] leading-[1.35] text-muted-foreground">
                    <span className="line-clamp-2">{withCategory && category && !needsAttention ? `${category.folder.name} · ${detail}` : detail}</span>
                    {status && needsAttention && <span className="shrink-0"><StatusBadge status={status} /></span>}
                  </span>
                </span>
              </div>
              {batchMode ? <span className="w-[14px]" /> : (
                <button aria-label={`Actions for ${doc.name}`}
                  onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setCtxMenu({ x: r.right, y: r.bottom, doc }); }}
                  className="flex h-[48px] w-[44px] shrink-0 items-center justify-center border-none bg-transparent p-0 text-muted-foreground cursor-pointer">
                  <MoreVertical size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  function renderDocCard(doc: Document, caption?: string) {
    const status = docStatus(doc.expirationDate);
    const isSel  = batchMode && selected.has(doc.id);
    return (
      <div key={doc.id} {...docItemProps(doc)}
        className={cn(
          "group flex flex-col gap-2 p-3 rounded-xl border cursor-default select-none transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary",
          isSel ? "bg-primary/15 border-primary/50"
            : activeDoc === doc.id ? "bg-primary/8 border-primary/30"
            : "bg-card border-border/50 hover:border-border hover:bg-secondary/50",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0">
            <FileTypeIcon ext={doc.fileType} size={16} />
          </div>
          {batchMode ? <SelectBox checked={isSel} /> : (
            <>
              {status && <span className="group-hover:hidden group-focus-within:hidden"><StatusBadge status={status} /></span>}
              {docQuickActions(doc)}
            </>
          )}
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <p className="text-xs font-medium text-foreground leading-snug line-clamp-2 [overflow-wrap:anywhere] min-h-[2.75em]">{doc.name}</p>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">{doc.name}</TooltipContent>
        </Tooltip>
        <div className="flex items-center justify-between gap-1.5">
          <Badge variant="outline" className={cn("text-[9px] border-border/50 rounded-md px-1.5", isSel ? "text-foreground" : "text-muted-foreground")}>{fileLabel(doc.fileType)}</Badge>
          {caption && <span className="text-[10px] text-muted-foreground truncate">{caption}</span>}
        </div>
      </div>
    );
  }

  function renderDocRow(doc: Document, caption?: string) {
    const status = docStatus(doc.expirationDate);
    const isSel  = batchMode && selected.has(doc.id);
    return (
      <div key={doc.id} {...docItemProps(doc)}
        className={cn(
          "group flex items-center gap-2.5 px-3 py-2 touch:py-3 rounded-lg cursor-default select-none transition-colors border outline-none focus-visible:ring-1 focus-visible:ring-primary",
          isSel ? "bg-primary/15 border-primary/40"
            : activeDoc === doc.id ? "bg-primary/10 border-primary/30"
            : "bg-card border-border/40 hover:bg-secondary/60",
        )}
      >
        {batchMode && <SelectBox checked={isSel} />}
        <FileTypeIcon ext={doc.fileType} size={14} />
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex-1 text-xs text-foreground min-w-0 truncate">{doc.name}</span>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">{doc.name}</TooltipContent>
        </Tooltip>
        <span className={cn("flex items-center gap-2 shrink-0", !batchMode && "group-hover:hidden group-focus-within:hidden")}>
          {status && <StatusBadge status={status} />}
          {caption
            ? <span title={caption} className="max-w-[220px] truncate text-[10px] text-muted-foreground">{caption}</span>
            : <Badge variant="outline" className="text-[9px] text-muted-foreground border-border/50 shrink-0 rounded-md">{fileLabel(doc.fileType)}</Badge>}
        </span>
        {docQuickActions(doc)}
      </div>
    );
  }

  /** Cards layout → responsive grid of cards; list layout → compact rows. */
  function renderDocs(docs: Document[], withCaption = false) {
    if (phoneList) return renderPhoneList(docs, withCaption);
    const caption = (d: Document) => withCaption ? folders.find(f => f.id === d.folderId)?.name : undefined;
    return layout === "list" ? (
      <div className="flex flex-col gap-1">{docs.map(d => renderDocRow(d, caption(d)))}</div>
    ) : (
      <div className="grid gap-2" style={CARD_GRID}>{docs.map(d => renderDocCard(d, caption(d)))}</div>
    );
  }

  function renderDocTable(docs: Document[], withCategory: boolean) {
    const sortableTh = (field: SortField, label: string, className?: string) => (
      <SortableTh field={field} label={label} className={className} sort={docSort} onSort={f => setDocSort(toggleSort(docSort, f))} />
    );
    return (
      <div className="rounded-xl border border-border/60 bg-card overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-border/60">
              {batchMode && <th className="w-9 px-3 py-2" aria-label="Selection" />}
              {sortableTh("name", "Name")}
              {withCategory && <Th className="w-[20%]">Category</Th>}
              {sortableTh("type", "Type", "w-16")}
              <Th className="w-20">Status</Th>
              {sortableTh("expiry", "Expires", "w-28")}
              <th className="w-16 px-2 py-2" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {docs.map(doc => {
              const status = docStatus(doc.expirationDate);
              const isSel  = batchMode && selected.has(doc.id);
              return (
                <tr key={doc.id}
                  data-doc-id={doc.id}
                  draggable={!batchMode} onDragStart={e => startDocDrag(e, doc)} onDragEnd={endDocDrag}
                  onClick={e => handleDocActivate(doc, e)}
                  onContextMenu={e => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, doc }); }}
                  {...longPressFor(doc)}
                  onKeyDown={e => handleDocKeyDown(e, doc)}
                  tabIndex={0} aria-label={doc.name}
                  className={cn(
                    "group cursor-default select-none transition-colors border-b border-border/30 last:border-0 outline-none focus-visible:bg-primary/8",
                    isSel ? "bg-primary/15" : activeDoc === doc.id ? "bg-primary/10" : "hover:bg-secondary/50",
                  )}
                >
                  {batchMode && <td className="px-3 py-2"><SelectBox checked={isSel} /></td>}
                  <td className="px-3 py-2 max-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <FileTypeIcon ext={doc.fileType} size={13} />
                      <span className="truncate text-foreground" title={doc.name}>{doc.name}</span>
                    </span>
                  </td>
                  {withCategory && (
                    <td className="max-w-[190px] px-3 py-2 text-muted-foreground">
                      <span title={folders.find(f => f.id === doc.folderId)?.name} className="block truncate">{folders.find(f => f.id === doc.folderId)?.name}</span>
                    </td>
                  )}
                  <td className="px-3 py-2 text-muted-foreground">{fileLabel(doc.fileType)}</td>
                  <td className="px-3 py-2">{status ? <StatusBadge status={status} /> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-2 text-muted-foreground tabular-nums">
                    {doc.expirationDate ? formatMediumDate(doc.expirationDate) : "—"}
                  </td>
                  <td className="px-2 py-1.5"><span className="flex justify-end">{docQuickActions(doc)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderTimeline(docs: Document[], withCaption = false) {
    return (
      <div className="flex flex-col gap-4">
        {groupByExpiry(docs).map(({ bucket, docs: list }) => (
          <section key={bucket}>
            <div className="flex items-center gap-2 pb-1.5">
              <span aria-hidden="true" className={cn("w-2 h-2 rounded-full", BUCKET_DOT[bucket])} />
              <span className="text-xs font-semibold text-foreground">{BUCKET_LABELS[bucket]}</span>
              <span className="text-[10px] text-muted-foreground tabular-nums">{list.length}</span>
            </div>
            <div className="flex flex-col gap-1">
              {list.map(d => renderDocRow(d, withCaption ? folders.find(f => f.id === d.folderId)?.name : undefined))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const toolsProps: ToolsProps = {
    layout, onLayoutChange: setLayout,
    zoom, onZoom: dir => setZoom(z => nextZoom(z, dir)), onZoomReset: () => setZoom(1),
    theme, onThemeChange,
    onKits:    () => setShowKits(true),
    onBackup:  () => setShowBackup(true),
    onLog:     () => setShowLog(true),
    onAccount: () => setShowAccount(true),
  };

  // ── Render ────────────────────────────────────────────────
  return (
    <div
      className={cn("flex flex-col overflow-hidden bg-background text-foreground text-[13px] relative", isFileDragging && "drag-ring")}
      // Size-compensated zoom on web: the shell is laid out at 1/zoom of the
      // viewport then scaled back up, so content grows but the frame still fits
      // the window and the Tools & Settings row stays on screen at every scale.
      style={isTauri
        ? { height: "100dvh" }
        : {
            zoom, width: `calc(100vw / ${zoom})`, height: `calc(100dvh / ${zoom})`,
            paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)",
          }}
    >

      {/* Global drag-to-vault overlay */}
      {isFileDragging && (
        <div className="absolute inset-0 z-[9997] pointer-events-none bg-primary/5 dark:bg-primary/8" />
      )}

      {/* Context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          items={buildCtxItems(ctxMenu.doc)}
          onClose={() => setCtxMenu(null)}
        />
      )}

      {/* ── Title bar — Tauri only ──────────────────── */}
      {isTauri && (
        <div
          data-tauri-drag-region onMouseDown={dragTitle}
          className="h-8 flex items-center justify-between px-3 bg-background border-b border-border shrink-0 select-none"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          <div data-tauri-drag-region className="flex items-center gap-1.5 pointer-events-none">
            <TresorIcon size={13} className="text-primary" />
            <span className="text-xs font-semibold text-primary tracking-wider">Tresor</span>
          </div>
          <div className="flex gap-0.5" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
            <WinBtn onClick={minimizeWindow} label="Minimize"><Minus size={10} /></WinBtn>
            <WinBtn onClick={toggleMaximize} label={isMaximized ? "Restore" : "Maximize"}>
              {isMaximized ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </WinBtn>
            <WinBtn onClick={closeWindow} isClose label="Close"><X size={10} /></WinBtn>
          </div>
        </div>
      )}

      <OfflineBanner />

      {/* ── Classic layout: the original single-column vault ── */}
      {layout === "classic" && (
        <>
          {/* Profile strip */}
          <div data-tour="tour-profile" className="border-b border-border shrink-0 relative overflow-hidden">
            <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            <div className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(135deg, ${profile.color}28 0%, transparent 55%)` }} />
            <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full pointer-events-none blur-2xl" style={{ background: profile.color, opacity: 0.12 }} />
            <Button variant="ghost" size="icon"
              className="absolute top-3 right-3 h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-black/10 z-10"
              onClick={onSwitchProfile} title="Lock / switch profile" aria-label="Lock or switch profile"
            >
              <LogOut size={15} />
            </Button>

            <div className="relative px-4 pt-4 pb-3 flex items-center gap-4">
              <div className="relative shrink-0 w-[80px] h-[80px]">
                <svg className="absolute inset-0 w-full h-full" style={{ transform: "rotate(-90deg)" }} viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="36" fill="none" stroke={profile.color} strokeWidth="3.5" strokeOpacity={0.2} />
                  <circle
                    cx="40" cy="40" r="36" fill="none"
                    stroke={profile.color} strokeWidth="3.5" strokeLinecap="round"
                    strokeDasharray={226.2}
                    strokeDashoffset={226.2 * (1 - pct / 100)}
                    style={{ transition: "stroke-dashoffset 0.6s ease" }}
                  />
                </svg>
                <button onClick={() => avatarRef.current?.click()} title="Change photo" aria-label="Change profile photo"
                  className="absolute top-[6px] left-[6px] w-[68px] h-[68px] rounded-full flex items-center justify-center overflow-hidden cursor-pointer transition-opacity hover:opacity-80"
                  style={{ background: profile.color, boxShadow: `0 4px 16px ${profile.color}40` }}
                >
                  {profile.avatar
                    ? <img src={profile.avatar} alt="" className="w-full h-full object-cover" />
                    : <span className="text-2xl font-bold leading-none select-none" style={{ color: parseInt(profile.color.slice(1), 16) > 0x888888 ? "#000" : "#FFF" }}>
                        {initials(profile.name) || "?"}
                      </span>}
                </button>
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                {editingName ? (
                  <Input type="text" value={nameInput} autoFocus
                    onChange={e => setNameInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleNameSave(); if (e.key === "Escape") setEditingName(false); }}
                    onBlur={handleNameSave}
                    className="h-8 text-sm bg-background border-border"
                  />
                ) : (
                  <button onClick={() => { setNameInput(profile.name); setEditingName(true); }}
                    aria-label="Edit profile name"
                    className="bg-transparent border-none text-xl font-bold text-foreground cursor-pointer p-0 touch:min-h-[44px] text-left truncate hover:text-primary transition-colors leading-tight"
                  >
                    {profile.name}
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: `${profile.color}25`, color: profile.color }}>
                    {documents.length} file{documents.length !== 1 ? "s" : ""}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{profile.password ? "🔒 Password-protected" : "Personal Vault"}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold" style={{ color: profile.color }}>{pct}%</span>
                  <span className="text-[10px] text-muted-foreground">·</span>
                  <span className="text-[10px] text-muted-foreground">{attached}/{folders.length} categories filled</span>
                </div>
              </div>
            </div>
          </div>

          {/* Health summary strip */}
          <div data-tour="tour-health" className="grid grid-cols-4 divide-x divide-border border-b border-border bg-card shrink-0">
            {([
              { value: expiredCount,  label: "Expired",     cls: expiredCount > 0 ? "text-red-800 dark:text-red-400" : "text-muted-foreground",     filter: "archive" as DocStatus },
              { value: expiringCount, label: "Expiring",    cls: expiringCount > 0 ? "text-yellow-800 dark:text-yellow-400" : "text-muted-foreground", filter: "warning" as DocStatus },
              { value: missingCount,  label: "Not started", cls: "text-muted-foreground",                                          filter: null },
              { value: attached,      label: "Attached",    cls: attached > 0 ? "text-primary" : "text-muted-foreground",          filter: null },
            ]).map(({ value, label, cls, filter }) => {
              const inner = (
                <>
                  <span className={cn("text-lg font-bold leading-none", cls)}>{value}</span>
                  <span className="text-[9px] text-muted-foreground uppercase tracking-widest">{label}</span>
                </>
              );
              // Expired / Expiring map 1:1 onto document status filters, so the
              // numbers double as filter toggles; the category-level stats don't.
              return filter ? (
                <button
                  key={label}
                  onClick={() => setStatusFilter(f => f === filter ? null : filter)}
                  aria-label={`Show ${label.toLowerCase()} documents`}
                  aria-pressed={statusFilter === filter}
                  className={cn(
                    "flex flex-col items-center justify-center py-2 gap-0.5 select-none border-0 bg-transparent cursor-pointer transition-colors",
                    statusFilter === filter ? "bg-primary/10" : "hover:bg-secondary/50",
                  )}
                >
                  {inner}
                </button>
              ) : (
                <div key={label} className="flex flex-col items-center justify-center py-2 gap-0.5 select-none">
                  {inner}
                </div>
              );
            })}
          </div>

          {/* Toolbar */}
          <div data-tour="tour-toolbar" className="h-[30px] touch:h-auto touch:py-1.5 bg-background border-b border-border px-3 shrink-0 flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase select-none">Documents</span>
            <div className="flex gap-0.5 touch:gap-1">
              <SyncStatusIndicator />
              <IconBtn onClick={() => setDocSort(nextDocSort(docSort))} tooltip={`Sort: ${docSortLabel(docSort)} — click to change`}>
                <ArrowUpDown size={14} className={!sameSort(docSort, DEFAULT_SORT) ? "text-primary" : undefined} />
              </IconBtn>
              <ZoomControl zoom={zoom} onZoom={dir => setZoom(z => nextZoom(z, dir))} onReset={() => setZoom(1)} />
              <LayoutPicker layout={layout} onLayoutChange={setLayout} />
              <ThemePicker theme={theme} onThemeChange={onThemeChange} />
              <IconBtn onClick={() => setShowBackup(true)} tooltip="Backup / Restore"><Archive size={14} /></IconBtn>
              <IconBtn onClick={() => setShowKits(true)} tooltip="Document Kits"><Package size={14} /></IconBtn>
              <IconBtn onClick={() => setShowLog(true)} tooltip="Activity Log"><History size={14} /></IconBtn>
              <IconBtn onClick={() => setShowAccount(true)} tooltip="Account Settings"><Cloud size={14} /></IconBtn>
              <IconBtn onClick={() => { setBatchMode(b => !b); setSelected(new Set()); }} tooltip={batchMode ? "Exit select mode (Esc)" : "Select multiple (Ctrl+B)"}>
                {batchMode ? <CheckSquare size={14} className="text-primary" /> : <Square size={14} />}
              </IconBtn>
              <IconBtn onClick={() => setShowNewCategory(true)} tooltip="Add custom category"><FolderPlus size={14} /></IconBtn>
            </div>
          </div>

          {/* Search */}
          <div data-tour="tour-search" className="px-2.5 py-2 bg-card border-b border-border shrink-0">
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input ref={searchRef} type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder={isTauri ? "Search by name, tag, or document number… (Ctrl+F)" : "Search by name, tag, or document number… ( / )"}
                  className="h-7 pl-7 pr-7 text-xs bg-secondary border-border rounded-md"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} aria-label="Clear search" className="tap absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer bg-transparent border-none p-0 flex items-center">
                    <X size={12} />
                  </button>
                )}
              </div>
              {/* Status filters — bare dots with hover tooltips on desktop; labeled
                  chips on touch, where tooltips never appear */}
              <div className="flex items-center gap-1.5 shrink-0">
                {(["active", "warning", "archive"] as const).map(s => {
                  const isOn  = statusFilter === s;
                  const label = s === "active" ? "Active" : s === "warning" ? "Expiring" : "Expired";
                  return (
                    <Tooltip key={s}>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => setStatusFilter(f => f === s ? null : s)}
                          aria-label={`Filter: ${label}`}
                          aria-pressed={isOn}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-full border-0 bg-transparent transition cursor-pointer p-0",
                            "touch:h-[44px] touch:px-2.5 touch:rounded-md touch:border",
                            isOn
                              ? "touch:border-primary/50 touch:bg-primary/10"
                              : "touch:border-border/60 touch:bg-secondary/40",
                            !isOn && statusFilter !== null && "opacity-40",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "w-3 h-3 rounded-full transition",
                              s === "active"  ? "bg-green-500" :
                              s === "warning" ? "bg-yellow-500" : "bg-muted-foreground/50",
                              isOn
                                ? "ring-2 ring-offset-1 ring-offset-card scale-110 " + (s === "active" ? "ring-green-500" : s === "warning" ? "ring-yellow-500" : "ring-muted-foreground")
                                : statusFilter === null ? "opacity-70" : undefined,
                            )}
                          />
                          <span className="hidden touch:inline text-[10px] font-medium text-foreground/80">{label}</span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="text-[10px]">
                        {s === "active" ? "Active (>30 days)" : s === "warning" ? "Expiring soon (≤30 days)" : "Expired"}
                        {isOn && " — click to clear"}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>

          {urgentDocs.length > 0 && !urgentBannerDismissed && (
            <UrgentBanner docs={urgentDocs} onDismiss={() => setUrgentBannerDismissed(true)} className="mx-2.5 my-1.5" />
          )}

          {/* Document vault — accordion folders */}
          <div data-tour="tour-vault" className="flex-1 min-h-0 overflow-y-auto bg-background">
            {isSearching ? (
              <div className="p-2 flex flex-col gap-1">
                <div className="flex items-center gap-2 px-2 py-1">
                  <p className="text-[11px] text-muted-foreground">{searchResults.length} result{searchResults.length !== 1 ? "s" : ""}</p>
                  {statusFilter && (
                    <span className={cn("text-[9px] font-semibold px-1.5 py-0.5 rounded border shrink-0", STATUS_BADGE[statusFilter].cls)}>
                      {STATUS_BADGE[statusFilter].label}
                    </span>
                  )}
                </div>
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
                    <p className="text-xs text-muted-foreground">
                      {searchQuery.trim()
                        ? `No documents match “${searchQuery.trim()}”${statusFilter ? " with this status" : ""}.`
                        : `No ${STATUS_BADGE[statusFilter!].label.toLowerCase()} documents.`}
                    </p>
                    <Button
                      size="sm" variant="outline" className="h-6 text-[11px] px-2 border-border"
                      onClick={() => { setSearchQuery(""); setStatusFilter(null); }}
                    >
                      Clear search &amp; filters (Esc)
                    </Button>
                  </div>
                ) : searchResults.map(doc => renderDocRow(doc, folders.find(f => f.id === doc.folderId)?.name))}
              </div>
            ) : (
              <div className="p-2.5 flex flex-col gap-1.5">
                {showNewCategory && (
                  <div className="rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5 flex items-center gap-2">
                    <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0"><FolderPlus size={17} /></div>
                    <Input ref={newCategoryRef} type="text" value={newCategoryName}
                      onChange={e => setNewCategoryName(e.target.value.slice(0, MAX_NAME_LENGTH))}
                      onKeyDown={e => { if (e.key === "Enter") handleCreateCategory(); if (e.key === "Escape") { setShowNewCategory(false); setNewCategoryName(""); } }}
                      onBlur={handleCreateCategory} maxLength={MAX_NAME_LENGTH}
                      placeholder="Category name…" className="flex-1 h-7 text-xs bg-background border-border"
                    />
                  </div>
                )}

                {(() => {
                  const filled = categories.filter(c => c.docs.length > 0);
                  const empty  = categories.filter(c => c.docs.length === 0);

                  function renderRow({ folder, docs, Icon }: { folder: Folder; docs: Document[]; Icon: React.ElementType }) {
                    const isOpen      = expanded.has(folder.id);
                    const isFilled    = docs.length > 0;
                    const isDragOver  = dragOverFolderId === folder.id;
                    const hasExpired  = docs.some(d => docStatus(d.expirationDate) === "archive");
                    const hasWarning  = docs.some(d => docStatus(d.expirationDate) === "warning");

                    const iconCls = hasExpired ? "bg-red-500/15 text-red-800 dark:text-red-400"
                      : hasWarning ? "bg-yellow-500/15 text-yellow-800 dark:text-yellow-400"
                      : isFilled   ? "bg-primary/15 text-primary"
                      : "bg-secondary text-muted-foreground";

                    const subText = hasExpired ? "Document expired!"
                      : hasWarning ? "Expiring soon"
                      : isFilled   ? `${docs.length} file${docs.length !== 1 ? "s" : ""}`
                      : "Not started";

                    const subCls = hasExpired ? "text-red-800 dark:text-red-400" : hasWarning ? "text-yellow-800 dark:text-yellow-400" : "text-muted-foreground";

                    return (
                      <div key={folder.id}
                        className={cn(
                          "rounded-xl border overflow-hidden transition",
                          isDragOver ? "border-primary/60 shadow-[0_0_0_2px] shadow-primary/20" : "border-border/40",
                        )}
                        onDragOver={e => { if (e.dataTransfer.types.includes("Files") || isDocDrag(e)) { e.preventDefault(); setDragOverFolderId(folder.id); dragOverFolderIdRef.current = folder.id; } }}
                        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) { setDragOverFolderId(null); dragOverFolderIdRef.current = null; } }}
                        onDrop={e => handleFolderDrop(e, folder.id)}
                      >
                        {/* Category header row */}
                        <div
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 cursor-default select-none transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary",
                            isOpen ? "bg-secondary/70" : isDragOver ? "bg-primary/8" : "bg-card hover:bg-secondary/50",
                          )}
                          onClick={() => { if (isFilled) { toggle(folder.id); } else { openAddForFolder(folder.id); } }}
                          onKeyDown={e => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (isFilled) { toggle(folder.id); } else { openAddForFolder(folder.id); }
                            }
                          }}
                          tabIndex={0} role="button"
                          aria-expanded={isOpen}
                        >
                          <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors", iconCls)}>
                            <Icon size={17} />
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground leading-snug truncate">{folder.name}</p>
                            <p className={cn("text-[11px]", subCls)}>{subText}</p>
                          </div>

                          {isFilled
                            ? <CheckCircle2 size={15} className={cn("shrink-0", hasExpired ? "text-red-800 dark:text-red-400" : hasWarning ? "text-yellow-800 dark:text-yellow-400" : "text-primary")} />
                            : <div className="w-3.5 h-3.5 rounded-full border border-border/60 shrink-0" />}

                          <button
                            onClick={e => { e.stopPropagation(); openAddForFolder(folder.id); }}
                            aria-label={`Add file to ${folder.name}`}
                            className="w-8 h-8 touch:w-[44px] touch:h-[44px] rounded-lg flex items-center justify-center border-none bg-transparent text-muted-foreground hover:text-primary hover:bg-primary/15 transition-colors shrink-0 cursor-pointer"
                          >
                            <Plus size={14} />
                          </button>

                          <button
                            onClick={e => { e.stopPropagation(); handleDeleteFolder(folder.id, folder.name, docs.length); }}
                            aria-label={`Delete ${folder.name}`}
                            className="w-8 h-8 touch:w-[44px] touch:h-[44px] rounded-lg flex items-center justify-center border-none bg-transparent text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0 cursor-pointer"
                            title="Delete folder"
                          >
                            <Trash2 size={13} />
                          </button>

                          {isFilled && (
                            <ChevronDownLucide size={14} className={cn("text-muted-foreground shrink-0 transition-transform", isOpen && "rotate-180")} />
                          )}
                        </div>

                        {/* Empty state drop zone */}
                        {!isFilled && (
                          <div className={cn(
                            "border-t border-dashed transition overflow-hidden",
                            isDragOver ? "border-primary/50 max-h-20" : "border-border/30 max-h-0",
                          )}>
                            <div className="flex items-center justify-center gap-2 py-3 text-primary">
                              <UploadCloud size={15} />
                              <span className="text-xs font-medium">Drop file here</span>
                            </div>
                          </div>
                        )}

                        {/* Static empty hint (always visible for empty folders) */}
                        {!isFilled && !isDragOver && (
                          <div className="border-t border-dashed border-border/40 px-4 py-3">
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <UploadCloud size={13} />
                              <span className="text-[10px]">Drag a file here or press <kbd className="text-[9px] px-1 py-0.5 rounded bg-secondary border border-border/60">+</kbd> to add</span>
                            </div>
                          </div>
                        )}

                        {/* Expanded file list */}
                        {isOpen && (
                          <div className="border-t border-border/40 bg-secondary/20 p-1 flex flex-col gap-0.5">
                            {docs.map(doc => renderDocRow(doc))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <>
                      {filled.length > 0 && (
                        <>
                          <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase px-1 pt-0.5 pb-0.5 select-none">With Files</p>
                          {filled.map(renderRow)}
                        </>
                      )}
                      {empty.length > 0 && (
                        <>
                          <p className={cn("text-[10px] font-semibold tracking-widest text-muted-foreground uppercase px-1 pb-0.5 select-none", filled.length > 0 ? "pt-3" : "pt-0.5")}>
                            Not Started
                          </p>
                          {empty.map(renderRow)}
                        </>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {exportError && (
            <ExportErrorBanner message={exportError} onDismiss={() => setExportError(null)} className="mx-2.5 mb-1" />
          )}

          {/* Status / Batch bar */}
          {batchMode && selected.size > 0 ? (
            <div className="h-[34px] flex items-center justify-between px-3 bg-primary/10 border-t border-primary/30 shrink-0 gap-2">
              <span className="text-[11px] text-primary font-medium">{selected.size} selected</span>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 border-border" onClick={() => { setBatchMode(false); setSelected(new Set()); }}>Cancel</Button>
                <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 border-border" onClick={handleBatchExport} title={mergeableCount === 0 ? "No PDF or image files selected" : "Merge to PDF"} disabled={mergeableCount === 0 || isExporting} aria-label="Merge selected files to PDF">
                  <FileDown size={11} className="mr-1" /> {isExporting ? "Exporting…" : "PDF"}
                </Button>
                <Button size="sm" className="h-6 text-[10px] px-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground border-none" onClick={handleBatchDelete} disabled={isDeleting}>
                  {isDeleting ? "Deleting…" : `Delete ${selected.size}`}
                </Button>
              </div>
            </div>
          ) : (
            <div className="h-[22px] flex items-center justify-between px-3 bg-background border-t border-border shrink-0">
              <span className="text-[11px] text-muted-foreground">{attached} / {folders.length} attached</span>
              <span className="text-[10px] font-medium text-primary tracking-widest">Tresor</span>
            </div>
          )}
        </>
      )}

      {/* ── Workspace: sidebar + content pane (cards / list) ── */}
      {layout !== "classic" && (
      <div className="flex-1 min-h-0 flex relative">

        {/* Mobile drawer backdrop */}
        {sidebarOpen && (
          <div className="absolute inset-0 z-40 bg-black/40 sm:hidden" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
        )}

        {/* ── Sidebar ─────────────────────────────── */}
        <aside inert={isPhone && !sidebarOpen} className={cn(
          "w-[238px] max-sm:w-[min(86vw,330px)] shrink-0 flex flex-col border-r border-border bg-card",
          "max-sm:absolute max-sm:inset-y-0 max-sm:left-0 max-sm:z-50 max-sm:transition-transform",
          sidebarOpen ? "max-sm:shadow-2xl" : "max-sm:-translate-x-full",
        )}>
          {/* Profile card */}
          <div data-tour="tour-profile" className="relative px-3 py-3 border-b border-border overflow-hidden shrink-0">
            <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            <div className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(160deg, ${profile.color}22 0%, transparent 60%)` }} />
            <Button variant="ghost" size="icon"
              className="absolute top-1.5 right-1.5 h-7 w-7 text-muted-foreground hover:text-foreground z-10"
              onClick={onSwitchProfile} title="Lock / switch profile" aria-label="Lock or switch profile"
            >
              <LogOut size={13} />
            </Button>

            <div className="relative flex items-center gap-3">
              {/* Avatar with completion ring */}
              <div className="relative shrink-0 w-[52px] h-[52px]">
                <svg className="absolute inset-0 w-full h-full" style={{ transform: "rotate(-90deg)" }} viewBox="0 0 52 52">
                  <circle cx="26" cy="26" r="23.5" fill="none" stroke={profile.color} strokeWidth="3" strokeOpacity={0.2} />
                  <circle
                    cx="26" cy="26" r="23.5" fill="none"
                    stroke={profile.color} strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={147.7}
                    strokeDashoffset={147.7 * (1 - pct / 100)}
                    style={{ transition: "stroke-dashoffset 0.6s ease" }}
                  />
                </svg>
                <button onClick={() => avatarRef.current?.click()} title="Change photo" aria-label="Change profile photo"
                  className="absolute top-[5px] left-[5px] w-[42px] h-[42px] rounded-full flex items-center justify-center overflow-hidden cursor-pointer transition-opacity hover:opacity-80"
                  style={{ background: profile.color }}
                >
                  {profile.avatar
                    ? <img src={profile.avatar} alt="" className="w-full h-full object-cover" />
                    : <span className="text-base font-bold leading-none select-none" style={{ color: parseInt(profile.color.slice(1), 16) > 0x888888 ? "#000" : "#FFF" }}>
                        {initials(profile.name) || "?"}
                      </span>}
                </button>
              </div>

              <div className="flex-1 min-w-0">
                {editingName ? (
                  <Input type="text" value={nameInput} autoFocus
                    onChange={e => setNameInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleNameSave(); if (e.key === "Escape") setEditingName(false); }}
                    onBlur={handleNameSave}
                    className="h-7 text-xs bg-background border-border"
                  />
                ) : (
                  <button onClick={() => { setNameInput(profile.name); setEditingName(true); }}
                    aria-label="Edit profile name" title={`${profile.name} (click to rename)`}
                    className="bg-transparent border-none text-sm font-semibold text-foreground cursor-pointer p-0 touch:min-h-[44px] text-left truncate hover:text-primary transition-colors leading-tight block max-w-[calc(100%-28px)]"
                  >
                    {profile.name}
                  </button>
                )}
                <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                  {documents.length} file{documents.length !== 1 ? "s" : ""} · {profile.password ? "🔒 Password-protected" : "Personal Vault"}
                </p>
                <p className="text-[10px] truncate mt-0.5">
                  <span className="font-semibold" style={{ color: profile.color }}>{pct}%</span>
                  <span className="text-muted-foreground"> · {attached}/{folders.length} categories filled</span>
                </p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav data-tour="tour-sidebar" className="flex-1 min-h-0 overflow-y-auto px-2 py-2">
            <button
              onClick={() => { setView("all"); setSidebarOpen(false); }}
              aria-current={view === "all" ? "page" : undefined}
              className={cn(
                "flex w-full items-center gap-2.5 h-9 touch:h-[44px] px-2 rounded-lg text-left text-xs transition-colors cursor-pointer border-none",
                view === "all" ? "bg-primary/15 text-primary font-semibold" : "bg-transparent text-foreground hover:bg-secondary",
              )}
            >
              <LayoutGrid size={15} className="shrink-0" />
              <span className="flex-1 truncate">All Documents</span>
              <span className={cn("text-[10px] tabular-nums", view === "all" ? "text-primary" : "text-muted-foreground")}>{documents.length}</span>
            </button>

            <div className="flex items-center justify-between px-2 pt-3 pb-1">
              <p className="text-[9px] font-semibold tracking-widest text-muted-foreground uppercase select-none">Categories</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button onClick={() => setShowNewCategory(true)} aria-label="Add custom category"
                    className="w-5 h-5 touch:w-[44px] touch:h-[44px] rounded flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 bg-transparent border-none cursor-pointer transition-colors">
                    <FolderPlus size={12} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Add custom category</TooltipContent>
              </Tooltip>
            </div>

            {showNewCategory && (
              <div className="px-1 pb-1.5">
                <Input ref={newCategoryRef} type="text" value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value.slice(0, MAX_NAME_LENGTH))}
                  onKeyDown={e => { if (e.key === "Enter") handleCreateCategory(); if (e.key === "Escape") { setShowNewCategory(false); setNewCategoryName(""); } }}
                  onBlur={handleCreateCategory} maxLength={MAX_NAME_LENGTH}
                  placeholder="Category name…" className="h-7 text-xs bg-background border-primary/40"
                />
              </div>
            )}

            {categories.map(({ folder, docs, hue, Icon }) => {
              const isActive   = view === folder.id;
              const hasExpired = docs.some(d => docStatus(d.expirationDate) === "archive");
              const hasWarning = docs.some(d => docStatus(d.expirationDate) === "warning");
              const isDragOver = dragOverFolderId === folder.id;
              return (
                <div key={folder.id} className="relative group">
                  <button
                    onClick={() => { setView(folder.id); setSidebarOpen(false); }}
                    onDragOver={e => { if (e.dataTransfer.types.includes("Files") || isDocDrag(e)) { e.preventDefault(); setDragOverFolderId(folder.id); dragOverFolderIdRef.current = folder.id; } }}
                    onDragLeave={() => { setDragOverFolderId(null); dragOverFolderIdRef.current = null; }}
                    onDrop={e => handleFolderDrop(e, folder.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 h-9 touch:h-[44px] px-2 rounded-lg text-left text-xs transition-colors cursor-pointer border",
                      isDragOver ? "border-primary/60 bg-primary/10 text-primary"
                        : isActive ? "border-transparent bg-primary/15 text-primary font-semibold"
                        : cn("border-transparent bg-transparent hover:bg-secondary", docs.length === 0 ? "text-muted-foreground" : "text-foreground"),
                    )}
                  >
                    <span style={hueStyle(hue)} className={cn("shrink-0", !isActive && !isDragOver && "cat-ink")}><Icon size={15} /></span>
                    <span title={folder.name} className="flex-1 truncate">{folder.name}</span>
                    {(hasExpired || hasWarning) && (
                      <span aria-hidden="true" className={cn("w-1.5 h-1.5 rounded-full shrink-0", hasExpired ? "bg-red-500" : "bg-yellow-500")} />
                    )}
                    <span className={cn(
                      "text-[10px] tabular-nums shrink-0 transition-opacity group-hover:opacity-0",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}>
                      {docs.length || "–"}
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeleteFolder(folder.id, folder.name, docs.length)}
                    aria-label={`Delete ${folder.name}`} title={`Delete ${folder.name}`}
                    className="touch:hidden absolute right-1.5 top-1/2 -translate-y-1/2 w-[26px] h-[26px] rounded flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 bg-transparent border-none cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </nav>

          {/* Tools & settings — one group so the sidebar stays focused on navigation */}
          <div data-tour="tour-tools" className="max-sm:hidden shrink-0 border-t border-border px-2 py-2 flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <ToolsMenu {...toolsProps} />
            </div>
            <SyncStatusIndicator />
          </div>
        </aside>

        {/* ── Content pane ────────────────────────── */}
        <main
          className="flex-1 min-w-0 flex flex-col relative"
          onDragOver={e => { if (activeCategory && (e.dataTransfer.types.includes("Files") || isDocDrag(e))) { e.preventDefault(); setDragOverFolderId(activeCategory.folder.id); dragOverFolderIdRef.current = activeCategory.folder.id; } }}
          onDragLeave={e => { if (activeCategory && !e.currentTarget.contains(e.relatedTarget as Node)) { setDragOverFolderId(null); dragOverFolderIdRef.current = null; } }}
          onDrop={e => { if (activeCategory) handleFolderDrop(e, activeCategory.folder.id); }}
        >
          {/* Header */}
          <header className="shrink-0 border-b border-border bg-background px-4 pt-3 pb-2.5 flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              {activeCategory && (
                <button onClick={() => setView("all")} aria-label="Back to all documents"
                  className="sm:hidden -ml-[12px] -mr-[8px] w-[44px] h-[44px] flex items-center justify-center text-foreground bg-transparent border-none cursor-pointer shrink-0">
                  <ChevronLeft size={24} />
                </button>
              )}
              <div className="flex-1 min-w-0">
                <h1 className="font-display text-[18px] max-sm:text-[27px] max-sm:tracking-[-0.02em] font-bold text-foreground leading-tight truncate">
                  {activeCategory ? activeCategory.folder.name : "All Documents"}
                </h1>
                <p className="text-[11px] max-sm:text-[13px] text-muted-foreground truncate">
                  {activeCategory
                    ? `${activeCategory.docs.length} file${activeCategory.docs.length !== 1 ? "s" : ""} in this category`
                    : `${documents.length} file${documents.length !== 1 ? "s" : ""} · ${attached}/${folders.length} categories filled${missingCount > 0 && !isPhone ? ` · ${missingCount} not started` : ""}`}
                </p>
              </div>
              <span className="sm:hidden"><SyncStatusIndicator /></span>
              {activeCategory && (
                <button onClick={() => handleDeleteFolder(activeCategory.folder.id, activeCategory.folder.name, activeCategory.docs.length)}
                  aria-label={`Delete the ${activeCategory.folder.name} category`}
                  className="hidden touch:flex w-[44px] h-[44px] items-center justify-center text-muted-foreground bg-transparent border-none cursor-pointer shrink-0">
                  <Trash2 size={18} />
                </button>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" variant={batchMode ? "default" : "outline"}
                    className="h-8 touch:h-[44px] text-xs max-sm:text-[14px] max-sm:rounded-full max-sm:px-[16px] gap-1.5 px-2.5 border-border shrink-0"
                    onClick={() => { setBatchMode(b => !b); setSelected(new Set()); }} aria-pressed={batchMode}>
                    {isPhone ? null : batchMode ? <CheckSquare size={13} /> : <Square size={13} />} {isPhone && batchMode ? "Done" : "Select"}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{batchMode ? "Exit select mode (Esc)" : "Select multiple (Ctrl+B)"}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" data-tour="tour-add" className="hidden sm:inline-flex h-8 text-xs gap-1.5 px-3 shrink-0"
                    onClick={openAdd}>
                    <Plus size={14} /> Add Document
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Add a document (Ctrl+N)</TooltipContent>
              </Tooltip>
            </div>

            <div data-tour="tour-search" className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[180px] max-sm:basis-full">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input ref={searchRef} type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder={isPhone ? "Search name, tag or number" : isTauri ? "Search name, tag, or document number… (Ctrl+F)" : "Search name, tag, or document number… ( / )"}
                  className="h-8 touch:h-[44px] pl-8 pr-7 text-xs bg-secondary border-border rounded-lg"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} aria-label="Clear search"
                    className="tap absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer bg-transparent border-none p-0 flex items-center">
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Status filters double as live counts. On phones they share one swipeable row. */}
              <div className="contents max-sm:flex max-sm:items-center max-sm:gap-2 max-sm:overflow-x-auto max-sm:no-scrollbar max-sm:-mx-4 max-sm:px-4 max-sm:w-[calc(100%+2rem)]">
              {([
                { id: "active"  as DocStatus, label: "Active",   count: activeCount,   dot: "bg-green-500",  on: "bg-green-500/15 border-green-500/40 text-green-800 dark:text-green-400" },
                { id: "warning" as DocStatus, label: "Expiring", count: expiringCount, dot: "bg-yellow-500", on: "bg-yellow-500/15 border-yellow-500/40 text-yellow-800 dark:text-yellow-400" },
                { id: "archive" as DocStatus, label: "Expired",  count: expiredCount,  dot: "bg-red-500",    on: "bg-red-500/15 border-red-500/40 text-red-800 dark:text-red-400" },
              ]).map(({ id, label, count, dot, on }) => {
                const isOn = statusFilter === id;
                return (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>
                      <button onClick={() => setStatusFilter(f => f === id ? null : id)}
                        aria-pressed={isOn} aria-label={`Filter: ${label} ${count}`}
                        className={cn(
                          "flex items-center gap-1.5 h-8 touch:h-[44px] px-2.5 max-sm:px-[14px] rounded-full border text-[11px] max-sm:text-[13px] font-medium transition-colors cursor-pointer shrink-0",
                          isOn ? on : "border-border/70 bg-transparent text-muted-foreground hover:bg-secondary",
                        )}
                      >
                        <span aria-hidden="true" className={cn("w-2 h-2 rounded-full", dot)} />
                        {label}
                        {" "}<span className="tabular-nums">{count}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="text-[10px]">
                      {id === "active" ? "Valid for more than 30 days" : id === "warning" ? "Expiring within 30 days" : "Past their expiration date"}
                      {isOn && " — click to clear"}
                    </TooltipContent>
                  </Tooltip>
                );
              })}

              <Select value={serializeSort(docSort)} onValueChange={v => setDocSort(parseSort(v))}>
                <SelectTrigger size="sm" aria-label={`Sort: ${docSortLabel(docSort)}`}
                  className="h-8 touch:h-[44px] w-[148px] max-sm:w-auto max-sm:text-[13px] max-sm:rounded-full max-sm:px-[14px] shrink-0 text-xs rounded-lg border-border bg-transparent shadow-none gap-1.5">
                  <ArrowUpDown size={12} className="text-muted-foreground shrink-0" />
                  <span className="truncate">{docSortLabel(docSort)}</span>
                </SelectTrigger>
                <SelectContent>
                  {DOC_SORTS.map(({ sort, label }) => (
                    <SelectItem key={serializeSort(sort)} value={serializeSort(sort)} className="text-xs">{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>
            </div>
          </header>

          {urgentDocs.length > 0 && !urgentBannerDismissed && (
            <UrgentBanner docs={urgentDocs} onDismiss={() => setUrgentBannerDismissed(true)} className="mx-4 mt-2.5" />
          )}

          {/* ── Documents ──────────────────────────── */}
          <div data-tour="tour-grid" className={cn(
            "flex-1 min-h-0 overflow-y-auto px-4 py-3",
            activeCategory && dragOverFolderId === activeCategory.folder.id && "bg-primary/5",
          )}>
            {isSearching ? (
              <>
                <div className="flex items-center gap-2 pb-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    {searchResults.length} result{searchResults.length !== 1 ? "s" : ""}{searchQuery.trim() ? ` for “${searchQuery.trim()}”` : ""}
                  </p>
                  {statusFilter && (
                    <span className={cn("text-[9px] font-semibold px-1.5 py-0.5 rounded border shrink-0", STATUS_BADGE[statusFilter].cls)}>
                      {STATUS_BADGE[statusFilter].label}
                    </span>
                  )}
                  <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2 text-muted-foreground ml-auto"
                    onClick={() => { setSearchQuery(""); setStatusFilter(null); }}>
                    {isPhone ? "Clear" : "Clear (Esc)"}
                  </Button>
                </div>
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-2 py-10 text-center">
                    <Search size={20} className="text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">
                      {searchQuery.trim()
                        ? `No documents match “${searchQuery.trim()}”${statusFilter ? " with this status" : ""}.`
                        : `No ${STATUS_BADGE[statusFilter!].label.toLowerCase()} documents.`}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Try a different name, tag, or document number.</p>
                  </div>
                ) : layout === "table" ? renderDocTable(searchResults, true)
                  : layout === "timeline" ? renderTimeline(searchResults, true)
                  : renderDocs(searchResults, true)}
              </>
            ) : activeCategory ? (
              activeCategory.docs.length === 0 ? (
                <button
                  onClick={() => openAddForFolder(activeCategory.folder.id)}
                  className={cn(
                    "w-full h-full min-h-[240px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-3 cursor-pointer bg-transparent transition-colors",
                    dragOverFolderId === activeCategory.folder.id
                      ? "border-primary/70 bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  <UploadCloud size={28} />
                  <span className="text-sm font-medium">No files in {activeCategory.folder.name} yet</span>
                  <span className="text-xs max-sm:text-[14px]">{isPhone ? "Tap to scan or choose a file" : "Drag a file here from File Explorer, or click to add one"}</span>
                </button>
              ) : layout === "table" ? renderDocTable(activeCategory.docs, false)
                : layout === "timeline" ? renderTimeline(activeCategory.docs)
                : renderDocs(activeCategory.docs)
            ) : (
              <div className="flex flex-col gap-4">
                {layout === "table" ? (documents.length > 0 && renderDocTable(allDocs, true))
                : layout === "timeline" ? renderTimeline(allDocs, true)
                : phoneList ? (documents.length > 0 && renderPhoneList(allDocs, true))
                : <div className={layout === "cards" ? "flex flex-wrap gap-x-[20px] gap-y-4" : "flex flex-col gap-4"}>
                {categories.filter(c => c.docs.length > 0).map(({ folder, docs, hue, Icon }) => (
                  <section key={folder.id} style={layout === "cards" ? cardSectionWidth(docs.length) : undefined}>
                    <button onClick={() => setView(folder.id)} aria-label={`Open ${folder.name}`}
                      className="group flex items-center gap-2 pb-1.5 touch:min-h-[44px] bg-transparent border-none cursor-pointer text-left w-full">
                      <span style={hueStyle(hue)} className="cat-ink cat-tint flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px]"><Icon size={13} /></span>
                      <span title={folder.name} className="min-w-0 truncate text-xs font-semibold text-foreground">{folder.name}</span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">{docs.length}</span>
                      <ChevronRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                    {renderDocs(docs)}
                  </section>
                ))}
                </div>}

                {categories.some(c => c.docs.length === 0) && (
                  <section>
                    {phoneList
                      ? <h2 className="pt-[8px] pb-[12px] text-[16px] font-semibold text-foreground">Still to add</h2>
                      : <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase pb-1.5 select-none">Not started</p>}
                    <div className={phoneList ? "flex flex-wrap gap-[8px]" : layout === "cards"
                      ? "grid gap-2 grid-cols-[repeat(auto-fill,minmax(170px,1fr))]"
                      : "flex flex-col gap-1"}>
                      {categories.filter(c => c.docs.length === 0).map(({ folder, hue, Icon }) => {
                        const isDragOver = dragOverFolderId === folder.id;
                        return (
                          <button key={folder.id}
                            onClick={() => openAddForFolder(folder.id)}
                            onDragOver={e => { if (e.dataTransfer.types.includes("Files") || isDocDrag(e)) { e.preventDefault(); setDragOverFolderId(folder.id); dragOverFolderIdRef.current = folder.id; } }}
                            onDragLeave={() => { setDragOverFolderId(null); dragOverFolderIdRef.current = null; }}
                            onDrop={e => handleFolderDrop(e, folder.id)}
                            aria-label={`Add file to ${folder.name}`}
                            className={cn(
                              "border border-dashed transition-colors cursor-pointer bg-transparent touch:min-h-[44px]",
                              phoneList ? "flex min-h-[44px] items-center gap-[8px] rounded-full px-[14px]"
                                : layout === "cards"
                                ? "flex flex-col items-center justify-center gap-1.5 px-3 py-4 rounded-xl text-center"
                                : "flex items-center gap-2.5 px-3 py-2 rounded-lg text-left",
                              isDragOver
                                ? "border-primary/70 bg-primary/8 text-primary"
                                : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground hover:bg-secondary/40",
                            )}
                          >
                            <span style={hueStyle(hue)} className="cat-ink shrink-0"><Icon size={phoneList ? 16 : layout === "cards" ? 18 : 14} /></span>
                            <span className={cn("text-[11px] max-sm:text-[14px] font-medium leading-tight", layout !== "cards" && "flex-1 truncate")}>{folder.name}</span>
                            {!phoneList && <span className="text-[9px] flex items-center gap-1 shrink-0"><Plus size={9} /> {isPhone ? "Add" : "Add or drop a file"}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>

          {exportError && (
            <ExportErrorBanner message={exportError} onDismiss={() => setExportError(null)} className="mx-4 mb-2" />
          )}

          {/* ── Floating batch action bar ──────────── */}
          {batchMode && (
            <div className={cn(
              "z-30 flex items-center gap-2.5 bg-card border-border",
              isPhone
                ? "shrink-0 flex-wrap border-t px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]"
                : "absolute bottom-4 left-1/2 -translate-x-1/2 pl-4 pr-2 py-2 rounded-2xl border shadow-xl shadow-black/20",
            )}>
              <span className="text-xs font-medium text-foreground whitespace-nowrap max-sm:w-full max-sm:text-[15px]">
                {selected.size > 0 ? `${selected.size} selected` : isPhone ? "Tap the documents you want" : "Click documents to select"}
              </span>
              <Button size="sm" variant="outline" className="h-7 text-[11px] px-2.5 border-border max-sm:h-[48px] max-sm:flex-1 max-sm:text-[15px]"
                onClick={handleBatchExport}
                title={mergeableCount === 0 ? "Select PDF or image files to merge" : "Merge selected files into one PDF"}
                disabled={mergeableCount === 0 || isExporting} aria-label="Merge selected files to PDF">
                <FileDown size={12} className="mr-1" /> {isExporting ? "Exporting…" : "Merge to PDF"}
              </Button>
              <Button size="sm" className="h-7 text-[11px] px-2.5 max-sm:h-[48px] max-sm:flex-1 max-sm:text-[15px] bg-destructive hover:bg-destructive/90 text-destructive-foreground border-none"
                onClick={handleBatchDelete} disabled={selected.size === 0 || isDeleting}
                title={selected.size === 0 ? "Select at least one document first" : undefined}>
                {isDeleting ? "Deleting…" : selected.size > 0 ? `Delete ${selected.size}` : "Delete"}
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-[11px] px-2 text-muted-foreground max-sm:hidden"
                onClick={() => { setBatchMode(false); setSelected(new Set()); }}>
                Cancel
              </Button>
            </div>
          )}
        </main>
      </div>
      )}

      {layout !== "classic" && !batchMode && (
        <PhoneTabBar
          current={activeCategory || sidebarOpen ? "categories" : "documents"}
          onDocuments={() => { setView("all"); setSidebarOpen(false); }}
          onCategories={() => setSidebarOpen(o => !o)}
          onAdd={openAdd}
          onKits={() => setShowKits(true)}
          onMore={() => setShowMore(true)}
        />
      )}

      {showMore && (
        <Dialog open onOpenChange={() => setShowMore(false)}>
          <DialogContent aria-describedby={undefined} className="bg-card p-0 gap-0 max-h-[88dvh] overflow-y-auto">
            <DialogTitle className="px-[18px] pt-[18px] pb-[6px] text-[18px] font-semibold">More</DialogTitle>
            <div className="px-[8px] pb-[12px]">
              <ToolRow icon={<LogOut size={14} />} label="Lock or switch profile" onClick={onSwitchProfile} />
              <ToolsPanel
                {...toolsProps}
                onAction={() => setShowMore(false)}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {showAddModal && (
        <AddDocumentModal
          folders={folders}
          defaultFolderId={addToFolder}
          preloadedFiles={preloadedFiles}
          encKey={encKey}
          userId={userId}
          profileId={pid}
          onAdd={handleAdd}
          onClose={() => { setShowAddModal(false); setAddToFolder(null); setPreloadedFiles(null); }}
        />
      )}
      {viewDoc && (
        <DocumentDetailModal
          doc={viewDoc} folders={folders} profileId={pid} encKey={encKey} startEditing={startEditing}
          onClose={() => setViewDoc(null)}
          onUpdate={handleUpdate}
          onDelete={async id => { await handleDelete(id); setViewDoc(null); }}
        />
      )}
      {peekDoc && <PreviewModal doc={peekDoc} encKey={encKey} onClose={() => setPeekDoc(null)} />}
      {showBackup && <BackupModal userId={userId} onClose={() => setShowBackup(false)} />}
      {showKits && (
        <KitsModal
          profileId={pid}
          userId={userId}
          kits={kits}
          documents={documents}
          encKey={encKey}
          onKitsChange={setKits}
          onClose={() => setShowKits(false)}
        />
      )}
      {showLog && (
        <ActivityLogModal
          profileId={pid}
          userId={userId}
          entries={logEntries}
          onEntriesChange={setLogEntries}
          onClose={() => setShowLog(false)}
        />
      )}

      {showTour && (
        <WalkthroughOverlay
          layout={layout === "classic" ? "classic" : isPhone ? "phone" : "panel"}
          onDone={() => { setShowTour(false); onTourComplete(); }}
        />
      )}

      {showAccount && (
        <AccountModal
          userId={userId}
          userEmail={userEmail}
          autoLock={{
            minutes: profile.autoLockMinutes ?? 5,
            onChange: autoLockMinutes => onProfileUpdate({ ...profile, autoLockMinutes }),
          }}
          onClose={() => setShowAccount(false)}
          onDeleted={() => { setShowAccount(false); onAccountDeleted(); }}
          onPrivacyPolicy={() => { setShowAccount(false); setShowPrivacy(true); }}
        />
      )}
      {showPrivacy && <PrivacyModal onClose={() => setShowPrivacy(false)} />}

      {confirmDialog && (
        <ConfirmModal
          title={confirmDialog.title}
          body={confirmDialog.body}
          confirmLabel={confirmDialog.confirmLabel}
          onConfirm={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {/* Undo-delete toast — files are only removed for real once this expires */}
      {pendingDelete && (
        <div
          role="status" aria-live="polite"
          className="absolute bottom-4 right-4 max-sm:left-4 max-sm:justify-between max-sm:bottom-[calc(74px+env(safe-area-inset-bottom))] z-[9996] flex items-center gap-3 px-3.5 py-2 rounded-lg bg-card border border-border shadow-xl shadow-black/25"
        >
          <span className="text-xs text-foreground">
            {pendingDelete.folder
              ? `Deleted category “${truncateMiddle(pendingDelete.folder.name, 22)}”${pendingDelete.docs.length ? ` and ${pendingDelete.docs.length} file${pendingDelete.docs.length !== 1 ? "s" : ""}` : ""}`
              : `Deleted ${pendingDelete.docs.length === 1 ? `“${truncateMiddle(pendingDelete.docs[0].name, 24)}”` : `${pendingDelete.docs.length} files`}`}
          </span>
          <button
            onClick={undoPendingDelete}
            className="text-xs font-semibold text-primary hover:underline bg-transparent border-none cursor-pointer p-0"
          >
            Undo
          </button>
          <button
            onClick={commitPendingDelete}
            aria-label="Dismiss"
            className="relative tap text-muted-foreground hover:text-foreground bg-transparent border-none cursor-pointer p-0 flex items-center"
          >
            <X size={11} />
          </button>
        </div>
      )}
    </div>
  );
}

// ── Small shared components ────────────────────────────────

/** Banner shown while the network is down — pairs with the offline sync queue. */
function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const on  = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="px-3 py-1.5 bg-yellow-500/10 border-b border-yellow-500/30 flex items-center gap-2 shrink-0">
      <WifiOff size={11} className="text-yellow-800 dark:text-yellow-400 shrink-0" />
      <span className="text-[11px] text-yellow-800 dark:text-yellow-400">
        Offline — changes are saved locally and will sync when you reconnect.
      </span>
    </div>
  );
}

function SelectBox({ checked }: { checked: boolean }) {
  return (
    <div className={cn("w-3.5 h-3.5 max-sm:w-[22px] max-sm:h-[22px] max-sm:rounded-full rounded border-2 shrink-0 flex items-center justify-center transition-colors",
      checked ? "bg-primary border-primary" : "border-border"
    )}>
      {checked && <Check className="size-[9px] max-sm:size-[14px] text-primary-foreground" strokeWidth={3} />}
    </div>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={cn("px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground", className)}>
      {children}
    </th>
  );
}

/** Clickable table header — sorts on click, toggles direction, shows the active arrow. */
function SortableTh({ field, label, className, sort, onSort }: {
  field: SortField; label: string; className?: string; sort: DocSort; onSort: (f: SortField) => void;
}) {
  const active = sort.field === field;
  return (
    <th className={cn("text-left p-0", className)} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        onClick={() => onSort(field)}
        className={cn(
          "flex items-center gap-1 w-full px-3 py-2 text-[10px] font-semibold uppercase tracking-wider bg-transparent border-none cursor-pointer transition-colors",
          active ? "text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {label}
        {active
          ? (sort.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
          : <ArrowUpDown size={11} className="opacity-30" />}
      </button>
    </th>
  );
}

/** "Expires Jan 17, 2027" or "Expired Dec 18, 2026". */
function expiryCaption(date: string): string {
  return `${docStatus(date) === "archive" ? "Expired" : "Expires"} ${formatMediumDate(date)}`;
}

function StatusBadge({ status }: { status: DocStatus }) {
  const { label, cls } = STATUS_BADGE[status];
  return (
    <span className={cn("text-[9px] max-sm:text-[12px] font-semibold px-1.5 py-0.5 rounded border shrink-0", cls)}>
      {label}
    </span>
  );
}

function WinBtn({ children, onClick, isClose, label }: { children: React.ReactNode; onClick: () => void; isClose?: boolean; label: string }) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={cn(
        "w-[28px] h-[28px] flex items-center justify-center border-none rounded-sm text-muted-foreground cursor-pointer p-0 transition-colors",
        isClose ? "hover:bg-destructive! hover:text-destructive-foreground" : "hover:bg-secondary! hover:text-foreground",
      )}
      style={{ background: "transparent" }}
    >
      {children}
    </button>
  );
}

/** Sidebar utility row — used inside the tools menu so every action has a visible label. */
function ToolRow({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex items-center gap-2.5 w-full h-8 touch:h-[44px] px-2.5 rounded-lg text-xs max-sm:text-[16px] text-foreground/80 hover:bg-secondary hover:text-foreground bg-transparent border-none cursor-pointer transition-colors"
    >
      <span className="shrink-0 text-muted-foreground flex items-center">{icon}</span>
      <span className="flex-1 text-left truncate">{label}</span>
    </button>
  );
}

function UrgentBanner({ docs, onDismiss, className }: { docs: Document[]; onDismiss: () => void; className?: string }) {
  return (
    <div className={cn("px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 shrink-0", className)}>
      <AlertTriangle size={12} className="text-red-800 dark:text-red-400 shrink-0" />
      <span className="text-[11px] text-red-800 dark:text-red-400 flex-1 min-w-0 truncate">
        {docs.length === 1
          ? `"${docs[0].name}" expires within 7 days`
          : `${docs.length} documents expire within 7 days`}
      </span>
      <button
        onClick={onDismiss}
        aria-label="Dismiss expiration warning"
        className="relative tap text-red-800 dark:text-red-400 hover:opacity-70 bg-transparent border-none p-0 cursor-pointer flex items-center shrink-0"
      >
        <X size={11} />
      </button>
    </div>
  );
}

function ExportErrorBanner({ message, onDismiss, className }: { message: string; onDismiss: () => void; className?: string }) {
  return (
    <div className={cn("px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/30 flex items-center gap-2 shrink-0", className)}>
      <AlertTriangle size={12} className="text-destructive shrink-0" />
      <span className="text-[11px] text-destructive flex-1">{message}</span>
      <button onClick={onDismiss} aria-label="Dismiss error" className="relative tap text-destructive hover:text-destructive bg-transparent border-none p-0 cursor-pointer flex items-center shrink-0">
        <X size={11} />
      </button>
    </div>
  );
}

/** Icon-only toolbar button used by the classic layout. */
/** Compact view-scaling control: − / percentage (click to reset) / +. */
function ZoomControl({ zoom, onZoom, onReset }: { zoom: number; onZoom: (dir: 1 | -1) => void; onReset: () => void }) {
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="View scale">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => onZoom(-1)} disabled={zoom <= ZOOM_MIN}
            aria-label="Zoom out (Ctrl -)" className="h-[26px] w-[26px] touch:h-[44px] touch:w-[44px] text-muted-foreground hover:text-primary hover:bg-secondary disabled:opacity-30">
            <Minus size={13} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Zoom out (Ctrl −)</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button onClick={onReset} aria-label={`View scale ${zoomLabel(zoom)} — click to reset to 100%`}
            className="text-[10px] tabular-nums text-muted-foreground hover:text-foreground min-w-[2.75rem] touch:min-h-[44px] px-1 py-0 text-center bg-transparent border-none cursor-pointer shrink-0">
            {zoomLabel(zoom)}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Reset to 100% (Ctrl 0)</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => onZoom(1)} disabled={zoom >= ZOOM_MAX}
            aria-label="Zoom in (Ctrl +)" className="h-[26px] w-[26px] touch:h-[44px] touch:w-[44px] text-muted-foreground hover:text-primary hover:bg-secondary disabled:opacity-30">
            <Plus size={13} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Zoom in (Ctrl +)</TooltipContent>
      </Tooltip>
    </div>
  );
}

function IconBtn({ children, onClick, tooltip }: { children: React.ReactNode; onClick: () => void; tooltip?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" onClick={onClick} aria-label={tooltip} className="h-[26px] w-[26px] touch:h-[44px] touch:w-[44px] text-muted-foreground hover:text-primary hover:bg-secondary">
          {children}
        </Button>
      </TooltipTrigger>
      {tooltip && <TooltipContent side="bottom">{tooltip}</TooltipContent>}
    </Tooltip>
  );
}

/** All tools and appearance settings in one flyout, so the sidebar stays navigation-only. */
interface ToolsProps {
  layout: VaultLayout; onLayoutChange: (l: VaultLayout) => void;
  zoom: number; onZoom: (dir: 1 | -1) => void; onZoomReset: () => void;
  theme: Theme; onThemeChange: (t: Theme) => void;
  onKits: () => void; onBackup: () => void; onLog: () => void; onAccount: () => void;
}

const TOOLS_HEADING = "text-[9px] max-sm:text-[13px] font-semibold text-muted-foreground uppercase max-sm:normal-case tracking-widest max-sm:tracking-normal px-2.5 pb-1 select-none";

/** Tools, layout, scale and theme. Shown in the sidebar flyout, and in the phone's More sheet. */
function ToolsPanel({ layout, onLayoutChange, zoom, onZoom, onZoomReset, theme, onThemeChange, onKits, onBackup, onLog, onAccount, onAction }: ToolsProps & { onAction: () => void }) {
  const tools = [
    { icon: <Package size={14} />, label: "Document Kits",    action: onKits },
    { icon: <Archive size={14} />, label: "Backup & Restore", action: onBackup },
    { icon: <History size={14} />, label: "Activity Log",     action: onLog },
    { icon: <Cloud size={14} />,   label: "Account & Sync",   action: onAccount },
  ];

  return (
    <>
      <p className={TOOLS_HEADING}>Tools</p>
      {tools.map(({ icon, label, action }) => (
        <ToolRow key={label} icon={icon} label={label} onClick={() => { onAction(); action(); }} />
      ))}

      <div className="my-1.5 h-px bg-border/60 mx-2" />

      <p className={TOOLS_HEADING}>Layout</p>
      <div className="flex gap-1 px-2 pb-2" role="group" aria-label="Vault layout">
        {LAYOUTS.map(({ id, label, desc }) => {
          const Icon = LAYOUT_ICONS[id];
          const active = layout === id;
          return (
            <Tooltip key={id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => onLayoutChange(id)}
                  aria-pressed={active} aria-label={`Layout: ${label}`}
                  className={cn(
                    "flex-1 h-9 touch:h-[44px] max-sm:h-[58px] max-sm:flex-col max-sm:gap-[4px] rounded-lg flex items-center justify-center border cursor-pointer transition-colors",
                    active
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-border/60 bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <Icon size={15} />
                  <span className="sm:hidden text-[11px]">{label}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-[10px]">{label} — {desc.toLowerCase()}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      <p className={TOOLS_HEADING}>View scale</p>
      <div className="flex items-center justify-between px-2 pb-2">
        <ZoomControl zoom={zoom} onZoom={onZoom} onReset={onZoomReset} />
      </div>

      <p className={TOOLS_HEADING}>Theme</p>
      <div className="flex flex-col gap-1.5 px-2 pb-1.5">
        <div className="flex gap-1.5" role="group" aria-label="Light themes">
          {LIGHT_THEMES.map(t => <ThemeSwatch key={t} t={t} active={theme === t} onPick={onThemeChange} />)}
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Dark themes">
          {DARK_THEMES.map(t => <ThemeSwatch key={t} t={t} active={theme === t} onPick={onThemeChange} />)}
        </div>
      </div>
    </>
  );
}

function ToolsMenu(props: ToolsProps) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Tools and settings"
        className="flex items-center gap-2.5 w-full h-8 touch:h-[44px] px-2.5 rounded-lg text-xs text-foreground/80 hover:bg-secondary hover:text-foreground bg-transparent border-none cursor-pointer transition-colors"
      >
        <Settings size={14} className="shrink-0 text-muted-foreground" />
        <span className="flex-1 text-left truncate">Tools & Settings</span>
        <ChevronDownLucide size={12} className={cn("text-muted-foreground transition-transform shrink-0", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 bottom-full mb-1 w-[238px] bg-popover border border-border rounded-xl shadow-xl shadow-black/20 p-1.5 z-50">
          <ToolsPanel {...props} onAction={close} />
        </div>
      )}
    </div>
  );
}

function LayoutPicker({ layout, onLayoutChange }: { layout: VaultLayout; onLayoutChange: (l: VaultLayout) => void }) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);
  const current = LAYOUTS.find(l => l.id === layout) ?? LAYOUTS[0];
  const CurrentIcon = LAYOUT_ICONS[current.id];

  return (
    <div ref={ref} className="relative">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => setOpen(o => !o)}
            aria-label={`Layout: ${current.label}`} aria-expanded={open}
            className="h-[26px] w-[26px] touch:h-[44px] touch:w-[44px] text-muted-foreground hover:text-primary hover:bg-secondary">
            <CurrentIcon size={14} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Layout: {current.label} — click to change</TooltipContent>
      </Tooltip>

      {open && (
        <div className="absolute right-0 top-7 w-[210px] bg-popover border border-border rounded-xl shadow-xl shadow-black/20 p-1.5 flex flex-col gap-0 z-50">
          <p className="text-[9px] font-semibold text-muted-foreground uppercase tracking-widest px-2.5 pt-1.5 pb-1 select-none">Vault layout</p>
          {LAYOUTS.map(({ id, label, desc }) => {
            const Icon = LAYOUT_ICONS[id];
            const active = layout === id;
            return (
              <button key={id}
                onClick={() => { onLayoutChange(id); setOpen(false); }}
                aria-label={`Layout: ${label}${active ? " (active)" : ""}`}
                className={cn(
                  "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer w-full border-none",
                  active ? "bg-primary/15 text-primary" : "bg-transparent text-foreground hover:bg-secondary",
                )}
              >
                <Icon size={15} className="shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-medium leading-tight">{label}</span>
                  <span className={cn("block text-[10px] leading-tight", active ? "text-primary" : "text-muted-foreground")}>{desc}</span>
                </span>
                {active && <Check size={11} className="shrink-0 opacity-70" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
