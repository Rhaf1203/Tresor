import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyTheme, fadeToTheme, loadTheme, saveTheme } from "./theme";
import { THEMES } from "./themes";

beforeEach(() => localStorage.clear());
afterEach(() => { Reflect.deleteProperty(document, "startViewTransition"); vi.unstubAllGlobals(); });

it("carries a color picked on the website into the app", () => {
  saveTheme("rose");
  expect(loadTheme()).toBe("rose");
});

it("falls back to night for unknown or legacy values", () => {
  expect(loadTheme()).toBe("night");
  for (const bad of ["dark", "nope", "toString"]) {
    localStorage.setItem("fv_theme", bad);
    expect(loadTheme()).toBe("night");
  }
});

it("switches between light and dark", () => {
  applyTheme("rose");
  expect(document.documentElement.classList.contains("dark")).toBe(false);
  applyTheme("ocean");
  expect(document.documentElement.classList.contains("dark")).toBe(true);
});

it("switches at once where fading isn't supported", () => {
  const commit = vi.fn();
  fadeToTheme("sky", commit);
  expect(commit).toHaveBeenCalledOnce();
  expect(loadTheme()).toBe("sky");
  expect(document.documentElement.style.getPropertyValue("--primary")).toBe(THEMES.sky.vars["--primary"]);
});

it("fades, unless the user prefers less motion", () => {
  const start = vi.fn((change: () => void) => change());
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true });

  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  fadeToTheme("violet", () => {});
  expect(start).toHaveBeenCalledOnce();

  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  fadeToTheme("light", () => {});
  expect(start).toHaveBeenCalledOnce();
  expect(document.documentElement.classList.contains("dark")).toBe(false);
});
