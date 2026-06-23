import { describe, it, expect } from "vitest";
import { pickAccentFromPixels } from "./avatarColor";

/** Builds RGBA pixel data from [r, g, b, a] tuples. */
function pixels(...px: [number, number, number, number][]): number[] {
  return px.flat();
}

function repeat(px: [number, number, number, number], times: number): [number, number, number, number][] {
  return Array.from({ length: times }, () => px);
}

function hexChannels(hex: string): { r: number; g: number; b: number } {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

const HEX_RE = /^#[0-9a-f]{6}$/;

describe("pickAccentFromPixels", () => {
  it("derives a red-family accent from a red-dominant image", () => {
    const hex = pickAccentFromPixels(pixels(...repeat([200, 40, 40, 255], 20)));
    expect(hex).toMatch(HEX_RE);
    const { r, g, b } = hexChannels(hex!);
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
  });

  it("derives a blue-family accent from a blue-dominant image", () => {
    const hex = pickAccentFromPixels(pixels(...repeat([30, 80, 220, 255], 20)));
    const { r, g, b } = hexChannels(hex!);
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });

  it("the dominant hue wins over a minority hue", () => {
    const hex = pickAccentFromPixels(pixels(
      ...repeat([30, 160, 60, 255], 30),  // green majority
      ...repeat([200, 40, 40, 255], 5),   // red minority
    ));
    const { r, g } = hexChannels(hex!);
    expect(g).toBeGreaterThan(r);
  });

  it("ignores transparent pixels entirely", () => {
    const hex = pickAccentFromPixels(pixels(
      ...repeat([200, 40, 40, 0], 50),    // transparent red
      ...repeat([30, 80, 220, 255], 3),   // opaque blue
    ));
    const { r, b } = hexChannels(hex!);
    expect(b).toBeGreaterThan(r);
  });

  it("returns null when there is no usable color", () => {
    // grays, near-black, near-white, transparent
    expect(pickAccentFromPixels(pixels(
      [128, 128, 128, 255], [10, 10, 10, 255], [250, 250, 250, 255], [255, 0, 0, 10],
    ))).toBeNull();
    expect(pickAccentFromPixels([])).toBeNull();
  });

  it("clamps extreme inputs into a readable accent range", () => {
    // Neon green at full saturation should come back toned down but still green
    const hex = pickAccentFromPixels(pixels(...repeat([0, 255, 0, 255], 10)));
    expect(hex).toMatch(HEX_RE);
    const { r, g, b } = hexChannels(hex!);
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
    expect(g).toBeLessThan(255); // not raw neon
  });
});
