import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface ContextMenuItem {
  label: string;
  icon?: React.ReactNode;
  action: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown as a tooltip so users know why the item is disabled. */
  disabledReason?: string;
  separator?: boolean;
}

export default function ContextMenu({ x, y, items, onClose }: {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Adjust position so menu doesn't overflow viewport
  const safeX = Math.min(x, window.innerWidth  - 160);
  const safeY = Math.min(y, window.innerHeight - items.length * 32 - 16);

  // Focus the first enabled item so arrow keys work immediately
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    first?.focus();
  }, []);

  useEffect(() => {
    function handleDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const buttons = Array.from(
        ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [],
      );
      if (buttons.length === 0) return;
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      buttons[(current + step + buttons.length) % buttons.length]?.focus();
    }
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="ctx-menu fixed z-[9999] min-w-[148px] bg-card border border-border rounded-lg shadow-xl py-1 select-none"
      style={{ left: safeX, top: safeY }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) =>
        item.separator ? (
          <div key={i} className="my-1 border-t border-border/60" />
        ) : (
          <button
            key={i}
            role="menuitem"
            disabled={item.disabled}
            title={item.disabled ? item.disabledReason : undefined}
            onClick={() => { if (!item.disabled) { item.action(); onClose(); } }}
            className={cn(
              "w-full flex items-center gap-2.5 px-3 py-1.5 touch:py-2.5 text-xs text-left transition-colors cursor-default",
              "outline-none focus-visible:bg-secondary",
              item.danger
                ? "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10"
                : "text-foreground hover:bg-secondary",
              item.disabled && "opacity-40 cursor-not-allowed",
            )}
          >
            {item.icon && <span className="w-3.5 shrink-0 flex items-center justify-center">{item.icon}</span>}
            {item.label}
          </button>
        )
      )}
    </div>,
    document.body,
  );
}
