import { Kit } from "../types";

const kitsKey = (pid: string) => `fv_kits_${pid}`;

export function loadKits(pid: string): Kit[] {
  try {
    const raw = JSON.parse(localStorage.getItem(kitsKey(pid)) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((k): k is Kit =>
          typeof k?.id === "string" &&
          typeof k?.name === "string" &&
          Array.isArray(k?.docIds)
        )
      : [];
  } catch { return []; }
}

export function saveKits(kits: Kit[], pid: string): void {
  localStorage.setItem(kitsKey(pid), JSON.stringify(kits));
}

export function clearKits(pid: string): void {
  localStorage.removeItem(kitsKey(pid));
}

export function addKit(kit: Kit, pid: string): Kit[] {
  const kits = [...loadKits(pid), kit];
  saveKits(kits, pid);
  return kits;
}

export function updateKit(kit: Kit, pid: string): Kit[] {
  const kits = loadKits(pid).map((k) => (k.id === kit.id ? kit : k));
  saveKits(kits, pid);
  return kits;
}

export function deleteKit(id: string, pid: string): Kit[] {
  const kits = loadKits(pid).filter((k) => k.id !== id);
  saveKits(kits, pid);
  return kits;
}
