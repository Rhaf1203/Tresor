// UI zoom (view scaling) — a per-user view adjustment applied as CSS `zoom`
// on the document root. Kept pure so the clamping/step math is unit-testable.

export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 1.5;
export const ZOOM_STEP = 0.1;
const ZOOM_KEY = "fv_zoom";

/** Round to whole percent and clamp into the supported range. */
export function clampZoom(z: number): number {
  const rounded = Math.round(z * 100) / 100;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, rounded));
}

export function loadZoom(storage: Pick<Storage, "getItem"> = localStorage): number {
  const raw = Number(storage.getItem(ZOOM_KEY));
  return Number.isFinite(raw) && raw > 0 ? clampZoom(raw) : 1;
}

export function saveZoom(zoom: number, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(ZOOM_KEY, String(zoom));
}

/** Step the zoom one notch in a direction, clamped to the range. */
export function nextZoom(current: number, direction: 1 | -1): number {
  return clampZoom(current + direction * ZOOM_STEP);
}

/** Human-readable percentage label, e.g. 1.1 → "110%". */
export function zoomLabel(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}
