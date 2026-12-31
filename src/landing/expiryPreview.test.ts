import { describe, expect, it } from "vitest";
import { previewExpiry } from "./expiryPreview";

const NOW = new Date(2026, 11, 30, 22, 0);

describe("previewExpiry", () => {
  it("says when the warning would start", () => {
    expect(previewExpiry("2027-03-31", NOW)).toMatch(/^91 days left\. .*warning you on .*Mar.*1.*2027/);
  });
  it("switches to warning at 30 days", () => {
    expect(previewExpiry("2027-01-30", NOW)).toMatch(/^31 days left\. .*would start/);
    expect(previewExpiry("2027-01-29", NOW)).toBe("30 days left. Tresor would already be warning you.");
  });
  it("handles today and the past", () => {
    expect(previewExpiry("2026-12-30", NOW)).toMatch(/expires today/);
    expect(previewExpiry("2026-12-29", NOW)).toBe("It expired 1 day ago. Tresor would mark it Expired.");
  });
  it("waits for a complete date", () => {
    for (const d of ["", "0002-01-01", "2027-01"]) expect(previewExpiry(d, NOW)).toBeNull();
  });
});
