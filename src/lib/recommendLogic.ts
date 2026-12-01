/** Refined Tempus/Plaza map suggestions (ported from legacy js/logic.js). */

export type JumpClass = "soldier" | "demoman";
export type SuggestGoal = "practice" | "improve" | "points";

export type CatalogMap = {
  name: string;
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
};

export type PlazaMapInfo = {
  name: string;
  id?: number;
  soldier_tier?: number | null;
  demoman_tier?: number | null;
  soldier_rating?: number | null;
  demoman_rating?: number | null;
  tags?: Array<{ name: string; class?: string; color?: string }>;
  soldier_g1?: number | null;
  soldier_g2?: number | null;
  soldier_g3?: number | null;
  soldier_g4?: number | null;
  demoman_g1?: number | null;
  demoman_g2?: number | null;
  demoman_g3?: number | null;
  demoman_g4?: number | null;
};

export type ZoneType = "map" | "course" | "bonus";

export type PlazaRecord = {
  map: string;
  map_id?: number | null;
  zone_id?: number | null;
  class: JumpClass | string;
  type?: ZoneType | string;
  index?: number | null;
  tier?: number | null;
  rating?: number | null;
  placement?: number | null;
  points?: number | null;
  duration?: number | null;
  group?: string | null;
};

export type SuggestionItem = {
  map: CatalogMap;
  tier: number;
  rating: number;
  placement: number;
  group: string;
  points: number | null;
  tags: string[];
  finished: boolean;
  improve?: boolean;
  gain?: number;
  timeLeft?: number;
};

const COMPLETION_BY_TYPE: Record<ZoneType, number[]> = {
  map: [1, 2.5, 5, 10, 25, 50, 100, 200, 300, 400],
  course: [0.5, 1, 2, 5, 12, 25, 50, 100, 150, 200],
  bonus: [0.2, 0.5, 1, 2, 5, 10, 20, 50, 75, 100],
};
const RATING_BY_TYPE: Record<ZoneType, number[]> = {
  map: [1000, 700, 200, 0],
  course: [500, 250, 75, 0],
  bonus: [200, 75, 20, 0],
};
const PLACEMENT_PCT: Record<number, number> = {
  1: 1, 2: 0.5, 3: 0.4, 4: 0.35, 5: 0.3, 6: 0.25, 7: 0.225, 8: 0.2,
  9: 0.175, 10: 0.15, 11: 0.05, 12: 0.02, 13: 0.01, 14: 0.002, 15: 0,
};

export function normalizeZoneType(type: string | null | undefined): ZoneType {
  return type === "course" || type === "bonus" ? type : "map";
}

export function zoneFinishKey(
  map: string,
  type: string | null | undefined,
  index: number | null | undefined,
  jumpClass: JumpClass | string,
): string {
  const zone = normalizeZoneType(type);
  const idx = zone === "map" ? 0 : Math.floor(Number(index) || 0);
  return `${map}|${zone}|${idx}|${jumpClass}`;
}

export function plazaPoints(
  tier: number,
  rating: number,
  placement: number,
  type: ZoneType | string = "map",
): number | null {
  const zone = normalizeZoneType(type);
  const completion = COMPLETION_BY_TYPE[zone];
  const ratingPts = RATING_BY_TYPE[zone];
  const t = Math.floor(Number(tier));
  const r = Math.floor(Number(rating));
  const p = Math.floor(Number(placement));
  if (t < 1 || t > 10 || r < 1 || r > 4 || !(p in PLACEMENT_PCT)) return null;
  return completion[t - 1] + ratingPts[r - 1] * PLACEMENT_PCT[p];
}

export function groupName(placement: number | null | undefined): string {
  const value = Math.floor(Number(placement));
  if (value === 1) return "WR";
  if (value >= 2 && value <= 10) return "TT";
  if (value >= 11 && value <= 15) return `G${value - 10}`;
  return "";
}

/** Display band for a finish, including TT placement (e.g. `TT · #5`). */
export function finishBandLabel(placement: number | null | undefined): string {
  const value = Math.floor(Number(placement));
  if (value === 1) return "WR";
  if (value >= 2 && value <= 10) return `TT · #${value}`;
  if (value >= 11 && value <= 15) return `G${value - 10}`;
  return "";
}

