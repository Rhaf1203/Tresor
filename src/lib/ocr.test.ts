import { describe, it, expect, vi, beforeEach } from "vitest";
import { recognizeDocumentText, localOcrOptions, OCR_ASSET_BASE } from "./ocr";

// Flip the platform per test — recognizeDocumentText reads isTauri at call time.
let isTauriFlag = false;
vi.mock("./env", () => ({
  get isTauri() { return isTauriFlag; },
  supportsCameraCapture: false,
}));

const recognize    = vi.fn();
const terminate    = vi.fn();
const createWorker = vi.fn();
vi.mock("tesseract.js", () => ({ createWorker }));

beforeEach(() => {
  isTauriFlag = false;
  recognize.mockReset().mockResolvedValue({ data: { text: "VALID UNTIL 2030-01-01" } });
  terminate.mockReset().mockResolvedValue(undefined);
  createWorker.mockReset().mockResolvedValue({ recognize, terminate });
});

describe("localOcrOptions", () => {
  it("points every asset path at the vendored base", () => {
    expect(localOcrOptions()).toEqual({
      workerPath: `${OCR_ASSET_BASE}/worker.min.js`,
      corePath: `${OCR_ASSET_BASE}/`,
      langPath: `${OCR_ASSET_BASE}/`,
      workerBlobURL: false,
    });
  });
});

describe("recognizeDocumentText", () => {
  it("uses the CDN defaults on the web", async () => {
    await recognizeDocumentText(new Blob(["x"]));
    expect(createWorker).toHaveBeenCalledWith("eng");
  });

  it("loads the vendored, self-hosted assets on desktop", async () => {
    isTauriFlag = true;
    await recognizeDocumentText(new Blob(["x"]));
    expect(createWorker).toHaveBeenCalledWith("eng", 1, localOcrOptions());
  });

  it("returns the recognised text and always terminates the worker", async () => {
    const text = await recognizeDocumentText(new Blob(["x"]));
    expect(text).toContain("2030-01-01");
    expect(terminate).toHaveBeenCalledTimes(1);
  });

  it("terminates the worker even when recognition throws", async () => {
    recognize.mockRejectedValueOnce(new Error("bad image"));
    await expect(recognizeDocumentText(new Blob(["x"]))).rejects.toThrow("bad image");
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
