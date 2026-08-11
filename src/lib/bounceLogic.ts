/** Bounce preference scoring (ported from IDEPROJ bounce.js). */

export const PREFS_KEY = "jumphub-bounce-prefs-v3";
export const PREFS_KEY_LEGACY = "jumphub-bounce-prefs-v2";
export const FILTERS_KEY = "jumphub-bounce-filters-v1";

export const PREF_STATES = ["yes", "neutral", "no"] as const;
export type PrefState = (typeof PREF_STATES)[number];

export const PREF_GROUPS = [
  {
    name: "Launcher",
    prefs: [
      { key: "stock", label: "Stock", def: "yes" as PrefState, weight: 40 },
      { key: "original", label: "Original", def: "yes" as PrefState, weight: 25 },
      { key: "beggars", label: "Beggar's", def: "neutral" as PrefState, weight: 30 },
      { key: "mangler", label: "Mangler", def: "neutral" as PrefState, weight: 30 },
    ],
  },
  {
    name: "Bounce type",
    prefs: [
      { key: "typeBounce", label: "Bounce", def: "yes" as PrefState, weight: 20 },
      { key: "typeBhop", label: "Bhop", def: "yes" as PrefState, weight: 15 },
      { key: "typeJb", label: "Jumpbug", def: "neutral" as PrefState, weight: 20 },
    ],
  },
  {
    name: "Technique",
    prefs: [
      { key: "sync", label: "Sync", def: "yes" as PrefState, weight: 25 },
      { key: "ctap", label: "C-tap", def: "yes" as PrefState, weight: 25 },
      { key: "wall", label: "Wall", def: "no" as PrefState, weight: 20 },
      { key: "simple", label: "Simple", def: "yes" as PrefState, weight: 30 },
      { key: "auto", label: "Auto (hold M1)", def: "yes" as PrefState, weight: 25 },
    ],
  },
  {
    name: "Feel",
    prefs: [
      { key: "lowDiff", label: "Easier setups", def: "yes" as PrefState, weight: 20 },
      { key: "highSpeed", label: "High speed", def: "yes" as PrefState, weight: 18 },
      { key: "compact", label: "Compact distance", def: "yes" as PrefState, weight: 12 },
    ],
  },
];

export const PREF_META = Object.fromEntries(
  PREF_GROUPS.flatMap((g) => g.prefs.map((p) => [p.key, p])),
);

export const DEFAULT_PREFS: Record<string, PrefState> = Object.fromEntries(
  PREF_GROUPS.flatMap((g) => g.prefs.map((p) => [p.key, p.def])),
);

export type BounceFilters = {
  weapon: string;
  type: string;
  flags: Record<string, boolean>;
};

export const DEFAULT_FILTERS: BounceFilters = {
  weapon: "all",
  type: "all",
  flags: { sync: false, ctap: false, wall: false, simple: false, auto: false },
};

export type BounceSetup = {
  id: string;
  name: string;
  weapon?: string;
  type?: string;
  height?: number;
  distance?: number;
  sync?: boolean;
  ctap?: boolean;
  wall?: boolean;
  simple?: boolean;
  auto?: boolean;
  rockets?: number;
  speed?: string;
  difficulty?: number;
  notes?: string;
  steps?: string[];
  binds?: string[];
  source?: string;
  lis?: unknown;
};

function normalizePrefState(value: unknown): PrefState | null {
  if (PREF_STATES.includes(value as PrefState)) return value as PrefState;
  if (typeof value === "number" && !Number.isNaN(value)) {
    if (value > 0) return "yes";
    if (value < 0) return "no";
    return "neutral";
  }
  return null;
}

export function loadPrefs(): Record<string, PrefState> {
  try {
    const raw = localStorage.getItem(PREFS_KEY) || localStorage.getItem(PREFS_KEY_LEGACY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    const next = { ...DEFAULT_PREFS };
    for (const key of Object.keys(DEFAULT_PREFS)) {
      const state = normalizePrefState(parsed[key]);
      if (state) next[key] = state;
    }
    return next;
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: Record<string, PrefState>) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function loadFilters(): BounceFilters {
  try {
    const raw = localStorage.getItem(FILTERS_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_FILTERS));
    const parsed = JSON.parse(raw);
    return {
      weapon: parsed.weapon || "all",
      type: parsed.type || "all",
      flags: { ...DEFAULT_FILTERS.flags, ...(parsed.flags || {}) },
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_FILTERS));
  }
}

