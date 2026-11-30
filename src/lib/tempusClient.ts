/** Tempus / Plaza API client + Plaza points (ported from IDEPROJ). */

export const TEMPUS_BASE = "https://tempus2.xyz/api/v0";
export const PLAZA_API = "https://api.tempusplaza.com";

const PLAZA_COMPLETION: Record<string, number[]> = {
  map: [1, 2.5, 5, 10, 25, 50, 100, 200, 300, 400],
  course: [0.5, 1, 2, 5, 12, 25, 50, 100, 150, 200],
  bonus: [0.2, 0.5, 1, 2, 5, 10, 20, 50, 75, 100],
};
const PLAZA_RATING: Record<string, number[]> = {
  map: [1000, 700, 200, 0],
  course: [500, 250, 75, 0],
  bonus: [200, 75, 20, 0],
};
const PLAZA_PLACEMENT: Record<number, number> = {
  1: 1, 2: 0.5, 3: 0.4, 4: 0.35, 5: 0.32,
  6: 0.29, 7: 0.27, 8: 0.25, 9: 0.24, 10: 0.23,
};

let tempusQueue = Promise.resolve();
let tempusCooldownUntil = 0;
const TEMPUS_GAP_MS = 300;
const tempusInflight = new Map<string, Promise<unknown>>();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitTempusSlot() {
  const wait = tempusCooldownUntil - Date.now();
  if (wait > 0) await sleep(wait);
}

function noteCooldown(ms: number) {
  const until = Date.now() + Math.max(0, ms);
  if (until > tempusCooldownUntil) tempusCooldownUntil = until;
}

