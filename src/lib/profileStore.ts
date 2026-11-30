import { api, getPlayerBySteam64, getPlayerStats, searchPlayersAndMaps } from "./tempusClient";

const STORAGE_KEY = "jumphub.profile.playerId";
const STEAM64_BASE = 76561197960265728n;

type Listener = () => void;
const listeners = new Set<Listener>();
let cachedStats: unknown = null;

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeProfile(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function loadStoredId(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function saveStoredId(id: number | null) {
  try {
    if (id == null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    /* ignore */
  }
  notify();
}

function steam3To64(steam3: string) {
  const m = String(steam3 || "").match(/^STEAM_[0-5]:([01]):(\d+)$/i);
  if (!m) return null;
  const y = BigInt(m[2]);
  const x = BigInt(m[1]);
  return String(y * 2n + x + STEAM64_BASE);
}

export function parseProfileInput(raw: string) {
  const q = String(raw || "").trim();
  if (!q) return { kind: "empty" as const };
  if (/^\d{1,8}$/.test(q)) return { kind: "id" as const, value: Number(q) };
  if (/^7656119\d{10}$/.test(q)) return { kind: "steam64" as const, value: q };
  const fromSteam3 = steam3To64(q);
  if (fromSteam3) return { kind: "steam64" as const, value: fromSteam3 };
  return { kind: "name" as const, value: q };
}

export function formatPoints(n: number | null | undefined) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Math.round(Number(n)).toLocaleString();
}

export function formatRank(rank: number | null | undefined, total?: number | null) {
  if (rank == null) return "Unranked";
  const r = `#${Number(rank).toLocaleString()}`;
  return total != null ? `${r} / ${Number(total).toLocaleString()}` : r;
}

export function tempusPlayerUrl(id: number | string) {
  return `https://tempus2.xyz/players/${encodeURIComponent(id)}`;
}

export function plazaPlayerUrl(id: number | string) {
  return `https://tempusplaza.com/players/${encodeURIComponent(id)}`;
}

export function getCachedStats() {
  return cachedStats;
}

export async function resolveAndSetPlayer(raw: string) {
  const parsed = parseProfileInput(raw);
  if (parsed.kind === "empty") throw new Error("Enter a Tempus ID, Steam ID, or name");

  let id: number | null = null;
  if (parsed.kind === "id") {
    id = parsed.value;
  } else if (parsed.kind === "steam64") {
    const data = (await getPlayerBySteam64(parsed.value)) as { player_info?: { id?: number }; id?: number };
    id = data.player_info?.id ?? data.id ?? null;
  } else {
    const data = (await searchPlayersAndMaps(parsed.value)) as {
      players?: Array<{ id?: number; name?: string }>;
    };
    const players = (data.players || []).filter((p) => typeof p.id === "number");
    const q = parsed.value.toLowerCase();
    const exact = players.filter((p) => (p.name || "").toLowerCase() === q);
    // Prefer a single exact name match; otherwise require the caller to pick.
    if (exact.length === 1) {
      id = exact[0].id ?? null;
    } else if (players.length === 1) {
      id = players[0].id ?? null;
    } else if (exact.length > 1 || players.length > 1) {
      throw new Error("Multiple Tempus players matched — pick one from the list");
    } else {
      id = null;
    }
  }
  if (!id) throw new Error("Player not found");
  const stats = await getPlayerStats(id);
  cachedStats = stats;
  saveStoredId(id);
  return { id, stats };
}

export async function refreshStoredProfile() {
  const id = loadStoredId();
  if (!id) {
    cachedStats = null;
    notify();
    return null;
  }
  const stats = await getPlayerStats(id);
  cachedStats = stats;
  notify();
  return { id, stats };
}

export function clearProfile() {
  cachedStats = null;
  saveStoredId(null);
}

/** Keep api import used for CFG/legacy parity. */
export { api };
