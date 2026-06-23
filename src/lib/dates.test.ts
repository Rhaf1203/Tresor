import { describe, it, expect } from "vitest";
import {
  MS_PER_DAY, daysUntilExact, daysUntil, isExpired, isExpiringWithin,
  formatShortDate, formatMediumDate, formatLongDate,
} from "./dates";

const NOW = new Date("2026-06-12T10:00:00.000Z");
const inDays = (n: number) => new Date(NOW.getTime() + n * MS_PER_DAY);

describe("daysUntilExact", () => {
  it("is positive for future dates and negative for past", () => {
    expect(daysUntilExact(inDays(5), NOW)).toBeCloseTo(5);
    expect(daysUntilExact(inDays(-3), NOW)).toBeCloseTo(-3);
  });
});

describe("daysUntil", () => {
  it("rounds partial days up", () => {
    expect(daysUntil(new Date(NOW.getTime() + 0.2 * MS_PER_DAY), NOW)).toBe(1);
    expect(daysUntil(inDays(2), NOW)).toBe(2);
  });
});

describe("isExpired", () => {
  it("is true only once the date is past", () => {
    expect(isExpired(inDays(-1), NOW)).toBe(true);
    expect(isExpired(inDays(1), NOW)).toBe(false);
  });
});

describe("isExpiringWithin", () => {
  it("matches future dates inside the window only", () => {
    expect(isExpiringWithin(inDays(3), 7, NOW)).toBe(true);
    expect(isExpiringWithin(inDays(7), 7, NOW)).toBe(true);
    expect(isExpiringWithin(inDays(8), 7, NOW)).toBe(false);
  });
  it("excludes already-expired dates", () => {
    expect(isExpiringWithin(inDays(-1), 7, NOW)).toBe(false);
  });
});

describe("formatters", () => {
  it("produce the expected en-US shapes", () => {
    const d = new Date("2026-06-12T09:30:00.000Z");
    expect(formatShortDate(d)).toBe("Jun 12");
    expect(formatMediumDate(d)).toBe("Jun 12, 2026");
    expect(formatLongDate(d)).toBe("June 12, 2026");
  });
});
