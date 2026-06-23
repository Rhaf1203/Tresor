import { describe, it, expect, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useThemeEffect } from "./useThemeEffect";
import { THEMES, Theme } from "./themes";

describe("useThemeEffect", () => {
  beforeEach(() => {
    document.documentElement.className = "";
    document.documentElement.removeAttribute("style");
    localStorage.clear();
  });

  it("adds the dark class for a dark theme and persists the choice", () => {
    renderHook(() => useThemeEffect("night"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("fv_theme")).toBe("night");
  });

  it("removes the dark class for a light theme", () => {
    document.documentElement.classList.add("dark");
    renderHook(() => useThemeEffect("light"));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("writes the theme's CSS variables onto the root element", () => {
    renderHook(() => useThemeEffect("light"));
    const [prop, val] = Object.entries(THEMES.light.vars)[0];
    expect(document.documentElement.style.getPropertyValue(prop)).toBe(val);
  });

  it("re-applies when the theme changes", () => {
    const { rerender } = renderHook(({ theme }) => useThemeEffect(theme), {
      initialProps: { theme: "night" as Theme },
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    rerender({ theme: "light" as Theme });
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("fv_theme")).toBe("light");
  });
});
