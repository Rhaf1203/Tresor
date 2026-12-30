// OCR runs entirely on the device via tesseract.js — the photo never leaves it.
// The worker, wasm and language data are vendored into public/tesseract/ (see
// scripts/vendor-tesseract.mjs) and served from our own origin, so no
// third-party code ever runs next to an open vault.

const OCR_ASSET_BASE = "/tesseract";

const OCR_OPTIONS = {
  workerPath: `${OCR_ASSET_BASE}/worker.min.js`,
  corePath: `${OCR_ASSET_BASE}/`,
  langPath: `${OCR_ASSET_BASE}/`,
  workerBlobURL: false,
};

export async function recognizeDocumentText(image: Blob): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  // OEM 1 = LSTM only, matching the 4.0.0 language data we vendor.
  const worker = await createWorker("eng", 1, OCR_OPTIONS);
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
