import React, { useState, useEffect } from "react";
import { isTauri } from "../lib/env";
import { Profile } from "../types";
import { addProfile, deleteProfile, updateProfile, loadDocuments } from "../storage";
import { hashPassword, verifyPassword, needsRehash, MIN_PASSWORD_LENGTH, sanitizeName, MAX_NAME_LENGTH } from "../lib/crypto";
import { remainingLockMs, recordFailedAttempt, attemptsRemaining, clearLockout, formatLockCountdown } from "../lib/lockout";
import { enqueueSync } from "../lib/syncQueue";
import { removeLocalFiles } from "../lib/desktopFiles";
import SyncStatusIndicator from "./SyncStatusIndicator";
import AccountModal from "./AccountModal";
import PrivacyModal from "./PrivacyModal";
import { initials, dragTitle } from "../lib/shared";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { closeWindow, minimizeWindow } from "../lib/windowControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Minus, X, Lock, ShieldCheck, Eye, EyeOff, KeyRound, Unlock, LogOut, Settings } from "lucide-react";
import TresorIcon from "./TresorIcon";
import ConfirmModal from "./ConfirmModal";

const COLORS = [
  "#E8A020","#4EC9B0","#569CD6","#C586C0",
  "#CE9178","#608B4E","#9CDCFE","#D4D4D4",
];

interface Props {
  profiles: Profile[];
  onSelect: (id: string, password?: string, isNew?: boolean) => void;
  onProfilesChange: (profiles: Profile[]) => void;
  onLogout?: () => void;
  onAccountDeleted?: () => void;
  userId?: string;
  userEmail?: string;
}

type PasswordMode = "enter" | "set" | "remove";

