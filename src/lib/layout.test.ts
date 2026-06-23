import { describe, it, expect } from "vitest";
import { LAYOUTS, loadLayout, saveLayout, winSizeFor, VaultLayout } from "./layout";

function fakeStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
}

describe("loadLayout", () => {
  it("returns every persisted layout id", () => {
    for (const { id } of LAYOUTS) {
      expect(loadLayout(fakeStorage({ fv_layout: id }))).toBe(id);
    }
  });

  it("falls back to cards when nothing is saved", () => {
    expect(loadLayout(fakeStorage())).toBe("cards");
  });

  it("falls back to cards for unknown or corrupted values", () => {
    expect(loadLayout(fakeStorage({ fv_layout: "kanban" }))).toBe("cards");
    expect(loadLayout(fakeStorage({ fv_layout: "" }))).toBe("cards");
  });

  it("round-trips through saveLayout", () => {
    const storage = fakeStorage();
    saveLayout("timeline", storage);
    expect(loadLayout(storage)).toBe("timeline");
  });
});

describe("winSizeFor", () => {
  it("gives classic the original narrow window", () => {
    const s = winSizeFor("classic");
    expect(s.minW).toBeLessThan(600);
    expect(s.key).toContain("classic");
  });

  it("gives every two-pane layout the same wide window", () => {
    const panel = winSizeFor("cards");
    for (const id of ["list", "table", "timeline"] as VaultLayout[]) {
      expect(winSizeFor(id)).toEqual(panel);
    }
    expect(panel.minW).toBeGreaterThanOrEqual(800);
  });

  it("defaults are never below the minimums", () => {
    for (const { id } of LAYOUTS) {
      const s = winSizeFor(id);
      expect(s.defW).toBeGreaterThanOrEqual(s.minW);
      expect(s.defH).toBeGreaterThanOrEqual(s.minH);
    }
  });
});
