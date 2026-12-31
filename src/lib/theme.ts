import { flushSync } from "react-dom";
import { Theme, THEMES } from "./themes";

const STORAGE_KEY = "fv_theme";

/** The saved theme. "night" also covers the legacy "dark" value. */
export function loadTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved && Object.keys(THEMES).includes(saved) ? saved as Theme : "night";
}

export function saveTheme(theme: Theme): void {
  localStorage.setItem(STORAGE_KEY, theme);
}

/** Colors the page, and the phone's status bar to match. */
export function applyTheme(theme: Theme): void {
  const { isDark, vars } = THEMES[theme];
  const root = document.documentElement;
  root.classList.toggle("dark", isDark);
  for (const [prop, val] of Object.entries(vars)) root.style.setProperty(prop, val);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--background"]);
}

/**
 * Remembers a theme and fades the whole page to it. `commit` updates the React
 * state that shows which theme is active. Switches at once where fading isn't
 * supported, or when the user prefers less motion.
 */
export function fadeToTheme(theme: Theme, commit: () => void): void {
  saveTheme(theme);
  const change = () => {
    applyTheme(theme);
    flushSync(commit);
  };
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) change();
  else document.startViewTransition(change);
}
