import { useEffect } from "react";
import { nextIndexByArrow, isNavKey } from "./gridNav";

/**
 * Desktop file-manager arrow-key navigation across document tiles. Moves DOM
 * focus between elements marked with `data-doc-id`; Enter/Space/Delete are left
 * to each focused tile so there's no double-firing. Ignored while a modal is
 * open or while focus is in the sidebar, header, or an input field.
 */
export function useDocumentArrowNav(
  modalOpenRef: React.RefObject<boolean>,
  setActiveDoc: (id: string | null) => void,
): void {
  useEffect(() => {
    function onArrowNav(e: KeyboardEvent) {
      if (modalOpenRef.current || !isNavKey(e.key)) return;
      const focused = document.activeElement as HTMLElement | null;
      const onDoc = focused?.hasAttribute("data-doc-id") ?? false;
      const idle  = !focused || focused === document.body;
      // Don't hijack arrows while focus is in the sidebar, header, or a field
      if (!onDoc && !idle) return;

      const els = Array.from(document.querySelectorAll<HTMLElement>("[data-doc-id]"));
      if (!els.length) return;
      e.preventDefault();
      const rects = els.map(el => {
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
      const curIdx = onDoc ? els.indexOf(focused!) : -1;
      const nextIdx = nextIndexByArrow(rects, curIdx, e.key);
      if (nextIdx < 0) return;
      const el = els[nextIdx];
      setActiveDoc(el.dataset.docId ?? null);
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    }
    window.addEventListener("keydown", onArrowNav);
    return () => window.removeEventListener("keydown", onArrowNav);
  }, [modalOpenRef, setActiveDoc]);
}
