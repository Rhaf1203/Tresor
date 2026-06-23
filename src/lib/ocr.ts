// OCR runs entirely in the browser via tesseract.js — the photo never leaves
// the device. On the web the worker/wasm/language data are fetched from the
// library's CDN on first use. On desktop the CSP (script-src 'self') blocks
// those fetches, so the assets are vendored into public/tesseract/ (see
// scripts/vendor-tesseract.mjs) and loaded from the bundle instead — fully
// offline and private.

import { isTauri } from "./env";

export const OCR_ASSET_BASE = "/tesseract";

/** Tesseract worker options that point at the vendored, self-hosted assets. */
export function localOcrOptions(base = OCR_ASSET_BASE) {
  return {
    workerPath: `${base}/worker.min.js`,
    corePath: `${base}/`,
    langPath: `${base}/`,
    workerBlobURL: false,
  };
}

export async function recognizeDocumentText(image: Blob): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  // OEM 1 = LSTM only, matching the 4.0.0 language data we vendor.
  const worker = isTauri
    ? await createWorker("eng", 1, localOcrOptions())
    : await createWorker("eng");
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
