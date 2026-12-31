import { describe, expect, it } from "vitest";
import { DARK_THEMES, LIGHT_THEMES, THEMES } from "./themes";

type Rgb = [number, number, number];

/** oklch(...) to linear sRGB; values outside 0..1 can't be shown on a normal screen. */
function toLinear(color: string): Rgb {
  const [L, C, h] = color.match(/[\d.]+/g)!.map(Number);
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const encode = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const decode = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** `top` at the given opacity over `under`, blended the way browsers do. */
const over = (top: Rgb, under: Rgb, alpha: number) =>
  top.map((v, i) => decode(encode(v) * alpha + encode(under[i]) * (1 - alpha))) as Rgb;

const SURFACES = ["--background", "--card", "--popover", "--secondary", "--muted", "--accent"];

describe.each([...LIGHT_THEMES, ...DARK_THEMES])("%s", name => {
  const { vars } = THEMES[name];
  const color = (key: string) => toLinear(vars[key]);

  it("only uses colors a screen can show", () => {
    for (const [key, value] of Object.entries(vars)) {
      for (const v of toLinear(value)) {
        expect(v, key).toBeGreaterThan(-0.002);
        expect(v, key).toBeLessThan(1.002);
      }
    }
  });

  it("keeps text readable on every surface", () => {
    for (const surface of SURFACES) {
      expect(contrast(color("--foreground"), color(surface)), surface).toBeGreaterThan(7);
      expect(contrast(color("--muted-foreground"), color(surface)), surface).toBeGreaterThan(4.5);
    }
  });

  it("keeps accents readable, including on their own tint", () => {
    for (const key of ["--primary", "--destructive"]) {
      expect(contrast(color(`${key}-foreground`), color(key)), key).toBeGreaterThan(4.5);
      for (const surface of ["--background", "--card", "--popover"]) {
        expect(contrast(color(key), color(surface)), `${key} on ${surface}`).toBeGreaterThan(4.5);
        const tinted = over(color(key), color(surface), 0.15);
        expect(contrast(color(key), tinted), `${key} on its tint over ${surface}`).toBeGreaterThan(4.5);
      }
    }
  });

  it("shows where cards end", () => {
    for (const surface of ["--background", "--card"]) {
      expect(contrast(color("--border"), color(surface)), surface).toBeGreaterThan(1.25);
    }
  });
});
