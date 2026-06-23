// Maps global key presses to app actions. Pure so the whole matrix is testable.

export type ShortcutAction =
  | "focus-search" | "open-add" | "toggle-batch" | "clear-filters"
  | "zoom-in" | "zoom-out" | "zoom-reset";

export interface ShortcutKey {
  key: string;
  ctrlKey: boolean;
}

export interface ShortcutContext {
  /** Any modal/overlay open — its own handlers own the keyboard then. */
  modalOpen: boolean;
  /** Focus is in an input or textarea — typing must never trigger shortcuts. */
  inEditableField: boolean;
}

export function resolveShortcut(k: ShortcutKey, ctx: ShortcutContext): ShortcutAction | null {
  if (ctx.modalOpen || ctx.inEditableField) return null;
  if (k.ctrlKey && k.key === "f") return "focus-search";
  if (k.ctrlKey && k.key === "n") return "open-add";
  if (k.ctrlKey && k.key === "b") return "toggle-batch";
  // View scaling — "+" arrives as "=" without Shift on most layouts
  if (k.ctrlKey && (k.key === "=" || k.key === "+")) return "zoom-in";
  if (k.ctrlKey && k.key === "-") return "zoom-out";
  if (k.ctrlKey && k.key === "0") return "zoom-reset";
  // "/" mirrors Ctrl+F for the web, where browsers may keep Ctrl-combos for themselves.
  if (!k.ctrlKey && k.key === "/") return "focus-search";
  if (!k.ctrlKey && k.key === "Escape") return "clear-filters";
  return null;
}
