import { describe, it, expect } from "vitest";
import { PERSONAL_DOCS, CATEGORY_COUNT } from "./categories";

describe("built-in categories", () => {
  it("CATEGORY_COUNT matches the list the app actually creates", () => {
    expect(CATEGORY_COUNT).toBe(PERSONAL_DOCS.length);
  });

  it("every category has a unique, non-empty name and an icon", () => {
    const names = PERSONAL_DOCS.map(c => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of PERSONAL_DOCS) {
      expect(c.name.trim().length).toBeGreaterThan(0);
      expect(c.Icon).toBeTruthy();
    }
  });
});
