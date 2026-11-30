import { publicUrl } from "./publicUrl";

export type A2sPlayer = {
  name: string;
  score?: number;
  duration?: number;
};

export type A2sServerRow = {
  name: string;
  address: string;
  map?: string;
  players?: number;
  maxPlayers?: number | null;
  online?: boolean;
  password?: boolean | null;
  playerList?: A2sPlayer[];
  country?: string;
  location?: string;
};

export type A2sSnapshot = {
  retrieved?: string;
  note?: string;
  query?: string;
  servers: A2sServerRow[];
};

export async function loadA2sSnapshot(path: string): Promise<A2sSnapshot | null> {
  try {
    const res = await fetch(publicUrl(path), { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as A2sSnapshot;
    if (!data || !Array.isArray(data.servers) || data.servers.length < 3) return null;
    return data;
  } catch {
    return null;
  }
}

export function a2sByAddress(snapshot: A2sSnapshot | null): Map<string, A2sServerRow> {
  const map = new Map<string, A2sServerRow>();
  if (!snapshot) return map;
  for (const row of snapshot.servers) {
    if (row?.address) map.set(row.address, row);
  }
  return map;
}

export function formatDuration(seconds: number | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
}
