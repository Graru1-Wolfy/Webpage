import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  getDetailedMaps,
  getPlayerStats,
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
import { loadStoredId, resolveAndSetPlayer } from "../../lib/profileStore";
import { titleFromRank } from "../../lib/rankTitles";
import {
  type CatalogMap,
  type ImprovementItem,
  type JumpClass,
  type PlazaMapInfo,
  type PlazaRecord,
  type SuggestGoal,
  cutoffRank,
  establishedTier,
  finishedMapNames,
  formatSuggestPoints,
  formatTimeLeft,
  groupName,
  groupPointGain,
  nextGroupStep,
  selectSuggestions,
  suggestBand,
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
  pr_stats?: { map?: { count?: number } };
  player_info?: { name?: string; id?: number };
};

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0] as const;
const RATINGS = [1, 2, 3, 4] as const;
const PAGE_SIZE = 24;

function toggleNum(list: number[], value: number) {
  return list.includes(value) ? list.filter((n) => n !== value) : [...list, value];
}

function matchesTier(value: number | null | undefined, selected: number[]) {
  if (!selected.length) return true;
  const tier = value == null ? 0 : Number(value);
  return selected.includes(tier);
}

function matchesRating(value: number | null | undefined, selected: number[]) {
  if (!selected.length) return true;
  if (value == null) return false;
  return selected.includes(Number(value));
}