export function saveFilters(filters: BounceFilters) {
  try {
    localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
  } catch {
    /* ignore */
  }
}

function prefSign(prefs: Record<string, PrefState>, key: string) {
  const state = prefs[key];
  if (state === "yes") return 1;
  if (state === "no") return -1;
  return 0;
}

function prefWeight(key: string) {
  return PREF_META[key]?.weight ?? 20;
}

function axisScore(prefs: Record<string, PrefState>, key: string, present: boolean) {
  if (!present) return 0;
  return prefSign(prefs, key) * prefWeight(key);
}

export function scoreSetup(s: BounceSetup, prefs: Record<string, PrefState>): number {
  let score = 0;
  const w = (s.weapon || "").toLowerCase();
  if (w === "stock") score += axisScore(prefs, "stock", true);
  if (w === "original") score += axisScore(prefs, "original", true);
  if (w === "beggars") score += axisScore(prefs, "beggars", true);
  if (w === "mangler") score += axisScore(prefs, "mangler", true);

  const t = (s.type || "bounce").toLowerCase();
  if (t === "bounce") score += axisScore(prefs, "typeBounce", true);
  if (t === "bhop") score += axisScore(prefs, "typeBhop", true);
  if (t === "jb") score += axisScore(prefs, "typeJb", true);

  score += axisScore(prefs, "sync", !!s.sync);
  score += axisScore(prefs, "ctap", !!s.ctap);
  score += axisScore(prefs, "wall", !!s.wall);
  score += axisScore(prefs, "simple", !!s.simple);
  score += axisScore(prefs, "auto", !!s.auto);

  const easySign = prefSign(prefs, "lowDiff");
  if (easySign) {
    score += (6 - (s.difficulty || 3)) * (prefWeight("lowDiff") / 5) * easySign;
    if (s.speed === "low") score += prefWeight("lowDiff") * 0.15 * easySign;
  }

  score += axisScore(prefs, "highSpeed", s.speed === "high");
  score += axisScore(prefs, "compact", (s.distance || 999) <= 140);

  const simpleSign = prefSign(prefs, "simple");
  if (simpleSign && (s.rockets || 1) <= 1) {
    score += prefWeight("simple") * 0.15 * simpleSign;
  }

  return Math.round(score * 10) / 10;
}

export function parseHeightQuery(query: string): number | null {
  const m = String(query || "").trim().match(/^h?\s*(\d+)\s*$/i);
  if (!m) return null;
  return Number(m[1]);
}

export function matchesFilters(s: BounceSetup, filters: BounceFilters) {
  const w = (s.weapon || "").toLowerCase();
  if (filters.weapon !== "all" && w !== "any" && w !== filters.weapon) return false;
  if (filters.type !== "all" && (s.type || "bounce").toLowerCase() !== filters.type) return false;
  for (const [flag, on] of Object.entries(filters.flags)) {
    if (on && !(s as Record<string, unknown>)[flag]) return false;
  }
  return true;
}

export function filterAndRank(
  setups: BounceSetup[],
  query: string,
  prefs: Record<string, PrefState>,
  filters: BounceFilters,
) {
  const q = (query || "").toLowerCase().trim();
  const heightQ = parseHeightQuery(q);
  const textQ = heightQ == null ? q : "";

  return setups
    .filter((s) => matchesFilters(s, filters))
    .map((s) => {
      const score = scoreSetup(s, prefs);
      let heightBoost = 0;
      let heightDelta: number | null = null;
      if (heightQ != null) {
        heightDelta = Math.abs(Number(s.height) - Number(heightQ));
        if (heightDelta === 0) heightBoost = 1000;
        else if (heightDelta <= 8) heightBoost = 400 - heightDelta * 10;
        else if (heightDelta <= 24) heightBoost = 120 - heightDelta;
      }
      let textBoost = 0;
      if (textQ) {
        const hay = `${s.name} ${s.notes || ""} ${s.weapon || ""}`.toLowerCase();
        if (hay.includes(textQ)) textBoost = 50;
      }
      return { setup: s, score: score + heightBoost + textBoost, heightDelta };
    })
    .filter((row) => {
      if (heightQ != null && row.heightDelta != null && row.heightDelta > 48) return false;
      if (textQ) {
        const hay = `${row.setup.name} ${row.setup.notes || ""}`.toLowerCase();
        return hay.includes(textQ) || row.score > 0;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score || (a.heightDelta ?? 999) - (b.heightDelta ?? 999));
}
