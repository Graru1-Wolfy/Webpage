import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  getDetailedMaps,
  getPlayerStats,
  getRanks,
  pickClassDifficulty,
  searchPlayersAndMaps,
} from "../../lib/tempusClient";
import {
  fetchRelayCourses,
  fetchRelayBonuses,
  fetchRelayGroupTimes,
  fetchRelayMaps,
  fetchRelayPlayerRecords,
  groupTimeCacheKey,
  type RelayMap,
  type RelayZone,
} from "../../lib/plazaRelay";
import { ALL_PLAZA_TAGS, resolveMapBackground } from "../../lib/plazaMaps";
import {
  formatPoints,
  formatRank,
  loadStoredId,
  plazaPlayerUrl,
  resolveAndSetPlayer,
  tempusPlayerUrl,
} from "../../lib/profileStore";
import {
  choiceByMaxRank,
  nextBetterChoice,
  rankChoices,
  titleFromRank,
} from "../../lib/rankTitles";
import {
  type Tri,
  type TriMap,
  cycleTriFlag,
  cycleTriMap,
  matchesIntendedClass,
  matchesTags,
  matchesTriValue,
  triClassName,
} from "../../lib/filterTriState";
import {
  type CatalogMap,
  type ImprovementItem,
  type JumpClass,
  type PlazaMapInfo,
  type PlazaRecord,
  type ZoneType,
  estimateMapPoints,
  finishBandLabel,
  formatSuggestPoints,
  formatTimeLeft,
  groupName,
  groupPointGain,
  improveCutoffRank,
  nextGroupStep,
  normalizeZoneType,
  usualGroup,
  zoneFinishKey,
} from "../../lib/recommendLogic";
import { MapTagFilterModal } from "./MapTagFilterModal";
import { MapDetailModal } from "./MapDetailModal";
import { DEMOMAN_ICON, SOLDIER_ICON, intendedFromPlaza } from "./classIcons";

type MapTag = { name: string; color?: string; class?: string };

type MapRow = CatalogMap & {
  id?: number | null;
  authors?: string;
  tags: MapTag[];
  intendedClass?: number | null;
  solCompletions?: number | null;
  demCompletions?: number | null;
  courses?: number | null;
  bonuses?: number | null;
  dateAdded?: number | null;
  /** Unique identifier: map name for maps; "course:mapId:idx" or "bonus:mapId:idx" for zones. */
  cardKey: string;
  /** "map" for regular maps, "course" or "bonus" for zone entries. */
  zoneType?: ZoneType;
  /** Zone index (1-based) for course/bonus rows; null for map rows. */
  zoneIndex?: number | null;
  /**
   * Shared zone identity without class suffix (e.g. "course:12:1").
   * Class-scoped gallery cards use this for finish / cutoff lookups.
   */
  zoneBaseKey?: string;
  /** When set, gallery card shows only this class (course/bonus split cards). */
  viewClass?: JumpClass;
};

type PlayerHit = { id: number; name: string };

type PlazaRanks = {
  soldier?: { rank: number; points: number; next_points?: number | null } | null;
  demoman?: { rank: number; points: number; next_points?: number | null } | null;
};

type PlayerStats = {
  class_rank_info?: Record<string, { rank?: number; points?: number; total?: number; title?: string }>;
  rank_info?: { rank?: number; points?: number; total?: number };
  pr_stats?: { map?: { count?: number } };
  player_info?: { name?: string; id?: number };
};

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0] as const;
const RATINGS = [1, 2, 3, 4] as const;
const PAGE_SIZE = 24;
const RANK_CHOICES = rankChoices();
/** Sorts that need the looked-up player's finish records. */
const PLAYER_SORTS = new Set(["gap", "group"]);
/** Sorts that need Points mode (player + To-do scoring). */
const TODO_SORTS = new Set(["todo"]);

type TodoItem = {
  key: string;
  name: string;
  points: number;
  jumpClass: JumpClass;
  zoneType: ZoneType;
  zoneIndex?: number | null;
};

type RankBoundary = {
  rank: number | null;
  points: number | null;
  belowRank: number | null;
  belowPoints: number | null;
};

function rankBoundary(
  players: Array<{ rank?: number; points?: number }> | null | undefined,
  maxRank: number,
): RankBoundary {
  let at: { rank: number; points: number } | null = null;
  let after: { rank: number; points: number } | null = null;
  for (const player of players || []) {
    if (!player || typeof player.rank !== "number" || typeof player.points !== "number") continue;
    if (player.rank <= maxRank && (!at || player.rank > at.rank)) {
      at = { rank: player.rank, points: player.points };
    }
    if (player.rank > maxRank && (!after || player.rank < after.rank)) {
      after = { rank: player.rank, points: player.points };
    }
  }
  return {
    rank: at?.rank ?? null,
    points: at?.points ?? null,
    belowRank: after?.rank ?? null,
    belowPoints: after?.points ?? null,
  };
}

async function fetchRankBoundary(classId: 3 | 4, maxRank: number): Promise<RankBoundary> {
  const read = async (start: number) => {
    const data = (await getRanks(classId, start)) as {
      players?: Array<{ rank?: number; points?: number }>;
    };
    return rankBoundary(data.players, maxRank);
  };
  const first = await read(maxRank);
  if ((first.points != null && first.belowPoints != null) || maxRank <= 1) return first;
  const wider = await read(Math.max(1, maxRank - 49));
  return {
    rank: first.rank ?? wider.rank,
    points: first.points ?? wider.points,
    belowRank: first.belowRank ?? wider.belowRank,
    belowPoints: first.belowPoints ?? wider.belowPoints,
  };
}

function relayMapToPlaza(m: RelayMap): PlazaMapInfo {
  return {
    name: m.name,
    id: m.id,
    soldier_tier: m.soldier_tier,
    demoman_tier: m.demoman_tier,
    soldier_rating: m.soldier_rating,
    demoman_rating: m.demoman_rating,
    tags: m.tags,
    soldier_g1: m.soldier_g1,
    soldier_g2: m.soldier_g2,
    soldier_g3: m.soldier_g3,
    soldier_g4: m.soldier_g4,
    demoman_g1: m.demoman_g1,
    demoman_g2: m.demoman_g2,
    demoman_g3: m.demoman_g3,
    demoman_g4: m.demoman_g4,
  };
}

function fmtCount(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString();
}

function applyPlazaFields(row: MapRow, m: RelayMap) {
  const tags: MapTag[] = (m.tags || [])
    .filter((t) => t && typeof t.name === "string")
    .map((t) => ({ name: t.name, color: t.color, class: t.class }));
  row.tags = tags;
  if (m.id != null) row.id = m.id;
  if (m.soldier_tier != null) row.solTier = m.soldier_tier;
  if (m.demoman_tier != null) row.demTier = m.demoman_tier;
  if (m.soldier_rating != null) row.solRating = m.soldier_rating;
  if (m.demoman_rating != null) row.demRating = m.demoman_rating;
  if (m.intended_class != null) row.intendedClass = m.intended_class;
  if (m.soldier_completions != null) row.solCompletions = m.soldier_completions;
  if (m.demoman_completions != null) row.demCompletions = m.demoman_completions;
  if (m.course_count != null) row.courses = m.course_count;
  if (m.bonus_count != null) row.bonuses = m.bonus_count;
  if (m.date_added != null) row.dateAdded = m.date_added;
  if (Array.isArray(m.authors) && m.authors.length) row.authors = m.authors.join(", ");
}

async function loadMapsCatalog(): Promise<{
  maps: MapRow[];
  plazaMaps: PlazaMapInfo[];
  note: string | null;
}> {
  const detailed = (await getDetailedMaps()) as Array<{
    name: string;
    id?: number;
    authors?: Array<{ name?: string }> | string;
    tier_info?: Record<string, unknown>;
    rating_info?: Record<string, unknown>;
    zone_counts?: { course?: number; bonus?: number };
  }>;

  const byName = new Map<string, MapRow>();
  for (const m of detailed) {
    if (!m?.name) continue;
    const sol = pickClassDifficulty(m.tier_info, m.rating_info, 3);
    const dem = pickClassDifficulty(m.tier_info, m.rating_info, 4);
    const authors = Array.isArray(m.authors)
      ? m.authors.map((a) => a.name).filter(Boolean).join(", ")
      : typeof m.authors === "string"
        ? m.authors
        : "Unknown";
    const zones = m.zone_counts || {};
    byName.set(m.name, {
      name: m.name,
      id: m.id ?? null,
      solTier: sol.tier,
      demTier: dem.tier,
      solRating: sol.rating,
      demRating: dem.rating,
      authors: authors || "Unknown",
      tags: [],
      courses: typeof zones.course === "number" ? zones.course : null,
      bonuses: typeof zones.bonus === "number" ? zones.bonus : null,
      solCompletions: null,
      demCompletions: null,
      dateAdded: null,
      intendedClass: null,
      cardKey: m.name,
      zoneType: "map",
      zoneIndex: null,
    });
  }

  let note: string | null = null;
  let plazaMaps: PlazaMapInfo[] = [];
  try {
    const plaza = await fetchRelayMaps();
    plazaMaps = plaza.map(relayMapToPlaza);
    for (const m of plaza) {
      const row = byName.get(m.name);
      if (row) {
        applyPlazaFields(row, m);
      } else {
        const created: MapRow = {
          name: m.name,
          id: m.id ?? null,
          solTier: m.soldier_tier ?? null,
          demTier: m.demoman_tier ?? null,
          solRating: m.soldier_rating ?? null,
          demRating: m.demoman_rating ?? null,
          authors: "Unknown",
          tags: [],
          courses: null,
          bonuses: null,
          solCompletions: null,
          demCompletions: null,
          dateAdded: null,
          intendedClass: null,
          cardKey: m.name,
          zoneType: "map",
          zoneIndex: null,
        };
        applyPlazaFields(created, m);
        byName.set(m.name, created);
      }
    }
  } catch {
    note =
      "Plaza tag relay blocked (extensions like NoScript often block *.workers.dev). Showing Tempus catalog; allow confusion-quartz.workers.dev for Plaza tags.";
  }

  return { maps: [...byName.values()], plazaMaps, note };
}