async function apiFetchOnce(path: string, retries = 5): Promise<unknown> {
  const url = `${TEMPUS_BASE}/${path.replace(/^\//, "")}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    await waitTempusSlot();
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("Retry-After") || 0);
        const waitMs = Math.max(
          (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 + attempt * 2) * 1000,
          1500 * (attempt + 1),
        );
        noteCooldown(waitMs);
        lastErr = new Error("Tempus 429");
        continue;
      }
      if (!res.ok) throw new Error(`Tempus ${res.status}`);
      return res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries - 1) noteCooldown(400 * (attempt + 1));
    }
  }
  throw lastErr || new Error("Tempus request failed");
}

export function api(path: string): Promise<unknown> {
  const key = String(path || "").replace(/^\//, "");
  const existing = tempusInflight.get(key);
  if (existing) return existing;

  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const prev = tempusQueue;
  tempusQueue = prev.then(() => gate);

  const work = (async () => {
    await prev.catch(() => {});
    try {
      return await apiFetchOnce(key);
    } finally {
      noteCooldown(TEMPUS_GAP_MS);
      release();
    }
  })();

  tempusInflight.set(key, work);
  work.finally(() => {
    if (tempusInflight.get(key) === work) tempusInflight.delete(key);
  });
  return work;
}

export function calculatePlazaPoints({
  type = "map",
  tier = null,
  rating = null,
  placement = null,
  includeCompletion = true,
}: {
  type?: "map" | "course" | "bonus";
  tier?: number | null;
  rating?: number | null;
  placement?: number | null;
  includeCompletion?: boolean;
} = {}): number {
  const zone = PLAZA_COMPLETION[type] ? type : "map";
  let pts = 0;
  const t = Math.floor(Number(tier));
  if (includeCompletion && Number.isFinite(t) && t >= 1) {
    const table = PLAZA_COMPLETION[zone];
    pts += table[Math.min(table.length, t) - 1] || 0;
  }
  const r = Math.floor(Number(rating));
  const place = placement != null ? Math.floor(Number(placement)) : null;
  if (place != null && place > 0 && Number.isFinite(r) && r >= 1 && r <= 4) {
    const ratePts = PLAZA_RATING[zone][r - 1] || 0;
    const pct = PLAZA_PLACEMENT[place] ?? 0;
    pts += ratePts * pct;
  }
  return pts;
}

export function mapCompletionPoints(tier: number | null | undefined) {
  return calculatePlazaPoints({ type: "map", tier, includeCompletion: true, placement: null });
}

export function formatDuration(sec: number | null | undefined) {
  if (sec == null || Number.isNaN(Number(sec))) return "—";
  const s = Number(sec);
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(3);
  return m > 0 ? `${m}:${r.padStart(6, "0")}` : Number(r).toFixed(3);
}

export type TempusServer = {
  id?: number | string;
  shortname?: string;
  name?: string;
  title?: string;
  current_map?: string;
  map?: string;
  player_count?: number;
  max_players?: number;
  free?: boolean;
  country?: string;
  host?: string;
  port?: number;
  server_info?: {
    name?: string;
    country?: string;
    addr?: string;
    ipAddr?: string;
    port?: number;
    hostname?: string;
    hidden?: boolean;
  };
  game_info?: {
    currentMap?: string;
    playerCount?: number;
    maxPlayers?: number;
    hostname?: string;
    users?: Array<{ name?: string; id?: number; steamid?: string }>;
  } | null;
  [key: string]: unknown;
};

/** Live roster names from Tempus statusList (no Steamids exposed in UI). */
export function liveRosterPlayers(server: TempusServer): Array<{ name: string }> | null {
  const users = server.game_info?.users;
  if (!Array.isArray(users)) return null;
  const list: Array<{ name: string }> = [];
  for (const user of users) {
    const name = String(user?.name || "")
      .replace(/\s+/g, " ")
      .trim();
    if (name) list.push({ name: name.slice(0, 64) });
  }
  return list;
}

export function hasLiveGameInfo(server: TempusServer): boolean {
  return !!server.game_info && typeof server.game_info === "object";
}

export async function getServers(): Promise<TempusServer[]> {
  const data = (await api("servers/statusList")) as TempusServer[];
  return Array.isArray(data) ? data : [];
}

export async function getRanks(board: 3 | 4 | "overall", start = 0) {
  // Tempus public API uses query `start`, not path segments like class_rank/…/limit/…
  const path =
    board === "overall"
      ? `ranks/overall?start=${Math.max(0, start)}`
      : `ranks/class/${board}?start=${Math.max(0, start)}`;
  return api(path);
}

export async function getDetailedMaps() {
  return api("maps/detailedList");
}

export async function getMapOverview(name: string) {
  return api(`maps/name/${encodeURIComponent(name)}/fullOverview`);
}

export async function getPlayerStats(id: number) {
  return api(`players/id/${id}/stats`);
}

export async function getPlayerBySteam64(steam64: string) {
  return api(`players/steamid/${steam64}`);
}

export async function searchPlayersAndMaps(q: string) {
  return api(`search/playersAndMaps/${encodeURIComponent(q)}`);
}

export function parseServerKind(name: string): "beginner" | "rank" | "open" {
  const n = (name || "").toLowerCase();
  // "Beginners" (plural) is common on Tempus — \bbeginner\b misses it.
  if (/\bbeginners?\b/.test(n) || /\beasy\b/.test(n)) return "beginner";
  // Explicit open before "rank" — avoids Frankfurt / "No Rank Limit" false positives.
  if (
    n.includes("all maps") ||
    n.includes("todos mapas") ||
    /\bno[\s-]?rank\b/.test(n) ||
    /\bnorank\b/.test(n) ||
    /\bopen\b/.test(n)
  ) {
    return "open";
  }
  if (/\brank\b/.test(n) || /\badvanced\b/.test(n) || /\badv\b/.test(n)) return "rank";
  return "open";
}

export function connectHost(server: TempusServer): string | null {
  const info = server.server_info || {};
  const host = info.ipAddr || info.addr || info.hostname || server.host;
  const p = Number(info.port ?? server.port ?? 27015);
  if (!host) return null;
  return `${host}:${p}`;
}

export function steamConnect(server: TempusServer): string | null {
  const host = connectHost(server);
  return host ? `steam://connect/${host}` : null;
}

export function livePlayerCount(list: TempusServer[]) {
  return list.reduce((sum, s) => {
    const n = s.game_info?.playerCount ?? s.player_count ?? 0;
    return sum + (Number(n) || 0);
  }, 0);
}

export type RecMap = {
  name: string;
  tier: number | null;
  rating: number | null;
  completed: boolean;
  estPoints: number;
  estGain: number;
  playerRank?: number | null;
};

export function attachEstPoints(
  maps: Array<{ name: string; tier?: number | null; rating?: number | null; completed?: boolean; playerRank?: number | null }>,
): RecMap[] {
  return maps.map((m) => {
    const completion = calculatePlazaPoints({
      type: "map",
      tier: m.tier,
      rating: m.rating,
      includeCompletion: true,
      placement: null,
    });
    const wrPts = calculatePlazaPoints({
      type: "map",
      tier: m.tier,
      rating: m.rating,
      includeCompletion: true,
      placement: 1,
    });
    const completed = !!m.completed;
    const estGain = completed ? 0 : completion;
    return {
      name: m.name,
      tier: m.tier ?? null,
      rating: m.rating ?? null,
      completed,
      estPoints: completed ? completion : completion,
      estGain,
      playerRank: m.playerRank ?? null,
      wrUpside: wrPts - completion,
    } as RecMap & { wrUpside?: number };
  });
}

