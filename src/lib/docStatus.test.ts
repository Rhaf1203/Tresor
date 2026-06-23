import { describe, it, expect } from "vitest";
import { docStatus, STATUS_BADGE } from "./docStatus";

const NOW = Date.parse("2026-06-12T00:00:00Z");
const DAY = 86_400_000;

describe("docStatus", () => {
  it("is null without an expiration date", () => {
    expect(docStatus(undefined, NOW)).toBeNull();
    expect(docStatus("", NOW)).toBeNull();
  });

  it("is null for an unparseable date instead of pretending it's active", () => {
    expect(docStatus("not-a-date", NOW)).toBeNull();
  });

  it("is expired (archive) once the date has passed", () => {
    expect(docStatus("2026-06-10", NOW)).toBe("archive");
  });

  it("warns within the 30-day window", () => {
    expect(docStatus(new Date(NOW + 1 * DAY).toISOString(), NOW)).toBe("warning");
    expect(docStatus(new Date(NOW + 30 * DAY).toISOString(), NOW)).toBe("warning");
  });

  it("is active beyond the warning window", () => {
    expect(docStatus(new Date(NOW + 31 * DAY).toISOString(), NOW)).toBe("active");
  });
});

describe("STATUS_BADGE", () => {
  it("speaks the user's language — 'Expired', not the internal 'archive'", () => {
    expect(STATUS_BADGE.archive.label).toBe("Expired");
    expect(STATUS_BADGE.warning.label).toBe("Expiring");
    expect(STATUS_BADGE.active.label).toBe("Active");
  });

  it("colors match the app-wide semantics: red = expired, yellow = expiring, green = active", () => {
    expect(STATUS_BADGE.archive.cls).toContain("red");
    expect(STATUS_BADGE.warning.cls).toContain("yellow");
    expect(STATUS_BADGE.active.cls).toContain("green");
  });
});
