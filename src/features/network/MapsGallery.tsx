import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  getDetailedMaps,
  getPlayerStats,
  getRanks,
  pickClassDifficulty,
  searchPlayersAndMaps,
} from "../../lib/tempusClient";
import {
  fetchRelayGroupTimes,
  fetchRelayMaps,
  fetchRelayPlayerRecords,
  type RelayMap,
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
  cutoffRank,
  estimateMapPoints,
  formatSuggestPoints,
  formatTimeLeft,
  groupName,
  groupPointGain,
  nextGroupStep,
  usualGroup,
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

type TodoItem = { name: string; points: number; jumpClass: JumpClass };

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
  const [recommendClass, setRecommendClass] = useState<JumpClass>("soldier");
  const [titleTarget, setTitleTarget] = useState<number | null>(null);
  const [customRank, setCustomRank] = useState("");
  const [targetBoundary, setTargetBoundary] = useState<RankBoundary | null>(null);
  const [targetState, setTargetState] = useState<"idle" | "loading" | "ready" | "missing">("idle");
  const [todoList, setTodoList] = useState<TodoItem[]>([]);
  const [todoOpen, setTodoOpen] = useState(false);
  type MapSort = "name" | "completions" | "gap" | "tier" | "rating" | "group" | "date";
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
  const [groupTimeCache, setGroupTimeCache] = useState<Record<string, number | false>>({});
  const groupTimeFlight = useRef<Record<string, true>>({});

  const jumpClass = recommendClass;
  const plazaByName = useMemo(() => {
    const map: Record<string, PlazaMapInfo> = Object.create(null);
    for (const info of plazaMaps) {
      if (info?.name) map[info.name] = info;
    }
    return map;
  }, [plazaMaps]);

  useEffect(() => {
    setBusy(true);
    setError(null);
    loadMapsCatalog()
      .then(({ maps: list, plazaMaps: plaza, note }) => {
        setMaps(list);
        setPlazaMaps(plaza);
        setRelayNote(note);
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

  /** Active Points-class finish only — drives Finished filter, climbs, and to-do estimates. */
  const finishByMap = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    for (const [name, both] of Object.entries(finishesByMap)) {
      const row = both[jumpClass];
      if (row) out[name] = row;
    }
    return out;
  }, [finishesByMap, jumpClass]);

  const recordClass = (row: PlazaRecord): JumpClass =>
    row.class === "demoman" ? "demoman" : "soldier";

  const timeLeftFor = (row: PlazaRecord | undefined) => {
    if (!row || typeof row.duration !== "number") return null;
    const step = nextGroupStep(row.placement ?? null);
    if (!step) return null;
    const cls = recordClass(row);
    const info = plazaByName[row.map];
    const rank = cutoffRank(info, cls, step.group);
    if (!info || typeof info.id !== "number" || rank == null) return null;
    const key = `${cls}:${info.id}:${rank}`;
    const cutoff = groupTimeCache[key];
    if (typeof cutoff !== "number") return null;
    const left = row.duration - cutoff;
    return left > 0 ? left : null;
  };

  const improvements = useMemo((): ImprovementItem[] => {
    if (recordsState !== "ready" || !records) return [];
    const catalog: Record<string, CatalogMap> = Object.create(null);
    for (const map of maps) catalog[map.name] = map;
    const items: ImprovementItem[] = [];
    const seen: Record<string, true> = Object.create(null);
    for (const row of records) {
      if (!row || seen[row.map] || !catalog[row.map] || finishByMap[row.map] !== row) continue;
      const gain = groupPointGain(row);
      const left = timeLeftFor(row);
      if (!gain || left == null) continue;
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

  function matchesBaseFilters(m: MapRow, includeTags: boolean) {
    const q = query.toLowerCase().trim();
    if (q && !m.name.toLowerCase().includes(q) && !(m.authors || "").toLowerCase().includes(q)) {
      return false;
    }
    if (!matchesTriValue(m.solTier, solTiers)) return false;
    if (!matchesTriValue(m.demTier, demTiers)) return false;
    if (!matchesTriValue(m.solRating, solRatings)) return false;
    if (!matchesTriValue(m.demRating, demRatings)) return false;
    if (!matchesIntendedClass(m.intendedClass, intendedSol, intendedDem)) return false;
    if (player && finishedFilter) {
      const done = !!finishByMap[m.name];
      if (finishedFilter === "include" && !done) return false;
      if (finishedFilter === "exclude" && done) return false;
    }
    if (includeTags && !matchesTags(m.tags, plazaTags, plazaTagsExclude)) return false;
    return true;
  }

  const filtered = useMemo(() => {
    const list = maps.filter((m) => matchesBaseFilters(m, true));
    const dirMul = mapSortDir === "asc" ? 1 : -1;
    const completionsOf = (m: MapRow) =>
      (typeof m.solCompletions === "number" ? m.solCompletions : 0) +
      (typeof m.demCompletions === "number" ? m.demCompletions : 0);
    const tierOf = (m: MapRow) => {
      const t = jumpClass === "demoman" ? m.demTier : m.solTier;
      return typeof t === "number" && t > 0 ? t : 99;
    };
    const ratingOf = (m: MapRow) => {
      const r = jumpClass === "demoman" ? m.demRating : m.solRating;
      return typeof r === "number" && r > 0 ? r : 99;
    };
    const dateOf = (m: MapRow) =>
      typeof m.dateAdded === "number" && m.dateAdded > 0 ? m.dateAdded : 0;
    const gapOf = (m: MapRow) => timeLeftFor(finishByMap[m.name]);
    /** Placement rank: WR=1 … G5=15; unfinished → null (sort last). */
    const groupOf = (m: MapRow) => {
      const row = finishByMap[m.name];
      if (!row) return null;
      const p = Math.floor(Number(row.placement));
      return p >= 1 && p <= 15 ? p : null;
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
      } else c = a.name.localeCompare(b.name) * dirMul;
      if (c === 0) c = a.name.localeCompare(b.name);
      return c;
    });
    return list;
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
    plazaTags,
    plazaTagsExclude,
    player,
    finishedFilter,
    finishByMap,
    mapSort,
    mapSortDir,
    jumpClass,
    groupTimeCache,
  ]);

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
    mapSort,
    mapSortDir,
    jumpClass,
  ]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((n) => Math.min(n + PAGE_SIZE, filtered.length));
        }
      },
      { root: null, rootMargin: "400px 0px", threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, filtered.length, pageItems.length]);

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

  // Lazy-fetch Plaza group cutoffs for visible finishes; pump until the page is covered.
  useEffect(() => {
    if (recordsState !== "ready" || !records?.length) return;
    const recordRows = records;
    let cancelled = false;
    type Cut = { id: number; rank: number; key: string; gain: number; cls: JumpClass };
    const PAGE_BATCH = 10;
    const mirror: Record<string, number | false> = { ...groupTimeCache };
    const ownedFlights: string[] = [];

    function collectCuts(): Cut[] {
      const preferred = new Set(pageItems.map((m) => m.name));
      const out: Cut[] = [];
      const seen: Record<string, true> = Object.create(null);
      for (const row of recordRows) {
        if (!row || (row.type && row.type !== "map")) continue;
        if (row.class !== "soldier" && row.class !== "demoman") continue;
        if (!preferred.has(row.map)) continue;
        const cls = recordClass(row);
        const step = nextGroupStep(row.placement ?? null);
        const info = plazaByName[row.map];
        if (!step || typeof row.duration !== "number") continue;
        const rank = cutoffRank(info, cls, step.group);
        if (!info || typeof info.id !== "number" || rank == null) continue;
        const key = `${cls}:${info.id}:${rank}`;
        if (seen[key] || key in mirror || groupTimeFlight.current[key]) continue;
        seen[key] = true;
        const gain = groupPointGain(row);
        out.push({ id: info.id, rank, key, gain: gain ? gain.gain : 0, cls });
      }
      out.sort((a, b) => b.gain - a.gain);
      return out;
    }

    function clearOwnedFlights() {
      for (const key of ownedFlights) delete groupTimeFlight.current[key];
      ownedFlights.length = 0;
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
            if (!list.length) return [] as { id: number; rank: number; duration: number }[];
            return fetchRelayGroupTimes(
              cls,
              list.map((c) => ({ id: c.id, rank: c.rank })),
            );
          }),
        );
        const found: Record<string, true> = Object.create(null);
        for (let i = 0; i < results.length; i++) {
          const cls = i === 0 ? "soldier" : "demoman";
          for (const row of results[i]) {
            const key = `${cls}:${row.id}:${row.rank}`;
            mirror[key] = row.duration;
            found[key] = true;
          }
        }
        for (const cut of cuts) {
          if (!found[cut.key] && !(cut.key in mirror)) mirror[cut.key] = false;
        }
        clearOwnedFlights();
        if (!cancelled) setGroupTimeCache({ ...mirror });
      } catch {
        clearOwnedFlights();
        if (cancelled) return;
        for (const cut of cuts) {
          if (!(cut.key in mirror)) mirror[cut.key] = false;
        }
        setGroupTimeCache({ ...mirror });
      }
    }

    async function pump() {
      while (!cancelled) {
        const pending = collectCuts().slice(0, PAGE_BATCH);
        if (!pending.length) break;
        await fetchBatch(pending);
        if (cancelled) break;
        await new Promise((r) => window.setTimeout(r, 30));
      }
    }

    void pump();
    return () => {
      cancelled = true;
      clearOwnedFlights();
    };
    // Pump chains batches itself; restart only when the visible page / finishes change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageItems, records, recordsState, plazaByName, finishesByMap]);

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
  }

  const suggestPointsByMap = useMemo(() => {
    const out: Record<string, number> = Object.create(null);
    if (!recommendOn) return out;
    for (const map of maps) {
      const finished = finishByMap[map.name];
      if (finished) {
        const gain = groupPointGain(finished);
        if (gain && gain.gain > 0) out[map.name] = gain.gain;
        continue;
      }
      const pts = estimateMapPoints(map, jumpClass, records);
      if (typeof pts === "number" && pts > 0) out[map.name] = pts;
    }
    for (const item of improvements) {
      if (item.gain > 0) out[item.map.name] = item.gain;
    }
    return out;
  }, [recommendOn, maps, jumpClass, records, finishByMap, improvements]);

  const solTodos = todoList.filter((t) => t.jumpClass === "soldier");
  const demTodos = todoList.filter((t) => t.jumpClass === "demoman");
  const activeTodos = jumpClass === "demoman" ? demTodos : solTodos;
  const todoPoints = activeTodos.reduce((sum, item) => sum + item.points, 0);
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

  function addTodo(name: string, points: number | null | undefined) {
    if (todoList.some((t) => t.name === name && t.jumpClass === jumpClass)) return;
    const pts = typeof points === "number" && points > 0 ? points : 0;
    setTodoList((prev) => [...prev, { name, points: pts, jumpClass }]);
  }

  function removeTodo(name: string, cls: JumpClass = jumpClass) {
    setTodoList((prev) => prev.filter((t) => !(t.name === name && t.jumpClass === cls)));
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
    const idx = filtered.findIndex((m) => m.name === pick.name);
    if (idx >= 0) setVisibleCount((n) => Math.max(n, idx + 1));
    setSelected(pick.name);
  }

  function finishGroupLabel(row: PlazaRecord | undefined): string {
    if (!row) return "";
    return row.group || groupName(row.placement ?? null) || "Done";
  }

  /** Class-column climb line, e.g. `G4 · 39.99s→G3` (falls back to rating while/when gap is unavailable). */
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
      const label = formatTimeLeft(left);
      return label ? `${group} · ${label}→${step.group}` : [group, rating].filter(Boolean).join(" · ");
    }
    const cls = recordClass(row);
    const info = plazaByName[row.map];
    const rank = cutoffRank(info, cls, step.group);
    const key =
      info && typeof info.id === "number" && rank != null ? `${cls}:${info.id}:${rank}` : null;
    if (key && !(key in groupTimeCache) && !(key in groupTimeFlight.current)) {
      return `${group} · …→${step.group}`;
    }
    if (key && !(key in groupTimeCache)) return `${group} · …→${step.group}`;
    // Cutoff missing/failed — show group + map rating so the column still has context.
    return [group, rating].filter(Boolean).join(" · ");
  }

  const selectedRow = maps.find((m) => m.name === selected) || null;
  const selectedFinishes = selectedRow ? finishesByMap[selectedRow.name] : undefined;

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
                              <li key={`${cls}:${item.name}`}>
                                <span>
                                  {item.name}
                                  {item.points > 0 ? ` · ${formatSuggestPoints(item.points)} pts` : ""}
                                </span>
                                <button
                                  type="button"
                                  className="btn"
                                  onClick={() => removeTodo(item.name, cls)}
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
            {filtered.length}/{maps.length || 0}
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
          <label className="maps-sort-label">
            Sort
            <select
              value={`${mapSort}:${mapSortDir}`}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(":") as [MapSort, "asc" | "desc"];
                setMapSort(key);
                setMapSortDir(dir);
              }}
              aria-label="Sort maps"
            >
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="completions:desc">Completions high→low</option>
              <option value="completions:asc">Completions low→high</option>
              <option value="gap:asc">Time gap low→high</option>
              <option value="gap:desc">Time gap high→low</option>
              <option value="group:desc">Group G5→WR</option>
              <option value="group:asc">Group WR→G5</option>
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
      {busy && <p className="muted">Loading maps…</p>}

      <div className="maps-card-grid">
        {pageItems.map((m) => {
          const url = bg[m.name];
          const style = url
            ? ({ ["--map-bg" as string]: `url("${url}")` } as CSSProperties)
            : undefined;
          const finishes = finishesByMap[m.name];
          const solFinish = finishes?.soldier;
          const demFinish = finishes?.demoman;
          const solClimb = classClimbLabel(solFinish);
          const demClimb = classClimbLabel(demFinish);
          const intended = intendedFromPlaza(m.intendedClass);
          const todoPts = suggestPointsByMap[m.name];
          const todoPtsLabel =
            typeof todoPts === "number" && todoPts > 0 ? `+${formatSuggestPoints(todoPts)}` : "";
          return (
            <button
              key={m.name}
              type="button"
              className={`plaza-map-card rich${url ? " has-map-bg" : ""}${selected === m.name ? " selected" : ""}`}
              style={style}
              onClick={() => setSelected(m.name)}
            >
              <span className="plaza-map-overlay rich">
                <span className="map-card-top">
                  <span className="plaza-map-name">{m.name}</span>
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
                  <span className="map-card-class-labels">
                    <span>Soldier</span>
                    <span>Demoman</span>
                  </span>
                  <span className="map-card-classes">
                    <span className={`map-card-class sol${solFinish ? " is-finished" : ""}`}>
                      <span className="map-card-pills">
                        <span className={`tier-badge tier-${m.solTier ?? 0}`}>T{m.solTier ?? "—"}</span>
                        <span className={`rating-badge rating-${m.solRating ?? 0}`}>R{m.solRating ?? "—"}</span>
                      </span>
                      <span className="map-card-completions">{fmtCount(m.solCompletions)}</span>
                      <span className={`map-card-finish-badge${solClimb ? "" : " is-empty"}`} title="Soldier finish">
                        {solClimb || "\u00a0"}
                      </span>
                    </span>
                    <span className={`map-card-class demo${demFinish ? " is-finished" : ""}`}>
                      <span className="map-card-pills">
                        <span className={`tier-badge tier-${m.demTier ?? 0}`}>T{m.demTier ?? "—"}</span>
                        <span className={`rating-badge rating-${m.demRating ?? 0}`}>R{m.demRating ?? "—"}</span>
                      </span>
                      <span className="map-card-completions">{fmtCount(m.demCompletions)}</span>
                      <span className={`map-card-finish-badge${demClimb ? "" : " is-empty"}`} title="Demoman finish">
                        {demClimb || "\u00a0"}
                      </span>
                    </span>
                  </span>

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

                  {recommendOn && (
                    <span className="map-card-finish-row">
                      <span className="map-card-todo-row">
                        {todoList.some((t) => t.name === m.name && t.jumpClass === jumpClass) ? (
                          <button
                            type="button"
                            className="btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeTodo(m.name);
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
                              addTodo(m.name, todoPts);
                            }}
                          >
                            To-do{todoPtsLabel ? ` ${todoPtsLabel}` : ""}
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

      {hasMore && (
        <div ref={loadMoreRef} className="maps-load-more muted" aria-hidden={false}>
          Loading more maps…
        </div>
      )}
      {!hasMore && filtered.length > 0 && (
        <p className="muted" style={{ textAlign: "center", marginTop: "0.85rem" }}>
          Showing all {filtered.length} maps
        </p>
      )}

      {!busy && !filtered.length && (
        <p className="muted">No maps match these filters.</p>
      )}

      {selectedRow && (
        <MapDetailModal
          map={selectedRow}
          backgroundUrl={bg[selectedRow.name]}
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
