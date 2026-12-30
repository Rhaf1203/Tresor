import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { deleteAllUserData } from "../lib/sync";
import { friendlyAuthError } from "../lib/authErrors";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Eye, EyeOff, User, KeyRound, Trash2, ChevronRight, ChevronLeft, FileText, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { isTauri } from "../lib/env";

interface Props {
  userId: string;
  userEmail: string;
  /** The open profile's auto-lock setting; omitted when no profile is open. */
  autoLock?: { minutes: number; onChange: (minutes: number) => void };
  onClose: () => void;
  onDeleted: () => void;
  onPrivacyPolicy: () => void;
}

const AUTO_LOCK_CHOICES = [1, 5, 15, 30, 60, 0]; // minutes; 0 = never

type Section = "main" | "change-password" | "delete-confirm";

export default function AccountModal({ userId, userEmail, autoLock, onClose, onDeleted, onPrivacyPolicy }: Props) {
  const [section, setSection]         = useState<Section>("main");
  const [newPw, setNewPw]             = useState("");
  const [confirmPw, setConfirmPw]     = useState("");
  const [showPw, setShowPw]           = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");
  const [success, setSuccess]         = useState("");

  function clear() { setError(""); setSuccess(""); }

  function goBack() { clear(); setSection("main"); }

  async function handleChangePassword() {
    clear();
    if (newPw.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (newPw !== confirmPw) { setError("Passwords don't match."); return; }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPw });
      if (err) { setError(friendlyAuthError(err.message, "Could not update password. Try again.")); return; }
      setSuccess("Password updated successfully.");
      setNewPw(""); setConfirmPw("");
      setTimeout(() => { setSuccess(""); setSection("main"); }, 2000);
    } catch {
      setError("Could not update password. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteInput !== "DELETE") { setError("Type DELETE exactly to confirm."); return; }
    clear();
    setLoading(true);
    try {
      await deleteAllUserData(userId);
      onDeleted();
    } catch {
      setError("Could not delete account. Check your connection and try again.");
      setLoading(false);
    }
  }

  const sectionTitle =
    section === "change-password" ? "Change Password" :
    section === "delete-confirm"  ? "Delete Account"  : "Account";

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="w-[340px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border flex flex-col max-h-[430px]">

        {/* Header */}
        <DialogHeader className="pl-4 pr-12 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            {section !== "main" && (
              <button
                onClick={goBack}
                aria-label="Back"
                className="w-[26px] h-[26px] flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors bg-transparent border-none cursor-pointer p-0 -ml-1 shrink-0"
              >
                <ChevronLeft size={14} />
              </button>
            )}
            {section === "main" && <User size={14} className="text-primary shrink-0" />}
            <DialogTitle className="text-sm font-semibold text-foreground">{sectionTitle}</DialogTitle>
          </div>
        </DialogHeader>

        <div className="p-4 flex flex-col gap-3 overflow-y-auto flex-1">

          {/* ── Main section ── */}
          {section === "main" && (
            <>
              {/* User card */}
              <div className="flex items-center gap-3 bg-secondary/60 border border-border rounded-xl px-3 py-2.5">
                <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                  <User size={15} className="text-primary" />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-xs font-semibold text-foreground truncate">{userEmail}</span>
                  <span className="text-[10px] text-muted-foreground">Signed in</span>
                </div>
              </div>

              {/* Settings rows */}
              <div className="flex flex-col rounded-xl border border-border overflow-hidden">
                {autoLock && (
                  <div className="flex items-center gap-3 px-3 py-2 border-b border-border">
                    <Timer size={14} className="text-muted-foreground shrink-0" />
                    <span className="text-xs text-foreground flex-1">Lock this profile when idle</span>
                    <Select value={String(autoLock.minutes)} onValueChange={v => autoLock.onChange(Number(v))}>
                      <SelectTrigger size="sm" aria-label="Lock this profile when idle" className="w-[110px] text-xs border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AUTO_LOCK_CHOICES.map(m => (
                          <SelectItem key={m} value={String(m)} className="text-xs">{m === 0 ? "Never" : `${m} min`}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <SettingsRow
                  icon={<KeyRound size={14} />}
                  label="Change Password"
                  onClick={() => { clear(); setNewPw(""); setConfirmPw(""); setSection("change-password"); }}
                />
                <SettingsRow
                  icon={<FileText size={14} />}
                  label="Privacy Policy"
                  onClick={onPrivacyPolicy}
                  divider={false}
                />
              </div>

              {/* Delete account */}
              <div className="flex flex-col rounded-xl border border-destructive/30 overflow-hidden">
                <button
                  onClick={() => { clear(); setDeleteInput(""); setSection("delete-confirm"); }}
                  className="flex items-center gap-3 px-3 py-3 hover:bg-destructive/10 transition-colors cursor-pointer bg-transparent border-none text-left w-full"
                >
                  <Trash2 size={14} className="text-destructive shrink-0" />
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="text-xs text-destructive font-medium">Delete Account</span>
                    <span className="text-[10px] text-muted-foreground">Removes all profiles and synced files</span>
                  </div>
                  <ChevronRight size={13} className="text-destructive/40 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* ── Change password section ── */}
          {section === "change-password" && (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="account-new-pw" className="text-[11px] font-medium text-muted-foreground">New Password</label>
                  <div className="relative">
                    <Input
                      id="account-new-pw"
                      type={showPw ? "text" : "password"}
                      value={newPw}
                      autoFocus
                      onChange={e => { setNewPw(e.target.value); clear(); }}
                      onKeyDown={e => e.key === "Enter" && handleChangePassword()}
                      placeholder="••••••••"
                      className="h-9 bg-secondary border-border pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw(v => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="tap absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0"
                    >
                      {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">Confirm New Password</span>
                  <Input
                    type={showPw ? "text" : "password"}
                    value={confirmPw}
                    onChange={e => { setConfirmPw(e.target.value); clear(); }}
                    onKeyDown={e => e.key === "Enter" && handleChangePassword()}
                    placeholder="••••••••"
                    className="h-9 bg-secondary border-border"
                  />
                </label>

                {error && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
                    {error}
                  </p>
                )}
                {success && (
                  <p className="text-xs text-green-800 dark:text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-2 rounded-md">
                    {success}
                  </p>
                )}
              </div>

              <Button
                size="sm"
                className="w-full text-xs"
                onClick={handleChangePassword}
                disabled={loading || !newPw || !confirmPw}
              >
                {loading ? "Updating…" : "Update Password"}
              </Button>
            </>
          )}

          {/* ── Delete confirm section ── */}
          {section === "delete-confirm" && (
            <>
              <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 flex flex-col gap-1.5">
                <p className="text-xs font-semibold text-destructive">This will permanently delete:</p>
                <ul className="text-[11px] text-muted-foreground list-disc list-inside space-y-0.5">
                  <li>Your Tresor account</li>
                  <li>All profiles and their settings</li>
                  <li>All synced files from the cloud</li>
                  {isTauri && <li>All Tresor files stored on this computer</li>}
                </ul>
                <p className="text-[11px] text-destructive font-medium mt-0.5">This cannot be undone.</p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Type <span className="font-mono font-bold text-foreground">DELETE</span> to confirm
                </span>
                <Input
                  autoFocus
                  value={deleteInput}
                  onChange={e => { setDeleteInput(e.target.value); clear(); }}
                  onKeyDown={e => e.key === "Enter" && handleDeleteAccount()}
                  placeholder="DELETE"
                  className={cn(
                    "h-9 bg-secondary border-border font-mono",
                    deleteInput === "DELETE" && "border-destructive",
                  )}
                />
              </label>

              {error && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
                  {error}
                </p>
              )}

              <Button
                size="sm"
                className="w-full text-xs bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                onClick={handleDeleteAccount}
                disabled={loading || deleteInput !== "DELETE"}
              >
                {loading ? "Deleting…" : "Delete Forever"}
              </Button>
            </>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
}

function SettingsRow({ icon, label, onClick, divider = true }: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  divider?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-3 hover:bg-secondary transition-colors cursor-pointer bg-transparent border-none text-left w-full",
        divider && "border-b border-border",
      )}
    >
      <span className="text-muted-foreground shrink-0">{icon}</span>
      <span className="text-xs text-foreground flex-1">{label}</span>
      <ChevronRight size={13} className="text-muted-foreground shrink-0" />
    </button>
  );
}
