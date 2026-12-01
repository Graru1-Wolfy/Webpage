/**
 * Player lookup, Plaza record loading, and finish derivations for both classes.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getPlayerStats, searchPlayersAndMaps } from "../../data/tempus/tempusClient";
import { fetchRelayPlayerRecords } from "../../data/plaza/plazaRelay";
import { loadStoredId, resolveAndSetPlayer } from "../profile/profileStore";
import type { JumpClass, PlazaMapInfo, PlazaRecord, ZoneType } from "../../data/points/recommendLogic";
import { normalizeZoneType, zoneFinishKey } from "../../data/points/recommendLogic";
import { relayMapToPlaza, applyPlazaFields, type MapRow } from "./useMapsCatalog";

export type PlayerHit = { id: number; name: string };

export type PlazaRanks = {
  soldier?: { rank: number; points: number; next_points?: number | null } | null;
  demoman?: { rank: number; points: number; next_points?: number | null } | null;
};

export type PlayerStats = {
  class_rank_info?: Record<string, { rank?: number; points?: number; total?: number; title?: string }>;
  rank_info?: { rank?: number; points?: number; total?: number };
  pr_stats?: { map?: { count?: number } };
  player_info?: { name?: string; id?: number };
};

export function usePlayerFinishes(deps: {
  maps: MapRow[];
  setMaps: React.Dispatch<React.SetStateAction<MapRow[]>>;
  setPlazaMaps: React.Dispatch<React.SetStateAction<PlazaMapInfo[]>>;
  courseRows: MapRow[];
  bonusRows: MapRow[];
  displayItems: MapRow[];
  jumpClass: JumpClass;
}) {
  const { maps, setMaps, setPlazaMaps, courseRows, bonusRows, displayItems, jumpClass } = deps;

  const [player, setPlayer] = useState<PlayerHit | null>(null);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [records, setRecords] = useState<PlazaRecord[] | null>(null);
  const [plazaRanks, setPlazaRanks] = useState<PlazaRanks | null>(null);
  const [recordsState, setRecordsState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [playerQuery, setPlayerQuery] = useState("");
  const [playerHits, setPlayerHits] = useState<PlayerHit[]>([]);
  const [playerBusy, setPlayerBusy] = useState(false);
  const [recommendStatus, setRecommendStatus] = useState("");
  const [recommendDetail, setRecommendDetail] = useState("");
  const [recommendClass, setRecommendClass] = useState<JumpClass>("soldier");

  async function adoptPlayer(hit: PlayerHit, fromStore = false) {
    setPlayerBusy(true);
    setPlayerHits([]);
    setPlayerQuery("");
    setPlayer(hit);
    setRecords(null);
    setPlazaRanks(null);
    setRecordsState("loading");
    setRecommendStatus(`Loading Tempus profile and finished maps for ${hit.name}.`);
    setRecommendDetail("");
    try {
      if (!fromStore) await resolveAndSetPlayer(String(hit.id));
      const [plaza, playerStats] = await Promise.all([
        fetchRelayPlayerRecords(hit.id).catch(() => null),
        getPlayerStats(hit.id) as Promise<PlayerStats>,
      ]);
      if (plaza) {
        setRecords((plaza.records || []) as PlazaRecord[]);
        if (plaza.maps?.length) {
          setPlazaMaps(plaza.maps.map(relayMapToPlaza));
          setMaps((prev) => {
            const next = prev.map((row) => ({ ...row, tags: [...row.tags] }));
            const byName = new Map(next.map((row) => [row.name, row]));
            for (const m of plaza.maps || []) {
              const row = byName.get(m.name);
              if (row) applyPlazaFields(row, m);
            }
            return next;
          });
        }
        setPlazaRanks(plaza.ranks || null);
        setRecordsState("ready");
      } else {
        setRecords(null);
        setPlazaRanks(null);
        setRecordsState("failed");
      }
      if (!playerStats?.class_rank_info) throw new Error("stats");
      setStats(playerStats);
      setPlayer({ id: hit.id, name: playerStats.player_info?.name || hit.name });
    } catch {
      setRecommendStatus("The Tempus profile did not load.");
      setRecordsState("failed");
    } finally {
      setPlayerBusy(false);
    }
  }

  useEffect(() => {
    const id = loadStoredId();
    if (!id) return;
    void adoptPlayer({ id, name: `Player ${id}` }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = playerQuery.trim();
    if (q.length < 2 || /^\d+$/.test(q) || /^7656119\d{10}$/.test(q)) {
      setPlayerHits([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchPlayersAndMaps(q)
        .then((data) => {
          if (cancelled) return;
          const players = ((data as { players?: PlayerHit[] }).players || [])
            .filter((p) => p && typeof p.id === "number" && typeof p.name === "string")
            .slice(0, 12);
          setPlayerHits(players);
        })
        .catch(() => {
          if (!cancelled) setPlayerHits([]);
        });
    }, 280);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [playerQuery]);

  async function onPlayerSubmit(e: FormEvent) {
    e.preventDefault();
    const q = playerQuery.trim();
    if (!q) return;
    setPlayerBusy(true);
    try {
      if (/^\d{1,8}$/.test(q) || /^7656119\d{10}$/.test(q)) {
        const res = await resolveAndSetPlayer(q);
        const name = (res.stats as PlayerStats)?.player_info?.name || `Player ${res.id}`;
        await adoptPlayer({ id: res.id, name });
        return;
      }
      const data = (await searchPlayersAndMaps(q)) as { players?: PlayerHit[] };
      const players = (data.players || []).filter(
        (p) => p && typeof p.id === "number" && typeof p.name === "string",
      );
      if (!players.length) {
        setPlayerHits([]);
        setRecommendStatus("Tempus returned no players for that name.");
        return;
      }
      const exact = players.filter((p) => p.name.toLowerCase() === q.toLowerCase());
      if (exact.length === 1) {
        await adoptPlayer(exact[0]);
        return;
      }
      setPlayerHits(players.slice(0, 12));
      setRecommendStatus("Choose the Tempus player.");
    } catch {
      setRecommendStatus("The Tempus player search did not respond.");
    } finally {
      setPlayerBusy(false);
    }
  }

  /* ---- finish derivations ---- */

  const finishesByMap = useMemo(() => {
    const out: Record<string, { soldier?: PlazaRecord; demoman?: PlazaRecord }> = Object.create(null);
    if (recordsState !== "ready" || !records) return out;
    for (const row of records) {
      if (!row || (row.type && row.type !== "map")) continue;
      const cls = row.class === "demoman" ? "demoman" : row.class === "soldier" ? "soldier" : null;
      if (!cls || typeof row.map !== "string") continue;
      const slot = out[row.map] || (out[row.map] = {});
      if (!slot[cls]) slot[cls] = row;
    }
    return out;
  }, [records, recordsState]);

  const finishesByKey = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    if (recordsState !== "ready" || !records) return out;
    for (const row of records) {
      if (!row || typeof row.map !== "string") continue;
      const cls = row.class === "demoman" ? "demoman" : row.class === "soldier" ? "soldier" : null;
      if (!cls) continue;
      const key = zoneFinishKey(row.map, row.type, row.index, cls);
      if (!out[key]) out[key] = row;
    }
    return out;
  }, [records, recordsState]);

  const finishByMap = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    for (const [name, both] of Object.entries(finishesByMap)) {
      const row = both[jumpClass];
      if (row) out[name] = row;
    }
    return out;
  }, [finishesByMap, jumpClass]);

  const finishByCard = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    for (const row of displayItems) {
      const cls = row.viewClass ?? jumpClass;
      const key = zoneFinishKey(row.name, row.zoneType ?? "map", row.zoneIndex, cls);
      const rec = finishesByKey[key];
      if (rec) out[row.cardKey] = rec;
    }
    return out;
  }, [finishesByKey, displayItems, jumpClass]);

  return {
    player, stats, records, plazaRanks, recordsState,
    playerQuery, setPlayerQuery, playerHits, playerBusy,
    recommendStatus, setRecommendStatus,
    recommendDetail, setRecommendDetail,
    recommendClass, setRecommendClass,
    adoptPlayer, onPlayerSubmit,
    finishesByMap, finishesByKey, finishByMap, finishByCard,
  };
}
