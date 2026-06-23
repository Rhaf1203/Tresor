import { useState, useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { friendlyAuthError } from "../lib/authErrors";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../lib/env";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, X, Eye, EyeOff, Cloud } from "lucide-react";
import { cn } from "@/lib/utils";
import TresorIcon from "./TresorIcon";
import { dragTitle } from "../lib/shared";

interface Props {
  onAuth: (user: User) => void;
  /** Rendered after a password-reset email link — go straight to "set new password". */
  recovery?: boolean;
}

type Mode = "login" | "signup" | "forgot" | "recovery";

// Where the password-reset email link should land. Email links always open in a
// browser, so they must point at the deployed web app, not the desktop shell.
const RESET_REDIRECT = `${import.meta.env.VITE_SITE_URL || window.location.origin}/app`;

const MODE_HEIGHT: Record<Mode, number> = { login: 460, signup: 520, forgot: 420, recovery: 480 };

export default function AuthModal({ onAuth, recovery = false }: Props) {
  const [mode, setMode]             = useState<Mode>(recovery ? "recovery" : "login");
  const [email, setEmail]           = useState("");
  const [password, setPassword]     = useState("");
  const [confirmPw, setConfirmPw]   = useState("");
  const [showPw, setShowPw]         = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState("");
  const [success, setSuccess]       = useState("");

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const win = getCurrentWindow();
    win.setResizable(false).catch(() => {});
    win.setMaximizable(false).catch(() => {});
    win.setSize(new LogicalSize(360, MODE_HEIGHT[mode])).then(() => win.center().catch(() => {})).catch(() => {});
  }, [mode]);

  useEffect(() => {
    setError(""); setSuccess("");
    setPassword(""); setConfirmPw("");
  }, [mode]);

  async function minimize() { try { await getCurrentWindow().minimize(); } catch { /* ignore */ } }
  async function close()    { try { await invoke("quit_app");             } catch { /* ignore */ } }

  function clear() { setError(""); setSuccess(""); }

  async function handleLogin() {
    clear();
    if (!email.trim() || !password) { setError("Email and password are required."); return; }
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) { setError(friendlyAuthError(err.message)); return; }
      if (data.user) onAuth(data.user);
    } catch {
      setError("Could not connect. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup() {
    clear();
    if (!email.trim() || !password) { setError("Email and password are required."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmPw) { setError("Passwords don't match."); return; }
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
      if (err) { setError(friendlyAuthError(err.message)); return; }
      if (data.session) {
        // Auto-confirmed (email confirm disabled)
        if (data.user) onAuth(data.user);
      } else {
        setSuccess("Check your email for a confirmation link, then log in.");
        setMode("login");
      }
    } catch {
      setError("Could not connect. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot() {
    clear();
    if (!email.trim()) { setError("Enter your email to receive a reset link."); return; }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_REDIRECT });
      if (err) { setError(friendlyAuthError(err.message)); return; }
      setSuccess("If that email has an account, a password reset link is on its way. Check your inbox.");
    } catch {
      setError("Could not connect. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    clear();
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmPw) { setError("Passwords don't match."); return; }
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.updateUser({ password });
      if (err) { setError(friendlyAuthError(err.message)); return; }
      if (data.user) onAuth(data.user);
    } catch {
      setError("Could not connect. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "Enter") return;
    if (mode === "login")         handleLogin();
    else if (mode === "signup")   handleSignup();
    else if (mode === "forgot")   handleForgot();
    else                          handleResetPassword();
  }

  const inner = (
    <div className={cn(
      "bg-background text-foreground text-[13px] flex flex-col",
      isTauri ? "h-full overflow-hidden" : "w-full max-w-sm rounded-2xl border border-border shadow-2xl overflow-hidden",
    )}>
      {/* Title bar — Tauri only */}
      {isTauri && (
        <div
          data-tauri-drag-region onMouseDown={dragTitle}
          className="h-8 flex items-center justify-between px-3 bg-background border-b border-border select-none shrink-0"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          <div data-tauri-drag-region className="flex items-center gap-1.5 pointer-events-none">
            <TresorIcon size={13} className="text-primary" />
            <span className="text-xs font-semibold text-primary tracking-wider">Tresor</span>
          </div>
          <div className="flex gap-0.5" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
            <TitleBtn onClick={minimize} label="Minimize"><Minus size={10} /></TitleBtn>
            <TitleBtn onClick={close} isClose label="Close"><X size={10} /></TitleBtn>
          </div>
        </div>
      )}

      <div className="px-6 py-6 flex flex-col gap-5">
        {/* Brand */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Cloud size={26} className="text-primary" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              {mode === "forgot" ? "Reset Password" : mode === "recovery" ? "New Password" : "Tresor Sync"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mode === "login"   ? "Sign in to sync your vault"
              : mode === "signup" ? "Create an account to get started"
              : mode === "forgot" ? "We'll email you a link to reset it"
              :                     "Choose a new password for your account"}
            </p>
          </div>
        </div>

        {/* Tab switcher — login / signup only */}
        {(mode === "login" || mode === "signup") && (
          <div className="flex rounded-lg border border-border bg-secondary p-0.5 gap-0.5">
            {(["login", "signup"] as Mode[]).map(t => (
              <button
                key={t}
                onClick={() => setMode(t)}
                className={cn(
                  "flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer border-none",
                  mode === t
                    ? "bg-background text-foreground shadow-sm"
                    : "bg-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "login" ? "Log In" : "Sign Up"}
              </button>
            ))}
          </div>
        )}

        {/* Fields */}
        <div className="flex flex-col gap-3">
          {mode !== "recovery" && (
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-muted-foreground">Email</label>
              <Input
                type="email"
                value={email}
                autoFocus
                onChange={e => { setEmail(e.target.value); clear(); }}
                onKeyDown={handleKeyDown}
                placeholder="you@example.com"
                className="h-9 bg-secondary border-border"
              />
            </div>
          )}

          {mode !== "forgot" && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {mode === "recovery" ? "New Password" : "Password"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => setMode("forgot")}
                    className="text-[11px] text-primary hover:underline bg-transparent border-none cursor-pointer p-0"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  value={password}
                  autoFocus={mode === "recovery"}
                  onChange={e => { setPassword(e.target.value); clear(); }}
                  onKeyDown={handleKeyDown}
                  placeholder="••••••••"
                  className="h-9 bg-secondary border-border pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0"
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          )}

          {(mode === "signup" || mode === "recovery") && (
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-muted-foreground">Confirm Password</label>
              <Input
                type={showPw ? "text" : "password"}
                value={confirmPw}
                onChange={e => { setConfirmPw(e.target.value); clear(); }}
                onKeyDown={handleKeyDown}
                placeholder="••••••••"
                className="h-9 bg-secondary border-border"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md">
              {error}
            </p>
          )}
          {success && (
            <p className="text-xs text-green-600 dark:text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-2 rounded-md">
              {success}
            </p>
          )}
        </div>

        <Button
          className="w-full h-9 text-sm font-semibold"
          onClick={
            mode === "login"  ? handleLogin
            : mode === "signup" ? handleSignup
            : mode === "forgot" ? handleForgot
            :                     handleResetPassword
          }
          disabled={loading}
        >
          {loading
            ? (mode === "login" ? "Signing in…" : mode === "signup" ? "Creating account…" : mode === "forgot" ? "Sending…" : "Updating…")
            : (mode === "login" ? "Log In"      : mode === "signup" ? "Create Account"    : mode === "forgot" ? "Send Reset Link" : "Update Password")}
        </Button>

        {mode === "forgot" && (
          <button
            type="button"
            onClick={() => setMode("login")}
            className="text-xs text-muted-foreground hover:text-foreground text-center bg-transparent border-none cursor-pointer p-0"
          >
            ← Back to log in
          </button>
        )}

        {mode !== "recovery" && (
          <p className="text-[10px] text-muted-foreground text-center">
            Your vault files stay encrypted on your device.<br />Only metadata and encrypted files sync to the cloud.
          </p>
        )}
      </div>
    </div>
  );

  if (!isTauri) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        {inner}
      </div>
    );
  }
  return inner;
}

function TitleBtn({ children, onClick, isClose, label }: {
  children: React.ReactNode; onClick: () => void; isClose?: boolean; label: string;
}) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={cn(
        "w-[28px] h-[28px] flex items-center justify-center border-none rounded-sm text-muted-foreground transition-colors cursor-pointer p-0",
        isClose ? "hover:bg-red-900/60 hover:text-red-400" : "hover:bg-white/8 hover:text-foreground",
      )}
      style={{ background: "transparent" }}>
      {children}
    </button>
  );
}
