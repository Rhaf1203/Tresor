import { useSyncExternalStore } from "react";

// Matches Tailwind's max-sm, so CSS and JS switch layout at the same width
const query = typeof window.matchMedia === "function" ? window.matchMedia("(max-width: 639px)") : null;

function subscribe(onChange: () => void) {
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => query?.matches ?? false);
}
