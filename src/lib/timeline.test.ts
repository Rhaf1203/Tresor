import { describe, it, expect } from "vitest";
import { expiryBucket, groupByExpiry, BUCKET_ORDER } from "./timeline";
import { EXPIRY_WARNING_DAYS } from "./expiry";

const NOW = new Date("2026-06-13T00:00:00.000Z").getTime();
const MS_PER_DAY = 86_400_000;

function inDays(days: number): string {
  return new Date(NOW + days * MS_PER_DAY).toISOString();
}

describe("expiryBucket", () => {
  it("returns none for missing or invalid dates", () => {
    expect(expiryBucket(undefined, NOW)).toBe("none");
    expect(expiryBucket("not-a-date", NOW)).toBe("none");
  });

  it("returns expired for past dates", () => {
    expect(expiryBucket(inDays(-1), NOW)).toBe("expired");
    expect(expiryBucket(inDays(-1000), NOW)).toBe("expired");
  });

  it("matches the status-badge warning window for soon", () => {
    expect(expiryBucket(inDays(1), NOW)).toBe("soon");
    expect(expiryBucket(inDays(EXPIRY_WARNING_DAYS), NOW)).toBe("soon");
    expect(expiryBucket(inDays(EXPIRY_WARNING_DAYS + 1), NOW)).toBe("upcoming");
  });

  it("splits upcoming at 90 days", () => {
    expect(expiryBucket(inDays(90), NOW)).toBe("upcoming");
    expect(expiryBucket(inDays(91), NOW)).toBe("later");
  });
});

describe("groupByExpiry", () => {
  const doc = (name: string, expirationDate?: string) => ({ name, expirationDate });

  it("returns only non-empty buckets in urgency order", () => {
    const groups = groupByExpiry([doc("later", inDays(200)), doc("dead", inDays(-5)), doc("undated")], NOW);
    expect(groups.map(g => g.bucket)).toEqual(["expired", "later", "none"]);
  });

  it("orders buckets exactly like BUCKET_ORDER when all are present", () => {
    const groups = groupByExpiry([
      doc("a"), doc("b", inDays(-1)), doc("c", inDays(5)), doc("d", inDays(60)), doc("e", inDays(365)),
    ], NOW);
    expect(groups.map(g => g.bucket)).toEqual([...BUCKET_ORDER]);
  });

  it("sorts dated buckets soonest-first", () => {
    const groups = groupByExpiry([doc("b", inDays(20)), doc("a", inDays(3)), doc("c", inDays(29))], NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0].docs.map(d => d.name)).toEqual(["a", "b", "c"]);
  });

  it("keeps caller order inside the undated bucket", () => {
    const groups = groupByExpiry([doc("z"), doc("a"), doc("m")], NOW);
    expect(groups[0].docs.map(d => d.name)).toEqual(["z", "a", "m"]);
  });

  it("returns nothing for an empty vault", () => {
    expect(groupByExpiry([], NOW)).toEqual([]);
  });
});
