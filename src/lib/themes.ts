// The app's color themes. Each one is a hue for the neutrals, how strongly they
// are tinted, and an accent; everything else follows from that, so no theme can
// end up with a border, hover or text color that doesn't fit the others.
// themes.test.ts checks every combination for readability.

export type Theme =
  | "light" | "warm" | "rose" | "sky" | "sage"
  | "night" | "midnight" | "forest" | "ocean" | "violet" | "ember";

export const LIGHT_THEMES: Theme[] = ["light", "warm", "rose", "sky", "sage"];
export const DARK_THEMES:  Theme[] = ["night", "midnight", "forest", "ocean", "violet", "ember"];

export interface ThemeDef {
  label: string;
  isDark: boolean;
  vars: Record<string, string>;
}

/** Lightness of each neutral surface and text, from 0 (black) to 1 (white). */
interface Scale {
  background: number; card: number; popover: number;
  secondary: number; muted: number; accent: number; border: number;
  foreground: number; mutedForeground: number;
}

const LIGHT: Scale = {
  background: 0.97, card: 0.995, popover: 0.995,
  secondary: 0.94, muted: 0.95, accent: 0.915, border: 0.875,
  foreground: 0.25, mutedForeground: 0.47,
};

// Charcoal, not black: pure black makes text glare and hides cards and lines
const DARK: Scale = {
  background: 0.185, card: 0.222, popover: 0.24,
  secondary: 0.27, muted: 0.255, accent: 0.31, border: 0.345,
  foreground: 0.93, mutedForeground: 0.725,
};

function defineTheme(label: string, isDark: boolean, hue: number, tint: number, primary: string): ThemeDef {
  const scale = isDark ? DARK : LIGHT;
  const neutral = (lightness: number) => {
    // Close to white there is almost no room for color before it stops being displayable
    const chroma = Math.min(tint, (1 - lightness) * 0.5);
    return `oklch(${lightness} ${Number(chroma.toFixed(4))} ${hue})`;
  };
  const foreground = neutral(scale.foreground);
  const onAccent = isDark ? "oklch(0.2 0.015 " + hue + ")" : "oklch(1 0 0)";

  return {
    label,
    isDark,
    vars: {
      "--background":             neutral(scale.background),
      "--foreground":             foreground,
      "--card":                   neutral(scale.card),
      "--card-foreground":        foreground,
      "--popover":                neutral(scale.popover),
      "--popover-foreground":     foreground,
      "--primary":                primary,
      "--primary-foreground":     onAccent,
      "--secondary":              neutral(scale.secondary),
      "--secondary-foreground":   foreground,
      "--muted":                  neutral(scale.muted),
      "--muted-foreground":       neutral(scale.mutedForeground),
      "--accent":                 neutral(scale.accent),
      "--accent-foreground":      foreground,
      "--destructive":            isDark ? "oklch(0.72 0.145 25)" : "oklch(0.505 0.19 27)",
      "--destructive-foreground": onAccent,
      "--border":                 neutral(scale.border),
      "--input":                  neutral(scale.border),
      "--ring":                   primary,
    },
  };
}

export const THEMES: Record<Theme, ThemeDef> = {
  light:    defineTheme("Light",    false, 75,  0.004, "oklch(0.495 0.108 65)"),
  warm:     defineTheme("Warm",     false, 75,  0.022, "oklch(0.485 0.13 42)"),
  rose:     defineTheme("Rose",     false, 5,   0.014, "oklch(0.51 0.165 358)"),
  sky:      defineTheme("Sky",      false, 240, 0.013, "oklch(0.49 0.13 250)"),
  sage:     defineTheme("Sage",     false, 150, 0.015, "oklch(0.48 0.1 155)"),
  night:    defineTheme("Night",    true,  75,  0.006, "oklch(0.79 0.148 75)"),
  midnight: defineTheme("Midnight", true,  265, 0.03,  "oklch(0.74 0.12 260)"),
  forest:   defineTheme("Forest",   true,  155, 0.02,  "oklch(0.76 0.13 152)"),
  ocean:    defineTheme("Ocean",    true,  220, 0.025, "oklch(0.78 0.105 205)"),
  violet:   defineTheme("Violet",   true,  300, 0.028, "oklch(0.76 0.12 300)"),
  ember:    defineTheme("Ember",    true,  45,  0.016, "oklch(0.76 0.13 48)"),
};

/** Half background, half accent: shows what the theme really looks like. */
export function swatch(theme: Theme): string {
  const { vars } = THEMES[theme];
  return `linear-gradient(135deg, ${vars["--background"]} 50%, ${vars["--primary"]} 50%)`;
}
