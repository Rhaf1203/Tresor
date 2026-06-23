// Spatial arrow-key navigation over a set of element bounding boxes.
// Pure geometry so every layout (card grid, list, table) shares one
// tested implementation.

export interface NavRect { x: number; y: number; w: number; h: number }

export type NavKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

export function isNavKey(key: string): key is NavKey {
  return key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";
}

/**
 * Returns the index to move to, or -1 when there is nothing to select.
 * Left/right step through reading order; up/down jump to the nearest item
 * in that direction, preferring the same column (so card grids feel like
 * grids and lists feel like lists). With no current selection, any key
 * enters the collection at the start (or the end for up/left).
 */
export function nextIndexByArrow(rects: readonly NavRect[], current: number, key: NavKey): number {
  if (rects.length === 0) return -1;
  if (current < 0 || current >= rects.length) {
    return key === "ArrowUp" || key === "ArrowLeft" ? rects.length - 1 : 0;
  }
  if (key === "ArrowLeft")  return Math.max(0, current - 1);
  if (key === "ArrowRight") return Math.min(rects.length - 1, current + 1);

  const cur = rects[current];
  const cx = cur.x + cur.w / 2;
  const cy = cur.y + cur.h / 2;
  let best = current;
  let bestScore = Infinity;
  for (let i = 0; i < rects.length; i++) {
    if (i === current) continue;
    const r = rects[i];
    const dy = r.y + r.h / 2 - cy;
    if (key === "ArrowDown" ? dy <= 0.5 : dy >= -0.5) continue;
    // Column alignment dominates so the same column wins; vertical distance
    // breaks ties between equally-aligned candidates (picks the nearest row).
    const score = Math.abs(r.x + r.w / 2 - cx) * 3 + Math.abs(dy);
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}