export default function ProfilePicker({ profiles, onSelect, onProfilesChange, onLogout, onAccountDeleted, userId, userEmail }: Props) {
  const [adding, setAdding]       = useState(false);
  const [newName, setNewName]     = useState("");
  const [color, setColor]         = useState(COLORS[0]);
  const [selected, setSelected]   = useState<string | null>(profiles.length === 1 ? profiles[0].id : null);

  const [pwTarget, setPwTarget]   = useState<Profile | null>(null);
  const [pwMode, setPwMode]       = useState<PasswordMode>("enter");
  const [pwInput, setPwInput]     = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwError, setPwError]     = useState("");
  const [pwVisible, setPwVisible] = useState(false);
  // Password hashing runs 600k PBKDF2 iterations — a visible pause on phones,
  // so the submit buttons need a busy state and a double-submit guard.
  const [pwBusy, setPwBusy]       = useState(false);
  const [lockMs, setLockMs]       = useState(0);
  const [creating, setCreating]   = useState(false);

  const [usePassword, setUsePassword] = useState(false);
  const [onboardPw, setOnboardPw]     = useState("");
  const [onboardPwC, setOnboardPwC]   = useState("");
  const [onboardPwErr, setOnboardPwErr] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deletePwError, setDeletePwError] = useState("");
  const [showAccount, setShowAccount] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const win = getCurrentWindow();
    win.setSize(new LogicalSize(360, 460)).catch(() => {});
    win.setResizable(false).catch(() => {});
    win.setMaximizable(false).catch(() => {});
    win.center().catch(() => {});
  }, []);

  // While the unlock overlay is open, keep the lock countdown live (and pick up
  // any lock that was persisted from a previous session).
  useEffect(() => {
    if (!pwTarget || pwMode === "set") { setLockMs(0); return; }
    setLockMs(remainingLockMs(pwTarget.id));
    const id = setInterval(() => setLockMs(remainingLockMs(pwTarget.id)), 500);
    return () => clearInterval(id);
  }, [pwTarget, pwMode]);

  async function handleCreate() {
    if (creating) return;
    const name = sanitizeName(newName); if (!name) return;
    if (usePassword) {
      if (onboardPw.length < MIN_PASSWORD_LENGTH) {
        setOnboardPwErr(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`); return;
      }
      if (onboardPw !== onboardPwC) { setOnboardPwErr("Passwords don't match."); return; }
    }
    setCreating(true);
    try {
      const hashed = usePassword ? await hashPassword(onboardPw) : undefined;
      const p: Profile = {
        id: crypto.randomUUID(), name, avatar: "", color,
        password: hashed,
      };
      onProfilesChange(addProfile(p));
      if (userId) enqueueSync({ kind: "pushProfile", profile: p, userId });
      setAdding(false); setNewName("");
      onSelect(p.id, usePassword ? onboardPw : undefined, true);
    } finally {
      setCreating(false);
    }
  }

  function handleDelete(e: React.MouseEvent, profile: Profile) {
    e.stopPropagation();
    setDeletePwError("");
    setDeleteTarget(profile);
  }

  async function confirmDeleteProfile(password?: string) {
    if (!deleteTarget) return;
    if (deleteTarget.password) {
      const problem = await checkPassword(deleteTarget, password ?? "");
      if (problem) { setDeletePwError(problem); return; }
    }
    await removeLocalFiles(loadDocuments(deleteTarget.id));
    if (userId) enqueueSync({ kind: "removeProfile", profileId: deleteTarget.id, userId });
    onProfilesChange(deleteProfile(deleteTarget.id));
    if (selected === deleteTarget.id) setSelected(null);
    setDeleteTarget(null);
    setDeletePwError("");
  }

  /**
   * Every password prompt goes through the same guess limit. Returns what to
   * tell the user, or "" when the password is right.
   */
  async function checkPassword(p: Profile, input: string): Promise<string> {
    const waitMs = remainingLockMs(p.id);
    if (waitMs > 0) return `Too many attempts. Try again in ${formatLockCountdown(waitMs)}.`;
    if (await verifyPassword(input, p.password ?? "")) { clearLockout(p.id); return ""; }
    if (recordFailedAttempt(p.id) > 0) return "Too many attempts. This profile is locked for a while.";
    const left = attemptsRemaining(p.id);
    return `Incorrect password. ${left} attempt${left !== 1 ? "s" : ""} left before a cool-off.`;
  }

  function saveProfileChange(p: Profile) {
    onProfilesChange(updateProfile(p));
    if (userId) enqueueSync({ kind: "pushProfile", profile: p, userId });
  }

  function handleOpen(p: Profile) {
    if (p.password) {
      setPwTarget(p); setPwMode("enter");
      setPwInput(""); setPwError(""); setPwVisible(false);
    } else {
      onSelect(p.id);
    }
  }

  function openPasswordSet(e: React.MouseEvent, p: Profile) {
    e.stopPropagation();
    setPwTarget(p);
    setPwMode(p.password ? "remove" : "set");
    setPwInput(""); setPwConfirm(""); setPwError(""); setPwVisible(false);
  }

  function closePwOverlay() {
    setPwTarget(null); setPwInput("");
    setPwConfirm(""); setPwError(""); setPwVisible(false);
  }

  // Encrypted files only open with the password they were added under, so
  // removing it (or setting a different one) would strand them.
  const encryptedCount = pwTarget && pwMode !== "enter"
    ? loadDocuments(pwTarget.id).filter(d => d.encrypted).length
    : 0;
  const removalBlocked = pwMode === "remove" && encryptedCount > 0;

  async function handlePwSubmit() {
    if (!pwTarget || pwBusy || removalBlocked) return;

    // Block guesses while the profile is in a cool-off.
    if (pwMode === "enter" && remainingLockMs(pwTarget.id) > 0) {
      setLockMs(remainingLockMs(pwTarget.id));
      return;
    }

    if (pwMode === "set") {
      if (pwInput.length < MIN_PASSWORD_LENGTH) {
        setPwError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`); return;
      }
      if (pwInput !== pwConfirm) { setPwError("Passwords don't match."); return; }
    }

    setPwBusy(true);
    try {
      if (pwMode === "enter") {
        const match = await verifyPassword(pwInput, pwTarget.password ?? "");
        if (match) {
          clearLockout(pwTarget.id);
          if (needsRehash(pwTarget.password ?? "")) {
            const hashed = await hashPassword(pwInput);
            saveProfileChange({ ...pwTarget, password: hashed });
          }
          onSelect(pwTarget.id, pwInput); setPwTarget(null);
        } else {
          const lockedFor = recordFailedAttempt(pwTarget.id);
          if (lockedFor > 0) {
            setPwInput(""); setLockMs(lockedFor);
          } else {
            const left = attemptsRemaining(pwTarget.id);
            setPwError(left <= 2
              ? `Incorrect password. ${left} attempt${left === 1 ? "" : "s"} left.`
              : "Incorrect password.");
          }
        }
      } else if (pwMode === "set") {
        const hashed = await hashPassword(pwInput);
        saveProfileChange({ ...pwTarget, password: hashed });
        closePwOverlay();
      } else if (pwMode === "remove") {
        const problem = await checkPassword(pwTarget, pwInput);
        if (problem) { setPwError(problem); setLockMs(remainingLockMs(pwTarget.id)); return; }
        const { password: _pw, ...rest } = pwTarget;
        saveProfileChange(rest);
        closePwOverlay();
      }
    } finally {
      setPwBusy(false);
    }
  }

  const hClass = isTauri ? "h-[460px]" : "h-dvh";
  // The desktop window is phone-sized; keep the same proportions in a wide browser
  const webWidth = !isTauri && "w-full max-w-md mx-auto";

  /* ── Shared title bar (Tauri only) ── */
  const titleBar = isTauri ? (
    <div
      data-tauri-drag-region onMouseDown={dragTitle}
      className="h-8 flex items-center justify-between px-3 bg-background border-b border-border select-none shrink-0"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div data-tauri-drag-region className="flex items-center gap-1.5 pointer-events-none">
        <TresorIcon size={13} className="text-primary" />
        <span className="text-xs font-semibold text-primary tracking-wider">Tresor</span>
      </div>
      <div className="flex items-center gap-0.5" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
        <SyncStatusIndicator />
        <TitleBtn onClick={minimizeWindow} label="Minimize"><Minus size={10} /></TitleBtn>
        <TitleBtn onClick={closeWindow} isClose label="Close"><X size={10} /></TitleBtn>
      </div>
    </div>
  ) : null;

  /* ── Privacy Policy full-page view ── */
  if (showPrivacy) {
    return <PrivacyModal onClose={() => setShowPrivacy(false)} />;
  }

  /* ── Password overlay ── */
  if (pwTarget) {
    const modeLabel = pwMode === "enter"
      ? "Enter Password"
      : pwMode === "set" ? "Set Password" : "Remove Password";
    const locked = lockMs > 0;

    return (
      <div className={cn(hClass, "bg-background text-foreground text-[13px] overflow-hidden flex flex-col")}>
        {titleBar}
        <div className={cn("px-5 py-6 flex flex-col items-center gap-5 overflow-y-auto flex-1", webWidth)}>
          <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <KeyRound size={22} className="text-primary" />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-foreground">{modeLabel}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{pwTarget.name}</p>
          </div>

          <div className="w-full flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="profile-pw" className="text-[11px] font-medium text-muted-foreground">
                {pwMode === "set" ? "New password" : pwMode === "remove" ? "Current password" : "Password"}
              </label>
              <div className="relative">
                <Input
                  id="profile-pw"
                  type={pwVisible ? "text" : "password"}
                  value={pwInput}
                  autoFocus
                  disabled={locked || removalBlocked}
                  onChange={(e) => { setPwInput(e.target.value); setPwError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") handlePwSubmit(); if (e.key === "Escape") closePwOverlay(); }}
                  className="h-9 bg-secondary border-border pr-9 disabled:opacity-50"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setPwVisible(v => !v)}
                  aria-label={pwVisible ? "Hide password" : "Show password"}
                  className="tap absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0"
                >
                  {pwVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {pwMode === "set" && (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">Confirm password</span>
                <Input
                  type={pwVisible ? "text" : "password"}
                  value={pwConfirm}
                  onChange={(e) => { setPwConfirm(e.target.value); setPwError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") handlePwSubmit(); }}
                  className="h-9 bg-secondary border-border"
                  placeholder="••••••••"
                />
              </label>
            )}

            {encryptedCount > 0 && (
              <p role="note" className="text-xs text-foreground bg-secondary border border-border px-3 py-2 rounded-md leading-relaxed">
                {removalBlocked
                  ? `This password can't be removed yet: ${encryptedCount} encrypted file${encryptedCount !== 1 ? "s" : ""} can only be opened with it. Open the profile, download and delete the encrypted files, then try again.`
                  : "This profile already has encrypted files. Enter the same password you used before, or those files won't open."}
              </p>
            )}

            {locked
              ? <p className="text-xs text-destructive">
                  Too many attempts. Try again in {formatLockCountdown(lockMs)}.
                </p>
              : pwError && <p className="text-xs text-destructive">{pwError}</p>}
          </div>

          <div className="flex gap-2 w-full">
            <Button variant="outline" size="sm" className="flex-1 border-border" onClick={closePwOverlay}>
              Cancel
            </Button>
            <Button size="sm" className="flex-1" onClick={handlePwSubmit} disabled={pwBusy || locked || removalBlocked}
              title={removalBlocked ? "Encrypted files still need this password" : undefined}>
              {pwBusy
                ? (pwMode === "enter" ? "Unlocking…" : pwMode === "set" ? "Saving…" : "Removing…")
                : locked ? "Locked"
                : (pwMode === "enter" ? "Unlock" : pwMode === "set" ? "Set Password" : "Remove")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ── First-time onboarding ── */
  if (profiles.length === 0) {
    return (
      <div className={cn(hClass, "bg-background text-foreground text-[13px] overflow-hidden flex flex-col")}>
        {titleBar}
        <div className={cn("px-5 py-5 flex flex-col gap-4 overflow-y-auto flex-1", webWidth)}>
          {/* Brand */}
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center">
              <TresorIcon size={26} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Welcome to Tresor</h2>
              <p className="text-xs text-muted-foreground">Your personal document treasury</p>
            </div>
          </div>

          {/* Create form */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center gap-1.5 mb-0.5">
              <ShieldCheck size={13} className="text-primary" />
              <p className="text-xs font-semibold text-foreground">Create Your First Profile</p>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-muted-foreground">Name</span>
              <Input
                type="text" value={newName}
                onChange={(e) => setNewName(e.target.value.slice(0, MAX_NAME_LENGTH))}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
                autoFocus placeholder="e.g. Juan Dela Cruz"
                maxLength={MAX_NAME_LENGTH}
                className="h-9 bg-secondary border-border"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Color</span>
              <div className="flex gap-2">
                {COLORS.map((s) => (
                  <button key={s} onClick={() => setColor(s)} aria-label={`Color ${COLORS.indexOf(s) + 1}`} aria-pressed={color === s}
                    className={cn("w-[26px] h-[26px] rounded-full cursor-pointer p-0 transition border-2",
                      color === s ? "border-foreground scale-110" : "border-transparent hover:scale-105")}
                    style={{ background: s }} />
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => { setUsePassword(v => !v); setOnboardPwErr(""); setOnboardPw(""); setOnboardPwC(""); }}
                className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 w-fit"
              >
                <div className={cn(
                  "w-8 h-4.5 rounded-full border transition-colors relative",
                  usePassword ? "bg-primary border-primary" : "bg-secondary border-border",
                )}>
                  <div className={cn(
                    "absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform shadow-sm",
                    usePassword ? "translate-x-4" : "translate-x-0.5",
                  )} />
                </div>
                Protect with password
              </button>

              {usePassword && (
                <div className="flex flex-col gap-2">
                  <div className="relative">
                    <Input type={pwVisible ? "text" : "password"} value={onboardPw}
                      onChange={(e) => { setOnboardPw(e.target.value); setOnboardPwErr(""); }}
                      placeholder="Password" aria-label="Password" className="h-8 text-xs bg-secondary border-border pr-8" />
                    <button type="button" onClick={() => setPwVisible(v => !v)}
                      aria-label={pwVisible ? "Hide password" : "Show password"}
                      className="tap absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground bg-transparent border-none cursor-pointer p-0">
                      {pwVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <Input type={pwVisible ? "text" : "password"} value={onboardPwC}
                    onChange={(e) => { setOnboardPwC(e.target.value); setOnboardPwErr(""); }}
                    placeholder="Confirm password" aria-label="Confirm password" className="h-8 text-xs bg-secondary border-border" />
                  {onboardPwErr && <p className="text-xs text-destructive">{onboardPwErr}</p>}
                </div>
              )}
            </div>
          </div>

          <Button className="w-full h-9 text-sm font-semibold" onClick={handleCreate} disabled={!newName.trim() || creating}>
            {creating ? "Creating…" : "Create Vault →"}
          </Button>
        </div>
      </div>
    );
  }

  /* ── Profile picker (returning users) ── */
  return (
    <div className={cn(hClass, "bg-background text-foreground text-[13px] overflow-hidden flex flex-col")}>
      {titleBar}

      <div className={cn("flex flex-col flex-1 overflow-hidden px-4 py-4 gap-3", webWidth)}>
        {/* Header */}
        <div>
          <h1 className="text-sm max-sm:text-[24px] max-sm:tracking-[-0.02em] font-semibold text-foreground">Select Profile</h1>
          <p className="text-[11px] max-sm:text-[14px] text-muted-foreground mt-0.5">Each profile has its own files and folders.</p>
        </div>

        {/* Profile list */}
        <div className="flex flex-col gap-1.5 overflow-y-auto flex-1">
          {profiles.map((p) => {
            const count = loadDocuments(p.id).length;
            const isSel = selected === p.id;
            return (
              <div
                key={p.id}
                className={cn(
                  "flex items-center gap-3 px-3 rounded-xl border transition-colors select-none",
                  isSel ? "bg-primary/10 border-primary" : "bg-card border-border hover:bg-secondary",
                )}
              >
                <button
                  onClick={() => { if (isSel) { handleOpen(p); } else { setSelected(p.id); } }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleOpen(p); } }}
                  aria-pressed={isSel}
                  title={isSel ? "Open" : "Select (Enter to open)"}
                  className="flex items-center gap-3 flex-1 min-w-0 py-2.5 bg-transparent border-none text-left cursor-pointer outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-primary"
                >
                {/* Avatar */}
                <div
                  className="w-10 h-10 rounded-lg border border-border/30 flex items-center justify-center shrink-0 overflow-hidden"
                  style={{ background: p.color }}
                >
                  {p.avatar
                    ? <img src={p.avatar} alt="" className="w-full h-full object-cover" />
                    : <span
                        className="text-base font-bold"
                        style={{ color: parseInt(p.color.slice(1), 16) > 0x888888 ? "#000" : "#FFF" }}
                      >
                        {initials(p.name) || "?"}
                      </span>}
                </div>

                {/* Name + count */}
                <div className="flex flex-col flex-1 min-w-0">
                  <span className={cn("text-sm font-medium truncate", isSel ? "text-primary" : "text-foreground")}>
                    {p.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{count} file{count !== 1 ? "s" : ""}</span>
                </div>
                </button>

                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => openPasswordSet(e, p)}
                    title={p.password ? "Remove password" : "Set password"}
                    aria-label={p.password ? `Remove password for ${p.name}` : `Set password for ${p.name}`}
                    className={cn(
                      "w-[26px] h-[26px] touch:w-[44px] touch:h-[44px] rounded-full border flex items-center justify-center transition-colors cursor-pointer p-0",
                      p.password
                        ? "bg-primary border-primary text-primary-foreground hover:bg-primary/80"
                        : "bg-background border-border text-muted-foreground hover:border-primary hover:text-primary",
                    )}
                  >
                    {p.password ? <Lock size={10} /> : <Unlock size={10} />}
                  </button>
                  <button
                    onClick={(e) => handleDelete(e, p)}
                    title="Delete profile"
                    aria-label={`Delete profile ${p.name}`}
                    className="w-[26px] h-[26px] touch:w-[44px] touch:h-[44px] rounded-full bg-background border border-border text-muted-foreground text-[10px] flex items-center justify-center p-0 cursor-pointer hover:text-destructive hover:border-destructive/50 transition-colors"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}

          {/* Inline add form */}
          {adding && (
            <div className="bg-card border border-border p-3.5 rounded-xl mt-0.5">
              <p className="text-xs font-medium text-foreground mb-2.5">New Profile</p>
              <div className="flex flex-col gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">Name</span>
                  <Input type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreate();
                      if (e.key === "Escape") { setAdding(false); setNewName(""); }
                    }}
                    autoFocus className="h-8 text-xs bg-secondary border-border" />
                </label>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Color</span>
                  <div className="flex gap-1.5">
                    {COLORS.map((s) => (
                      <button key={s} onClick={() => setColor(s)} aria-label={`Color ${COLORS.indexOf(s) + 1}`} aria-pressed={color === s}
                        className={cn("w-5 h-5 cursor-pointer p-0 transition rounded-full",
                          color === s ? "ring-2 ring-foreground ring-offset-1 ring-offset-card" : "")}
                        style={{ background: s, border: `1px solid ${color === s ? "transparent" : "rgba(255,255,255,0.15)"}` }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-border">
          {/* Primary action row */}
          <div className="flex items-center gap-2">
            {adding ? (
              <>
                <Button
                  variant="outline" size="sm"
                  className="text-xs border-border flex-1"
                  onClick={() => { setAdding(false); setNewName(""); }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm" className="text-xs flex-[2]"
                  onClick={handleCreate} disabled={!newName.trim() || creating}
                >
                  {creating ? "Creating…" : "Create →"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline" size="sm"
                  className="text-xs border-border flex-1"
                  onClick={() => { setAdding(true); setNewName(""); }}
                >
                  + New
                </Button>
                <Button
                  size="sm" className="text-xs flex-[2]"
                  onClick={() => { const p = profiles.find(x => x.id === selected); if (p) handleOpen(p); }}
                  disabled={!selected}
                >
                  Open →
                </Button>
              </>
            )}
          </div>

          {/* Secondary links */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              {!isTauri && (
                <>
                  <a
                    href="/"
                    title="Back to Tresor website"
                    className="flex items-center gap-1 touch:min-h-[44px] touch:text-[14px] text-[10px] text-muted-foreground hover:text-foreground transition-colors no-underline cursor-pointer p-0"
                  >
                    ← Website
                  </a>
                  {(userId || onLogout) && (
                    <span className="text-[10px] text-muted-foreground mx-1">·</span>
                  )}
                </>
              )}
              {userId && userEmail && (
                <button
                  onClick={() => setShowAccount(true)}
                  title="Account settings"
                  className="flex items-center gap-1 touch:min-h-[44px] touch:text-[14px] text-[10px] text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0"
                >
                  <Settings size={10} />
                  Account
                </button>
              )}
              {onLogout && userId && (
                <span className="text-[10px] text-muted-foreground mx-1">·</span>
              )}
              {onLogout && (
                <button
                  onClick={onLogout}
                  title="Sign out"
                  className="flex items-center gap-1 touch:min-h-[44px] touch:text-[14px] text-[10px] text-muted-foreground hover:text-destructive transition-colors bg-transparent border-none cursor-pointer p-0"
                >
                  <LogOut size={10} />
                  Sign Out
                </button>
              )}
            </div>
            <p className="touch:hidden text-[10px] text-muted-foreground">
              {selected ? "Double-click to open" : "Click to select"}
            </p>
          </div>
        </div>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title="Delete Profile"
          body={`Delete "${deleteTarget.name}" and ALL its files? This cannot be undone.`}
          requirePassword={!!deleteTarget.password}
          passwordError={deletePwError}
          onConfirm={confirmDeleteProfile}
          onCancel={() => { setDeleteTarget(null); setDeletePwError(""); }}
        />
      )}

      {showAccount && userId && userEmail && (
        <AccountModal
          userId={userId}
          userEmail={userEmail}
          onClose={() => setShowAccount(false)}
          onDeleted={() => { setShowAccount(false); onAccountDeleted?.(); }}
          onPrivacyPolicy={() => { setShowAccount(false); setShowPrivacy(true); }}
        />
      )}

    </div>
  );
}

function TitleBtn({ children, onClick, isClose, label }: {
  children: React.ReactNode; onClick: () => void; isClose?: boolean; label: string;
}) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={cn(
        "w-[28px] h-[28px] flex items-center justify-center border-none rounded-sm text-muted-foreground transition-colors cursor-pointer p-0",
        isClose ? "hover:bg-destructive! hover:text-destructive-foreground" : "hover:bg-secondary! hover:text-foreground",
      )}
      style={{ background: "transparent" }}>
      {children}
    </button>
  );
}
