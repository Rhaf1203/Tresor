import { describe, it, expect } from "vitest";
import { extractExpirationDate, extractDocNumber, parseDocumentHints } from "./docParse";

const NOW = new Date("2026-06-12T00:00:00Z");

describe("extractExpirationDate", () => {
  it("reads a passport-style date next to an expiry label", () => {
    const text = "Date of Expiry\n15 JAN 2031\nDate of Issue\n15 JAN 2021";
    expect(extractExpirationDate(text, NOW)).toBe("2031-01-15");
  });

  it("prefers the labelled date even when another date is later", () => {
    const text = "VALID UNTIL 03/15/2029\nNEXT AUDIT 01/01/2035";
    expect(extractExpirationDate(text, NOW)).toBe("2029-03-15");
  });

  it("keeps a labelled date that is already past (expired document)", () => {
    const text = "EXPIRATION DATE: 2025-02-01";
    expect(extractExpirationDate(text, NOW)).toBe("2025-02-01");
  });

  it("falls back to the latest future date when nothing is labelled", () => {
    const text = "Issued 10 MAR 2022\nBorn 05 MAY 1990\nUntil who knows\n10 MAR 2032";
    expect(extractExpirationDate(text, NOW)).toBe("2032-03-10");
  });

  it("returns nothing when every unlabelled date is in the past", () => {
    expect(extractExpirationDate("Issued 01/05/2020, renewed 02/06/2021", NOW)).toBeUndefined();
  });

  it("parses ISO, month-name, and dashed numeric formats", () => {
    expect(extractExpirationDate("exp 2030-07-01", NOW)).toBe("2030-07-01");
    expect(extractExpirationDate("exp JAN 5, 2030", NOW)).toBe("2030-01-05");
    expect(extractExpirationDate("exp 12-31-2030", NOW)).toBe("2030-12-31");
  });

  it("treats a first number over 12 as the day", () => {
    expect(extractExpirationDate("exp 25/01/2030", NOW)).toBe("2030-01-25");
  });

  it("ignores impossible calendar dates", () => {
    expect(extractExpirationDate("exp 02/30/2030", NOW)).toBeUndefined();
  });

  it("returns nothing for text without dates", () => {
    expect(extractExpirationDate("REPUBLIKA NG PILIPINAS", NOW)).toBeUndefined();
  });
});

describe("extractDocNumber", () => {
  it("finds a TIN", () => {
    expect(extractDocNumber("TIN: 123-456-789-000")).toBe("123-456-789-000");
  });

  it("finds a PhilHealth number", () => {
    expect(extractDocNumber("PhilHealth 12-345678901-2")).toBe("12-345678901-2");
  });

  it("finds an SSS number", () => {
    expect(extractDocNumber("SSS No. 34-1234567-8")).toBe("34-1234567-8");
  });

  it("finds a driver's license number", () => {
    expect(extractDocNumber("License No. N01-23-456789")).toBe("N01-23-456789");
  });

  it("finds a passport number", () => {
    expect(extractDocNumber("Passport No. P1234567A")).toBe("P1234567A");
  });

  it("does not mistake a date for a document number", () => {
    expect(extractDocNumber("Valid until 12-31-2030")).toBeUndefined();
  });

  it("returns nothing when no known format appears", () => {
    expect(extractDocNumber("JUAN DELA CRUZ\nQUEZON CITY")).toBeUndefined();
  });
});

describe("parseDocumentHints", () => {
  it("extracts both fields from a realistic OCR dump", () => {
    const text = [
      "REPUBLIC OF THE PHILIPPINES",
      "PASAPORTE PASSPORT",
      "Passport No. P7654321B",
      "Date of Issue 10 FEB 2024",
      "Date of Expiry 10 FEB 2034",
    ].join("\n");
    expect(parseDocumentHints(text, NOW)).toEqual({
      expirationDate: "2034-02-10",
      docNumber: "P7654321B",
    });
  });
});
