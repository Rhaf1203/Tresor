import { describe, it, expect, vi, beforeEach } from "vitest";
import { recognizeDocumentText } from "./ocr";

const recognize    = vi.fn();
const terminate    = vi.fn();
const createWorker = vi.fn();
vi.mock("tesseract.js", () => ({ createWorker }));

beforeEach(() => {
  recognize.mockReset().mockResolvedValue({ data: { text: "VALID UNTIL 2030-01-01" } });
  terminate.mockReset().mockResolvedValue(undefined);
  createWorker.mockReset().mockResolvedValue({ recognize, terminate });
});

describe("recognizeDocumentText", () => {
  it("loads every asset from our own origin, never a CDN", async () => {
    await recognizeDocumentText(new Blob(["x"]));
    expect(createWorker).toHaveBeenCalledWith("eng", 1, {
      workerPath: "/tesseract/worker.min.js",
      corePath: "/tesseract/",
      langPath: "/tesseract/",
      workerBlobURL: false,
    });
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
