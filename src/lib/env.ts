export const isTauri = "__TAURI_INTERNALS__" in window;

// The `capture` attribute on file inputs only opens a camera on touch
// devices; elsewhere the button would just duplicate "Browse files…".
export const supportsCameraCapture = !isTauri && navigator.maxTouchPoints > 0;
