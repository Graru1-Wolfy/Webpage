/** Tri-state filter: none → include (green) → exclude (red) → none. */
export type Tri = "include" | "exclude";
export type TriMap = Record<number, Tri>;
export type TriClass = "soldier" | "demoman" | null;

export function cycleTriMap(state: TriMap, value: number): TriMap {
  const cur = state[value];
  const next = { ...state };
  if (!cur) next[value] = "include";
  else if (cur === "include") next[value] = "exclude";
  else delete next[value];
  return next;
}

export function triClassName(state: Tri | undefined) {
  if (state === "include") return " filter-include";
  if (state === "exclude") return " filter-exclude";
  return "";
}

/** Numeric facet (tier/rating). Empty state = no preference. */
export function matchesTriValue(value: number | null | undefined, state: TriMap) {
  const keys = Object.keys(state).map(Number);
  if (!keys.length) return true;
  const v = value == null || !Number.isFinite(Number(value)) ? 0 : Number(value);
  if (state[v] === "exclude") return false;
  const includes = keys.filter((k) => state[k] === "include");
  if (includes.length && !includes.includes(v)) return false;
  return true;
}

export function cycleTriFlag(cur: Tri | null): Tri | null {
  if (!cur) return "include";
  if (cur === "include") return "exclude";
  return null;
}

/**
 * Intended-class filter: each class cycles independently.
 * Includes are OR'd; excludes reject that intended class.
 */
export function matchesIntendedClass(
  intendedClass: number | null | undefined,
  sol: Tri | null,
  dem: Tri | null,
) {
  const cls: TriClass =
    intendedClass === 3 ? "soldier" : intendedClass === 4 ? "demoman" : null;
  if (sol === "exclude" && cls === "soldier") return false;
  if (dem === "exclude" && cls === "demoman") return false;
  const includes: TriClass[] = [];
  if (sol === "include") includes.push("soldier");
  if (dem === "include") includes.push("demoman");
  // Both/unspecified intended maps match any include; single-class maps must match.
  if (includes.length && cls != null && !includes.includes(cls)) return false;
  return true;
}

export function cycleTagLists(
  include: string[],
  exclude: string[],
  tag: string,
): { include: string[]; exclude: string[] } {
  if (include.includes(tag)) {
    return {
      include: include.filter((t) => t !== tag),
      exclude: [...exclude, tag],
    };
  }
  if (exclude.includes(tag)) {
    return {
      include,
      exclude: exclude.filter((t) => t !== tag),
    };
  }
  return { include: [...include, tag], exclude };
}

export function matchesTags(
  tags: Array<{ name: string }>,
  include: string[],
  exclude: string[],
) {
  const have = new Set(tags.map((t) => t.name.toLowerCase()));
  if (exclude.some((t) => have.has(t.toLowerCase()))) return false;
  if (include.length && !include.every((t) => have.has(t.toLowerCase()))) return false;
  return true;
}
