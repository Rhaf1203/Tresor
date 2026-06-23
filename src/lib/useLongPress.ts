import { useCallback, useRef } from "react";

export const LONG_PRESS_MS = 500;
export const MOVE_TOLERANCE_PX = 10;

/**
 * Touch long-press detection — the touch equivalent of right-click.
 * iOS Safari never fires `contextmenu` for touch, so rows need this to reach
 * the context menu at all.
 *
 * Returns a factory so a single hook instance (one finger, one shared timer)
 * can hand per-row handlers to any number of list items:
 *
 *   const longPressFor = useLongPress<Document>((doc, x, y) => openMenu(doc, x, y));
 *   <div {...longPressFor(doc)} />
 */
export function useLongPress<T>(onLongPress: (target: T, x: number, y: number) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const fired = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
  }, []);

  return useCallback((target: T) => ({
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      start.current = { x: t.clientX, y: t.clientY };
      fired.current = false;
      cancel();
      timer.current = setTimeout(() => {
        timer.current = null;
        fired.current = true;
        onLongPress(target, start.current.x, start.current.y);
      }, LONG_PRESS_MS);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      if (Math.abs(t.clientX - start.current.x) > MOVE_TOLERANCE_PX
        || Math.abs(t.clientY - start.current.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onTouchEnd: (e: React.TouchEvent) => {
      // Once the menu opened, the release must not become a click on the row
      // (which would open the document underneath the menu).
      if (fired.current) e.preventDefault();
      cancel();
    },
    onTouchCancel: () => cancel(),
  }), [onLongPress, cancel]);
}