function jumpClassFromIntended(wantSol: boolean, wantDemo: boolean): JumpClass {
  if (wantDemo && !wantSol) return "demoman";
  return "soldier";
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

function formatDateAdded(unix: number | null | undefined) {
  if (typeof unix !== "number" || !Number.isFinite(unix) || unix <= 0) return null;
  const date = new Date(unix * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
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
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [solTiers, setSolTiers] = useState<number[]>([]);
  const [demTiers, setDemTiers] = useState<number[]>([]);
  const [solRatings, setSolRatings] = useState<number[]>([]);
  const [demRatings, setDemRatings] = useState<number[]>([]);
  const [wantSol, setWantSol] = useState(false);
  const [wantDemo, setWantDemo] = useState(false);

  const [recommendOn, setRecommendOn] = useState(false);
  const [goal, setGoal] = useState<SuggestGoal>("practice");
  const [showFinished, setShowFinished] = useState(true);
  const [tierCapChoice, setTierCapChoice] = useState<number | null>(null);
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

  const jumpClass = jumpClassFromIntended(wantSol, wantDemo);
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
    setTierCapChoice(null);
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
      setRecommendOn(true);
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

  const finishByMap = useMemo(() => {
    const out: Record<string, PlazaRecord> = Object.create(null);
    if (recordsState !== "ready" || !records) return out;
    for (const row of records) {
      if (!row || row.class !== jumpClass) continue;
      if (row.type && row.type !== "map") continue;
      if (!out[row.map]) out[row.map] = row;
    }
    return out;
  }, [records, recordsState, jumpClass]);

  const timeLeftFor = (row: PlazaRecord | undefined) => {
    if (!row || typeof row.duration !== "number") return null;
    const step = nextGroupStep(row.placement ?? null);
    if (!step) return null;
    const info = plazaByName[row.map];
    const rank = cutoffRank(info, jumpClass, step.group);
    if (!info || typeof info.id !== "number" || rank == null) return null;
    const key = `${jumpClass}:${info.id}:${rank}`;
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

  const recommendResult = useMemo(() => {
    if (!recommendOn || !player || !stats) return null;
    const classId = jumpClass === "demoman" ? "4" : "3";
    const classRank = stats.class_rank_info?.[classId] || {};
    const completions = stats.pr_stats?.map?.count ?? null;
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
    const gap =
      plazaStanding &&
      typeof plazaStanding.points === "number" &&
      typeof plazaStanding.next_points === "number"
        ? plazaStanding.next_points - plazaStanding.points
        : null;
    const label = jumpClass === "demoman" ? "Demoman" : "Soldier";
    const title = titleFromRank(rank).title;
    const source = plazaStanding ? "Tempus Plaza" : "the Tempus profile";
    const catalog = maps as CatalogMap[];

    if (recordsState === "ready" && records && establishedTier(records, jumpClass) > 0) {
      const selected = selectSuggestions(catalog, {
        jumpClass,
        goal,
        records,
        plazaMaps,
        maxTier: tierCapChoice,
        gap,
        limit: 2000,
        includeFinished: showFinished,
        improvements,
      });
      return { kind: "rich" as const, selected, rank, points, title, label, gap, source };
    }

    const band = suggestBand(rank, completions, goal);
    const finished = recordsState === "ready" ? finishedMapNames(records, jumpClass) : null;
    const items = catalog
      .filter((map) => {
        if (!showFinished && finished?.[map.name]) return false;
        const tier = jumpClass === "demoman" ? map.demTier : map.solTier;
        if (!tier) return false;
        return tier >= band.min && tier <= band.max;
      })
      .sort((a, b) => {
        const at = (jumpClass === "demoman" ? a.demTier : a.solTier) || 99;
        const bt = (jumpClass === "demoman" ? b.demTier : b.solTier) || 99;
        return at - bt || a.name.localeCompare(b.name);
      })
      .map((map) => ({
        map,
        tier: (jumpClass === "demoman" ? map.demTier : map.solTier) || 1,
        finished: !!finished?.[map.name],
      }));
    return {
      kind: "band" as const,
      selected: {
        established: 0,
        cap: band.max >= 99 ? 10 : band.max,
        items,
      },
      rank,
      points,
      title,
      label,
      gap,
      source,
      band,
    };
  }, [
    recommendOn,
    player,
    stats,
    jumpClass,
    plazaRanks,
    recordsState,
    records,
    maps,
    plazaMaps,
    goal,
    tierCapChoice,
    showFinished,
    improvements,
  ]);

  const recommendNames = useMemo(() => {
    if (!recommendOn) return null;
    const names: Record<string, true> = Object.create(null);
    if (!recommendResult) return names;
    for (const item of recommendResult.selected.items) names[item.map.name] = true;
    return names;
  }, [recommendOn, recommendResult]);

  const improveByMap = useMemo(() => {
    const out: Record<string, { group: string; gain: number; timeLeft: number }> = Object.create(null);
    if (!recommendResult || recommendResult.kind !== "rich") return out;
    for (const item of recommendResult.selected.items) {
      if (item.improve && item.timeLeft != null && item.gain != null) {
        out[item.map.name] = { group: item.group, gain: item.gain, timeLeft: item.timeLeft };
      }
    }
    return out;
  }, [recommendResult]);

  useEffect(() => {
    if (!player || !recommendResult || !recommendOn) {
      if (!recommendOn) {
        setRecommendStatus("");
        setRecommendDetail("");
      }
      return;
    }
    const { title, label, rank, points, selected, source } = recommendResult;
    let sentence = title
      ? `${player.name} is ${title}, ${label}`
      : `${player.name} is ${label}`;
    if (rank) sentence += ` rank ${rank.toLocaleString()}`;
    if (points != null) sentence += ` with ${Math.round(points).toLocaleString()} points on ${source}`;
    sentence += ".";
    if (recommendResult.kind === "band") {
      const band = recommendResult.band;
      const tierText =
        band.min === band.max
          ? `tier ${band.min}`
          : band.max >= 99
            ? `tier ${band.min} and above`
            : `tiers ${band.min}–${band.max}`;
      sentence += ` Suggested ${tierText}.`;
      setRecommendDetail(
        `This tier band is a suggestion from class rank and completion count.${
          recordsState === "ready"
            ? showFinished
              ? " Finished maps stay visible until you hide them."
              : " Finished maps are hidden for this visit."
            : recordsState === "loading"
              ? " Finished maps from Tempus Plaza are still loading."
              : " Tempus Plaza finished maps were unavailable, so a suggestion may already be completed."
        }`,
      );
    } else {
      const usual = usualGroup(records, jumpClass);
      let detail = `Finished ${label} maps put the comfortable tier at ${selected.established}${
        usual ? `, and the usual group is ${usual}` : ""
      }. Suggestions stay at tier ${selected.cap} and below.`;
      if (goal === "points") {
        detail += " Point values use the Tempus Plaza calculator for the usual group on that tier.";
        if (recommendResult.gap != null && recommendResult.gap > 0) {
          detail += ` About ${Math.round(recommendResult.gap).toLocaleString()} points remain to the next Plaza rank step.`;
        }
      }
      detail += showFinished
        ? " Finished maps stay visible until you hide them."
        : " Finished maps are hidden for this visit.";
      setRecommendDetail(detail);
    }
    setRecommendStatus(sentence);
  }, [player, recommendResult, recommendOn, records, jumpClass, recordsState, showFinished, goal]);

  function matchesBaseFilters(m: MapRow, includeTags: boolean) {
    const q = query.toLowerCase().trim();
    if (q && !m.name.toLowerCase().includes(q) && !(m.authors || "").toLowerCase().includes(q)) {
      return false;
    }
    if (!matchesTier(m.solTier, solTiers)) return false;
    if (!matchesTier(m.demTier, demTiers)) return false;
    if (!matchesRating(m.solRating, solRatings)) return false;
    if (!matchesRating(m.demRating, demRatings)) return false;
    if (wantSol && !(m.solTier != null && m.solTier > 0)) return false;
    if (wantDemo && !(m.demTier != null && m.demTier > 0)) return false;
    if (recommendNames && !recommendNames[m.name]) return false;
    if (includeTags && plazaTags.length) {
      const have = new Set(m.tags.map((t) => t.name.toLowerCase()));
      if (!plazaTags.every((t) => have.has(t.toLowerCase()))) return false;
    }
    return true;
  }

  const filtered = useMemo(() => {
    return maps.filter((m) => matchesBaseFilters(m, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    maps,
    query,
    solTiers,
    demTiers,
    solRatings,
    demRatings,
    wantSol,
    wantDemo,
    plazaTags,
    recommendNames,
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
    wantSol,
    wantDemo,
    recommendNames,
  ]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(0);
  }, [query, solTiers, demTiers, solRatings, demRatings, wantSol, wantDemo, plazaTags, recommendNames, goal]);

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

  // Lazy-fetch Plaza group cutoff times for finished maps (prefer current page).
  useEffect(() => {
    if (recordsState !== "ready" || !records?.length) return;
    const preferred = new Set(pageItems.map((m) => m.name));
    const cuts: Array<{ id: number; rank: number; key: string; gain: number; preferred: boolean }> = [];
    const seen: Record<string, true> = Object.create(null);

    for (const row of records) {
      if (!row || finishByMap[row.map] !== row) continue;
      const step = nextGroupStep(row.placement ?? null);
      const info = plazaByName[row.map];
      if (!step || typeof row.duration !== "number") continue;
      const rank = cutoffRank(info, jumpClass, step.group);
      if (!info || typeof info.id !== "number" || rank == null) continue;
      const key = `${jumpClass}:${info.id}:${rank}`;
      if (seen[key] || key in groupTimeCache || groupTimeFlight.current[key]) continue;
      seen[key] = true;
      const gain = groupPointGain(row);
      cuts.push({
        id: info.id,
        rank,
        key,
        gain: gain ? gain.gain : 0,
        preferred: preferred.has(row.map),
      });
    }
    cuts.sort((a, b) => {
      if (a.preferred !== b.preferred) return a.preferred ? -1 : 1;
      return b.gain - a.gain;
    });
    const batch = cuts.slice(0, 40);
    if (!batch.length) return;

    for (const cut of batch) groupTimeFlight.current[cut.key] = true;
    const requested = jumpClass;
    let cancelled = false;
    fetchRelayGroupTimes(
      requested,
      batch.map((c) => ({ id: c.id, rank: c.rank })),
    )
      .then((times) => {
        if (cancelled) return;
        setGroupTimeCache((prev) => {
          const next = { ...prev };
          const found: Record<string, true> = Object.create(null);
          for (const row of times) {
            const key = `${requested}:${row.id}:${row.rank}`;
            next[key] = row.duration;
            found[key] = true;
          }
          for (const cut of batch) {
            delete groupTimeFlight.current[cut.key];
            if (!found[cut.key] && !(cut.key in next)) next[cut.key] = false;
          }
          return next;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setGroupTimeCache((prev) => {
          const next = { ...prev };
          for (const cut of batch) {
            delete groupTimeFlight.current[cut.key];
            if (!(cut.key in next)) next[cut.key] = false;
          }
          return next;
        });
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageItems, records, recordsState, jumpClass, plazaByName, finishByMap]);

  function clearFilters() {
    setQuery("");
    setSolTiers([]);
    setDemTiers([]);
    setSolRatings([]);
    setDemRatings([]);
    setWantSol(false);
    setWantDemo(false);
    setPlazaTags([]);
  }

  function pickRandom() {
    if (!filtered.length) return;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    const idx = filtered.findIndex((m) => m.name === pick.name);
    if (idx >= 0) setPage(Math.floor(idx / PAGE_SIZE));
    setSelected(pick.name);
  }

  function cardNote(map: MapRow): string {
    const improve = improveByMap[map.name];
    if (improve) {
      const left = formatTimeLeft(improve.timeLeft);
      return `${left ? `${left} to ${improve.group}` : improve.group} · +${formatSuggestPoints(improve.gain)} pts`;
    }
    const row = finishByMap[map.name];
    if (!row) return "";
    const parts = ["Finished"];
    const group = row.group || groupName(row.placement ?? null);
    if (group) parts.push(group);
    if (typeof row.points === "number") parts.push(`${formatSuggestPoints(row.points)} pts`);
    const step = nextGroupStep(row.placement ?? null);
    const left = timeLeftFor(row);
    const label = left != null ? formatTimeLeft(left) : "";
    if (step && label) parts.push(`${label} to ${step.group}`);
    return parts.join(" · ");
  }

  const selectedRow = maps.find((m) => m.name === selected) || null;
  const established = recommendResult?.selected.established || 0;

  return (
    <div className="maps-gallery surface-dense">
      <div className="panel maps-recommend-bar" style={{ marginBottom: "1rem" }}>
        <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
          <strong>Recommend</strong>
          <div className="seg">
            <button
              type="button"
              className={`seg-btn${recommendOn ? " active" : ""}`}
              onClick={() => setRecommendOn(true)}
              disabled={!player}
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
            aria-label="Recommend player search"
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

        {player && (
          <div className="seg" style={{ marginTop: "0.55rem" }}>
            {(
              [
                ["practice", "Practice"],
                ["improve", "Step up"],
                ["points", "Points"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`seg-btn${goal === id ? " active" : ""}`}
                onClick={() => {
                  setGoal(id);
                  setRecommendOn(true);
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className={`seg-btn${showFinished ? " active" : ""}`}
              onClick={() => setShowFinished((v) => !v)}
            >
              {showFinished ? "Showing finished" : "Hide finished"}
            </button>
          </div>
        )}

        {recommendOn && recommendResult?.kind === "rich" && established > 0 && (
          <div className="toolbar" style={{ marginTop: "0.55rem" }}>
            <span className="muted" style={{ fontSize: "0.85rem" }}>
              Tier cap
            </span>
            <button
              type="button"
              className={`filter-btn${tierCapChoice == null ? " active" : ""}`}
              onClick={() => setTierCapChoice(null)}
            >
              Auto
            </button>
            {Array.from({ length: Math.min(10, established + 2) }, (_, i) => i + 1).map((tier) => (
              <button
                key={tier}
                type="button"
                className={`filter-btn${tierCapChoice === tier ? " active" : ""}`}
                onClick={() => setTierCapChoice(tier)}
              >
                T{tier}
              </button>
            ))}
          </div>
        )}

        {recommendStatus && (
          <p style={{ margin: "0.65rem 0 0", fontSize: "0.92rem" }}>{recommendStatus}</p>
        )}
        {recommendDetail && (
          <p className="muted" style={{ margin: "0.25rem 0 0", fontSize: "0.85rem" }}>
            {recommendDetail}
          </p>
        )}
        <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: "0.8rem" }}>
          Recommend class follows Intended Class (Sol-only → Soldier, Demo-only → Demoman; otherwise Soldier).
        </p>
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
                  className={`tier-badge tier-${t}${solTiers.includes(t) ? " active" : ""}`}
                  aria-pressed={solTiers.includes(t)}
                  onClick={() => setSolTiers((prev) => toggleNum(prev, t))}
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
                  className={`tier-badge tier-${t}${demTiers.includes(t) ? " active" : ""}`}
                  aria-pressed={demTiers.includes(t)}
                  onClick={() => setDemTiers((prev) => toggleNum(prev, t))}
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
                  className={`rating-badge rating-${r}${solRatings.includes(r) ? " active" : ""}`}
                  aria-pressed={solRatings.includes(r)}
                  onClick={() => setSolRatings((prev) => toggleNum(prev, r))}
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
                className={`intended-class-btn sol${wantSol ? " active" : ""}`}
                aria-pressed={wantSol}
                title="Soldier"
                onClick={() => setWantSol((v) => !v)}
              >
                Sol
              </button>
              <button
                type="button"
                className={`intended-class-btn demo${wantDemo ? " active" : ""}`}
                aria-pressed={wantDemo}
                title="Demoman"
                onClick={() => setWantDemo((v) => !v)}
              >
                Demo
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
                  className={`rating-badge rating-${r}${demRatings.includes(r) ? " active" : ""}`}
                  aria-pressed={demRatings.includes(r)}
                  onClick={() => setDemRatings((prev) => toggleNum(prev, r))}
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
            className={`filter-btn${plazaTags.length ? " active" : ""}`}
            onClick={() => setTagModal(true)}
          >
            Tags{plazaTags.length ? ` (${plazaTags.length})` : ""}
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
          const note = cardNote(m);
          const intended = intendedFromPlaza(m.intendedClass);
          const dateLabel = formatDateAdded(m.dateAdded);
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
                  {intended === "soldier" && (
                    <img src={SOLDIER_ICON} alt="Soldier" className="class-icon-badge" width={32} height={32} />
                  )}
                  {intended === "demoman" && (
                    <img src={DEMOMAN_ICON} alt="Demoman" className="class-icon-badge" width={32} height={32} />
                  )}
                  {!intended && (
                    <span className="map-card-intended-both" aria-hidden>
                      <img src={SOLDIER_ICON} alt="" width={22} height={22} />
                      <img src={DEMOMAN_ICON} alt="" width={22} height={22} />
                    </span>
                  )}
                </span>

                <span className="map-card-classes">
                  <span className="map-card-class sol">
                    <span className="map-card-class-head">
                      <img src={SOLDIER_ICON} alt="" width={18} height={18} />
                      <span>Soldier</span>
                    </span>
                    <span className="map-card-pills">
                      <span className={`tier-badge tier-${m.solTier ?? 0}`}>T{m.solTier ?? "—"}</span>
                      <span className={`rating-badge rating-${m.solRating ?? 0}`}>R{m.solRating ?? "—"}</span>
                    </span>
                    <span className="map-card-completions">{fmtCount(m.solCompletions)}</span>
                  </span>
                  <span className="map-card-class demo">
                    <span className="map-card-class-head">
                      <img src={DEMOMAN_ICON} alt="" width={18} height={18} />
                      <span>Demoman</span>
                    </span>
                    <span className="map-card-pills">
                      <span className={`tier-badge tier-${m.demTier ?? 0}`}>T{m.demTier ?? "—"}</span>
                      <span className={`rating-badge rating-${m.demRating ?? 0}`}>R{m.demRating ?? "—"}</span>
                    </span>
                    <span className="map-card-completions">{fmtCount(m.demCompletions)}</span>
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
                    {m.tags.slice(0, 4).map((tag) => (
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

                {note && <span className="map-card-finish">{note}</span>}
                {dateLabel && <span className="map-card-date">Date Added: {dateLabel}</span>}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length > 0 && (
        <div className="maps-pager toolbar" style={{ marginTop: "1rem", justifyContent: "center" }}>
          <button
            type="button"
            className="btn"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Prev
          </button>
          <span className="muted">
            Page {safePage + 1} / {pageCount}
          </span>
          <button
            type="button"
            className="btn"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          >
            Next
          </button>
        </div>
      )}

      {!busy && !filtered.length && (
        <p className="muted">{recommendOn ? "No maps match this recommendation and filters." : "No maps match these filters."}</p>
      )}

      {selectedRow && (
        <MapDetailModal
          map={selectedRow}
          backgroundUrl={bg[selectedRow.name]}
          finishNote={cardNote(selectedRow) || undefined}
          onClose={() => setSelected(null)}
        />
      )}

      <MapTagFilterModal
        open={tagModal}
        plazaTags={plazaTags}
        tagCounts={tagCounts}
        onChangePlaza={setPlazaTags}
        onClose={() => setTagModal(false)}
      />
    </div>
  );
}
