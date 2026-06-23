import { useEffect } from "react";

/**
 * Tracks whether an OS file is being dragged anywhere over the window (for a
 * visual drop affordance) and swallows stray drops so the WebView never
 * navigates away to the dropped file. `onDragging` reflects the current state;
 * `onClearDropTarget` fires on drop to reset any folder hover highlight.
 */
export function useFileDragDetection(
  onDragging: (dragging: boolean) => void,
  onClearDropTarget: () => void,
): void {
  useEffect(() => {
    let counter = 0;
    const enter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) { counter++; onDragging(true); }
    };
    const leave = () => {
      counter = Math.max(0, counter - 1);
      if (counter === 0) onDragging(false);
    };
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    const drop = (e: DragEvent) => { e.preventDefault(); counter = 0; onDragging(false); onClearDropTarget(); };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [onDragging, onClearDropTarget]);
}
