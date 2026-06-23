import { describe, it, expect } from "vitest";
import { nextIndexByArrow, isNavKey, NavRect } from "./gridNav";

/** 3×3 grid laid out in reading order, 100px cells with 10px gaps. */
function grid3x3(): NavRect[] {
  const rects: NavRect[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      rects.push({ x: col * 110, y: row * 110, w: 100, h: 100 });
    }
  }
  return rects;
}

/** Vertical list of 4 rows. */
function list4(): NavRect[] {
  return Array.from({ length: 4 }, (_, i) => ({ x: 0, y: i * 40, w: 300, h: 36 }));
}

describe("isNavKey", () => {
  it("accepts only arrow keys", () => {
    expect(isNavKey("ArrowUp")).toBe(true);
    expect(isNavKey("Enter")).toBe(false);
    expect(isNavKey("a")).toBe(false);
  });
});

describe("nextIndexByArrow", () => {
  it("returns -1 for an empty collection", () => {
    expect(nextIndexByArrow([], 0, "ArrowDown")).toBe(-1);
  });

  it("enters the collection at the start going down/right, at the end going up/left", () => {
    const rects = list4();
    expect(nextIndexByArrow(rects, -1, "ArrowDown")).toBe(0);
    expect(nextIndexByArrow(rects, -1, "ArrowRight")).toBe(0);
    expect(nextIndexByArrow(rects, -1, "ArrowUp")).toBe(3);
    expect(nextIndexByArrow(rects, -1, "ArrowLeft")).toBe(3);
  });

  it("left/right step through reading order and clamp at the edges", () => {
    const rects = grid3x3();
    expect(nextIndexByArrow(rects, 4, "ArrowRight")).toBe(5);
    expect(nextIndexByArrow(rects, 4, "ArrowLeft")).toBe(3);
    expect(nextIndexByArrow(rects, 0, "ArrowLeft")).toBe(0);
    expect(nextIndexByArrow(rects, 8, "ArrowRight")).toBe(8);
  });

  it("up/down move by column in a grid", () => {
    const rects = grid3x3();
    expect(nextIndexByArrow(rects, 4, "ArrowDown")).toBe(7);
    expect(nextIndexByArrow(rects, 4, "ArrowUp")).toBe(1);
    expect(nextIndexByArrow(rects, 0, "ArrowDown")).toBe(3);
  });

  it("up/down stay put at the grid's vertical edges", () => {
    const rects = grid3x3();
    expect(nextIndexByArrow(rects, 1, "ArrowUp")).toBe(1);
    expect(nextIndexByArrow(rects, 7, "ArrowDown")).toBe(7);
  });

  it("up/down behave like prev/next in a vertical list", () => {
    const rects = list4();
    expect(nextIndexByArrow(rects, 1, "ArrowDown")).toBe(2);
    expect(nextIndexByArrow(rects, 1, "ArrowUp")).toBe(0);
  });

  it("prefers the same column over a closer row in another column", () => {
    // Two columns; right column has an extra row in between (staggered)
    const rects: NavRect[] = [
      { x: 0,   y: 0,   w: 100, h: 100 }, // 0: left top
      { x: 110, y: 50,  w: 100, h: 100 }, // 1: right middle (vertically closer)
      { x: 0,   y: 110, w: 100, h: 100 }, // 2: left bottom (same column)
    ];
    expect(nextIndexByArrow(rects, 0, "ArrowDown")).toBe(2);
  });
});