async function resolveBackgroundsLimited(
  names: string[],
  concurrency: number,
  onHit: (name: string, url: string) => void,
  cancelled: () => boolean,
) {
  let index = 0;
  async function worker() {
    while (index < names.length) {
      const i = index++;
      const name = names[i];
      if (cancelled()) return;
      const url = await resolveMapBackground(name);
      if (cancelled() || !url) continue;
      onHit(name, url);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}

export function MapsGallery() {
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [plazaMaps, setPlazaMaps] = useState<PlazaMapInfo[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [relayNote, setRelayNote] = useState<string | null>(null);
  const [bg, setBg] = useState<Record<string, string>>({});
  const [plazaTags, setPlazaTags] = useState<string[]>([]);
  const [plazaTagsExclude, setPlazaTagsExclude] = useState<string[]>([]);
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  /** How many filtered maps are rendered; grows as the user scrolls. */
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [solTiers, setSolTiers] = useState<TriMap>({});
  const [demTiers, setDemTiers] = useState<TriMap>({});
  const [solRatings, setSolRatings] = useState<TriMap>({});
  const [demRatings, setDemRatings] = useState<TriMap>({});
  const [intendedSol, setIntendedSol] = useState<Tri | null>(null);
  const [intendedDem, setIntendedDem] = useState<Tri | null>(null);

  const [recommendOn, setRecommendOn] = useState(false);
  /** null = show finished with the rest; include = finished only; exclude = hide finished */
  const [finishedFilter, setFinishedFilter] = useState<Tri | null>(null);
  /** When Points is on, hide cards whose To-do improve/estimate resolves to +0. */
  const [hideZeroTodo, setHideZeroTodo] = useState(false);
  const [recommendClass, setRecommendClass] = useState<JumpClass>("soldier");
  const [titleTarget, setTitleTarget] = useState<number | null>(null);
  const [customRank, setCustomRank] = useState("");
  const [targetBoundary, setTargetBoundary] = useState<RankBoundary | null>(null);
  const [targetState, setTargetState] = useState<"idle" | "loading" | "ready" | "missing">("idle");
  const [todoList, setTodoList] = useState<TodoItem[]>([]);
  const [todoOpen, setTodoOpen] = useState(false);
  type MapSort = "name" | "completions" | "gap" | "tier" | "rating" | "group" | "date" | "todo";
  const [mapSort, setMapSort] = useState<MapSort>("name");
  const [mapSortDir, setMapSortDir] = useState<"asc" | "desc">("asc");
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
  /** Successful cutoff durations only. Misses live in groupTimeMiss so they can retry. */
  const [groupTimeCache, setGroupTimeCache] = useState<Record<string, number>>({});
  const groupTimeCacheRef = useRef(groupTimeCache);
  groupTimeCacheRef.current = groupTimeCache;
  const groupTimeFlight = useRef<Record<string, true>>({});
  const groupTimeMiss = useRef<Record<string, { tries: number; nextAt: number }>>({});

  // Zone-kind state: which category is displayed in the gallery.
  const [zoneKind, setZoneKind] = useState<ZoneType>("map");
  const [courseRows, setCourseRows] = useState<MapRow[]>([]);
  const [bonusRows, setBonusRows] = useState<MapRow[]>([]);
  /** PlazaMapInfo entries for zones, keyed by zone cardKey for cutoff/timeLeft lookups. */
  const [zoneInfoByCard, setZoneInfoByCard] = useState<Record<string, PlazaMapInfo>>({});

  const jumpClass = recommendClass;
  const plazaByName = useMemo(() => {
    const map: Record<string, PlazaMapInfo> = Object.create(null);
    for (const info of plazaMaps) {
      if (info?.name) map[info.name] = info;
    }
    // Add zone-specific entries keyed by cardKey (e.g. "course:123:1").
    for (const [key, info] of Object.entries(zoneInfoByCard)) {
      map[key] = info;
    }
    return map;
  }, [plazaMaps, zoneInfoByCard]);

  /** Resolve cutoff board info. Zone records must not fall back to the parent map board. */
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

  useEffect(() => {
    setBusy(true);
    setError(null);
    Promise.all([
      loadMapsCatalog(),
      fetchRelayCourses().catch((): RelayZone[] => []),
      fetchRelayBonuses().catch((): RelayZone[] => []),
    ])
      .then(([{ maps: list, plazaMaps: plaza, note }, rawCourses, rawBonuses]) => {
        setMaps(list);
        setPlazaMaps(plaza);
        setRelayNote(note);

        // Build lookup maps for zone → parent map merging.
        const mapById = new Map<number, MapRow>();
        const mapByName = new Map<string, MapRow>();
        for (const m of list) {
          if (typeof m.id === "number") mapById.set(m.id, m);
          mapByName.set(m.name, m);
        }

        function zoneToRow(zone: RelayZone): MapRow | null {
          if (!zone.name || !zone.map_id || typeof zone.index !== "number" || zone.index < 1) return null;
          const parentMap = mapById.get(zone.map_id) ?? mapByName.get(zone.name);
          const cardKey = `${zone.type}:${zone.map_id}:${zone.index}`;
          return {
            name: zone.name,
            cardKey,
            zoneBaseKey: cardKey,
            zoneType: zone.type,
            zoneIndex: zone.index,
            id: zone.map_id,
            solTier: zone.soldier_tier ?? null,
            demTier: zone.demoman_tier ?? null,
            solRating: zone.soldier_rating ?? null,
            demRating: zone.demoman_rating ?? null,
            intendedClass: zone.intended_class ?? parentMap?.intendedClass ?? null,
            solCompletions: zone.soldier_completions ?? null,
            demCompletions: zone.demoman_completions ?? null,
            courses: null,
            bonuses: null,
            // Zones have no Plaza date; inherit parent map date so date-sort is meaningful.
            dateAdded: parentMap?.dateAdded ?? null,
            authors: parentMap?.authors ?? "Unknown",
            tags: [],
          };
        }

        const newCourseRows: MapRow[] = [];
        const newBonusRows: MapRow[] = [];
        const newZoneInfoByCard: Record<string, PlazaMapInfo> = Object.create(null);

        for (const zone of rawCourses) {
          const row = zoneToRow(zone);
          if (!row) continue;
          newCourseRows.push(row);
          newZoneInfoByCard[row.cardKey] = {
            name: row.cardKey,
            id: zone.map_id,
            soldier_g1: zone.soldier_g1 ?? null,
            soldier_g2: zone.soldier_g2 ?? null,
            soldier_g3: zone.soldier_g3 ?? null,
            soldier_g4: zone.soldier_g4 ?? null,
            demoman_g1: zone.demoman_g1 ?? null,
            demoman_g2: zone.demoman_g2 ?? null,
            demoman_g3: zone.demoman_g3 ?? null,
            demoman_g4: zone.demoman_g4 ?? null,
          };
        }
        for (const zone of rawBonuses) {
          const row = zoneToRow(zone);
          if (!row) continue;
          newBonusRows.push(row);
          newZoneInfoByCard[row.cardKey] = {
            name: row.cardKey,
            id: zone.map_id,
            soldier_g1: zone.soldier_g1 ?? null,
            soldier_g2: zone.soldier_g2 ?? null,
            soldier_g3: zone.soldier_g3 ?? null,
            soldier_g4: zone.soldier_g4 ?? null,
            demoman_g1: zone.demoman_g1 ?? null,
            demoman_g2: zone.demoman_g2 ?? null,
            demoman_g3: zone.demoman_g3 ?? null,
            demoman_g4: zone.demoman_g4 ?? null,
          };
        }

        setCourseRows(newCourseRows);
        setBonusRows(newBonusRows);
        setZoneInfoByCard(newZoneInfoByCard);
      })
      .catch(() => setError("Could not load Tempus map catalog."))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    const id = loadStoredId();
    if (!id) return;
    void adoptPlayer({ id, name: `Player ${id}` }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function adoptPlayer(hit: PlayerHit, fromStore = false) {
    setPlayerBusy(true);
    setPlayerHits([]);
    setPlayerQuery("");
    setPlayer(hit);
    setRecords(null);
    setPlazaRanks(null);
    setRecordsState("loading");
    setTodoList([]);
    setTitleTarget(null);
    setCustomRank("");
    setGroupTimeCache({});
    groupTimeFlight.current = {};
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
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [playerQuery]);

  async function onPlayerSubmit(e: FormEvent) {
    e.preventDefault();
    const q = playerQuery.trim();
    if (!q) return;
    setPlayerBusy(true);
    try {
      if (/^\d{1,8}$/.test(q) || /^7656119\d{10}$/.test(q)) {
        const res = await resolveAndSetPlayer(q);
        const name =
          (res.stats as PlayerStats)?.player_info?.name || `Player ${res.id}`;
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

  /** Map finishes for both classes (Plaza map records only). */
  const finishesByMap = useMemo(() => {
    const out: Record<string, { soldier?: PlazaRecord; demoman?: PlazaRecord }> = Object.create(null);
    if (recordsState !== "ready" || !records) return out;
    for (const row of records) {
      if (!row || (row.type && row.type !== "map")) continue;
      const cls =
        row.class === "demoman" ? "demoman" : row.class === "soldier" ? "soldier" : null;
      if (!cls || typeof row.map !== "string") continue;
      const slot = out[row.map] || (out[row.map] = {});
      if (!slot[cls]) slot[cls] = row;
    }
    return out;
  }, [records, recordsState]);

  /** All finishes (all zone types, both classes) keyed by zoneFinishKey. */
  const finishesByKey = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    if (recordsState !== "ready" || !records) return out;
    for (const row of records) {
      if (!row || typeof row.map !== "string") continue;
      const cls =
        row.class === "demoman" ? "demoman" : row.class === "soldier" ? "soldier" : null;
      if (!cls) continue;
      const key = zoneFinishKey(row.map, row.type, row.index, cls);
      if (!out[key]) out[key] = row;
    }
    return out;
  }, [records, recordsState]);

  /** Active Points-class finish only — drives Finished filter, climbs, and to-do estimates. */
  const finishByMap = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    for (const [name, both] of Object.entries(finishesByMap)) {
      const row = both[jumpClass];
      if (row) out[name] = row;
    }
    return out;
  }, [finishesByMap, jumpClass]);

  /** One class-scoped card per course/bonus, matching the active Points class. */
  function splitZoneClassCards(rows: MapRow[], viewClass: JumpClass): MapRow[] {
    return rows.map((row) => {
      const baseKey = row.zoneBaseKey ?? row.cardKey;
      return {
        ...row,
        cardKey: `${baseKey}:${viewClass}`,
        zoneBaseKey: baseKey,
        viewClass,
      };
    });
  }

  /** Current display set: maps, or class-scoped course/bonus cards. */
  const displayItems = useMemo((): MapRow[] => {
    if (zoneKind === "course") return splitZoneClassCards(courseRows, jumpClass);
    if (zoneKind === "bonus") return splitZoneClassCards(bonusRows, jumpClass);
    return maps;
  }, [zoneKind, maps, courseRows, bonusRows, jumpClass]);

  /** Finish keyed by display cardKey (class-scoped for zones). */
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

  const recordClass = (row: PlazaRecord): JumpClass =>
    row.class === "demoman" ? "demoman" : "soldier";

  const cutoffCacheKeyFor = (row: PlazaRecord | undefined): string | null => {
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
  };

  const timeLeftFor = (row: PlazaRecord | undefined) => {
    const key = cutoffCacheKeyFor(row);
    if (!key || !row || typeof row.duration !== "number") return null;
    const cutoff = groupTimeCache[key];
    if (typeof cutoff !== "number") return null;
    const left = row.duration - cutoff;
    return Number.isFinite(left) ? left : null;
  };

  /** True while a G-group climb cutoff is still loading / retrying. */
  const isCutoffPending = (row: PlazaRecord | undefined) => {
    const key = cutoffCacheKeyFor(row);
    if (!key) return false;
    if (typeof groupTimeCache[key] === "number") return false;
    const miss = groupTimeMiss.current[key];
    if (miss && miss.tries >= 4) return false;
    return true;
  };

  const improvements = useMemo((): ImprovementItem[] => {
    if (recordsState !== "ready" || !records) return [];
    const catalog: Record<string, CatalogMap> = Object.create(null);
    for (const map of maps) catalog[map.name] = map;
    const items: ImprovementItem[] = [];
    const seen: Record<string, true> = Object.create(null);
    for (const row of records) {
      if (!row || (row.type && row.type !== "map")) continue; // map finishes only
      if (seen[row.map] || !catalog[row.map] || finishByMap[row.map] !== row) continue;
      const gain = groupPointGain(row);
      const left = timeLeftFor(row);
      if (!gain || !(gain.gain > 0) || left == null) continue;
      seen[row.map] = true;
      items.push({
        map: catalog[row.map],
        tier: Math.floor(Number(row.tier)) || 1,
        gain: gain.gain,
        timeLeft: left,
        group: gain.group,
        points: gain.points,
        improve: true,
      });
    }
    return items;
    // timeLeftFor depends on groupTimeCache / plazaByName / jumpClass
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, recordsState, maps, finishByMap, groupTimeCache, plazaByName, jumpClass]);

  /** Standing + points gap only — does not narrow the Maps catalog. */
  const recommendResult = useMemo(() => {
    if (!recommendOn || !player || !stats) return null;
    const classId = jumpClass === "demoman" ? "4" : "3";
    const classRank = stats.class_rank_info?.[classId] || {};
    const plazaStanding = plazaRanks?.[jumpClass];
    const rank =
      typeof plazaStanding?.rank === "number"
        ? plazaStanding.rank
        : typeof classRank.rank === "number"
          ? classRank.rank
          : null;
    const points =
      typeof plazaStanding?.points === "number"
        ? plazaStanding.points
        : typeof classRank.points === "number"
          ? classRank.points
          : null;
    const targetPts =
      targetState === "ready" && typeof targetBoundary?.points === "number"
        ? targetBoundary.points
        : null;
    const gap =
      targetPts != null && points != null
        ? targetPts - points
        : plazaStanding &&
            typeof plazaStanding.points === "number" &&
            typeof plazaStanding.next_points === "number"
          ? plazaStanding.next_points - plazaStanding.points
          : null;
    const label = jumpClass === "demoman" ? "Demoman" : "Soldier";
    const title = titleFromRank(rank).title;
    const source = plazaStanding ? "Tempus Plaza" : "the Tempus profile";
    const usual = recordsState === "ready" ? usualGroup(records, jumpClass) : "";
    return { rank, points, title, label, gap, source, usual };
  }, [
    recommendOn,
    player,
    stats,
    jumpClass,
    plazaRanks,
    recordsState,
    records,
    targetBoundary,
    targetState,
  ]);

  useEffect(() => {
    if (!player || !recommendResult || !recommendOn) {
      if (!recommendOn) {
        setRecommendStatus("");
        setRecommendDetail("");
      }
      return;
    }
    const { title, label, rank, points, source, usual, gap } = recommendResult;
    let sentence = title
      ? `${player.name} is ${title}, ${label}`
      : `${player.name} is ${label}`;
    if (rank) sentence += ` rank ${rank.toLocaleString()}`;
    if (points != null) sentence += ` with ${Math.round(points).toLocaleString()} points on ${source}`;
    sentence += ".";
    let detail =
      "Points tracks a target and to-do totals. Map filters (including Finished) still control the list.";
    if (usual) detail += ` Usual finished group: ${usual}.`;
    if (gap != null && gap > 0) {
      detail += ` About ${Math.round(gap).toLocaleString()} points remain to the chosen target.`;
    }
    if (recordsState === "loading") {
      detail += " Finished maps from Tempus Plaza are still loading.";
    }
    setRecommendStatus(sentence);
    setRecommendDetail(detail);
  }, [player, recommendResult, recommendOn, recordsState]);

  function resolveSuggestPoints(
    cardKey: string,
    name: string,
    zoneType: ZoneType,
    zoneIndex: number | null | undefined,
    cls: JumpClass,
  ): number | null {
    const finished =
      zoneType === "map"
        ? finishesByMap[name]?.[cls]
        : finishesByKey[zoneFinishKey(name, zoneType, zoneIndex, cls)];
    if (finished) {
      const gain = groupPointGain(finished);
      // Include 0 for R4 / flat improves and WR (no next step) so the button can show +0.
      if (gain) return gain.gain;
      return 0;
    }
    const catalogRow =
      zoneType === "map"
        ? maps.find((m) => m.cardKey === cardKey || m.name === name)
        : zoneType === "course"
          ? courseRows.find((m) => m.name === name && m.zoneIndex === zoneIndex)
          : bonusRows.find((m) => m.name === name && m.zoneIndex === zoneIndex);
    if (!catalogRow) return null;
    let total = estimateMapPoints(catalogRow, cls, records, zoneType) ?? 0;
    // First map clear also grants unfinished course boards on that map.
    if (zoneType === "map") {
      for (const course of courseRows) {
        if (course.name !== name) continue;
        const courseDone = finishesByKey[zoneFinishKey(name, "course", course.zoneIndex, cls)];
        if (courseDone) continue;
        const coursePts = estimateMapPoints(course, cls, records, "course");
        if (typeof coursePts === "number" && coursePts > 0) total += coursePts;
      }
    }
    // No tier for this class → not scoreable; omit To-do points entirely.
    return total > 0 ? Math.round(total * 100) / 100 : null;
  }

  const suggestPointsByCard = useMemo(() => {
    const out: Record<string, number> = Object.create(null);
    if (!recommendOn) return out;
    for (const map of displayItems) {
      const cls = map.viewClass ?? jumpClass;
      const pts = resolveSuggestPoints(
        map.cardKey,
        map.name,
        map.zoneType ?? "map",
        map.zoneIndex,
        cls,
      );
      if (pts != null) out[map.cardKey] = pts;
    }
    // Keep to-do rows scored even when their cards are off-screen / other zone tab.
    for (const item of todoList) {
      if (out[item.key] != null) continue;
      const pts = resolveSuggestPoints(
        item.key,
        item.name,
        item.zoneType,
        item.zoneIndex,
        item.jumpClass,
      );
      if (pts != null) out[item.key] = pts;
    }
    for (const item of improvements) {
      if (item.gain > 0) out[item.map.name] = item.gain;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    recommendOn,
    displayItems,
    jumpClass,
    records,
    finishByCard,
    finishesByMap,
    finishesByKey,
    improvements,
    todoList,
    maps,
    courseRows,
    bonusRows,
  ]);

  function matchesBaseFilters(m: MapRow, includeTags: boolean) {
    const q = query.toLowerCase().trim();
    if (q) {
      const nameMatch = m.name.toLowerCase().includes(q);
      const authorMatch = (m.authors || "").toLowerCase().includes(q);
      // Also match "c1", "b2" style shorthand for zone cards.
      const zoneLabel =
        m.zoneType === "course"
          ? `c${m.zoneIndex}`
          : m.zoneType === "bonus"
            ? `b${m.zoneIndex}`
            : "";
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
    // Skip tag filters for zone (course/bonus) rows — zones have no Plaza tags.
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
    const dateOf = (m: MapRow) =>
      typeof m.dateAdded === "number" && m.dateAdded > 0 ? m.dateAdded : 0;
    const gapOf = (m: MapRow) => timeLeftFor(finishByCard[m.cardKey]);
    /** Placement rank: WR=1 … G5=15; unfinished → null (sort last). */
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
        const ga = gapOf(a);
        const gb = gapOf(b);
        if (ga == null && gb == null) c = 0;
        else if (ga == null) c = 1;
        else if (gb == null) c = -1;
        else c = (ga - gb) * dirMul;
      } else if (mapSort === "group") {
        const ga = groupOf(a);
        const gb = groupOf(b);
        if (ga == null && gb == null) c = 0;
        else if (ga == null) c = 1;
        else if (gb == null) c = -1;
        else c = (ga - gb) * dirMul;
      } else if (mapSort === "todo") {
        const ta = todoOf(a);
        const tb = todoOf(b);
        if (ta == null && tb == null) c = 0;
        else if (ta == null) c = 1;
        else if (tb == null) c = -1;
        else c = (ta - tb) * dirMul;
      } else c = a.name.localeCompare(b.name) * dirMul;
      // For zone rows with the same map name, break ties by cardKey.
      if (c === 0) c = a.cardKey.localeCompare(b.cardKey);
      return c;
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    displayItems,
    query,
    solTiers,
    demTiers,
    solRatings,
    demRatings,
    intendedSol,
    intendedDem,
    plazaTags,
    plazaTagsExclude,
    player,
    finishedFilter,
    finishByCard,
    mapSort,
    mapSortDir,
    jumpClass,
    recommendOn,
    hideZeroTodo,
    suggestPointsByCard,
    // Only gap-sort order depends on cutoffs; other sorts must not rebuild on every cache hit
    // (that was cancelling in-flight G1/TT cutoff fetches).
    mapSort === "gap" ? groupTimeCache : null,
  ]);

  /**
   * Hold the grid until the active sort's inputs are complete (no mid-load reshuffle).
   * - Catalog sorts wait on `busy` (Tempus + Plaza/courses/bonuses catalog).
   * - Group waits on player records (placements arrive as one payload).
   * - Gap waits on records, then every climb cutoff for the filtered set.
   */
  const sortHold = useMemo(() => {
    if (busy) {
      return {
        holding: true,
        message: "Loading catalog…",
      };
    }
    if (mapSort === "group" || mapSort === "gap" || mapSort === "todo" || hideZeroTodo) {
      if (recordsState === "loading") {
        return {
          holding: true,
          message:
            mapSort === "todo" || hideZeroTodo
              ? "Loading finishes for To-do…"
              : "Loading finishes for sorting…",
        };
      }
    }
    if (mapSort === "gap" && recordsState === "ready" && records?.length) {
      for (const card of filtered) {
        if (isCutoffPending(finishByCard[card.cardKey])) {
          return {
            holding: true,
            message: `Loading time gaps for all matching ${
              zoneKind === "course" ? "courses" : zoneKind === "bonus" ? "bonuses" : "maps"
            }…`,
          };
        }
      }
    }
    return { holding: false, message: "" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    busy,
    mapSort,
    hideZeroTodo,
    recordsState,
    records,
    filtered,
    finishByCard,
    groupTimeCache,
    plazaByName,
    courseRows,
    bonusRows,
    zoneKind,
  ]);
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
  }, [
    maps,
    query,
    solTiers,
    demTiers,
    solRatings,
    demRatings,
    intendedSol,
    intendedDem,
    player,
    finishedFilter,
    finishByMap,
  ]);

  const pageItems = useMemo(
    () => filtered.slice(0, Math.min(visibleCount, filtered.length)),
    [filtered, visibleCount],
  );
  const hasMore = visibleCount < filtered.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    query,
    solTiers,
    demTiers,
    solRatings,
    demRatings,
    intendedSol,
    intendedDem,
    plazaTags,
    plazaTagsExclude,
    player,
    finishedFilter,
    hideZeroTodo,
    mapSort,
    mapSortDir,
    jumpClass,
    zoneKind,
    recommendOn,
  ]);

  // Keep an open course/bonus selection on the active Points class card.
  useEffect(() => {
    if (!selected) return;
    if (selected.endsWith(":soldier") || selected.endsWith(":demoman")) {
      const base = selected.replace(/:(?:soldier|demoman)$/, "");
      const next = `${base}:${jumpClass}`;
      if (next !== selected) setSelected(next);
    }
  }, [jumpClass, selected]);

  // Drop player-only sorts / finished filter when no player is loaded.
  useEffect(() => {
    if (player) return;
    if (PLAYER_SORTS.has(mapSort) || TODO_SORTS.has(mapSort)) {
      setMapSort("name");
      setMapSortDir("asc");
    }
    if (finishedFilter) setFinishedFilter(null);
    if (hideZeroTodo) setHideZeroTodo(false);
  }, [player, mapSort, finishedFilter, hideZeroTodo]);

  // To-do sort / hide-+0 only apply while Points is on.
  useEffect(() => {
    if (recommendOn) return;
    if (TODO_SORTS.has(mapSort)) {
      setMapSort("name");
      setMapSortDir("asc");
    }
    if (hideZeroTodo) setHideZeroTodo(false);
  }, [recommendOn, mapSort, hideZeroTodo]);

  useEffect(() => {
    const node = loadMoreRef.current;
    // Sentinel unmounts while gap-sort cutoffs load; must re-bind when it returns.
    if (!node || !hasMore || gapSortLoading) return;
    const filteredLen = filtered.length;
    const bump = () => {
      setVisibleCount((n) => Math.min(n + PAGE_SIZE, filteredLen));
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) bump();
      },
      { root: null, rootMargin: "400px 0px", threshold: 0 },
    );
    observer.observe(node);
    // Re-observe after remount often won't emit if the sentinel is already on screen.
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight + 400) bump();
    return () => observer.disconnect();
  }, [hasMore, gapSortLoading, filtered.length, pageItems.length]);

  // Load Tempus points at the chosen Points target (title band or custom rank).
  useEffect(() => {
    if (!recommendOn || !player) {
      setTargetBoundary(null);
      setTargetState("idle");
      return;
    }
    const custom = Number(customRank);
    const auto = recommendResult?.rank != null ? nextBetterChoice(recommendResult.rank) : null;
    const maxRank =
      Number.isFinite(custom) && custom >= 1
        ? Math.floor(custom)
        : titleTarget != null
          ? titleTarget
          : auto?.maxRank ?? null;
    if (maxRank == null) {
      setTargetBoundary(null);
      setTargetState("idle");
      return;
    }
    let cancelled = false;
    setTargetState("loading");
    const classId = jumpClass === "demoman" ? 4 : 3;
    fetchRankBoundary(classId as 3 | 4, maxRank)
      .then((boundary) => {
        if (cancelled) return;
        setTargetBoundary(boundary);
        setTargetState(boundary.points == null ? "missing" : "ready");
      })
      .catch(() => {
        if (cancelled) return;
        setTargetBoundary(null);
        setTargetState("missing");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recommendOn, player, jumpClass, titleTarget, customRank, recommendResult?.rank]);

  useEffect(() => {
    let cancelled = false;
    const missing = pageItems.map((m) => m.name).filter((name) => !bg[name]);
    if (!missing.length) return;
    resolveBackgroundsLimited(
      missing,
      6,
      (name, url) => {
        setBg((prev) => (prev[name] ? prev : { ...prev, [name]: url }));
      },
      () => cancelled,
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageItems]);

  // Drop retry cooldowns when the visible catalog or Points class changes so times can reload.
  useEffect(() => {
    groupTimeMiss.current = Object.create(null);
  }, [zoneKind, jumpClass]);

  // Stable scope identity so cutoff writes don't restart the pump (and cancel G1/TT fetches).
  const cutoffScopeKey = useMemo(() => {
    const scope = mapSort === "gap" ? filtered : pageItems;
    return `${mapSort}|${scope.map((m) => m.cardKey).join(",")}`;
  }, [mapSort, filtered, pageItems]);

  // Lazy-fetch Plaza group cutoffs for visible finishes; pump until the page is covered.
  useEffect(() => {
    if (recordsState !== "ready" || !records?.length) return;
    let cancelled = false;
    type Cut = {
      id: number;
      rank: number;
      key: string;
      gain: number;
      cls: JumpClass;
      type: ZoneType;
      index: number | null;
      /** Lower = closer to WR / TT; fetch these before deep G5 gains. */
      nearTop: number;
    };
    const PAGE_BATCH = mapSort === "gap" ? 12 : 8;
    const ownedFlights: string[] = [];
    const MAX_MISS_TRIES = 4;
    // Gap sort must cover the full filtered set; otherwise only the visible page.
    const scopeCards = mapSort === "gap" ? filtered : pageItems;

    function resolveOpenRow(): MapRow | null {
      if (!selected) return null;
      return (
        maps.find((m) => m.cardKey === selected) ??
        courseRows.find(
          (m) =>
            m.cardKey === selected ||
            `${m.cardKey}:soldier` === selected ||
            `${m.cardKey}:demoman` === selected,
        ) ??
        bonusRows.find(
          (m) =>
            m.cardKey === selected ||
            `${m.cardKey}:soldier` === selected ||
            `${m.cardKey}:demoman` === selected,
        ) ??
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
        id: info.id,
        rank,
        key,
        gain: gain ? gain.gain : 0,
        cls,
        type: ztype,
        index: zoneIndex,
        // G1 (11) and TT (2–10) before deep G-band climbs so …→TT is not starved.
        nearTop: placement <= 11 ? 0 : 1,
      });
    }

    function collectCuts(): Cut[] {
      const out: Cut[] = [];
      const seen: Record<string, true> = Object.create(null);

      // Bind each scoped card to its finish so sol/demo never cross.
      for (const card of scopeCards) {
        pushCutFromRecord(finishByCard[card.cardKey], out, seen);
        if (!card.viewClass) {
          const both = finishesByMap[card.name];
          pushCutFromRecord(both?.soldier, out, seen);
          pushCutFromRecord(both?.demoman, out, seen);
        }
      }

      // Detail modal: always include parent map finishes + that map's zones.
      const open = resolveOpenRow();
      if (open) {
        const parentName = open.name;
        const both = finishesByMap[parentName];
        pushCutFromRecord(both?.soldier, out, seen);
        pushCutFromRecord(both?.demoman, out, seen);
        for (const z of courseRows) {
          if (z.name !== parentName) continue;
          pushCutFromRecord(
            finishesByKey[zoneFinishKey(z.name, "course", z.zoneIndex, "soldier")],
            out,
            seen,
          );
          pushCutFromRecord(
            finishesByKey[zoneFinishKey(z.name, "course", z.zoneIndex, "demoman")],
            out,
            seen,
          );
        }
        for (const z of bonusRows) {
          if (z.name !== parentName) continue;
          pushCutFromRecord(
            finishesByKey[zoneFinishKey(z.name, "bonus", z.zoneIndex, "soldier")],
            out,
            seen,
          );
          pushCutFromRecord(
            finishesByKey[zoneFinishKey(z.name, "bonus", z.zoneIndex, "demoman")],
            out,
            seen,
          );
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
        groupTimeMiss.current[cut.key] = {
          tries,
          nextAt: now + Math.min(15000, 1500 * tries),
        };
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
            // Prefer matching the exact cut we asked for so missing type/index on the
            // response cannot write a map-keyed duration into a course/bonus slot.
            const match =
              requested.find(
                (cut) =>
                  cut.id === row.id &&
                  cut.rank === row.rank &&
                  cut.type === (row.type === "course" || row.type === "bonus" ? row.type : cut.type) &&
                  (cut.type === "map" || cut.index === (row.index ?? cut.index)),
              ) ??
              // Fallback: same board id when the window returned a neighboring rank.
              requested.find(
                (cut) =>
                  cut.id === row.id &&
                  cut.type === (row.type === "course" || row.type === "bonus" ? row.type : cut.type) &&
                  (cut.type === "map" || cut.index === (row.index ?? cut.index)) &&
                  !(cut.key in found),
              ) ??
              null;
            const key = match
              ? match.key
              : groupTimeCacheKey(cls, {
                  id: row.id,
                  rank: row.rank,
                  type: row.type,
                  index: row.index,
                });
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
          // Touch state so pending labels can fall through after misses.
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
          // Wait for miss cooldowns before giving up entirely.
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
    return () => {
      cancelled = true;
      clearOwnedFlights();
    };
    // Pump chains batches itself. Scope key is stable across cutoff cache writes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cutoffScopeKey,
    mapSort,
    records,
    recordsState,
    plazaByName,
    finishesByMap,
    finishesByKey,
    finishByCard,
    selected,
    courseRows,
    bonusRows,
    maps,
    zoneKind,
    jumpClass,
  ]);

  function clearFilters() {
    setQuery("");
    setSolTiers({});
    setDemTiers({});
    setSolRatings({});
    setDemRatings({});
    setIntendedSol(null);
    setIntendedDem(null);
    setPlazaTags([]);
    setPlazaTagsExclude([]);
    setFinishedFilter(null);
    setHideZeroTodo(false);
  }

  const solTodos = todoList.filter((t) => t.jumpClass === "soldier");
  const demTodos = todoList.filter((t) => t.jumpClass === "demoman");
  const activeTodos = jumpClass === "demoman" ? demTodos : solTodos;
  const liveTodoPoints = (item: TodoItem) => {
    const live = suggestPointsByCard[item.key];
    if (typeof live === "number" && live > 0) return live;
    return item.points > 0 ? item.points : 0;
  };
  const todoPoints = activeTodos.reduce((sum, item) => sum + liveTodoPoints(item), 0);
  const remainingGap =
    recommendResult?.gap != null ? Math.max(0, recommendResult.gap - todoPoints) : null;
  const activeTargetLabel = (() => {
    const custom = Number(customRank);
    if (Number.isFinite(custom) && custom >= 1) {
      return `rank #${Math.floor(custom).toLocaleString()}`;
    }
    if (titleTarget != null) return choiceByMaxRank(titleTarget)?.label || `rank ≤ ${titleTarget}`;
    const auto = recommendResult?.rank != null ? nextBetterChoice(recommendResult.rank) : null;
    return auto?.label || "next title";
  })();

  function addTodo(
    key: string,
    name: string,
    points: number | null | undefined,
    zoneType: ZoneType,
    zoneIndex?: number | null,
    todoClass: JumpClass = jumpClass,
  ) {
    if (todoList.some((t) => t.key === key && t.jumpClass === todoClass)) return;
    const pts = typeof points === "number" && points > 0 ? points : 0;
    setTodoList((prev) => [
      ...prev,
      { key, name, points: pts, jumpClass: todoClass, zoneType, zoneIndex: zoneIndex ?? null },
    ]);
  }

  function removeTodo(key: string, cls: JumpClass = jumpClass) {
    setTodoList((prev) => prev.filter((t) => !(t.key === key && t.jumpClass === cls)));
  }

  function clearTodos(cls?: JumpClass) {
    if (!cls) {
      setTodoList([]);
      return;
    }
    setTodoList((prev) => prev.filter((t) => t.jumpClass !== cls));
  }

  function pickRandom() {
    if (!filtered.length) return;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    const idx = filtered.findIndex((m) => m.cardKey === pick.cardKey);
    if (idx >= 0) setVisibleCount((n) => Math.max(n, idx + 1));
    setSelected(pick.cardKey);
  }

  function finishGroupLabel(row: PlazaRecord | undefined): string {
    if (!row) return "";
    return finishBandLabel(row.placement ?? null) || row.group || groupName(row.placement ?? null) || "Done";
  }

  /** Class-column climb line, e.g. `G4 · 39.99s→G3` or `TT · #5 · 0.40s→#4`. */
  function classClimbLabel(row: PlazaRecord | undefined): string {
    if (!row) return "";
    const group = finishGroupLabel(row);
    if (!group) return "";
    const step = nextGroupStep(row.placement ?? null);
    const rating =
      typeof row.rating === "number" && row.rating >= 1 ? `R${Math.floor(row.rating)}` : "";
    if (!step) return [group, rating].filter(Boolean).join(" · ");
    const left = timeLeftFor(row);
    if (left != null) {
      if (left <= 0) return `${group} · ≤${step.label}`;
      const label = formatTimeLeft(left);
      return label ? `${group} · ${label}→${step.label}` : [group, rating].filter(Boolean).join(" · ");
    }
    const cls = recordClass(row);
    const ztype = normalizeZoneType(row.type);
    const info = plazaInfoForRecord(row);
    const rank = improveCutoffRank(info, cls, step);
    const key =
      info && typeof info.id === "number" && rank != null
        ? groupTimeCacheKey(cls, {
            id: info.id,
            rank,
            type: ztype,
            index: ztype === "map" ? null : row.index ?? null,
          })
        : null;
    if (!key) return [group, rating].filter(Boolean).join(" · ");
    const miss = groupTimeMiss.current[key];
    const pending =
      !(key in groupTimeCache) &&
      (key in groupTimeFlight.current || !miss || miss.tries < 4);
    if (pending) return `${group} · …→${step.label}`;
    // Cutoff unavailable after retries — show band (+ TT placement) for context.
    return [group, rating].filter(Boolean).join(" · ");
  }

  const selectedRow =
    selected != null
      ? (maps.find((m) => m.cardKey === selected) ??
          courseRows.find(
            (m) =>
              m.cardKey === selected ||
              `${m.cardKey}:soldier` === selected ||
              `${m.cardKey}:demoman` === selected,
          ) ??
          bonusRows.find(
            (m) =>
              m.cardKey === selected ||
              `${m.cardKey}:soldier` === selected ||
              `${m.cardKey}:demoman` === selected,
          ) ??
          null)
      : null;

  // For the detail modal, resolve the parent map row when a zone card is selected.
  const modalMapRow = (() => {
    if (!selectedRow) return null;
    if (!selectedRow.zoneType || selectedRow.zoneType === "map") return selectedRow;
    return (
      maps.find((m) => m.name === selectedRow.name && (!m.zoneType || m.zoneType === "map")) ??
      selectedRow
    );
  })();

  // Build zone list for the modal (courses + bonuses for the shown map).
  const modalZoneList = (() => {
    if (!modalMapRow || (modalMapRow.zoneType && modalMapRow.zoneType !== "map")) return undefined;
    const name = modalMapRow.name;
    const zones = [
      ...courseRows.filter((z) => z.name === name),
      ...bonusRows.filter((z) => z.name === name),
    ];
    if (!zones.length) return undefined;
    return zones.map((z) => ({
      type: z.zoneType as "course" | "bonus",
      index: z.zoneIndex ?? 0,
      solTier: z.solTier,
      demTier: z.demTier,
      solRating: z.solRating,
      demRating: z.demRating,
      solCompletions: z.solCompletions,
      demCompletions: z.demCompletions,
      solFinish:
        classClimbLabel(
          finishesByKey[zoneFinishKey(z.name, z.zoneType, z.zoneIndex, "soldier")],
        ) || undefined,
      demFinish:
        classClimbLabel(
          finishesByKey[zoneFinishKey(z.name, z.zoneType, z.zoneIndex, "demoman")],
        ) || undefined,
    }));
  })();

  const selectedFinishes = modalMapRow ? finishesByMap[modalMapRow.name] : undefined;

  return (
    <div className="maps-gallery surface-dense">
      <div className="panel maps-recommend-bar" style={{ marginBottom: "1rem" }}>
        <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
          <strong>Points</strong>
          <div className="seg">
            <button
              type="button"
              className={`seg-btn${recommendOn ? " active" : ""}`}
              onClick={() => setRecommendOn(true)}
              disabled={!player}
              title={player ? "Show points target and to-do" : "Lookup a player first"}
            >
              On
            </button>
            <button
              type="button"
              className={`seg-btn${!recommendOn ? " active" : ""}`}
              onClick={() => setRecommendOn(false)}
            >
              Off
            </button>
          </div>
        </div>

        <form className="toolbar" onSubmit={onPlayerSubmit} style={{ position: "relative", marginTop: "0.65rem" }}>
          <input
            value={playerQuery}
            onChange={(e) => setPlayerQuery(e.target.value)}
            placeholder={player ? `Player: ${player.name} (#${player.id}) — search to switch` : "Tempus player name, ID, or Steam64"}
            aria-label="Player search for Points and Finished filter"
            style={{ flex: 1, minWidth: 200 }}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-cta" disabled={playerBusy}>
            {playerBusy ? "…" : "Lookup"}
          </button>
          {playerHits.length > 0 && (
            <ul className="profile-suggest-list" role="listbox" aria-label="Tempus player matches">
              {playerHits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    className="profile-suggest-item"
                    onClick={() => void adoptPlayer(hit)}
                  >
                    <strong>{hit.name}</strong>
                    <span className="muted">#{hit.id}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        {player && stats && (
          <div className="points-profile-card" style={{ marginTop: "0.65rem" }}>
            <p style={{ margin: "0 0 0.45rem" }}>
              <strong>{player.name}</strong>{" "}
              <span className="muted">#{player.id}</span>
              {stats.rank_info?.rank != null && (
                <>
                  {" · "}
                  <span className="text-overall">{titleFromRank(stats.rank_info.rank).title}</span>
                </>
              )}
            </p>
            <p className="profile-class-line text-sol">
              <img src={SOLDIER_ICON} alt="" width={18} height={18} />
              <span>
                {titleFromRank(stats.class_rank_info?.["3"]?.rank).title} ·{" "}
                {formatRank(stats.class_rank_info?.["3"]?.rank, stats.class_rank_info?.["3"]?.total)} ·{" "}
                {formatPoints(stats.class_rank_info?.["3"]?.points)} pts
              </span>
            </p>
            <p className="profile-class-line text-demo">
              <img src={DEMOMAN_ICON} alt="" width={18} height={18} />
              <span>
                {titleFromRank(stats.class_rank_info?.["4"]?.rank).title} ·{" "}
                {formatRank(stats.class_rank_info?.["4"]?.rank, stats.class_rank_info?.["4"]?.total)} ·{" "}
                {formatPoints(stats.class_rank_info?.["4"]?.points)} pts
              </span>
            </p>
            <div className="toolbar" style={{ marginTop: "0.55rem", flexWrap: "wrap", gap: "0.4rem" }}>
              <div className="seg">
                <button
                  type="button"
                  className={`seg-btn recommend-class-btn${recommendClass === "soldier" ? " active" : ""}`}
                  onClick={() => setRecommendClass("soldier")}
                  title="Soldier records"
                >
                  <img src={SOLDIER_ICON} alt="" width={18} height={18} />
                  Soldier
                </button>
                <button
                  type="button"
                  className={`seg-btn recommend-class-btn${recommendClass === "demoman" ? " active" : ""}`}
                  onClick={() => setRecommendClass("demoman")}
                  title="Demoman records"
                >
                  <img src={DEMOMAN_ICON} alt="" width={18} height={18} />
                  Demoman
                </button>
              </div>
              <a className="btn" href={tempusPlayerUrl(player.id)} target="_blank" rel="noopener noreferrer">
                Tempus
              </a>
              <a className="btn" href={plazaPlayerUrl(player.id)} target="_blank" rel="noopener noreferrer">
                Plaza
              </a>
            </div>
          </div>
        )}

        {recommendOn && player && (
          <div className="points-target-panel" style={{ marginTop: "0.65rem" }}>
            <div className="toolbar" style={{ flexWrap: "wrap", gap: "0.45rem" }}>
              <label className="muted" style={{ fontSize: "0.85rem" }}>
                Target title
                <select
                  value={titleTarget ?? ""}
                  onChange={(e) => {
                    setCustomRank("");
                    setTitleTarget(e.target.value ? Number(e.target.value) : null);
                  }}
                  style={{ marginLeft: "0.35rem" }}
                >
                  <option value="">Auto ({nextBetterChoice(recommendResult?.rank)?.label || "next"})</option>
                  {RANK_CHOICES.map((choice) => (
                    <option key={choice.maxRank} value={choice.maxRank}>
                      {choice.label} · ranks {choice.minRank.toLocaleString()}–{choice.maxRank.toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="muted" style={{ fontSize: "0.85rem" }}>
                or rank #
                <input
                  value={customRank}
                  onChange={(e) => {
                    setCustomRank(e.target.value);
                    if (e.target.value.trim()) setTitleTarget(null);
                  }}
                  inputMode="numeric"
                  placeholder="e.g. 1300"
                  style={{ marginLeft: "0.35rem", width: "5.5rem" }}
                />
              </label>
            </div>
            <p style={{ margin: "0.45rem 0 0", fontSize: "0.88rem" }}>
              Aiming for <strong>{activeTargetLabel}</strong>
              {targetState === "loading"
                ? " · loading points…"
                : targetState === "ready" && recommendResult?.gap != null
                  ? ` · ${Math.round(recommendResult.gap).toLocaleString()} pts gap`
                  : targetState === "missing"
                    ? " · points unavailable"
                    : ""}
              {remainingGap != null && activeTodos.length > 0
                ? ` · ${Math.round(remainingGap).toLocaleString()} pts left after ${jumpClass === "demoman" ? "Demo" : "Sol"} to-do`
                : ""}
            </p>
            {todoList.length > 0 && (
              <div className="points-todo-wrap">
                <div className="toolbar" style={{ gap: "0.4rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn points-todo-toggle"
                    aria-expanded={todoOpen}
                    onClick={() => setTodoOpen((open) => !open)}
                  >
                    To-do (Sol {solTodos.length} · Demo {demTodos.length})
                    {todoOpen ? " ▾" : " ▸"}
                  </button>
                  <button type="button" className="btn" onClick={() => clearTodos()}>
                    Remove all
                  </button>
                </div>
                {todoOpen && (
                  <div className="points-todo-sections">
                    {(
                      [
                        ["soldier", "Soldier", solTodos, SOLDIER_ICON],
                        ["demoman", "Demoman", demTodos, DEMOMAN_ICON],
                      ] as const
                    ).map(([cls, label, items, icon]) => (
                      <div key={cls} className="points-todo-section">
                        <div className="points-todo-section-head">
                          <span className="profile-class-line" style={{ margin: 0 }}>
                            <img src={icon} alt="" width={16} height={16} />
                            <strong>
                              {label} ({items.length})
                            </strong>
                          </span>
                          {items.length > 0 && (
                            <button type="button" className="btn" onClick={() => clearTodos(cls)}>
                              Clear
                            </button>
                          )}
                        </div>
                        {items.length === 0 ? (
                          <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: "0.82rem" }}>
                            No {label.toLowerCase()} maps in to-do.
                          </p>
                        ) : (
                          <ul className="points-todo-list">
                            {items.map((item) => (
                              <li key={`${cls}:${item.key}`}>
                                <span>
                                  {item.name}
                                  {item.zoneType === "course" && item.zoneIndex
                                    ? ` · C${item.zoneIndex}`
                                    : item.zoneType === "bonus" && item.zoneIndex
                                      ? ` · B${item.zoneIndex}`
                                      : ""}
                                  {liveTodoPoints(item) > 0
                                    ? ` · ${formatSuggestPoints(liveTodoPoints(item))} pts`
                                    : ""}
                                </span>
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => removeTodo(item.key, cls)}
                                >
                                  Remove
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {recommendOn && recommendDetail && (
          <p className="muted" style={{ margin: "0.45rem 0 0", fontSize: "0.85rem" }}>
            {recommendDetail}
          </p>
        )}
        {!recommendOn && recommendStatus && !stats && (
          <p style={{ margin: "0.65rem 0 0", fontSize: "0.92rem" }}>{recommendStatus}</p>
        )}
      </div>

      <div className="maps-filter-section panel">
        <div className="maps-filter-row maps-filter-tiers">
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Soldier tiers</h3>
            <div className="tier-filters">
              {TIERS.map((t) => (
                <button
                  key={`sol-t-${t}`}
                  type="button"
                  className={`tier-badge tier-${t}${triClassName(solTiers[t])}`}
                  aria-pressed={solTiers[t] === "include"}
                  title="Click: include → exclude → none"
                  onClick={() => setSolTiers((prev) => cycleTriMap(prev, t))}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Demoman tiers</h3>
            <div className="tier-filters">
              {TIERS.map((t) => (
                <button
                  key={`dem-t-${t}`}
                  type="button"
                  className={`tier-badge tier-${t}${triClassName(demTiers[t])}`}
                  aria-pressed={demTiers[t] === "include"}
                  title="Click: include → exclude → none"
                  onClick={() => setDemTiers((prev) => cycleTriMap(prev, t))}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="maps-filter-row maps-filter-ratings">
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Soldier ratings</h3>
            <div className="rating-filters">
              {RATINGS.map((r) => (
                <button
                  key={`sol-r-${r}`}
                  type="button"
                  className={`rating-badge rating-${r}${triClassName(solRatings[r])}`}
                  aria-pressed={solRatings[r] === "include"}
                  title="Click: include → exclude → none"
                  onClick={() => setSolRatings((prev) => cycleTriMap(prev, r))}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="maps-filter-group maps-filter-intended">
            <h3 className="maps-filter-title">Intended Class</h3>
            <div className="intended-class-buttons">
              <button
                type="button"
                className={`intended-class-btn icon-only${triClassName(intendedSol || undefined)}`}
                aria-pressed={intendedSol === "include"}
                title="Soldier intended — include → exclude → none"
                onClick={() => setIntendedSol((prev) => cycleTriFlag(prev))}
              >
                <img src={SOLDIER_ICON} alt="Soldier intended" width={28} height={28} />
              </button>
              <button
                type="button"
                className={`intended-class-btn icon-only${triClassName(intendedDem || undefined)}`}
                aria-pressed={intendedDem === "include"}
                title="Demoman intended — include → exclude → none"
                onClick={() => setIntendedDem((prev) => cycleTriFlag(prev))}
              >
                <img src={DEMOMAN_ICON} alt="Demoman intended" width={28} height={28} />
              </button>
            </div>
          </div>

          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Demoman ratings</h3>
            <div className="rating-filters">
              {RATINGS.map((r) => (
                <button
                  key={`dem-r-${r}`}
                  type="button"
                  className={`rating-badge rating-${r}${triClassName(demRatings[r])}`}
                  aria-pressed={demRatings[r] === "include"}
                  title="Click: include → exclude → none"
                  onClick={() => setDemRatings((prev) => cycleTriMap(prev, r))}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="maps-compact-controls">
          {/* Zone kind toggle */}
          <div className="seg maps-zone-toggle" role="group" aria-label="Zone type">
            {(["map", "course", "bonus"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`seg-btn${zoneKind === kind ? " active" : ""}`}
                onClick={() => {
                  setZoneKind(kind);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {kind === "map" ? "Maps" : kind === "course" ? "Courses" : "Bonuses"}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`filter-btn${plazaTags.length || plazaTagsExclude.length ? " active" : ""}`}
            onClick={() => setTagModal(true)}
          >
            Tags
            {plazaTags.length || plazaTagsExclude.length
              ? ` (+${plazaTags.length}/−${plazaTagsExclude.length})`
              : ""}
          </button>
          <button type="button" className="filter-btn" onClick={clearFilters}>
            Clear
          </button>
          <span className="filter-count">
            {filtered.length}/{displayItems.length || 0}
          </span>
          <label className="search-input-wrapper">
            <svg
              className="search-icon"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search maps"
              className="search-input"
            />
          </label>
          <button
            type="button"
            className={`filter-btn finished-filter-btn${triClassName(finishedFilter || undefined)}`}
            title={
              player
                ? "Finished: shown → finished only → hidden → shown"
                : "Lookup a player to filter by finished maps"
            }
            aria-pressed={finishedFilter === "include"}
            disabled={!player}
            onClick={() => setFinishedFilter((prev) => cycleTriFlag(prev))}
          >
            {finishedFilter == null
              ? "Finished"
              : finishedFilter === "include"
                ? "Finished only"
                : "Hide finished"}
          </button>
          <button
            type="button"
            className={`filter-btn${hideZeroTodo ? " active" : ""}`}
            title={
              recommendOn
                ? "Hide cards whose To-do gain is +0 (R4 / WR)"
                : "Turn Points on to filter by To-do gain"
            }
            aria-pressed={hideZeroTodo}
            disabled={!recommendOn}
            onClick={() => setHideZeroTodo((v) => !v)}
          >
            Hide +0 To-do
          </button>
          <label className="maps-sort-label">
            Sort
            <select
              value={`${mapSort}:${mapSortDir}`}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(":") as [MapSort, "asc" | "desc"];
                if (!player && PLAYER_SORTS.has(key)) return;
                if (!recommendOn && TODO_SORTS.has(key)) return;
                setMapSort(key);
                setMapSortDir(dir);
              }}
              aria-label="Sort maps"
            >
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="completions:desc">Completions high→low</option>
              <option value="completions:asc">Completions low→high</option>
              {player && (
                <>
                  <option value="gap:asc">Time gap low→high</option>
                  <option value="gap:desc">Time gap high→low</option>
                  <option value="group:desc">Group G5→WR</option>
                  <option value="group:asc">Group WR→G5</option>
                </>
              )}
              {recommendOn && (
                <>
                  <option value="todo:desc">To-do high→low</option>
                  <option value="todo:asc">To-do low→high</option>
                </>
              )}
              <option value="tier:asc">Tier low→high</option>
              <option value="tier:desc">Tier high→low</option>
              <option value="rating:asc">Rating low→high</option>
              <option value="rating:desc">Rating high→low</option>
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
            </select>
          </label>
          <button type="button" className="filter-btn" onClick={pickRandom} disabled={!filtered.length}>
            Random
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}
      {relayNote && !error && <p className="muted">{relayNote}</p>}
      {sortHold.holding && (
        <p className="muted" role="status">
          {sortHold.message}
        </p>
      )}

      <div className="maps-card-grid" hidden={sortHold.holding} aria-busy={sortHold.holding}>
        {!sortHold.holding &&
          pageItems.map((m) => {
          const url = bg[m.name]; // parent map name for background
          const style = url
            ? ({ ["--map-bg" as string]: `url("${url}")` } as CSSProperties)
            : undefined;
          const isZone = m.zoneType === "course" || m.zoneType === "bonus";
          const viewClass = m.viewClass;
          // For map cards: use finishesByMap (both sol/dem); for zone cards: use finishesByKey.
          const solFinish = isZone
            ? finishesByKey[zoneFinishKey(m.name, m.zoneType, m.zoneIndex, "soldier")]
            : finishesByMap[m.name]?.soldier;
          const demFinish = isZone
            ? finishesByKey[zoneFinishKey(m.name, m.zoneType, m.zoneIndex, "demoman")]
            : finishesByMap[m.name]?.demoman;
          const solClimb = classClimbLabel(solFinish);
          const demClimb = classClimbLabel(demFinish);
          const activeFinish = viewClass === "demoman" ? demFinish : viewClass === "soldier" ? solFinish : null;
          const activeClimb = viewClass === "demoman" ? demClimb : viewClass === "soldier" ? solClimb : "";
          const activeTier = viewClass === "demoman" ? m.demTier : m.solTier;
          const activeRating = viewClass === "demoman" ? m.demRating : m.solRating;
          const activeCompletions = viewClass === "demoman" ? m.demCompletions : m.solCompletions;
          const todoClass = viewClass ?? jumpClass;
          const intended = intendedFromPlaza(m.intendedClass);
          const todoPts = suggestPointsByCard[m.cardKey];
          // Show +N including +0 (R4/WR); hide the control when points are unknown (e.g. no class tier).
          const todoPtsLabel =
            typeof todoPts === "number" ? `+${formatSuggestPoints(todoPts)}` : "";
          // Card title: show zone suffix for course/bonus cards.
          const cardTitle =
            m.zoneType === "course"
              ? `${m.name} · C${m.zoneIndex}`
              : m.zoneType === "bonus"
                ? `${m.name} · B${m.zoneIndex}`
                : m.name;
          return (
            <button
              key={m.cardKey}
              type="button"
              className={`plaza-map-card rich${url ? " has-map-bg" : ""}${selected === m.cardKey ? " selected" : ""}`}
              style={style}
              onClick={() => setSelected(m.cardKey)}
            >
              <span className="plaza-map-overlay rich">
                <span className="map-card-top">
                  <span className="plaza-map-name">{cardTitle}</span>
                  <span className="map-card-intended" aria-label={`Intended: ${intended}`}>
                    {(intended === "soldier" || intended === "both") && (
                      <img src={SOLDIER_ICON} alt="Soldier intended" className="class-icon-badge" width={22} height={22} />
                    )}
                    {(intended === "demoman" || intended === "both") && (
                      <img src={DEMOMAN_ICON} alt="Demoman intended" className="class-icon-badge" width={22} height={22} />
                    )}
                  </span>
                </span>

                <span className="map-card-stack">
                  {viewClass ? (
                    <span className="map-card-classes map-card-classes-single">
                      <span
                        className={`map-card-class ${viewClass === "demoman" ? "demo" : "sol"}${
                          activeFinish ? " is-finished" : ""
                        }`}
                      >
                        <span className="map-card-pills">
                          <span className={`tier-badge tier-${activeTier ?? 0}`}>T{activeTier ?? "—"}</span>
                          <span className={`rating-badge rating-${activeRating ?? 0}`}>
                            R{activeRating ?? "—"}
                          </span>
                        </span>
                        <span className="map-card-completions">
                          {fmtCount(activeCompletions)} completions
                        </span>
                        <span
                          className={`map-card-finish-badge${activeClimb ? "" : " is-empty"}`}
                          title={`${viewClass === "demoman" ? "Demoman" : "Soldier"} finish`}
                        >
                          {activeClimb || "\u00a0"}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <>
                      <span className="map-card-class-labels">
                        <span>Soldier</span>
                        <span>Demoman</span>
                      </span>
                      <span className="map-card-classes">
                        <span className={`map-card-class sol${solFinish ? " is-finished" : ""}`}>
                          <span className="map-card-pills">
                            <span className={`tier-badge tier-${m.solTier ?? 0}`}>T{m.solTier ?? "—"}</span>
                            <span className={`rating-badge rating-${m.solRating ?? 0}`}>
                              R{m.solRating ?? "—"}
                            </span>
                          </span>
                          <span className="map-card-completions">{fmtCount(m.solCompletions)}</span>
                          <span
                            className={`map-card-finish-badge${solClimb ? "" : " is-empty"}`}
                            title="Soldier finish"
                          >
                            {solClimb || "\u00a0"}
                          </span>
                        </span>
                        <span className={`map-card-class demo${demFinish ? " is-finished" : ""}`}>
                          <span className="map-card-pills">
                            <span className={`tier-badge tier-${m.demTier ?? 0}`}>T{m.demTier ?? "—"}</span>
                            <span className={`rating-badge rating-${m.demRating ?? 0}`}>
                              R{m.demRating ?? "—"}
                            </span>
                          </span>
                          <span className="map-card-completions">{fmtCount(m.demCompletions)}</span>
                          <span
                            className={`map-card-finish-badge${demClimb ? "" : " is-empty"}`}
                            title="Demoman finish"
                          >
                            {demClimb || "\u00a0"}
                          </span>
                        </span>
                      </span>
                    </>
                  )}

                  {/* Only show course/bonus counts for map-type cards. */}
                  {!isZone && (
                    <span className="map-card-zones">
                      <span>
                        <span className="map-card-zone-label">Courses</span>
                        <strong>{fmtCount(m.courses)}</strong>
                      </span>
                      <span>
                        <span className="map-card-zone-label">Bonuses</span>
                        <strong>{fmtCount(m.bonuses)}</strong>
                      </span>
                    </span>
                  )}

                  {m.tags.length > 0 && (
                    <span className="map-card-tags">
                      {m.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag.name}
                          className="map-tag-pill"
                          style={tag.color ? { borderColor: tag.color, color: "#fff" } : undefined}
                        >
                          {tag.name}
                        </span>
                      ))}
                    </span>
                  )}

                  {recommendOn && typeof todoPts === "number" && (
                    <span className="map-card-finish-row">
                      <span className="map-card-todo-row">
                        {todoList.some((t) => t.key === m.cardKey && t.jumpClass === todoClass) ? (
                          <button
                            type="button"
                            className="btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeTodo(m.cardKey, todoClass);
                            }}
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-cta"
                            onClick={(e) => {
                              e.stopPropagation();
                              addTodo(
                                m.cardKey,
                                m.name,
                                todoPts,
                                m.zoneType ?? "map",
                                m.zoneIndex,
                                todoClass,
                              );
                            }}
                          >
                            To-do {todoPtsLabel}
                          </button>
                        )}
                      </span>
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {!sortHold.holding && hasMore && (
        <div ref={loadMoreRef} className="maps-load-more muted" aria-hidden={false}>
          Loading more maps…
        </div>
      )}
      {!sortHold.holding && !hasMore && filtered.length > 0 && (
        <p className="muted" style={{ textAlign: "center", marginTop: "0.85rem" }}>
          Showing all {filtered.length}{" "}
          {zoneKind === "course" ? "courses" : zoneKind === "bonus" ? "bonuses" : "maps"}
        </p>
      )}

      {!sortHold.holding && !filtered.length && (
        <p className="muted">No maps match these filters.</p>
      )}

      {modalMapRow && (
        <MapDetailModal
          map={{ ...modalMapRow, zoneList: modalZoneList }}
          backgroundUrl={bg[modalMapRow.name]}
          solClimb={classClimbLabel(selectedFinishes?.soldier) || undefined}
          demClimb={classClimbLabel(selectedFinishes?.demoman) || undefined}
          onClose={() => setSelected(null)}
        />
      )}

      <MapTagFilterModal
        open={tagModal}
        plazaTags={plazaTags}
        plazaTagsExclude={plazaTagsExclude}
        tagCounts={tagCounts}
        onChangePlaza={(include, exclude) => {
          setPlazaTags(include);
          setPlazaTagsExclude(exclude);
        }}
        onClose={() => setTagModal(false)}
      />
    </div>
  );
}
