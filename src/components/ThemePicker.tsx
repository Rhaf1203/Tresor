import React, { useState, useCallback } from "react";
import { Check, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useDismiss } from "../lib/useDismiss";
import { Theme, THEMES, LIGHT_THEMES, DARK_THEMES } from "../lib/themes";

/** Theme swatch — split circle showing the theme's background and accent. */
export function ThemeSwatch({ t, active, onPick }: { t: Theme; active: boolean; onPick: (t: Theme) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={() => onPick(t)}
          aria-pressed={active} aria-label={`Theme: ${THEMES[t].label}`}
          className={cn(
            "w-7 h-7 touch:w-[44px] touch:h-[44px] rounded-full border-2 cursor-pointer p-0 transition-transform",
            active ? "border-primary scale-110" : "border-border/70 hover:scale-105",
          )}
          style={{ background: `linear-gradient(135deg, ${THEMES[t].preview[0]} 50%, ${THEMES[t].preview[1]} 50%)` }}
        />
      </TooltipTrigger>
      <TooltipContent side="top" className="text-[10px]">{THEMES[t].label}</TooltipContent>
    </Tooltip>
  );
}

/** Dropdown listing every theme grouped into light and dark. */
export function ThemePicker({ theme, onThemeChange }: { theme: Theme; onThemeChange: (t: Theme) => void }) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  function renderRow(t: Theme) {
    const active = theme === t;
    return (
      <button key={t}
        onClick={() => { onThemeChange(t); setOpen(false); }}
        aria-label={`Theme: ${THEMES[t].label}${active ? " (active)" : ""}`}
        className={cn(
          "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer w-full border-none",
          active ? "bg-primary/15 text-primary" : "bg-transparent text-foreground hover:bg-secondary",
        )}
      >
        <div className="flex rounded-md overflow-hidden w-8 h-[18px] shrink-0 border border-black/10">
          <div className="flex-1" style={{ background: THEMES[t].preview[0] }} />
          <div className="w-3" style={{ background: THEMES[t].preview[1] }} />
        </div>
        <span className="flex-1">{THEMES[t].label}</span>
        {active && <Check size={11} className="shrink-0 opacity-70" />}
      </button>
    );
  }

  return (
    <div ref={ref} className="relative">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => setOpen(o => !o)}
            aria-label={`Theme: ${THEMES[theme].label}`} aria-expanded={open}
            className="h-[26px] w-[26px] touch:h-[44px] touch:w-[44px] text-muted-foreground hover:text-primary hover:bg-white/5">
            <Palette size={14} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Theme: {THEMES[theme].label}</TooltipContent>
      </Tooltip>

      {open && (
        <div className="absolute right-0 top-7 w-[180px] bg-popover border border-border rounded-xl shadow-xl shadow-black/20 p-1.5 flex flex-col gap-0 z-50">
          <p className="text-[9px] font-semibold text-muted-foreground uppercase tracking-widest px-2.5 pt-1.5 pb-1 select-none">Light</p>
          {LIGHT_THEMES.map(renderRow)}
          <div className="my-1 h-px bg-border/60 mx-2" />
          <p className="text-[9px] font-semibold text-muted-foreground uppercase tracking-widest px-2.5 pt-0.5 pb-1 select-none">Dark</p>
          {DARK_THEMES.map(renderRow)}
        </div>
      )}
    </div>
  );
}
