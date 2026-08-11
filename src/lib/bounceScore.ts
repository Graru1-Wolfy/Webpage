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
  if (value === true || value === "true" || value === "1") return "yes";
  if (value === false || value === "false" || value === "-1") return "no";
  return null;
}

export function loadPrefs(): Record<string, PrefState> {
  try {
    const raw = localStorage.getItem(PREFS_KEY) || localStorage.getItem(PREFS_KEY_LEGACY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    const next = { ...DEFAULT_PREFS };
    for (const key of Object.keys(DEFAULT_PREFS)) {
      if (!(key in parsed)) continue;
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

export function scoreSetup(s: BounceSetup, prefs: Record<string, PrefState>): number {
  const prefSign = (key: string) => {
    const state = prefs[key];
    if (state === "yes") return 1;
    if (state === "no") return -1;
    return 0;
  };
  const prefWeight = (key: string) => PREF_META[key]?.weight ?? 20;
  const axisScore = (key: string, present: boolean) =>
    present ? prefSign(key) * prefWeight(key) : 0;

  let score = 0;
  const w = (s.weapon || "").toLowerCase();
  if (w === "stock") score += axisScore("stock", true);
  if (w === "original") score += axisScore("original", true);
  if (w === "beggars") score += axisScore("beggars", true);
  if (w === "mangler") score += axisScore("mangler", true);

  const t = (s.type || "bounce").toLowerCase();
  if (t === "bounce") score += axisScore("typeBounce", true);
  if (t === "bhop") score += axisScore("typeBhop", true);
  if (t === "jb") score += axisScore("typeJb", true);

  score += axisScore("sync", !!s.sync);
  score += axisScore("ctap", !!s.ctap);
  score += axisScore("wall", !!s.wall);
  score += axisScore("simple", !!s.simple);
  score += axisScore("auto", !!s.auto);

  const easySign = prefSign("lowDiff");
  if (easySign) {
    score += (6 - (s.difficulty || 3)) * (prefWeight("lowDiff") / 5) * easySign;
    if (s.speed === "low") score += prefWeight("lowDiff") * 0.15 * easySign;
  }

  score += axisScore("highSpeed", s.speed === "high");
  score += axisScore("compact", (s.distance || 999) <= 140);

  const simpleSign = prefSign("simple");
  if (simpleSign && (s.rockets || 1) <= 1) {
    score += prefWeight("simple") * 0.15 * simpleSign;
  }

  return Math.round(score * 10) / 10;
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

export function parseHeightQuery(query: string) {
  const m = String(query || "").trim().match(/^h?\s*(\d+)\s*$/i);
  if (!m) return null;
  return Number(m[1]);
}

export function rankSetups(setups: BounceSetup[], query: string, prefs: Record<string, PrefState>, filters: BounceFilters) {
  const q = (query || "").toLowerCase().trim();
  const heightQ = parseHeightQuery(q);
  const textQ = heightQ == null ? q : "";

  return setups
    .filter((s) => matchesFilters(s, filters))
    .map((s) => {
      const score = scoreSetup(s, prefs);
      let heightBoost = 0;
      if (heightQ != null) {
        const heightDelta = Math.abs(Number(s.height) - heightQ);
        if (heightDelta === 0) heightBoost = 1000;
        else if (heightDelta <= 8) heightBoost = 400 - heightDelta * 10;
        else if (heightDelta <= 24) heightBoost = 120 - heightDelta;
      }
      let textBoost = 0;
      if (textQ) {
        const blob = `${s.name} ${s.notes || ""} ${s.weapon || ""}`.toLowerCase();
        if (blob.includes(textQ)) textBoost = 50;
      }
      return { setup: s, rank: score + heightBoost + textBoost, score };
    })
    .filter((row) => {
      if (heightQ != null) {
        const d = Math.abs(Number(row.setup.height) - heightQ);
        return d <= 64 || Number.isNaN(d);
      }
      if (!textQ) return true;
      const blob = `${row.setup.name} ${row.setup.notes || ""}`.toLowerCase();
      return blob.includes(textQ) || row.rank > 0;
    })
    .sort((a, b) => b.rank - a.rank);
}
