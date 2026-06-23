import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const config = JSON.parse(
  readFileSync(join(process.cwd(), "src-tauri", "tauri.conf.json"), "utf8"),
);

describe("tauri window config", () => {
  // Tauri intercepts OS drag-and-drop on the WebView by default, which blocks
  // HTML5 drag-and-drop on Windows. The app relies on HTML5 DnD to re-file
  // documents between categories, so this must stay disabled.
  it("disables the native drag-drop handler so HTML5 DnD works", () => {
    const win = config.app.windows[0];
    expect(win.dragDropEnabled).toBe(false);
  });
});

describe("tauri CSP", () => {
  const csp: string = config.app.security.csp;

  // tesseract.js compiles its wasm core and runs in a worker; both need to be
  // allowed for offline desktop OCR to load.
  it("allows wasm compilation for OCR", () => {
    expect(csp).toMatch(/script-src[^;]*'wasm-unsafe-eval'/);
  });

  it("allows web workers for OCR", () => {
    expect(csp).toMatch(/worker-src[^;]*'self'/);
  });
});
