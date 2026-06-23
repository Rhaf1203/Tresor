import { describe, it, expect } from "vitest";
import { clampZoom, loadZoom, saveZoom, nextZoom, zoomLabel, ZOOM_MIN, ZOOM_MAX } from "./zoom";

describe("clampZoom", () => {
  it("keeps values inside the range", () => {
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(ZOOM_MIN)).toBe(ZOOM_MIN);
    expect(clampZoom(ZOOM_MAX)).toBe(ZOOM_MAX);
  });
  it("clamps out-of-range values", () => {
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(5)).toBe(ZOOM_MAX);
  });
  it("rounds to whole percent", () => {
    expect(clampZoom(1.234)).toBe(1.23);
  });
});

describe("nextZoom", () => {
  it("steps up and down by 10%", () => {
    expect(nextZoom(1, 1)).toBe(1.1);
    expect(nextZoom(1, -1)).toBe(0.9);
  });
  it("never exceeds the bounds", () => {
    expect(nextZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(nextZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN);
  });
});

describe("loadZoom / saveZoom", () => {
  it("defaults to 1 when nothing is stored", () => {
    expect(loadZoom({ getItem: () => null })).toBe(1);
  });
  it("defaults to 1 for garbage values", () => {
    expect(loadZoom({ getItem: () => "not-a-number" })).toBe(1);
  });
  it("round-trips a stored value", () => {
    const store: Record<string, string> = {};
    saveZoom(1.2, { setItem: (k, v) => { store[k] = v; } });
    expect(loadZoom({ getItem: k => store[k] ?? null })).toBe(1.2);
  });
  it("clamps a stored out-of-range value", () => {
    expect(loadZoom({ getItem: () => "9" })).toBe(ZOOM_MAX);
  });
});

describe("zoomLabel", () => {
  it("formats as a percentage", () => {
    expect(zoomLabel(1)).toBe("100%");
    expect(zoomLabel(1.1)).toBe("110%");
    expect(zoomLabel(0.7)).toBe("70%");
  });
});
