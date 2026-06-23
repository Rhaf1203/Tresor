import type { Document } from "../types";

// A sort is a field plus a direction so the table headers (which toggle
// direction on click) and the dropdown (friendly presets) share one model.

export type SortField = "added" | "name" | "expiry" | "type";
export type SortDir = "asc" | "desc";
export interface DocSort { field: SortField; dir: SortDir }

export const DEFAULT_SORT: DocSort = { field: "added", dir: "desc" };

// Friendly presets shown in the dropdown.
export const DOC_SORTS: { sort: DocSort; label: string }[] = [
  { sort: { field: "added",  dir: "desc" }, label: "Newest first" },
  { sort: { field: "name",   dir: "asc"  }, label: "Name (A–Z)" },
  { sort: { field: "expiry", dir: "asc"  }, label: "Expiring first" },
];

const FIELD_LABELS: Record<SortField, string> = {
  added: "Date added", name: "Name", expiry: "Expiry", type: "Type",
};

function isField(v: string): v is SortField {
  return v === "added" || v === "name" || v === "expiry" || v === "type";
}

export function serializeSort(sort: DocSort): string {
  return `${sort.field}:${sort.dir}`;
}

/** Parses a stored value, tolerating the legacy bare-field format (e.g. "expiry"). */
export function parseSort(raw: string | null): DocSort {
  if (!raw) return DEFAULT_SORT;
  if (!raw.includes(":")) {
    const legacy = DOC_SORTS.find(p => p.sort.field === raw);
    return legacy ? legacy.sort : DEFAULT_SORT;
  }
  const [field, dir] = raw.split(":");
  if (isField(field) && (dir === "asc" || dir === "desc")) return { field, dir };
  return DEFAULT_SORT;
}

export function sameSort(a: DocSort, b: DocSort): boolean {
  return a.field === b.field && a.dir === b.dir;
}

/** Next preset in the cycle — used by the classic layout's single sort button. */
export function nextDocSort(current: DocSort): DocSort {
  const i = DOC_SORTS.findIndex(p => sameSort(p.sort, current));
  return DOC_SORTS[(i + 1) % DOC_SORTS.length].sort;
}

/**
 * Clicking a table column header: toggle direction if it's already the active
 * field, otherwise switch to it with a sensible default direction (dates show
 * newest first, text shows A–Z).
 */
export function toggleSort(current: DocSort, field: SortField): DocSort {
  if (current.field === field) return { field, dir: current.dir === "asc" ? "desc" : "asc" };
  return { field, dir: field === "added" ? "desc" : "asc" };
}

export function docSortLabel(sort: DocSort): string {
  const preset = DOC_SORTS.find(p => sameSort(p.sort, sort));
  if (preset) return preset.label;
  return `${FIELD_LABELS[sort.field]} ${sort.dir === "asc" ? "(A–Z)" : "(Z–A)"}`;
}

function expiryTime(doc: Document): number {
  if (!doc.expirationDate) return Infinity;
  const t = new Date(doc.expirationDate).getTime();
  return Number.isNaN(t) ? Infinity : t;
}

function addedTime(doc: Document): number {
  const t = new Date(doc.dateAdded).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function fieldDiff(field: SortField, a: Document, b: Document): number {
  if (field === "name") return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  if (field === "type") return a.fileType.localeCompare(b.fileType, undefined, { sensitivity: "base" });
  // Equal sentinel times (e.g. two undated docs → Infinity) must yield 0, not NaN
  const av = field === "expiry" ? expiryTime(a) : addedTime(a);
  const bv = field === "expiry" ? expiryTime(b) : addedTime(b);
  return av === bv ? 0 : av - bv;
}

/** Comparator for the given sort. Ties fall back to name order in the same direction. */
export function compareDocs(sort: DocSort) {
  const mult = sort.dir === "asc" ? 1 : -1;
  return (a: Document, b: Document): number => {
    const diff = fieldDiff(sort.field, a, b);
    if (diff !== 0) return diff * mult;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) * mult;
  };
}
