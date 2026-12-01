export type SortDir = "asc" | "desc";

export function toggleSort<K extends string>(
  currentKey: K,
  currentDir: SortDir,
  nextKey: K,
): { key: K; dir: SortDir } {
  if (currentKey === nextKey) {
    return { key: nextKey, dir: currentDir === "asc" ? "desc" : "asc" };
  }
  return { key: nextKey, dir: "asc" };
}

export function cmpStr(a: string, b: string, dir: SortDir) {
  const c = a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
  return dir === "asc" ? c : -c;
}

export function cmpNum(a: number, b: number, dir: SortDir) {
  if (a === b) return 0;
  if (!Number.isFinite(a) && !Number.isFinite(b)) return 0;
  if (!Number.isFinite(a)) return 1;
  if (!Number.isFinite(b)) return -1;
  return dir === "asc" ? a - b : b - a;
}

export function sortIndicator(active: boolean, dir: SortDir) {
  if (!active) return "";
  return dir === "asc" ? " ↑" : " ↓";
}
