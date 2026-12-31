import { useState, useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { friendlyAuthError } from "../lib/authErrors";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { closeWindow, minimizeWindow } from "../lib/windowControls";
import { isTauri } from "../lib/env";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, X, Eye, EyeOff } from "lucide-react";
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

const MODE_HEIGHT: Record<Mode, number> = { login: 460, signup: 550, forgot: 420, recovery: 480 };

const HEADING: Record<Mode, { title: string; hint: string }> = {
  login:    { title: "Welcome back",        hint: "Log in to open your vault." },
  signup:   { title: "Create your account", hint: "It's free. Next, you'll set up your first profile." },
  forgot:   { title: "Reset your password", hint: "We'll email you a link to choose a new one." },
  recovery: { title: "Choose a new password", hint: "This is the password for your Tresor account." },
};

// The desktop window is a compact 360px panel; the browser has room for
// comfortable sizes (the app's 13px root makes rem-based text too small there).
const SIZE = isTauri
  ? { title: "text-base", text: "text-xs", label: "text-[11px]", field: "h-9", tab: "py-1.5 text-xs" }
  : { title: "text-[26px] tracking-[-0.02em]", text: "text-[15px]", label: "text-[14px]", field: "h-[46px] text-[16px] md:text-[16px]", tab: "min-h-[44px] text-[15px]" };

/** The website's sign-up buttons link to /app?signup. */
function initialMode(recovery: boolean): Mode {
  if (recovery) return "recovery";
  return new URLSearchParams(window.location.search).has("signup") ? "signup" : "login";
}

export default function AuthModal({ onAuth, recovery = false }: Props) {
  const [mode, setMode]             = useState<Mode>(() => initialMode(recovery));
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

  function clear() { setError(""); setSuccess(""); }

  function switchMode(next: Mode) {
    clear();
    setPassword(""); setConfirmPw("");
    setMode(next);
  }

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
        switchMode("login");
        setSuccess("Check your email for a confirmation link, then log in.");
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

  // A real form, so Enter works and password managers can fill and save
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (mode === "login")         handleLogin();
    else if (mode === "signup")   handleSignup();
    else if (mode === "forgot")   handleForgot();
    else                          handleResetPassword();
  }

  const inner = (
    <div className={cn(
      "bg-background text-foreground text-[13px] flex flex-col",
      isTauri ? "h-full overflow-hidden" : "w-full",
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
            <TitleBtn onClick={minimizeWindow} label="Minimize"><Minus size={10} /></TitleBtn>
            <TitleBtn onClick={closeWindow} isClose label="Close"><X size={10} /></TitleBtn>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className={cn("flex flex-col", isTauri ? "px-6 py-6 gap-5" : "gap-[24px]")}>
        <div>
          <h1 className={cn("font-bold text-foreground", SIZE.title)}>{HEADING[mode].title}</h1>
          <p className={cn("text-muted-foreground mt-1", SIZE.text)}>{HEADING[mode].hint}</p>
        </div>

        {/* Tab switcher — login / signup only */}
        {(mode === "login" || mode === "signup") && (
          <div className="flex rounded-lg border border-border bg-secondary p-0.5 gap-0.5">
            {(["login", "signup"] as Mode[]).map(t => (
              <button
                key={t}
                type="button"
                aria-pressed={mode === t}
                onClick={() => switchMode(t)}
                className={cn(
                  SIZE.tab, "flex-1 font-medium rounded-md transition-colors cursor-pointer border-none",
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
            <label className="flex flex-col gap-1">
              <span className={cn(SIZE.label, "font-medium text-muted-foreground")}>Email</span>
              <Input
                type="email"
                autoComplete="email"
                value={email}
                autoFocus
                onChange={e => { setEmail(e.target.value); clear(); }}
                placeholder="you@example.com"
                className={cn(SIZE.field, "bg-secondary border-border")}
              />
            </label>
          )}

          {mode !== "forgot" && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-pw" className={cn(SIZE.label, "font-medium text-muted-foreground")}>
                  {mode === "recovery" ? "New Password" : "Password"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className={cn(SIZE.label, "relative tap text-primary hover:underline bg-transparent border-none cursor-pointer p-0")}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  id="auth-pw"
                  type={showPw ? "text" : "password"}
                  value={password}
                  autoFocus={mode === "recovery"}
                  onChange={e => { setPassword(e.target.value); clear(); }}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  aria-describedby={mode === "login" ? undefined : "auth-pw-hint"}
                  className={cn(SIZE.field, "bg-secondary border-border pr-11")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="tap absolute right-0 inset-y-0 w-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode !== "login" && <p id="auth-pw-hint" className={cn(SIZE.label, "text-muted-foreground")}>At least 8 characters</p>}
            </div>
          )}

          {(mode === "signup" || mode === "recovery") && (
            <label className="flex flex-col gap-1">
              <span className={cn(SIZE.label, "font-medium text-muted-foreground")}>Confirm Password</span>
              <Input
                type={showPw ? "text" : "password"}
                value={confirmPw}
                onChange={e => { setConfirmPw(e.target.value); clear(); }}
                autoComplete="new-password"
                className={cn(SIZE.field, "bg-secondary border-border")}
              />
            </label>
          )}

          {error && (
            <p role="alert" className={cn(SIZE.text, "text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-md")}>
              {error}
            </p>
          )}
          {success && (
            <p role="status" className={cn(SIZE.text, "text-green-800 dark:text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-2 rounded-md")}>
              {success}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className={cn("w-full font-semibold", SIZE.field)}
          disabled={loading}
        >
          {loading
            ? (mode === "login" ? "Signing in…" : mode === "signup" ? "Creating account…" : mode === "forgot" ? "Sending…" : "Updating…")
            : (mode === "login" ? "Log In"      : mode === "signup" ? "Create Account"    : mode === "forgot" ? "Send Reset Link" : "Update Password")}
        </Button>

        {mode === "forgot" && (
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={cn(SIZE.text, "relative tap text-muted-foreground hover:text-foreground text-center bg-transparent border-none cursor-pointer p-0")}
          >
            Back to log in
          </button>
        )}

        {mode !== "recovery" && (
          <p className={cn(SIZE.label, "text-muted-foreground")}>
            Files in a password-protected profile are encrypted before they sync. Document names and details are not.
          </p>
        )}
      </form>
    </div>
  );

  if (!isTauri) {
    return (
      <div className="h-dvh flex flex-col overflow-y-auto bg-background px-[20px] sm:px-[32px]">
        <header>
          <a href="/" title="Back to the Tresor website"
            className="mt-[10px] inline-flex min-h-[44px] items-center gap-[9px] rounded-[6px] text-[18px] font-semibold text-foreground no-underline outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <TresorIcon size={22} className="text-primary" />
            Tresor
          </a>
        </header>
        <main className="m-auto w-full max-w-[400px] py-[32px]">{inner}</main>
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
        isClose ? "hover:bg-destructive! hover:text-destructive-foreground" : "hover:bg-secondary! hover:text-foreground",
      )}
      style={{ background: "transparent" }}>
      {children}
    </button>
  );
}
