// Vault layout preference — which shape the main screen takes. Kept out of
// App.tsx so the persistence and window-size rules are unit-testable.

export type VaultLayout = "cards" | "list" | "table" | "timeline" | "classic";

export interface LayoutDef {
  id: VaultLayout;
  label: string;
  desc: string;
}

export const LAYOUTS: readonly LayoutDef[] = [
  { id: "cards",    label: "Cards",    desc: "Sidebar with a card grid" },
  { id: "list",     label: "List",     desc: "Sidebar with compact rows" },
  { id: "table",    label: "Table",    desc: "Spreadsheet-style columns" },
  { id: "timeline", label: "Timeline", desc: "Grouped by expiration" },
  { id: "classic",  label: "Classic",  desc: "Single column with folders" },
];

const LAYOUT_KEY = "fv_layout";

export function loadLayout(storage: Pick<Storage, "getItem"> = localStorage): VaultLayout {
  const saved = storage.getItem(LAYOUT_KEY);
  return LAYOUTS.some(l => l.id === saved) ? (saved as VaultLayout) : "cards";
}

export function saveLayout(layout: VaultLayout, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(LAYOUT_KEY, layout);
}

export interface WinSize {
  minW: number; minH: number;
  defW: number; defH: number;
  key: string;
}

// Classic is a narrow single column; every other layout is two-pane and needs
// real width. Sizes are remembered per shape so switching back restores the
// window the user had for that shape.
export function winSizeFor(layout: VaultLayout): WinSize {
  return layout === "classic"
    ? { minW: 480, minH: 620, defW: 520,  defH: 700, key: "fv_win_size_classic" }
    : { minW: 800, minH: 560, defW: 1000, defH: 680, key: "fv_win_size_panel" };
}
