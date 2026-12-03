/**
 * Lazy Plaza group-time cutoff pump: fetches durations for visible finishes
 * so gap sort and climb labels can display `time→nextGroup`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchRelayGroupTimes, groupTimeCacheKey } from "../../data/plaza/plazaRelay";
import {
  groupPointGain,
  improveCutoffRank,
  nextGroupStep,
  normalizeZoneType,
  zoneFinishKey,
  type JumpClass,
  type PlazaMapInfo,
  type PlazaRecord,
  type ZoneType,
} from "../../data/points/recommendLogic";
import type { MapRow } from "./useMapsCatalog";

function recordClass(row: PlazaRecord): JumpClass {
  return row.class === "demoman" ? "demoman" : "soldier";
}

export function useGroupTimeCutoffs(deps: {
  records: PlazaRecord[] | null;
  recordsState: "idle" | "loading" | "ready" | "failed";
  finishesByMap: Record<string, { soldier?: PlazaRecord; demoman?: PlazaRecord }>;
  finishesByKey: Record<string, PlazaRecord>;
  finishByCard: Record<string, PlazaRecord>;
  plazaByName: Record<string, PlazaMapInfo>;
  maps: MapRow[];
  courseRows: MapRow[];
  bonusRows: MapRow[];
  pageItems: MapRow[];
  filtered: MapRow[];
  selected: string | null;
  mapSort: string;
  jumpClass: JumpClass;
  zoneKind: ZoneType;
}) {
  const {
    records, recordsState,
    finishesByMap, finishesByKey, finishByCard,
    plazaByName, maps, courseRows, bonusRows,
    pageItems, filtered, selected, mapSort, jumpClass, zoneKind,
  } = deps;

  const [groupTimeCache, setGroupTimeCache] = useState<Record<string, number>>({});
  const groupTimeCacheRef = useRef(groupTimeCache);
  groupTimeCacheRef.current = groupTimeCache;
  const groupTimeFlight = useRef<Record<string, true>>({});
  const groupTimeMiss = useRef<Record<string, { tries: number; nextAt: number }>>({});

  function plazaInfoForRecord(row: PlazaRecord): PlazaMapInfo | null {
    const ztype = normalizeZoneType(row.type);
    if (ztype === "map") return plazaByName[row.map] ?? null;
    if (typeof row.map_id === "number") {
      const key = `${ztype}:${row.map_id}:${row.index ?? 0}`;
      if (plazaByName[key]) return plazaByName[key];
    }
    const rows = ztype === "course" ? courseRows : bonusRows;
    const match = rows.find(
      (z) => z.name === row.map && z.zoneIndex === row.index && (z.zoneBaseKey ?? z.cardKey),
    );
    if (match) return plazaByName[match.zoneBaseKey ?? match.cardKey] ?? null;
    return null;
  }

  function cutoffCacheKeyFor(row: PlazaRecord | undefined): string | null {
    if (!row || typeof row.duration !== "number") return null;
    const step = nextGroupStep(row.placement ?? null);
    if (!step) return null;
    const cls = recordClass(row);
    const ztype = normalizeZoneType(row.type);
    const info = plazaInfoForRecord(row);
    const rank = improveCutoffRank(info, cls, step);
    if (!info || typeof info.id !== "number" || rank == null) return null;
    return groupTimeCacheKey(cls, {
      id: info.id,
      rank,
      type: ztype,
      index: ztype === "map" ? null : row.index ?? null,
    });
  }

  function timeLeftFor(row: PlazaRecord | undefined): number | null {
    const key = cutoffCacheKeyFor(row);
    if (!key || !row || typeof row.duration !== "number") return null;
    const cutoff = groupTimeCache[key];
    if (typeof cutoff !== "number") return null;
    const left = row.duration - cutoff;
    return Number.isFinite(left) ? left : null;
  }

  function isCutoffPending(row: PlazaRecord | undefined): boolean {
    const key = cutoffCacheKeyFor(row);
    if (!key) return false;
    if (typeof groupTimeCache[key] === "number") return false;
    const miss = groupTimeMiss.current[key];
    if (miss && miss.tries >= 4) return false;
    return true;
  }

  useEffect(() => {
    groupTimeMiss.current = Object.create(null);
  }, [zoneKind, jumpClass]);

  const cutoffScopeKey = useMemo(() => {
    const scope = mapSort === "gap" ? filtered : pageItems;
    const keys = scope.map((m) => m.cardKey).sort();
    return `${mapSort}|${keys.join(",")}`;
  }, [mapSort, filtered, pageItems]);

  useEffect(() => {
    if (recordsState !== "ready" || !records?.length) return;
    let cancelled = false;
    type Cut = {
      id: number; rank: number; key: string; gain: number;
      cls: JumpClass; type: ZoneType; index: number | null; nearTop: number;
    };
    const PAGE_BATCH = mapSort === "gap" ? 12 : 8;
    const ownedFlights: string[] = [];
    const MAX_MISS_TRIES = 4;
    const scopeCards = mapSort === "gap" ? filtered : pageItems;

    function resolveOpenRow(): MapRow | null {
      if (!selected) return null;
      return (
        maps.find((m) => m.cardKey === selected) ??
        courseRows.find((m) => m.cardKey === selected || `${m.cardKey}:soldier` === selected || `${m.cardKey}:demoman` === selected) ??
        bonusRows.find((m) => m.cardKey === selected || `${m.cardKey}:soldier` === selected || `${m.cardKey}:demoman` === selected) ??
        null
      );
    }

    function pushCutFromRecord(row: PlazaRecord | undefined, out: Cut[], seen: Record<string, true>) {
      if (!row || (row.class !== "soldier" && row.class !== "demoman")) return;
      if (typeof row.duration !== "number") return;
      const ztype = normalizeZoneType(row.type);
      const cls = recordClass(row);
      const step = nextGroupStep(row.placement ?? null);
      if (!step) return;
      const info = plazaInfoForRecord(row);
      const rank = improveCutoffRank(info, cls, step);
      if (!info || typeof info.id !== "number" || rank == null) return;
      const zoneIndex = ztype === "map" ? null : Math.floor(Number(row.index) || 0) || null;
      if (ztype !== "map" && zoneIndex == null) return;
      const key = groupTimeCacheKey(cls, { id: info.id, rank, type: ztype, index: zoneIndex });
      if (seen[key] || key in groupTimeCacheRef.current || groupTimeFlight.current[key]) return;
      const miss = groupTimeMiss.current[key];
      if (miss) {
        if (miss.tries >= MAX_MISS_TRIES) return;
        if (Date.now() < miss.nextAt) return;
      }
      seen[key] = true;
      const gain = groupPointGain(row);
      const placement = Math.floor(Number(row.placement)) || 99;
      out.push({
        id: info.id, rank, key, gain: gain ? gain.gain : 0, cls, type: ztype, index: zoneIndex,
        nearTop: placement <= 11 ? 0 : 1,
      });
    }

    function collectCuts(): Cut[] {
      const out: Cut[] = [];
      const seen: Record<string, true> = Object.create(null);
      for (const card of scopeCards) {
        pushCutFromRecord(finishByCard[card.cardKey], out, seen);
        if (!card.viewClass) {
          const both = finishesByMap[card.name];
          pushCutFromRecord(both?.soldier, out, seen);
          pushCutFromRecord(both?.demoman, out, seen);
        }
      }
      const open = resolveOpenRow();
      if (open) {
        const parentName = open.name;
        const both = finishesByMap[parentName];
        pushCutFromRecord(both?.soldier, out, seen);
        pushCutFromRecord(both?.demoman, out, seen);
        for (const z of courseRows) {
          if (z.name !== parentName) continue;
          pushCutFromRecord(finishesByKey[zoneFinishKey(z.name, "course", z.zoneIndex, "soldier")], out, seen);
          pushCutFromRecord(finishesByKey[zoneFinishKey(z.name, "course", z.zoneIndex, "demoman")], out, seen);
        }
        for (const z of bonusRows) {
          if (z.name !== parentName) continue;
          pushCutFromRecord(finishesByKey[zoneFinishKey(z.name, "bonus", z.zoneIndex, "soldier")], out, seen);
          pushCutFromRecord(finishesByKey[zoneFinishKey(z.name, "bonus", z.zoneIndex, "demoman")], out, seen);
        }
      }
      out.sort((a, b) => a.nearTop - b.nearTop || b.gain - a.gain);
      return out;
    }

    function clearOwnedFlights() {
      for (const key of ownedFlights) delete groupTimeFlight.current[key];
      ownedFlights.length = 0;
    }

    function markMisses(cuts: Cut[], found: Record<string, true>) {
      const now = Date.now();
      for (const cut of cuts) {
        if (found[cut.key] || cut.key in groupTimeCacheRef.current) {
          delete groupTimeMiss.current[cut.key];
          continue;
        }
        const prev = groupTimeMiss.current[cut.key];
        const tries = (prev?.tries ?? 0) + 1;
        groupTimeMiss.current[cut.key] = { tries, nextAt: now + Math.min(15000, 1500 * tries) };
      }
    }

    async function fetchBatch(cuts: Cut[]) {
      const byClass: Record<JumpClass, Cut[]> = { soldier: [], demoman: [] };
      for (const cut of cuts) {
        byClass[cut.cls].push(cut);
        groupTimeFlight.current[cut.key] = true;
        ownedFlights.push(cut.key);
      }
      try {
        const results = await Promise.all(
          (["soldier", "demoman"] as const).map(async (cls) => {
            const list = byClass[cls];
            if (!list.length) return [] as Awaited<ReturnType<typeof fetchRelayGroupTimes>>;
            return fetchRelayGroupTimes(
              cls,
              list.map((c) => ({ id: c.id, rank: c.rank, type: c.type, index: c.index })),
            );
          }),
        );
        if (cancelled) return;
        const found: Record<string, true> = Object.create(null);
        const hits: Record<string, number> = Object.create(null);
        for (let i = 0; i < results.length; i++) {
          const cls = i === 0 ? "soldier" : "demoman";
          const requested = byClass[cls];
          for (const row of results[i]) {
            if (typeof row.duration !== "number" || !Number.isFinite(row.duration)) continue;
            const match =
              requested.find(
                (cut) => cut.id === row.id && cut.rank === row.rank &&
                  cut.type === (row.type === "course" || row.type === "bonus" ? row.type : cut.type) &&
                  (cut.type === "map" || cut.index === (row.index ?? cut.index)),
              ) ??
              requested.find(
                (cut) => cut.id === row.id &&
                  cut.type === (row.type === "course" || row.type === "bonus" ? row.type : cut.type) &&
                  (cut.type === "map" || cut.index === (row.index ?? cut.index)) &&
                  !(cut.key in found),
              ) ?? null;
            const key = match
              ? match.key
              : groupTimeCacheKey(cls, { id: row.id, rank: row.rank, type: row.type, index: row.index });
            hits[key] = row.duration;
            found[key] = true;
            delete groupTimeMiss.current[key];
          }
        }
        markMisses(cuts, found);
        clearOwnedFlights();
        if (Object.keys(hits).length) {
          setGroupTimeCache((prev) => ({ ...prev, ...hits }));
        } else {
          setGroupTimeCache((prev) => ({ ...prev }));
        }
      } catch {
        if (cancelled) return;
        markMisses(cuts, Object.create(null));
        clearOwnedFlights();
        setGroupTimeCache((prev) => ({ ...prev }));
      }
    }

    async function pump() {
      while (!cancelled) {
        const pending = collectCuts().slice(0, PAGE_BATCH);
        if (!pending.length) {
          const soonest = Object.values(groupTimeMiss.current).reduce((min, miss) => {
            if (!miss || miss.tries >= MAX_MISS_TRIES) return min;
            return min == null ? miss.nextAt : Math.min(min, miss.nextAt);
          }, null as number | null);
          if (soonest == null) break;
          const wait = Math.max(50, soonest - Date.now());
          await new Promise((r) => window.setTimeout(r, Math.min(wait, 3000)));
          continue;
        }
        await fetchBatch(pending);
        if (cancelled) break;
        await new Promise((r) => window.setTimeout(r, 40));
      }
    }

    void pump();
    return () => { cancelled = true; clearOwnedFlights(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cutoffScopeKey, mapSort, records, recordsState, plazaByName,
    finishesByMap, finishesByKey, finishByCard, selected,
    courseRows, bonusRows, maps, zoneKind, jumpClass,
  ]);

  return {
    groupTimeCache, timeLeftFor, isCutoffPending,
    cutoffCacheKeyFor, plazaInfoForRecord,
    groupTimeFlight, groupTimeMiss,
  };
}
