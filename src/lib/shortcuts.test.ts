import { describe, it, expect } from "vitest";
import { resolveShortcut, ShortcutContext } from "./shortcuts";

const FREE: ShortcutContext = { modalOpen: false, inEditableField: false };

describe("resolveShortcut", () => {
  it("maps the documented shortcuts", () => {
    expect(resolveShortcut({ key: "f", ctrlKey: true }, FREE)).toBe("focus-search");
    expect(resolveShortcut({ key: "n", ctrlKey: true }, FREE)).toBe("open-add");
    expect(resolveShortcut({ key: "b", ctrlKey: true }, FREE)).toBe("toggle-batch");
    expect(resolveShortcut({ key: "/", ctrlKey: false }, FREE)).toBe("focus-search");
  });

  it("Escape clears filters (and exits batch mode, as the tooltip promises)", () => {
    expect(resolveShortcut({ key: "Escape", ctrlKey: false }, FREE)).toBe("clear-filters");
  });

  it("maps the view-scaling shortcuts", () => {
    expect(resolveShortcut({ key: "=", ctrlKey: true }, FREE)).toBe("zoom-in");
    expect(resolveShortcut({ key: "+", ctrlKey: true }, FREE)).toBe("zoom-in");
    expect(resolveShortcut({ key: "-", ctrlKey: true }, FREE)).toBe("zoom-out");
    expect(resolveShortcut({ key: "0", ctrlKey: true }, FREE)).toBe("zoom-reset");
  });

  it("does nothing while a modal is open — Esc must not clear filters underneath", () => {
    const ctx: ShortcutContext = { modalOpen: true, inEditableField: false };
    expect(resolveShortcut({ key: "Escape", ctrlKey: false }, ctx)).toBeNull();
    expect(resolveShortcut({ key: "f", ctrlKey: true }, ctx)).toBeNull();
    expect(resolveShortcut({ key: "n", ctrlKey: true }, ctx)).toBeNull();
  });

  it("does nothing while typing in a field", () => {
    const ctx: ShortcutContext = { modalOpen: false, inEditableField: true };
    expect(resolveShortcut({ key: "/", ctrlKey: false }, ctx)).toBeNull();
    expect(resolveShortcut({ key: "b", ctrlKey: true }, ctx)).toBeNull();
  });

  it("ignores unbound keys and wrong modifiers", () => {
    expect(resolveShortcut({ key: "f", ctrlKey: false }, FREE)).toBeNull();
    expect(resolveShortcut({ key: "/", ctrlKey: true }, FREE)).toBeNull();
    expect(resolveShortcut({ key: "x", ctrlKey: true }, FREE)).toBeNull();
  });
});