export function formatSuggestPoints(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const rounded = Math.round(value * 100) / 100;
  return rounded.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

export function formatDuration(seconds: number | null | undefined): string {
  const total = Number(seconds) || 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  let rest = (total % 60).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  if ((hours || minutes) && Number(rest) < 10) rest = `0${rest}`;
  if (hours) {
    const mins = minutes < 10 ? `0${minutes}` : String(minutes);
    return `${hours}:${mins}:${rest}`;
  }
  return minutes ? `${minutes}:${rest}` : rest;
}

export function formatTimeLeft(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return "";
  const text = formatDuration(seconds);
  return text.includes(":") ? text : `${text}s`;
}

export type ImproveStep = {
  placement: number;
  /** Band name for points/cutoff lookup: WR, TT, or G1–G4. */
  group: string;
  /** Short arrow label in the UI: WR, TT, G3, or #6. */
  label: string;
};

/**
 * Next meaningful improve target.
 * G5→G4→…→G1→TT(#10), then TT placements toward WR (#1).
 */
export function nextGroupStep(placement: number | null | undefined): ImproveStep | null {
  const current = Math.floor(Number(placement));
  if (!(current >= 2 && current <= 15)) return null;
  if (current >= 12 && current <= 15) {
    const next = current - 1;
    const group = groupName(next);
    return { placement: next, group, label: group };
  }
  if (current === 11) {
    // G1 → bottom of Top Times.
    return { placement: 10, group: "TT", label: "TT" };
  }
  // TT #10..#2 → better TT slot or WR.
  const next = current - 1;
  if (next === 1) return { placement: 1, group: "WR", label: "WR" };
  return { placement: next, group: "TT", label: `#${next}` };
}

export function groupPointGain(record: PlazaRecord | null | undefined) {
  if (!record) return null;
  const next = nextGroupStep(record.placement ?? null);
  if (!next) return null;
  if (record.tier == null || record.rating == null) return null;
  const zone = record.type || "map";
  const nextPoints = plazaPoints(record.tier, record.rating, next.placement, zone);
  if (nextPoints == null) return null;
  const current =
    typeof record.points === "number"
      ? record.points
      : plazaPoints(record.tier, record.rating, Math.floor(Number(record.placement)), zone);
  if (typeof current !== "number") return null;
  const gain = Math.round((nextPoints - current) * 100) / 100;
  // R4 (and similar) can legally yield 0 — still a resolved improve step.
  if (!(gain >= 0) || !Number.isFinite(gain)) return null;
  return { group: next.group, placement: next.placement, label: next.label, points: nextPoints, gain };
}

/** Plaza map field for the rank cutoff that defines a G-group boundary. */
export function cutoffRank(info: PlazaMapInfo | null | undefined, jumpClass: JumpClass, group: string) {
  if (!info || !group || group.charAt(0) !== "G") return null;
  const key = `${jumpClass === "demoman" ? "demoman_g" : "soldier_g"}${group.charAt(1)}` as keyof PlazaMapInfo;
  const value = info[key];
  return typeof value === "number" ? value : null;
}

/**
 * Leaderboard rank whose duration is the improve cutoff.
 * G-bands use Plaza g1–g4 ranks; TT/WR use the target placement itself.
 */
export function improveCutoffRank(
  info: PlazaMapInfo | null | undefined,
  jumpClass: JumpClass,
  step: ImproveStep | null | undefined,
): number | null {
  if (!step) return null;
  if (step.group.charAt(0) === "G") return cutoffRank(info, jumpClass, step.group);
  const rank = Math.floor(Number(step.placement));
  return rank >= 1 && rank <= 10 ? rank : null;
}

export type ImprovementItem = {
  map: CatalogMap;
  tier: number;
  gain: number;
  timeLeft: number;
  group: string;
  points: number;
  improve: true;
};

export function closeGroupImprovements(
  items: Array<ImprovementItem | SuggestionItem> | null | undefined,
  cap: number,
): ImprovementItem[] {
  let limit = Math.floor(Number(cap));
  if (!(limit >= 1)) limit = 10;
  return (items || [])
    .filter((item): item is ImprovementItem => {
      return !!(
        item &&
        item.improve &&
        typeof item.timeLeft === "number" &&
        item.timeLeft > 0 &&
        item.timeLeft <= 2 &&
        typeof item.gain === "number" &&
        item.gain > 0 &&
        item.tier >= 1 &&
        item.tier <= limit
      );
    })
    .sort((a, b) => {
      if (a.timeLeft !== b.timeLeft) return a.timeLeft - b.timeLeft;
      return b.gain - a.gain;
    });
}

function mergeImprovements(
  improvements: SuggestionItem[],
  items: SuggestionItem[],
): SuggestionItem[] {
  if (!improvements.length) return items;
  const seen: Record<string, true> = Object.create(null);
  const merged: SuggestionItem[] = [];
  for (const item of [...improvements, ...items]) {
    const name = item?.map?.name;
    if (!name || seen[name]) continue;
    seen[name] = true;
    merged.push(item);
  }
  return merged;
}

function classTier(map: CatalogMap, jumpClass: JumpClass): number | null {
  const tier = jumpClass === "demoman" ? map.demTier : map.solTier;
  return typeof tier === "number" && tier >= 1 ? Math.floor(tier) : null;
}

function classRating(map: CatalogMap, jumpClass: JumpClass): number | null {
  const rating = jumpClass === "demoman" ? map.demRating : map.solRating;
  return typeof rating === "number" && rating >= 1 && rating <= 4 ? Math.floor(rating) : null;
}

export function zoneRows(
  records: PlazaRecord[] | null | undefined,
  jumpClass: JumpClass,
  zoneType: ZoneType = "map",
): PlazaRecord[] {
  const expected = jumpClass;
  const seen: Record<string, true> = Object.create(null);
  const rows: PlazaRecord[] = [];
  if (!Array.isArray(records)) return rows;
  for (const row of records) {
    if (!row || row.class !== expected) continue;
    if (normalizeZoneType(row.type) !== zoneType) continue;
    if (typeof row.map !== "string" || !/^[A-Za-z0-9_]+$/.test(row.map)) continue;
    if (zoneType !== "map") {
      const idx = Math.floor(Number(row.index));
      if (!(idx >= 1)) continue;
    }
    const key = zoneFinishKey(row.map, zoneType, row.index, expected);
    if (seen[key]) continue;
    seen[key] = true;
    rows.push(row);
  }
  return rows;
}

/** Map finishes only — used by established-tier / usual-group heuristics. */
export function mapRows(records: PlazaRecord[] | null | undefined, jumpClass: JumpClass): PlazaRecord[] {
  return zoneRows(records, jumpClass, "map");
}

export function finishedMapNames(records: PlazaRecord[] | null | undefined, jumpClass: JumpClass) {
  const names: Record<string, true> = Object.create(null);
  for (const row of mapRows(records, jumpClass)) names[row.map] = true;
  return names;
}

export function establishedTier(records: PlazaRecord[] | null | undefined, jumpClass: JumpClass): number {
  const counts: Record<number, number> = Object.create(null);
  let total = 0;
  for (const row of mapRows(records, jumpClass)) {
    const tier = Math.floor(Number(row.tier));
    if (tier < 1 || tier > 10) continue;
    counts[tier] = (counts[tier] || 0) + 1;
    total += 1;
  }
  if (!total) return 0;
  const minimum = Math.max(3, Math.ceil(total * 0.05));
  for (let tier = 10; tier >= 1; tier--) {
    if ((counts[tier] || 0) >= minimum) return tier;
  }
  for (let tier = 10; tier >= 1; tier--) {
    if (counts[tier]) return tier;
  }
  return 0;
}

export function usualGroup(records: PlazaRecord[] | null | undefined, jumpClass: JumpClass): string {
  const counts: Record<string, number> = Object.create(null);
  for (const row of mapRows(records, jumpClass)) {
    const name = groupName(row.placement ?? null);
    if (!name) continue;
    counts[name] = (counts[name] || 0) + 1;
  }
  let best = "";
  let bestCount = 0;
  for (const [name, count] of Object.entries(counts)) {
    if (count > bestCount) {
      best = name;
      bestCount = count;
    }
  }
  return best;
}

function tierCap(established: number, goal: SuggestGoal, chosen?: number | null): number {
  const picked = Math.floor(Number(chosen));
  if (picked >= 1 && picked <= 10) return picked;
  if (!established) return 0;
  const extra = goal === "practice" ? 0 : goal === "improve" ? 1 : 2;
  return Math.min(10, established + extra);
}

export function typicalPlacement(
  records: PlazaRecord[] | null | undefined,
  jumpClass: JumpClass,
  tier: number,
): number {
  const places: number[] = [];
  for (const row of mapRows(records, jumpClass)) {
    if (Math.floor(Number(row.tier)) !== Math.floor(tier)) continue;
    const placement = Math.floor(Number(row.placement));
    if (placement >= 1 && placement <= 15) places.push(placement);
  }
  if (!places.length) return 15;
  places.sort((a, b) => a - b);
  return places[Math.floor((places.length - 1) / 2)];
}

/** Estimated completion points for the usual group on that tier (Points to-do helper). */
export function estimateMapPoints(
  map: CatalogMap,
  jumpClass: JumpClass,
  records?: PlazaRecord[] | null,
  zoneType: ZoneType = "map",
): number | null {
  const tier = jumpClass === "demoman" ? map.demTier : map.solTier;
  const rating = jumpClass === "demoman" ? map.demRating : map.solRating;
  if (typeof tier !== "number" || tier < 1) return null;
  const place = typicalPlacement(records, jumpClass, tier);
  return plazaPoints(tier, rating ?? 4, place, zoneType);
}

export function mapTagNames(info: PlazaMapInfo | undefined, jumpClass: JumpClass): string[] {
  if (!info || !Array.isArray(info.tags)) return [];
  const allowed: Record<string, boolean> =
    jumpClass === "demoman"
      ? { demoman: true, both: true, extra: true }
      : { soldier: true, both: true, extra: true };
  const names: string[] = [];
  for (const tag of info.tags) {
    if (!tag || typeof tag.name !== "string") continue;
    if (tag.class && !allowed[tag.class]) continue;
    names.push(tag.name);
  }
  return names;
}

function suggestionTier(map: CatalogMap, jumpClass: JumpClass, info?: PlazaMapInfo): number | null {
  if (info) {
    const plazaTier = jumpClass === "demoman" ? info.demoman_tier : info.soldier_tier;
    if (typeof plazaTier === "number" && plazaTier >= 1) return Math.floor(plazaTier);
  }
  return classTier(map, jumpClass);
}

function suggestionRating(map: CatalogMap, jumpClass: JumpClass, info?: PlazaMapInfo): number {
  if (info) {
    const plazaRating = jumpClass === "demoman" ? info.demoman_rating : info.soldier_rating;
    if (typeof plazaRating === "number" && plazaRating >= 1 && plazaRating <= 4) {
      return Math.floor(plazaRating);
    }
  }
  return classRating(map, jumpClass) ?? 4;
}

function comparePointGap(a: SuggestionItem, b: SuggestionItem, gap: number) {
  const over = (item: SuggestionItem) => {
    if (item.points == null) return 200000;
    if (item.points >= gap) return item.points - gap;
    return 100000 + (gap - item.points);
  };
  const diff = over(a) - over(b);
  if (diff) return diff;
  if (a.tier !== b.tier) return a.tier - b.tier;
  return a.map.name.localeCompare(b.map.name);
}

export function suggestBand(
  rank: number | null | undefined,
  mapCompletions: number | null | undefined,
  goal: SuggestGoal,
) {
  let base = 1;
  if (typeof rank === "number" && rank > 0) {
    if (rank <= 50) base = 6;
    else if (rank <= 200) base = 5;
    else if (rank <= 1000) base = 4;
    else if (rank <= 5000) base = 3;
    else if (rank <= 20000) base = 2;
    else base = 1;
  }
  if (typeof mapCompletions === "number" && mapCompletions < 15) base = Math.min(base, 2);
  if (goal === "improve") {
    if (base >= 6) return { min: 8, max: 99 };
    return { min: base + 1, max: base + 1 };
  }
  if (goal === "points") {
    return { min: base >= 6 ? 8 : base + 1, max: 99 };
  }
  return { min: base, max: base === 6 ? 7 : base };
}

export function selectSuggestions(
  catalog: CatalogMap[],
  options: {
    jumpClass?: JumpClass;
    goal?: SuggestGoal;
    records?: PlazaRecord[] | null;
    plazaMaps?: PlazaMapInfo[] | null;
    maxTier?: number | null;
    tags?: string[];
    gap?: number | null;
    limit?: number;
    includeFinished?: boolean;
    improvements?: Array<ImprovementItem | SuggestionItem> | null;
  } = {},
) {
  const jumpClass: JumpClass = options.jumpClass === "demoman" ? "demoman" : "soldier";
  const goal: SuggestGoal = options.goal || "practice";
  const records = options.records || [];
  const established = establishedTier(records, jumpClass);
  const cap = tierCap(established, goal, options.maxTier);
  const finished = finishedMapNames(records, jumpClass);
  const plaza: Record<string, PlazaMapInfo> = Object.create(null);
  for (const map of options.plazaMaps || []) {
    if (map?.name) plaza[map.name] = map;
  }
  const wanted = Array.isArray(options.tags) ? options.tags : [];
  let floor = 1;
  if (goal === "practice") floor = Math.max(1, established - 1);
  if (goal === "improve") floor = established + 1;
  const includeFinished = options.includeFinished !== false;
  const items: SuggestionItem[] = [];
  const tagCounts: Record<string, number> = Object.create(null);

  for (const info of options.plazaMaps || []) {
    const seen: Record<string, true> = Object.create(null);
    for (const tag of mapTagNames(info, jumpClass)) {
      if (seen[tag]) continue;
      seen[tag] = true;
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
  }

  for (const map of catalog || []) {
    if (!map || (!includeFinished && finished[map.name])) continue;
    const info = plaza[map.name];
    const tier = suggestionTier(map, jumpClass, info);
    if (!tier || tier > cap || tier < floor) continue;
    const tags = mapTagNames(info, jumpClass);
    if (wanted.length && !wanted.some((tag) => tags.includes(tag))) continue;
    const rating = suggestionRating(map, jumpClass, info);
    const placement = typicalPlacement(records, jumpClass, tier);
    items.push({
      map,
      tier,
      rating,
      placement,
      group: groupName(placement),
      points: plazaPoints(tier, rating, placement),
      tags,
      finished: !!finished[map.name],
    });
  }

  const gap = typeof options.gap === "number" ? options.gap : null;
  const limit = typeof options.limit === "number" ? options.limit : 40;
  const improvements =
    goal === "points" && gap != null && gap > 0
      ? closeGroupImprovements(options.improvements, cap).map(
          (item): SuggestionItem => ({
            map: item.map,
            tier: item.tier,
            rating: 4,
            placement: 15,
            group: item.group,
            points: item.points,
            tags: [],
            finished: true,
            improve: true,
            gain: item.gain,
            timeLeft: item.timeLeft,
          }),
        )
      : [];
  const fresh = items.filter((item) => !item.finished);
  const done = items
    .filter((item) => item.finished)
    .sort((a, b) => a.tier - b.tier || a.map.name.localeCompare(b.map.name));

  if (goal === "points" && gap != null && gap > 0) {
    let pool = fresh.filter((item) => item.tier <= established && item.points != null && item.points >= gap);
    if (!pool.length && typeof options.maxTier !== "number") {
      pool = fresh.filter((item) => item.tier <= Math.min(cap, established + 1));
    }
    if (!pool.length) pool = fresh;
    pool.sort((a, b) => comparePointGap(a, b, gap));
    return {
      established,
      cap,
      tagCounts,
      items: mergeImprovements(improvements, [...pool, ...done]).slice(0, limit),
    };
  }

  items.sort(
    (a, b) =>
      a.tier - b.tier || a.rating - b.rating || a.map.name.localeCompare(b.map.name),
  );
  return {
    established,
    cap,
    tagCounts,
    items: mergeImprovements(improvements, items).slice(0, limit),
  };
}
