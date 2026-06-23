import { describe, it, expect } from "vitest";
import { fileLabel, truncateMiddle } from "./fileDisplay";

describe("fileLabel", () => {
  it("maps known extensions to canonical labels", () => {
    expect(fileLabel("pdf")).toBe("PDF");
    expect(fileLabel("jpeg")).toBe("JPG");
    expect(fileLabel("jpg")).toBe("JPG");
    expect(fileLabel("docx")).toBe("DOCX");
  });

  it("is case-insensitive", () => {
    expect(fileLabel("PDF")).toBe("PDF");
    expect(fileLabel("JpEg")).toBe("JPG");
  });

  it("uppercases unknown extensions", () => {
    expect(fileLabel("heic")).toBe("HEIC");
  });

  it("falls back to FILE for an empty extension", () => {
    expect(fileLabel("")).toBe("FILE");
  });
});

describe("truncateMiddle", () => {
  it("leaves short names untouched", () => {
    expect(truncateMiddle("invoice.pdf")).toBe("invoice.pdf");
  });

  it("keeps the extension visible when truncating", () => {
    const out = truncateMiddle("a-very-long-passport-scan-2024.pdf");
    expect(out.endsWith(".pdf")).toBe(true);
    expect(out).toContain("…");
    expect(out.length).toBeLessThanOrEqual(22);
  });

  it("respects a custom max length", () => {
    const out = truncateMiddle("a-very-long-passport-scan-2024.pdf", 12);
    expect(out.endsWith(".pdf")).toBe(true);
    expect(out).toContain("…");
  });

  it("handles names without an extension", () => {
    const out = truncateMiddle("a".repeat(40));
    expect(out).toContain("…");
    expect(out.endsWith(".")).toBe(false);
  });

  it("treats a trailing long dotted segment as part of the name, not an extension", () => {
    // ".something7+" is longer than 6 chars, so it is not kept as an extension
    const out = truncateMiddle("report.2024longsuffix", 14);
    expect(out).toContain("…");
  });
});
