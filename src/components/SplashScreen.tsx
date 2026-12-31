import React, { useEffect, useState } from "react";
import { Minus, X } from "lucide-react";
import TresorIcon from "./TresorIcon";
import { cn } from "@/lib/utils";
import { isTauri } from "../lib/env";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { closeWindow, minimizeWindow } from "../lib/windowControls";

interface Props { onDone: () => void; }

export default function SplashScreen({ onDone }: Props) {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if ("__TAURI_INTERNALS__" in window) {
      const win = getCurrentWindow();
      win.setSize(new LogicalSize(360, 460)).catch(() => {});
      win.setResizable(false).catch(() => {});
      win.setMaximizable(false).catch(() => {});
      win.center().catch(() => {});
    }

    const t1 = setTimeout(() => setVisible(true), 80);
    const t2 = setTimeout(() => setFading(true), 650);
    const t3 = setTimeout(() => onDone(), 900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  return (
    <div className={cn(isTauri ? "h-[460px]" : "h-dvh", "bg-background flex flex-col overflow-hidden select-none")}>
      {/* Title bar — Tauri only */}
      {isTauri && (
        <div
          data-tauri-drag-region
          className="h-8 flex items-center justify-between px-3 bg-background border-b border-border shrink-0"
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

      {/* Splash content */}
      <div
        className={cn(
          "flex-1 flex flex-col items-center justify-center gap-7 transition-opacity duration-200",
          visible && !fading ? "opacity-100" : "opacity-0",
        )}
      >
        {/* Icon */}
        <div className="w-[88px] h-[88px] rounded-3xl bg-primary/10 border border-primary/25 flex items-center justify-center shadow-[0_0_40px_0px] shadow-primary/20">
          <TresorIcon size={46} className="text-primary" />
        </div>

        {/* Text */}
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl font-bold text-foreground tracking-tight">Tresor</h1>
          <p className="text-sm text-muted-foreground">Your personal document treasury</p>
        </div>

        {/* Loading indicator */}
        <div className="flex flex-col items-center gap-2 mt-1">
          <div className="w-32 h-0.5 rounded-full bg-border overflow-hidden">
            <div className="h-full bg-primary/50 rounded-full "
              style={{ width: "0%", animation: "splash-load 0.6s ease-out forwards" }}
            />
          </div>
          <span className="text-[11px] text-muted-foreground tracking-wider">Opening your treasury…</span>
        </div>

        <style>{`
          @keyframes splash-load {
            0%   { width: 0% }
            60%  { width: 70% }
            100% { width: 100% }
          }
        `}</style>
      </div>
    </div>
  );
}

function TitleBtn({ children, onClick, isClose, label }: {
  children: React.ReactNode; onClick: () => void; isClose?: boolean; label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "w-[28px] h-[28px] flex items-center justify-center border-none rounded-sm text-muted-foreground transition-colors cursor-pointer p-0",
        isClose ? "hover:bg-destructive! hover:text-destructive-foreground" : "hover:bg-secondary! hover:text-foreground",
      )}
      style={{ background: "transparent" }}
    >
      {children}
    </button>
  );
}
