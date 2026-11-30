/**
 * Tempus Plaza rank titles (Roman numerals).
 *
 * Correct resolver: first threshold where `rank <= threshold`
 * (same as Plaza `Ad` / `TP` in their app bundle).
 *
 * Incorrect (do not use): coarse ranges like 1001–2500 → always "Plebeian I".
 * That collapses Plebeian V–I into "Plebeian I" and mislabels players such as
 * Graru1 (#1156 Sol / #1017 Demo → Plebeian V, not I).
 */

export type RankTitleInfo = {
  title: string;
  base: string;
  roman: string | null;
  colorVar: string;
};

/** Default (non-seasonal) male/female name ladder — thresholds are RANK numbers. */
const RANK_TITLE_LADDER: Array<[number, string, string?]> = [
  [1, "Emperor", "Empress"],
  [2, "King", "Queen"],
  [3, "Archduke", "Archduchess"],
  [4, "Lord", "Lady"],
  [5, "Duke", "Duchess"],
  [6, "Prince V", "Princess V"],
  [7, "Prince IV", "Princess IV"],
  [8, "Prince III", "Princess III"],
  [9, "Prince II", "Princess II"],
  [10, "Prince I", "Princess I"],
  [11, "Earl V", "Gearl V"],
  [12, "Earl IV", "Gearl IV"],
  [13, "Earl III", "Gearl III"],
  [14, "Earl II", "Gearl II"],
  [15, "Earl I", "Gearl I"],
  [16, "Sir V", "Madam V"],
  [17, "Sir IV", "Madam IV"],
  [18, "Sir III", "Madam III"],
  [19, "Sir II", "Madam II"],
  [20, "Sir I", "Madam I"],
  [21, "Count V", "Countess"],
  [22, "Count IV", "Countess"],
  [23, "Count III", "Countess"],
  [24, "Count II", "Countess"],
  [25, "Count I", "Countess"],
  [30, "Baron V", "Baroness V"],
  [35, "Baron IV", "Baroness IV"],
  [40, "Baron III", "Baroness III"],
  [45, "Baron II", "Baroness II"],
  [50, "Baron I", "Baroness I"],
  [60, "Knight V", "Dame V"],
  [70, "Knight IV", "Dame IV"],
  [80, "Knight III", "Dame III"],
  [90, "Knight II", "Dame II"],
  [100, "Knight I", "Dame I"],
  [120, "Noble V", "Noblewoman V"],
  [140, "Noble IV", "Noblewoman IV"],
  [160, "Noble III", "Noblewoman III"],
  [180, "Noble II", "Noblewoman II"],
  [200, "Noble I", "Noblewoman I"],
  [260, "Esquire V"],
  [320, "Esquire IV"],
  [380, "Esquire III"],
  [440, "Esquire II"],
  [500, "Esquire I"],
  [600, "Jester V"],
  [700, "Jester IV"],
  [800, "Jester III"],
  [900, "Jester II"],
  [1000, "Jester I"],
  [1300, "Plebeian V"],
  [1600, "Plebeian IV"],
  [1900, "Plebeian III"],
  [2200, "Plebeian II"],
  [2500, "Plebeian I"],
  [2700, "Peasant V"],
  [2900, "Peasant IV"],
  [3100, "Peasant III"],
  [3300, "Peasant II"],
  [5000, "Peasant I"],
  [Number.POSITIVE_INFINITY, "Peon"],
];

function stripRoman(title: string) {
  return title.replace(/\s[IVX]+$/, "").trim();
}

function romanOf(title: string) {
  const m = title.match(/\s([IVX]+)$/);
  return m ? m[1] : null;
}

/**
 * Resolve Plaza-style title from Tempus class/overall rank number.
 * @param rank 1 = best; higher = lower title
 */
export function titleFromRank(
  rank: number | null | undefined,
  gender: "male" | "female" = "male",
): RankTitleInfo {
  if (rank == null || !Number.isFinite(Number(rank)) || Number(rank) <= 0) {
    return { title: "Unranked", base: "Unranked", roman: null, colorVar: "--muted" };
  }
  const r = Math.floor(Number(rank));
  const hit = RANK_TITLE_LADDER.find(([threshold]) => r <= threshold);
  if (!hit) {
    return { title: "Peon", base: "Peon", roman: null, colorVar: "--muted" };
  }
  const male = hit[1];
  const female = hit[2] || male;
  const title = gender === "female" ? female : male;
  const base = stripRoman(title);
  return {
    title,
    base,
    roman: romanOf(title),
    colorVar: `--rank-${base.toLowerCase()}`,
  };
}

/**
 * Suggested minimum map tier for practice/recommend, keyed by title family.
 * Plebeian band → tier 4+ (matches Plaza-style guidance for mid ranks).
 */
export function suggestedMinTierFromTitle(titleOrBase: string): number {
  const base = stripRoman(titleOrBase).toLowerCase();
  const table: Record<string, number> = {
    emperor: 6,
    empress: 6,
    king: 6,
    queen: 6,
    archduke: 6,
    archduchess: 6,
    lord: 6,
    lady: 6,
    duke: 6,
    duchess: 6,
    prince: 6,
    princess: 6,
    earl: 5,
    gearl: 5,
    sir: 5,
    madam: 5,
    count: 5,
    countess: 5,
    baron: 5,
    baroness: 5,
    knight: 5,
    dame: 5,
    noble: 5,
    noblewoman: 5,
    esquire: 4,
    jester: 4,
    plebeian: 4,
    peasant: 3,
    peon: 2,
    unranked: 1,
  };
  return table[base] ?? 3;
}

export function suggestedMinTierFromRank(rank: number | null | undefined): number {
  return suggestedMinTierFromTitle(titleFromRank(rank).title);
}

/** Unit-test helper: expose ladder length. */
export const RANK_TITLE_LADDER_SIZE = RANK_TITLE_LADDER.length;

export type RankChoice = {
  label: string;
  maxRank: number;
  minRank: number;
};

/** Selectable title targets for Points recommend (best → worst). */
export function rankChoices(): RankChoice[] {
  const out: RankChoice[] = [];
  let prevMin = 1;
  for (const [threshold, male] of RANK_TITLE_LADDER) {
    if (!Number.isFinite(threshold)) break;
    const maxRank = Math.floor(threshold);
    out.push({ label: male, maxRank, minRank: prevMin });
    prevMin = maxRank + 1;
  }
  return out;
}

/** Next better title step from a class rank (e.g. Plebeian IV → Plebeian V). */
export function nextBetterChoice(rank: number | null | undefined): RankChoice | null {
  if (rank == null || !Number.isFinite(Number(rank)) || Number(rank) <= 0) return null;
  const r = Math.floor(Number(rank));
  const choices = rankChoices();
  const idx = choices.findIndex((c) => r >= c.minRank && r <= c.maxRank);
  if (idx <= 0) return null;
  return choices[idx - 1];
}

export function choiceByMaxRank(maxRank: number | null | undefined): RankChoice | null {
  if (maxRank == null || !Number.isFinite(Number(maxRank))) return null;
  const value = Math.floor(Number(maxRank));
  return rankChoices().find((c) => c.maxRank === value) || null;
}
