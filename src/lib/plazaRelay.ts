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

export async function postRelay<T>(path: string, body?: unknown, timeoutMs = 25000): Promise<T> {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${relayBase().replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        Accept: "application/json",
      },
      body: body === undefined ? "{}" : JSON.stringify(body),
      cache: "no-store",
      signal: controller?.signal,
    });
    if (!res.ok) throw new Error(`relay ${res.status}`);
    return (await res.json()) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type RelayMap = {
  name: string;
  id?: number;
  soldier_tier?: number | null;
  demoman_tier?: number | null;
  soldier_rating?: number | null;
  demoman_rating?: number | null;
  tags?: Array<{ name: string; class?: string }>;
};

export async function fetchRelayMaps(): Promise<RelayMap[]> {
  const data = await postRelay<{ maps?: RelayMap[] }>("/maps", {});
  return Array.isArray(data.maps) ? data.maps : [];
}

export type RelayPlayerRecords = {
  records: Array<{
    map: string;
    class: "soldier" | "demoman";
    type: string;
    tier?: number | null;
    rating?: number | null;
    placement?: number | null;
    points?: number | null;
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
