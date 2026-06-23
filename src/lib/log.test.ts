import { describe, it, expect, beforeEach } from "vitest";
import { appendLog, loadLog, saveLog, mergeLog, clearLog } from "./log";
import type { LogEntry } from "../types";

const PID = "p1";

function entry(id: string, timestamp: string, action: LogEntry["action"] = "added"): LogEntry {
  return { id, action, docName: id, timestamp, device: "" };
}

beforeEach(() => localStorage.clear());

describe("appendLog", () => {
  it("returns the created entry with id, timestamp, and device", () => {
    const e = appendLog(PID, "added", "passport.pdf", "Windows desktop");
    expect(e.action).toBe("added");
    expect(e.docName).toBe("passport.pdf");
    expect(e.device).toBe("Windows desktop");
    expect(e.id).toBeTruthy();
    expect(loadLog(PID)).toHaveLength(1);
  });

  it("prepends newest-first", () => {
    appendLog(PID, "added", "first");
    appendLog(PID, "deleted", "second");
    expect(loadLog(PID).map(e => e.docName)).toEqual(["second", "first"]);
  });
});

describe("saveLog", () => {
  it("caps stored entries at 200", () => {
    const many = Array.from({ length: 250 }, (_, i) => entry(`e${i}`, `2026-01-01T00:00:${String(i).padStart(2, "0")}.000Z`));
    saveLog(PID, many);
    expect(loadLog(PID)).toHaveLength(200);
  });
});

describe("mergeLog", () => {
  it("de-duplicates by id", () => {
    const shared = entry("x", "2026-06-01T00:00:00.000Z");
    const merged = mergeLog([shared, entry("a", "2026-06-02T00:00:00.000Z")], [shared, entry("b", "2026-06-03T00:00:00.000Z")]);
    expect(merged.map(e => e.id).sort()).toEqual(["a", "b", "x"]);
  });

  it("sorts newest-first across both sources", () => {
    const local  = [entry("a", "2026-06-01T00:00:00.000Z")];
    const remote = [entry("b", "2026-06-05T00:00:00.000Z"), entry("c", "2026-06-03T00:00:00.000Z")];
    expect(mergeLog(local, remote).map(e => e.id)).toEqual(["b", "c", "a"]);
  });

  it("keeps the first occurrence when ids collide", () => {
    const localCopy  = { ...entry("x", "2026-06-01T00:00:00.000Z"), docName: "local" };
    const remoteCopy = { ...entry("x", "2026-06-01T00:00:00.000Z"), docName: "remote" };
    expect(mergeLog([localCopy], [remoteCopy])[0].docName).toBe("local");
  });

  it("caps the merged result at 200", () => {
    const a = Array.from({ length: 150 }, (_, i) => entry(`a${i}`, `2026-01-01T00:00:${String(i).padStart(2, "0")}.000Z`));
    const b = Array.from({ length: 150 }, (_, i) => entry(`b${i}`, `2026-02-01T00:00:${String(i).padStart(2, "0")}.000Z`));
    expect(mergeLog(a, b)).toHaveLength(200);
  });
});

describe("clearLog", () => {
  it("empties the stored log", () => {
    appendLog(PID, "added", "x");
    clearLog(PID);
    expect(loadLog(PID)).toEqual([]);
  });
});
