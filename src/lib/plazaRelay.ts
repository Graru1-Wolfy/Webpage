/**
 * Cloudflare Worker that proxies Tempus Plaza (CORS for github.io + localhost).
 * @see relay/worker.mjs
 */
export const PLAZA_RELAY = "https://tf2-hub-plaza-relay.confusion-quartz.workers.dev";

function relayBase(): string {
  try {
    if (
      (location.hostname === "127.0.0.1" || location.hostname === "localhost") &&
      /(?:\?|&)local-relay=1(?:&|$)/.test(location.search)
    ) {
      return "http://127.0.0.1:8787";
    }
  } catch {
    /* ignore */
  }
  return PLAZA_RELAY;
}

async function relayFetch(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(`${relayBase().replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      cache: "no-store",
      signal: controller?.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function postRelay<T>(path: string, body?: unknown, timeoutMs = 45000): Promise<T> {
  const res = await relayFetch(
    path,
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        Accept: "application/json",
      },
      body: body === undefined ? "{}" : JSON.stringify(body),
    },
    timeoutMs,
  );
  if (!res.ok) throw new Error(`relay ${res.status}`);
  return (await res.json()) as T;
}

export type RelayTag = {
  name: string;
  class?: string;
  color?: string;
};

export type RelayMap = {
  name: string;
  id?: number;
  soldier_tier?: number | null;
  demoman_tier?: number | null;
  soldier_rating?: number | null;
  demoman_rating?: number | null;
  tags?: RelayTag[];
  intended_class?: number | null;
  course_count?: number | null;
  bonus_count?: number | null;
  soldier_completions?: number | null;
  demoman_completions?: number | null;
  date_added?: number | null;
  authors?: string[];
  soldier_g1?: number | null;
  soldier_g2?: number | null;
  soldier_g3?: number | null;
  soldier_g4?: number | null;
  demoman_g1?: number | null;
  demoman_g2?: number | null;
  demoman_g3?: number | null;
  demoman_g4?: number | null;
};

export type RelayZone = {
  type: "course" | "bonus";
  name: string;
  map_id: number;
  index: number;
  id?: number;
  soldier_tier?: number | null;
  demoman_tier?: number | null;
  soldier_rating?: number | null;
  demoman_rating?: number | null;
  intended_class?: number | null;
  soldier_completions?: number | null;
  demoman_completions?: number | null;
  soldier_g1?: number | null;
  soldier_g2?: number | null;
  soldier_g3?: number | null;
  soldier_g4?: number | null;
  demoman_g1?: number | null;
  demoman_g2?: number | null;
  demoman_g3?: number | null;
  demoman_g4?: number | null;
};

async function fetchRelayList<T>(
  path: string,
  key: string,
  timeoutMs = 60000,
): Promise<T[]> {
  try {
    const res = await relayFetch(path, { method: "GET", headers: { Accept: "application/json" } }, timeoutMs);
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      const rows = data[key];
      if (Array.isArray(rows)) return rows as T[];
    }
  } catch {
    /* try POST */
  }
  const data = await postRelay<Record<string, unknown>>(path, {}, timeoutMs);
  return Array.isArray(data[key]) ? (data[key] as T[]) : [];
}

export async function fetchRelayMaps(): Promise<RelayMap[]> {
  return fetchRelayList<RelayMap>("/maps", "maps");
}

export async function fetchRelayCourses(): Promise<RelayZone[]> {
  return fetchRelayList<RelayZone>("/maps/courses", "courses");
}

export async function fetchRelayBonuses(): Promise<RelayZone[]> {
  return fetchRelayList<RelayZone>("/maps/bonuses", "bonuses");
}

export type RelayPlayerRecords = {
  records: Array<{
    map: string;
    map_id?: number;
    zone_id?: number;
    class: "soldier" | "demoman";
    type: string;
    index?: number | null;
    tier?: number | null;
    rating?: number | null;
    placement?: number | null;
    points?: number | null;
    duration?: number | null;
    group?: string | null;
  }>;
  maps?: RelayMap[];
  ranks?: {
    soldier?: { rank: number; points: number; next_points?: number | null } | null;
    demoman?: { rank: number; points: number; next_points?: number | null } | null;
  };
};

export async function fetchRelayPlayerRecords(playerId: number | string): Promise<RelayPlayerRecords> {
  const id = String(playerId);
  if (!/^[1-9][0-9]{0,9}$/.test(id)) throw new Error("relay");
  return postRelay<RelayPlayerRecords>("/player-records", { id: Number(id) });
}

export type GroupTimeCut = {
  id: number;
  rank: number;
  type?: "map" | "course" | "bonus";
  index?: number | null;
};
export type GroupTimeRow = {
  id: number;
  rank: number;
  duration: number;
  type?: "map" | "course" | "bonus";
  index?: number | null;
};

/** Fetch Plaza cutoff durations for G-group climbs (max 40 cuts). */
export async function fetchRelayGroupTimes(
  jumpClass: "soldier" | "demoman",
  cuts: GroupTimeCut[],
): Promise<GroupTimeRow[]> {
  if ((jumpClass !== "soldier" && jumpClass !== "demoman") || !cuts.length) return [];
  const data = await postRelay<{ times?: GroupTimeRow[] }>(
    "/group-times",
    {
      class: jumpClass,
      cuts: cuts.slice(0, 12).map((c) => ({
        id: c.id,
        rank: c.rank,
        type: c.type === "course" || c.type === "bonus" ? c.type : "map",
        index: c.type === "course" || c.type === "bonus" ? c.index ?? null : null,
      })),
    },
    45000,
  );
  return Array.isArray(data.times) ? data.times : [];
}

export function groupTimeCacheKey(
  jumpClass: "soldier" | "demoman",
  cut: { id: number; rank: number; type?: string | null; index?: number | null },
): string {
  const type = cut.type === "course" || cut.type === "bonus" ? cut.type : "map";
  const index = type === "map" ? 0 : Math.floor(Number(cut.index) || 0);
  return `${jumpClass}:${type}:${cut.id}:${index}:${cut.rank}`;
}

export type AcademyLiveStatus = {
  address: string;
  online: boolean;
  map?: string;
  players?: number;
  maxPlayers?: number | null;
  playerList?: Array<{ name: string }>;
  unavailable?: boolean;
};

/** Live Jump Academy status via GameTracker pages (Worker proxy; not stored). */
export async function fetchRelayAcademyStatus(addresses: string[]): Promise<{
  servers: AcademyLiveStatus[];
  retrieved?: string;
  source?: string;
}> {
  const cleaned = addresses
    .map((a) => String(a || "").trim())
    .filter((a) => /^[A-Za-z0-9.-]+:\d{1,5}$/.test(a))
    .slice(0, 40);
  if (!cleaned.length) return { servers: [] };
  const data = await postRelay<{
    servers?: AcademyLiveStatus[];
    retrieved?: string;
    source?: string;
  }>("/academy-status", { addresses: cleaned }, 60000);
  return {
    servers: Array.isArray(data.servers) ? data.servers : [],
    retrieved: data.retrieved,
    source: data.source,
  };
}

