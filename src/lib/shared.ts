import { getCurrentWindow } from "@tauri-apps/api/window";
import React from "react";

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

export function dragTitle(e: React.MouseEvent): void {
  if (!("__TAURI_INTERNALS__" in window)) return;
  const t = e.target as HTMLElement;
  if (e.button === 0 && !t.closest("button"))
    getCurrentWindow().startDragging().catch(() => {});
}

export const PREVIEWABLE = new Set(["pdf", "jpg", "jpeg", "png"]);
