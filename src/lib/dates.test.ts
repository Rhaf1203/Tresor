import { describe, it, expect } from "vitest";
import {
  MS_PER_DAY, daysUntil, isExpired, isExpiringWithin,
  formatShortDate, formatMediumDate, formatLongDate,
} from "./dates";

const NOW = new Date("2026-06-12T10:00:00.000Z");
const inDays = (n: number) => new Date(NOW.getTime() + n * MS_PER_DAY);

describe("daysUntil", () => {
  it("is positive for future dates and negative for past", () => {
    expect(daysUntil(inDays(5), NOW)).toBe(5);
    expect(daysUntil(inDays(-3), NOW)).toBe(-3);
  });

  it("counts calendar days, whatever the time of day", () => {
    const lateEvening = new Date(2026, 5, 12, 23, 30);
    expect(daysUntil("2026-06-12", lateEvening)).toBe(0);
    expect(daysUntil("2026-06-13", lateEvening)).toBe(1);
  });

  it("is NaN for an unparseable date", () => {
    expect(daysUntil("not-a-date", NOW)).toBeNaN();
  });
});

describe("isExpired", () => {
  it("is true only once the date is past", () => {
    expect(isExpired(inDays(-1), NOW)).toBe(true);
    expect(isExpired(inDays(1), NOW)).toBe(false);
    expect(isExpired(inDays(0), NOW)).toBe(false);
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
