import { describe, it, expect } from "vitest";
import {
  compareDocs, nextDocSort, docSortLabel, toggleSort, parseSort, serializeSort,
  sameSort, DOC_SORTS, DEFAULT_SORT, DocSort,
} from "./sortDocs";

function doc(name: string, opts: { added?: string; expires?: string; type?: string } = {}): import("../types").Document {
  return {
    id: name, name, folderId: "f1", tags: [], notes: "", filePath: "",
    originalName: `${name}.pdf`, dateAdded: opts.added ?? "2026-01-01T00:00:00.000Z",
    fileType: opts.type ?? "pdf", fileSize: 1, expirationDate: opts.expires,
  };
}

const NAME_ASC: DocSort = { field: "name", dir: "asc" };
const EXPIRY_ASC: DocSort = { field: "expiry", dir: "asc" };
const ADDED_DESC: DocSort = { field: "added", dir: "desc" };

describe("compareDocs", () => {
  it("name asc is alphabetical and case-insensitive", () => {
    const docs = [doc("banana"), doc("Apple"), doc("cherry")];
    docs.sort(compareDocs(NAME_ASC));
    expect(docs.map(d => d.name)).toEqual(["Apple", "banana", "cherry"]);
  });

  it("reversing direction reverses the order", () => {
    const docs = [doc("banana"), doc("Apple"), doc("cherry")];
    docs.sort(compareDocs({ field: "name", dir: "desc" }));
    expect(docs.map(d => d.name)).toEqual(["cherry", "banana", "Apple"]);
  });

  it("expiry asc puts the soonest expiry first", () => {
    const docs = [
      doc("later",  { expires: "2030-01-01" }),
      doc("sooner", { expires: "2026-07-01" }),
      doc("middle", { expires: "2027-01-01" }),
    ];
    docs.sort(compareDocs(EXPIRY_ASC));
    expect(docs.map(d => d.name)).toEqual(["sooner", "middle", "later"]);
  });

  it("expiry sort puts documents without (or with invalid) expiry last", () => {
    const docs = [doc("none"), doc("broken", { expires: "x" }), doc("real", { expires: "2027-01-01" })];
    docs.sort(compareDocs(EXPIRY_ASC));
    expect(docs[0].name).toBe("real");
    expect(docs.slice(1).map(d => d.name).sort()).toEqual(["broken", "none"]);
  });

  it("two undated docs do not produce NaN ordering (stable by name)", () => {
    const docs = [doc("zeta"), doc("alpha")];
    docs.sort(compareDocs(EXPIRY_ASC));
    expect(docs.map(d => d.name)).toEqual(["alpha", "zeta"]);
  });

  it("added desc puts the newest document first", () => {
    const docs = [
      doc("old",    { added: "2025-01-01T00:00:00.000Z" }),
      doc("newest", { added: "2026-06-01T00:00:00.000Z" }),
      doc("middle", { added: "2026-01-01T00:00:00.000Z" }),
    ];
    docs.sort(compareDocs(ADDED_DESC));
    expect(docs.map(d => d.name)).toEqual(["newest", "middle", "old"]);
  });

  it("type sort groups by file extension", () => {
    const docs = [doc("a", { type: "png" }), doc("b", { type: "doc" }), doc("c", { type: "pdf" })];
    docs.sort(compareDocs({ field: "type", dir: "asc" }));
    expect(docs.map(d => d.fileType)).toEqual(["doc", "pdf", "png"]);
  });

  it("ties fall back to name order", () => {
    const docs = [doc("b", { expires: "2027-01-01" }), doc("a", { expires: "2027-01-01" })];
    docs.sort(compareDocs(EXPIRY_ASC));
    expect(docs.map(d => d.name)).toEqual(["a", "b"]);
  });
});

describe("parseSort / serializeSort", () => {
  it("round-trips every preset", () => {
    for (const { sort } of DOC_SORTS) {
      expect(parseSort(serializeSort(sort))).toEqual(sort);
    }
  });

  it("migrates the legacy bare-field format", () => {
    expect(parseSort("expiry")).toEqual({ field: "expiry", dir: "asc" });
    expect(parseSort("name")).toEqual({ field: "name", dir: "asc" });
    expect(parseSort("added")).toEqual({ field: "added", dir: "desc" });
  });

  it("falls back to the default for null or garbage", () => {
    expect(parseSort(null)).toEqual(DEFAULT_SORT);
    expect(parseSort("nonsense:sideways")).toEqual(DEFAULT_SORT);
    expect(parseSort("name:")).toEqual(DEFAULT_SORT);
  });
});

describe("toggleSort", () => {
  it("flips direction when the field is unchanged", () => {
    expect(toggleSort({ field: "name", dir: "asc" }, "name")).toEqual({ field: "name", dir: "desc" });
    expect(toggleSort({ field: "name", dir: "desc" }, "name")).toEqual({ field: "name", dir: "asc" });
  });

  it("switches field with a sensible default direction", () => {
    expect(toggleSort(NAME_ASC, "type")).toEqual({ field: "type", dir: "asc" });
    expect(toggleSort(NAME_ASC, "added")).toEqual({ field: "added", dir: "desc" });
  });
});

describe("nextDocSort", () => {
  it("cycles through every preset and wraps around", () => {
    let sort = DOC_SORTS[0].sort;
    const seen = new Set<string>();
    for (let i = 0; i < DOC_SORTS.length; i++) {
      seen.add(serializeSort(sort));
      sort = nextDocSort(sort);
    }
    expect(seen.size).toBe(DOC_SORTS.length);
    expect(sameSort(sort, DOC_SORTS[0].sort)).toBe(true);
  });

  it("from a non-preset sort, jumps to the first preset", () => {
    expect(nextDocSort({ field: "type", dir: "desc" })).toEqual(DOC_SORTS[0].sort);
  });
});

describe("docSortLabel", () => {
  it("returns the friendly label for presets", () => {
    for (const { sort, label } of DOC_SORTS) expect(docSortLabel(sort)).toBe(label);
  });

  it("generates a label for non-preset sorts", () => {
    expect(docSortLabel({ field: "type", dir: "asc" })).toBe("Type (A–Z)");
    expect(docSortLabel({ field: "name", dir: "desc" })).toBe("Name (Z–A)");
  });
});
