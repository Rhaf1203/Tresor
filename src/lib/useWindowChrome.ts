import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { isTauri } from "./env";
import { VaultLayout, winSizeFor } from "./layout";

/**
 * Manages the native window frame for the vault: restores the remembered size
 * for the current layout, re-applies size/min rules when the layout changes
 * (without yanking a maximized/fullscreen window), and tracks + persists the
 * floating window size. Returns whether the window is currently maximized.
 *
 * No-op on web, where it always reports `false`.
 */
export function useWindowChrome(layout: VaultLayout): boolean {
  const [isMaximized, setIsMaximized] = useState(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  // Restore size on entry and re-apply when the layout changes
  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    const { minW, minH, defW, defH, key } = winSizeFor(layout);
    let w = defW, h = defH;
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved && saved.w >= minW && saved.h >= minH) { w = saved.w; h = saved.h; }
    } catch { /* fall back to defaults */ }
    // Switching layout must not yank the user out of a maximized or fullscreen
    // window. When the window is in either state we touch nothing at all —
    // setMinSize/setResizable/setSize can each force Windows to restore the
    // frame, which is the "snaps back to default size" bug. The size/min rules
    // are re-applied the next time the window is floating.
    Promise.all([win.isMaximized(), win.isFullscreen()]).then(([maximized, fullscreen]) => {
      if (maximized || fullscreen) return;
      win.setMinSize(new LogicalSize(minW, minH)).catch(() => {});
      win.setResizable(true).catch(() => {});
      win.setMaximizable(true).catch(() => {});
      win.setSize(new LogicalSize(w, h)).then(() => win.center().catch(() => {})).catch(() => {});
    }).catch(() => {});
  }, [layout]);

  // Maximize state sync + remember window size across sessions
  useEffect(() => {
    if (!isTauri) return;
    const win = getCurrentWindow();
    win.isMaximized().then(setIsMaximized).catch(() => {});
    let unlisten: (() => void) | undefined;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    win.onResized(({ payload }) => {
      Promise.all([win.isMaximized(), win.isFullscreen()]).then(([maximized, fullscreen]) => {
        setIsMaximized(maximized);
        // Never persist a maximized/fullscreen frame as the remembered floating size
        if (maximized || fullscreen) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
          const size = payload.toLogical(await win.scaleFactor());
          localStorage.setItem(winSizeFor(layoutRef.current).key, JSON.stringify({
            w: Math.round(size.width), h: Math.round(size.height),
          }));
        }, 400);
      }).catch(() => {});
    }).then(fn => { unlisten = fn; }).catch(() => {});
    return () => { clearTimeout(saveTimer); unlisten?.(); };
  }, []);

  return isMaximized;
}
