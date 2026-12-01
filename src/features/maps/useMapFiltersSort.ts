/**
 * Filter state, sort state, filtered/sorted list, tag counts, and pagination.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_PLAZA_TAGS } from "../../data/plaza/plazaMaps";
import {
  cycleTriMap, matchesIntendedClass, matchesTags, matchesTriValue,
  triClassName, cycleTriFlag,
  type Tri, type TriMap,
} from "../../shared/filterTriState";
import type { JumpClass, PlazaRecord, ZoneType } from "../../data/points/recommendLogic";
import type { MapRow } from "./useMapsCatalog";

export type MapSort = "name" | "completions" | "gap" | "tier" | "rating" | "group" | "date" | "todo";
const PAGE_SIZE = 24;
const PLAYER_SORTS = new Set(["gap", "group"]);
const TODO_SORTS = new Set(["todo"]);

export { PAGE_SIZE, PLAYER_SORTS, TODO_SORTS, cycleTriMap, triClassName, cycleTriFlag };
export type { Tri, TriMap };

export function useMapFiltersSort(deps: {
  maps: MapRow[];
  displayItems: MapRow[];
  jumpClass: JumpClass;
  player: { id: number; name: string } | null;
  finishByCard: Record<string, PlazaRecord>;
  finishesByMap: Record<string, { soldier?: PlazaRecord; demoman?: PlazaRecord }>;
  finishByMap: Record<string, PlazaRecord>;
  suggestPointsByCard: Record<string, number>;
  groupTimeCache: Record<string, number>;
  timeLeftFor: (row: PlazaRecord | undefined) => number | null;
  recordsState: string;
  records: PlazaRecord[] | null;
  busy: boolean;
  isCutoffPending: (row: PlazaRecord | undefined) => boolean;
  recommendOn: boolean;
  zoneKind: ZoneType;
  setZoneKind: React.Dispatch<React.SetStateAction<ZoneType>>;
}) {
  const {
    maps, displayItems, jumpClass, player,
    finishByCard, finishesByMap, finishByMap,
    suggestPointsByCard, groupTimeCache, timeLeftFor,
    recordsState, records, busy,
    isCutoffPending, recommendOn, zoneKind, setZoneKind,
  } = deps;

  const [query, setQuery] = useState("");
  const [solTiers, setSolTiers] = useState<TriMap>({});
  const [demTiers, setDemTiers] = useState<TriMap>({});
  const [solRatings, setSolRatings] = useState<TriMap>({});
  const [demRatings, setDemRatings] = useState<TriMap>({});
  const [intendedSol, setIntendedSol] = useState<Tri | null>(null);
  const [intendedDem, setIntendedDem] = useState<Tri | null>(null);
  const [plazaTags, setPlazaTags] = useState<string[]>([]);
  const [plazaTagsExclude, setPlazaTagsExclude] = useState<string[]>([]);
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [finishedFilter, setFinishedFilter] = useState<Tri | null>(null);
  const [hideZeroTodo, setHideZeroTodo] = useState(false);
  const [mapSort, setMapSort] = useState<MapSort>("name");
  const [mapSortDir, setMapSortDir] = useState<"asc" | "desc">("asc");

  function matchesBaseFilters(m: MapRow, includeTags: boolean) {
    const q = query.toLowerCase().trim();
    if (q) {
      const nameMatch = m.name.toLowerCase().includes(q);
      const authorMatch = (m.authors || "").toLowerCase().includes(q);
      const zoneLabel = m.zoneType === "course" ? `c${m.zoneIndex}` : m.zoneType === "bonus" ? `b${m.zoneIndex}` : "";
      if (!nameMatch && !authorMatch && !(zoneLabel && zoneLabel.includes(q))) return false;
    }
    const view = m.viewClass;
    if (!view || view === "soldier") {
      if (!matchesTriValue(m.solTier, solTiers)) return false;
      if (!matchesTriValue(m.solRating, solRatings)) return false;
    }
    if (!view || view === "demoman") {
      if (!matchesTriValue(m.demTier, demTiers)) return false;
      if (!matchesTriValue(m.demRating, demRatings)) return false;
    }
    if (!matchesIntendedClass(m.intendedClass, intendedSol, intendedDem)) return false;
    if (player && finishedFilter) {
      const done = !!finishByCard[m.cardKey];
      if (finishedFilter === "include" && !done) return false;
      if (finishedFilter === "exclude" && done) return false;
    }
    if (includeTags && (!m.zoneType || m.zoneType === "map")) {
      if (!matchesTags(m.tags, plazaTags, plazaTagsExclude)) return false;
    }
    return true;
  }

  const filtered = useMemo(() => {
    const list = displayItems.filter((m) => {
      if (!matchesBaseFilters(m, true)) return false;
      if (recommendOn && hideZeroTodo && suggestPointsByCard[m.cardKey] === 0) return false;
      return true;
    });
    const dirMul = mapSortDir === "asc" ? 1 : -1;
    const completionsOf = (m: MapRow) => {
      const cls = m.viewClass ?? jumpClass;
      const value = cls === "demoman" ? m.demCompletions : m.solCompletions;
      return typeof value === "number" ? value : 0;
    };
    const tierOf = (m: MapRow) => {
      const cls = m.viewClass ?? jumpClass;
      const t = cls === "demoman" ? m.demTier : m.solTier;
      return typeof t === "number" && t > 0 ? t : 99;
    };
    const ratingOf = (m: MapRow) => {
      const cls = m.viewClass ?? jumpClass;
      const r = cls === "demoman" ? m.demRating : m.solRating;
      return typeof r === "number" && r > 0 ? r : 99;
    };
    const dateOf = (m: MapRow) => typeof m.dateAdded === "number" && m.dateAdded > 0 ? m.dateAdded : 0;
    const gapOf = (m: MapRow) => timeLeftFor(finishByCard[m.cardKey]);
    const groupOf = (m: MapRow) => {
      const row = finishByCard[m.cardKey];
      if (!row) return null;
      const p = Math.floor(Number(row.placement));
      return p >= 1 && p <= 15 ? p : null;
    };
    const todoOf = (m: MapRow) => {
      const pts = suggestPointsByCard[m.cardKey];
      return typeof pts === "number" ? pts : null;
    };

    list.sort((a, b) => {
      let c = 0;
      if (mapSort === "completions") c = (completionsOf(a) - completionsOf(b)) * dirMul;
      else if (mapSort === "tier") c = (tierOf(a) - tierOf(b)) * dirMul;
      else if (mapSort === "rating") c = (ratingOf(a) - ratingOf(b)) * dirMul;
      else if (mapSort === "date") c = (dateOf(a) - dateOf(b)) * dirMul;
      else if (mapSort === "gap") {
        const ga = gapOf(a); const gb = gapOf(b);
        if (ga == null && gb == null) c = 0;
        else if (ga == null) c = 1;
        else if (gb == null) c = -1;
        else c = (ga - gb) * dirMul;
      } else if (mapSort === "group") {
        const ga = groupOf(a); const gb = groupOf(b);
        if (ga == null && gb == null) c = 0;
        else if (ga == null) c = 1;
        else if (gb == null) c = -1;
        else c = (ga - gb) * dirMul;
      } else if (mapSort === "todo") {
        const ta = todoOf(a); const tb = todoOf(b);
        if (ta == null && tb == null) c = 0;
        else if (ta == null) c = 1;
        else if (tb == null) c = -1;
        else c = (ta - tb) * dirMul;
      } else c = a.name.localeCompare(b.name) * dirMul;
      if (c === 0) c = a.cardKey.localeCompare(b.cardKey);
      return c;
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    displayItems, query, solTiers, demTiers, solRatings, demRatings,
    intendedSol, intendedDem, plazaTags, plazaTagsExclude, player,
    finishedFilter, finishByCard, mapSort, mapSortDir, jumpClass,
    recommendOn, hideZeroTodo, suggestPointsByCard,
    mapSort === "gap" ? groupTimeCache : null,
  ]);

  const sortHold = useMemo(() => {
    if (busy) return { holding: true, message: "Loading catalog…" };
    if (mapSort === "group" || mapSort === "gap" || mapSort === "todo" || hideZeroTodo) {
      if (recordsState === "loading") {
        return { holding: true, message: mapSort === "todo" || hideZeroTodo ? "Loading finishes for To-do…" : "Loading finishes for sorting…" };
      }
    }
    if (mapSort === "gap" && recordsState === "ready" && records?.length) {
      for (const card of filtered) {
        if (isCutoffPending(finishByCard[card.cardKey])) {
          return { holding: true, message: `Loading time gaps for all matching ${zoneKind === "course" ? "courses" : zoneKind === "bonus" ? "bonuses" : "maps"}…` };
        }
      }
    }
    return { holding: false, message: "" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, mapSort, hideZeroTodo, recordsState, records, filtered, finishByCard, groupTimeCache, zoneKind]);
  const gapSortLoading = sortHold.holding;

  const tagCounts = useMemo(() => {
    const base = maps.filter((m) => matchesBaseFilters(m, false));
    const counts: Record<string, number> = Object.create(null);
    for (const tag of ALL_PLAZA_TAGS) counts[tag] = 0;
    for (const m of base) {
      const seen: Record<string, true> = Object.create(null);
      for (const tag of m.tags) {
        const name = tag.name;
        if (seen[name]) continue;
        seen[name] = true;
        if (name in counts) counts[name] += 1;
      }
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, query, solTiers, demTiers, solRatings, demRatings, intendedSol, intendedDem, player, finishedFilter, finishByMap]);

  const pageItems = useMemo(
    () => filtered.slice(0, Math.min(visibleCount, filtered.length)),
    [filtered, visibleCount],
  );
  const hasMore = visibleCount < filtered.length;

  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [
    query, solTiers, demTiers, solRatings, demRatings, intendedSol, intendedDem,
    plazaTags, plazaTagsExclude, player, finishedFilter, hideZeroTodo,
    mapSort, mapSortDir, jumpClass, zoneKind, recommendOn,
  ]);

  useEffect(() => {
    if (!selected) return;
    if (selected.endsWith(":soldier") || selected.endsWith(":demoman")) {
      const base = selected.replace(/:(?:soldier|demoman)$/, "");
      const next = `${base}:${jumpClass}`;
      if (next !== selected) setSelected(next);
    }
  }, [jumpClass, selected]);

  useEffect(() => {
    if (player) return;
    if (PLAYER_SORTS.has(mapSort) || TODO_SORTS.has(mapSort)) { setMapSort("name"); setMapSortDir("asc"); }
    if (finishedFilter) setFinishedFilter(null);
    if (hideZeroTodo) setHideZeroTodo(false);
  }, [player, mapSort, finishedFilter, hideZeroTodo]);

  useEffect(() => {
    if (recommendOn) return;
    if (TODO_SORTS.has(mapSort)) { setMapSort("name"); setMapSortDir("asc"); }
    if (hideZeroTodo) setHideZeroTodo(false);
  }, [recommendOn, mapSort, hideZeroTodo]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore || gapSortLoading) return;
    const filteredLen = filtered.length;
    const bump = () => { setVisibleCount((n) => Math.min(n + PAGE_SIZE, filteredLen)); };
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) bump(); },
      { root: null, rootMargin: "400px 0px", threshold: 0 },
    );
    observer.observe(node);
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight + 400) bump();
    return () => observer.disconnect();
  }, [hasMore, gapSortLoading, filtered.length, pageItems.length]);

  function clearFilters() {
    setQuery(""); setSolTiers({}); setDemTiers({}); setSolRatings({}); setDemRatings({});
    setIntendedSol(null); setIntendedDem(null); setPlazaTags([]); setPlazaTagsExclude([]);
    setFinishedFilter(null); setHideZeroTodo(false);
  }

  function pickRandom() {
    if (!filtered.length) return;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    const idx = filtered.findIndex((m) => m.cardKey === pick.cardKey);
    if (idx >= 0) setVisibleCount((n) => Math.max(n, idx + 1));
    setSelected(pick.cardKey);
  }

  return {
    query, setQuery, solTiers, setSolTiers, demTiers, setDemTiers,
    solRatings, setSolRatings, demRatings, setDemRatings,
    intendedSol, setIntendedSol, intendedDem, setIntendedDem,
    plazaTags, setPlazaTags, plazaTagsExclude, setPlazaTagsExclude,
    tagModal, setTagModal,
    selected, setSelected,
    finishedFilter, setFinishedFilter,
    hideZeroTodo, setHideZeroTodo,
    mapSort, setMapSort, mapSortDir, setMapSortDir,
    filtered, sortHold, gapSortLoading,
    tagCounts, pageItems, hasMore, loadMoreRef,
    clearFilters, pickRandom,
    visibleCount, setVisibleCount,
  };
}
