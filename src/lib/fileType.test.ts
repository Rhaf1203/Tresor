import { describe, it, expect } from "vitest";
import { matchesFileType, assertFileContentMatches, FileValidationError } from "./fileType";

const PDF  = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const PNG  = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
const JPG  = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const ZIP  = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]);
const OLE  = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]);
const EXE  = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]); // MZ — a Windows executable

describe("matchesFileType", () => {
  it("accepts files whose content matches their extension", () => {
    expect(matchesFileType(PDF, "pdf")).toBe(true);
    expect(matchesFileType(PNG, "png")).toBe(true);
    expect(matchesFileType(JPG, "jpg")).toBe(true);
    expect(matchesFileType(JPG, "jpeg")).toBe(true);
    expect(matchesFileType(ZIP, "docx")).toBe(true);
    expect(matchesFileType(ZIP, "xlsx")).toBe(true);
    expect(matchesFileType(OLE, "doc")).toBe(true);
    expect(matchesFileType(OLE, "xls")).toBe(true);
  });

  it("rejects a renamed executable regardless of extension", () => {
    for (const ext of ["pdf", "png", "jpg", "docx", "doc"]) {
      expect(matchesFileType(EXE, ext)).toBe(false);
    }
  });

  it("rejects content/extension mismatches between document types", () => {
    expect(matchesFileType(PNG, "pdf")).toBe(false);
    expect(matchesFileType(PDF, "jpg")).toBe(false);
    expect(matchesFileType(OLE, "docx")).toBe(false);
  });

  it("accepts anything as txt — plain text has no signature", () => {
    expect(matchesFileType(new TextEncoder().encode("notes"), "txt")).toBe(true);
    expect(matchesFileType(EXE, "txt")).toBe(true);
  });

  it("rejects files shorter than the signature", () => {
    expect(matchesFileType(new Uint8Array([0x25]), "pdf")).toBe(false);
    expect(matchesFileType(new Uint8Array(0), "png")).toBe(false);
  });

  it("rejects file types the vault doesn't support", () => {
    expect(matchesFileType(EXE, "exe")).toBe(false);
    expect(matchesFileType(PDF, "")).toBe(false);
  });

  it("is case-insensitive about the extension", () => {
    expect(matchesFileType(PDF, "PDF")).toBe(true);
  });
});

describe("assertFileContentMatches", () => {
  it("throws a FileValidationError naming the file and type", () => {
    expect(() => assertFileContentMatches(EXE, "invoice.pdf", "pdf"))
      .toThrow(FileValidationError);
    expect(() => assertFileContentMatches(EXE, "invoice.pdf", "pdf"))
      .toThrow(/invoice\.pdf.*\.pdf file/);
  });

  it("passes silently for matching content", () => {
    expect(() => assertFileContentMatches(PDF, "real.pdf", "pdf")).not.toThrow();
  });
});
