import { useEffect } from "react";
import { Theme, THEMES } from "./themes";

/**
 * Applies a theme to the document: toggles the `dark` class, persists the
 * choice, and writes each theme CSS variable onto the root element.
 */
export function useThemeEffect(theme: Theme): void {
  useEffect(() => {
    const t = THEMES[theme];
    document.documentElement.classList.toggle("dark", t.isDark);
    localStorage.setItem("fv_theme", theme);
    for (const [prop, val] of Object.entries(t.vars)) {
      document.documentElement.style.setProperty(prop, val);
    }
  }, [theme]);
}
