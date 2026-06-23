import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Document, Profile } from "../types";
import { saveProfiles, saveDocs } from "../storage";
import {
  buildExpiryDigest, notifyExpiringDocuments, sendAppNotification,
  EXPIRY_WARNING_DAYS,
} from "./expiry";

// Web path is exercised (isTauri=false); the Notification API is stubbed.
vi.mock("./env", () => ({ isTauri: false }));

class MockNotification {
  static permission: NotificationPermission = "granted";
  static instances: { title: string; body?: string }[] = [];
  static requestPermission = vi.fn(async () => MockNotification.permission);
  constructor(title: string, options?: { body?: string }) {
    MockNotification.instances.push({ title, body: options?.body });
  }
}

const NOW = new Date("2026-06-12T10:00:00.000Z");

function daysFromNow(days: number): string {
  return new Date(NOW.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

const profile = (id: string, name: string): Profile => ({ id, name, avatar: "", color: "#fff" });

function doc(id: string, name: string, expirationDate?: string): Document {
  return {
    id, name, folderId: "f1", tags: [], notes: "", filePath: "",
    originalName: `${name}.pdf`, dateAdded: NOW.toISOString(),
    fileType: "pdf", fileSize: 1, expirationDate,
  };
}

beforeEach(() => {
  localStorage.clear();
  MockNotification.permission = "granted";
  MockNotification.instances = [];
  MockNotification.requestPermission.mockClear();
  vi.stubGlobal("Notification", MockNotification);
});

afterEach(() => vi.unstubAllGlobals());

// ── buildExpiryDigest ─────────────────────────────────────────

describe("buildExpiryDigest", () => {
  it("classifies expired, expiring, and safe documents across profiles", () => {
    saveProfiles([profile("p1", "Lorenzo"), profile("p2", "Maria")]);
    saveDocs([
      doc("d1", "Passport", daysFromNow(-1)),
      doc("d2", "License", daysFromNow(10)),
      doc("d3", "Visa", daysFromNow(EXPIRY_WARNING_DAYS + 5)),
      doc("d4", "Birth Certificate"),
    ], "p1");
    saveDocs([doc("d5", "Insurance", daysFromNow(EXPIRY_WARNING_DAYS))], "p2");

    const digest = buildExpiryDigest(NOW);
    expect(digest.expired).toEqual(["Passport (Lorenzo)"]);
    expect(digest.expiring).toEqual(["License (Lorenzo)", "Insurance (Maria)"]);
  });

  it("returns empty lists when no profiles exist", () => {
    expect(buildExpiryDigest(NOW)).toEqual({ expired: [], expiring: [] });
  });

  it("ignores documents with malformed expiration dates", () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs([doc("d1", "Broken", "not-a-date")], "p1");
    expect(buildExpiryDigest(NOW)).toEqual({ expired: [], expiring: [] });
  });
});

// ── sendAppNotification (web path) ────────────────────────────

describe("sendAppNotification", () => {
  it("shows a notification when permission is granted", async () => {
    expect(await sendAppNotification("Title", "Body")).toBe(true);
    expect(MockNotification.instances).toEqual([{ title: "Title", body: "Body" }]);
  });

  it("does not show or prompt when permission is denied", async () => {
    MockNotification.permission = "denied";
    expect(await sendAppNotification("Title", "Body", { prompt: true })).toBe(false);
    expect(MockNotification.instances).toHaveLength(0);
    expect(MockNotification.requestPermission).not.toHaveBeenCalled();
  });

  it("only prompts for permission when prompt: true", async () => {
    MockNotification.permission = "default";
    expect(await sendAppNotification("T", "B")).toBe(false);
    expect(MockNotification.requestPermission).not.toHaveBeenCalled();

    MockNotification.requestPermission.mockImplementationOnce(async () => {
      MockNotification.permission = "granted";
      return "granted";
    });
    expect(await sendAppNotification("T", "B", { prompt: true })).toBe(true);
    expect(MockNotification.requestPermission).toHaveBeenCalledOnce();
  });
});

// ── notifyExpiringDocuments ───────────────────────────────────

describe("notifyExpiringDocuments", () => {
  it("sends one digest covering expired and expiring documents", async () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs([doc("d1", "Passport", daysFromNow(-2)), doc("d2", "License", daysFromNow(5))], "p1");

    expect(await notifyExpiringDocuments(NOW)).toBe(true);
    expect(MockNotification.instances).toHaveLength(1);
    expect(MockNotification.instances[0].body).toContain("Expired: Passport (Lorenzo).");
    expect(MockNotification.instances[0].body).toContain(`Expiring within ${EXPIRY_WARNING_DAYS} days: License (Lorenzo).`);
  });

  it("sends nothing when no documents are expired or expiring", async () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs([doc("d1", "Visa", daysFromNow(200))], "p1");

    expect(await notifyExpiringDocuments(NOW)).toBe(false);
    expect(MockNotification.instances).toHaveLength(0);
  });

  it("fires at most once per calendar day", async () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs([doc("d1", "Passport", daysFromNow(-2))], "p1");

    expect(await notifyExpiringDocuments(NOW)).toBe(true);
    expect(await notifyExpiringDocuments(NOW)).toBe(false);
    expect(MockNotification.instances).toHaveLength(1);

    const nextDay = new Date(NOW.getTime() + 86_400_000);
    expect(await notifyExpiringDocuments(nextDay)).toBe(true);
    expect(MockNotification.instances).toHaveLength(2);
  });

  it("does not burn the daily slot when permission is missing", async () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs([doc("d1", "Passport", daysFromNow(-2))], "p1");

    MockNotification.permission = "default";
    expect(await notifyExpiringDocuments(NOW)).toBe(false);

    // Permission granted later the same day — the digest still goes out
    MockNotification.permission = "granted";
    expect(await notifyExpiringDocuments(NOW)).toBe(true);
    expect(MockNotification.instances).toHaveLength(1);
  });

  it("summarizes long lists instead of dumping every name", async () => {
    saveProfiles([profile("p1", "Lorenzo")]);
    saveDocs(
      ["A", "B", "C", "D", "E"].map((n, i) => doc(`d${i}`, n, daysFromNow(-1))),
      "p1",
    );

    await notifyExpiringDocuments(NOW);
    expect(MockNotification.instances[0].body).toContain("and 2 more");
    expect(MockNotification.instances[0].body).not.toContain("D (Lorenzo)");
  });
});
