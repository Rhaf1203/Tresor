import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

const { getTextContent, render, destroy, getDocument } = vi.hoisted(() => {
  const getTextContent = vi.fn();
  const getViewport    = vi.fn(() => ({ width: 100, height: 100 }));
  const render         = vi.fn(() => ({ promise: Promise.resolve() }));
  const getPage        = vi.fn(() => Promise.resolve({ getTextContent, getViewport, render }));
  const destroy        = vi.fn(() => Promise.resolve());
  const getDocument    = vi.fn(() => ({ promise: Promise.resolve({ getPage, destroy }) }));
  return { getTextContent, getViewport, render, getPage, destroy, getDocument };
});

vi.mock("pdfjs-dist", () => ({ getDocument, GlobalWorkerOptions: {} }));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker.js" }));

import { pdfFirstPageSource } from "./pdf";

beforeAll(() => {
  // jsdom has no real canvas — stub just enough for the rasterise path.
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as never;
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob(["img"], { type: "image/png" }));
  };
});

beforeEach(() => {
  getTextContent.mockReset();
  render.mockClear();
  destroy.mockClear();
});

describe("pdfFirstPageSource", () => {
  it("returns the embedded text for a digital PDF and skips rendering", async () => {
    getTextContent.mockResolvedValue({
      items: [{ str: "Passport No P1234567A" }, { str: "valid until 2030-01-01" }],
    });

    const source = await pdfFirstPageSource(new Blob(["pdf"]));

    expect(source.text).toContain("P1234567A");
    expect(source.image).toBeUndefined();
    expect(render).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("ignores marked-content items that carry no text", async () => {
    getTextContent.mockResolvedValue({
      items: [{ type: "beginMarkedContent" }, { str: "Driver License N01-23-456789" }],
    });

    const source = await pdfFirstPageSource(new Blob(["pdf"]));
    expect(source.text).toBe("Driver License N01-23-456789");
  });

  it("rasterises the first page when there is no text layer (scanned PDF)", async () => {
    getTextContent.mockResolvedValue({ items: [{ str: "x" }] }); // below the threshold

    const source = await pdfFirstPageSource(new Blob(["pdf"]));

    expect(source.text).toBeUndefined();
    expect(source.image).toBeInstanceOf(Blob);
    expect(render).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("always destroys the document, even if reading the page throws", async () => {
    getTextContent.mockRejectedValueOnce(new Error("corrupt"));
    await expect(pdfFirstPageSource(new Blob(["pdf"]))).rejects.toThrow("corrupt");
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