export function planMapsForNextRank(list: RecMap[], pointsToNext: number) {
  const open = list
    .filter((m) => !m.completed && (m.estGain || 0) > 0)
    .sort((a, b) => (b.estGain || 0) - (a.estGain || 0));
  const picked: RecMap[] = [];
  let sum = 0;
  for (const m of open) {
    picked.push(m);
    sum += m.estGain || 0;
    if (sum >= pointsToNext) break;
    if (picked.length >= 12) break;
  }
  return { maps: picked, totalGain: sum, pointsToNext };
}

/**
 * Tempus detailedList uses numeric `tier_info` / `rating_info` keyed by class id
 * (`{ "3": 4, "4": 7 }`). Older shapes used `{ tier, rating }` objects.
 */
export function pickClassDifficulty(
  tierInfo: Record<string, unknown> | undefined,
  ratingInfo: Record<string, unknown> | undefined,
  classId: number,
): { tier: number | null; rating: number | null } {
  const key = String(classId);
  const rawTier = tierInfo?.[key];
  const rawRating = ratingInfo?.[key];

  let tier: number | null = null;
  let rating: number | null = null;

  if (typeof rawTier === "number" && Number.isFinite(rawTier)) {
    tier = Math.floor(rawTier);
  } else if (rawTier && typeof rawTier === "object") {
    const obj = rawTier as { tier?: number; rating?: number };
    if (typeof obj.tier === "number" && Number.isFinite(obj.tier)) tier = Math.floor(obj.tier);
    if (typeof obj.rating === "number" && Number.isFinite(obj.rating)) rating = Math.floor(obj.rating);
  }

  if (typeof rawRating === "number" && Number.isFinite(rawRating)) {
    rating = Math.floor(rawRating);
  } else if (rawRating && typeof rawRating === "object") {
    const obj = rawRating as { rating?: number };
    if (typeof obj.rating === "number" && Number.isFinite(obj.rating)) rating = Math.floor(obj.rating);
  }

  return { tier, rating };
}

export async function recommendMaps({
  classKey = "soldier",
  playerId = null,
}: {
  classKey?: "soldier" | "demoman";
  playerId?: number | null;
} = {}): Promise<RecMap[]> {
  const classId = classKey === "demoman" ? 4 : 3;
  const detailed = (await getDetailedMaps()) as Array<{
    name: string;
    tier_info?: Record<string, unknown>;
    rating_info?: Record<string, unknown>;
  }>;
  let completed = new Set<string>();
  if (playerId) {
    try {
      const { fetchRelayPlayerRecords } = await import("./plazaRelay");
      const plaza = await fetchRelayPlayerRecords(playerId);
      const cls = classKey === "demoman" ? "demoman" : "soldier";
      for (const row of plaza.records || []) {
        if (row.class === cls && row.map) completed.add(String(row.map));
      }
    } catch {
      /* plaza optional */
    }
  }

  const maps = detailed.map((m) => {
    const { tier, rating } = pickClassDifficulty(m.tier_info, m.rating_info, classId);
    return {
      name: m.name,
      tier,
      rating,
      completed: completed.has(m.name),
    };
  });
  return attachEstPoints(maps).sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (b.estGain || 0) - (a.estGain || 0) || (a.tier || 99) - (b.tier || 99);
  });
}

export async function getClassRankProgress(
  classKey: "soldier" | "demoman",
  playerId: number,
  { targetRank }: { targetRank?: number } = {},
) {
  const stats = (await getPlayerStats(playerId)) as {
    class_rank_info?: Record<string, { rank?: number; points?: number; total?: number }>;
  };
  const classId = classKey === "demoman" ? "4" : "3";
  const info = stats.class_rank_info?.[classId] || {};
  const rank = info.rank ?? null;
  const points = info.points ?? 0;
  const target = targetRank ?? (rank != null ? Math.max(1, rank - 1) : 1);

  let pointsAtTarget: number | null = null;
  try {
    const start = Math.max(0, target - 1);
    const board = (await getRanks(classKey === "demoman" ? 4 : 3, start)) as {
      players?: Array<{ rank?: number; points?: number }>;
      rankinfo?: Array<{ rank?: number; points?: number }>;
    };
    const rows = board.players || board.rankinfo || [];
    const hit = rows.find((p) => Number(p.rank) === target) || rows[0];
    pointsAtTarget = hit?.points != null ? Number(hit.points) : null;
  } catch {
    pointsAtTarget = null;
  }

  const ptsNeeded =
    pointsAtTarget != null ? Math.max(0, pointsAtTarget - Number(points || 0)) : null;

  return {
    rank,
    points: Number(points || 0),
    targetRank: target,
    pointsAtTarget,
    ptsNeeded,
    stats,
  };
}
