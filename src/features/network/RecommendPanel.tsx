import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  getDetailedMaps,
  getPlayerStats,
  pickClassDifficulty,
  searchPlayersAndMaps,
} from "../../lib/tempusClient";
import { fetchRelayMaps, fetchRelayPlayerRecords } from "../../lib/plazaRelay";
import { loadStoredId, resolveAndSetPlayer } from "../../lib/profileStore";
import { titleFromRank } from "../../lib/rankTitles";
import {
  type CatalogMap,
  type JumpClass,
  type PlazaMapInfo,
  type PlazaRecord,
  type SuggestGoal,
  type SuggestionItem,
  establishedTier,
  finishedMapNames,
  formatSuggestPoints,
  selectSuggestions,
  suggestBand,
  usualGroup,
} from "../../lib/recommendLogic";

type PlayerHit = { id: number; name: string };

type PlazaRanks = {
  soldier?: { rank: number; points: number; next_points?: number | null } | null;
  demoman?: { rank: number; points: number; next_points?: number | null } | null;
};

async function loadCatalog(): Promise<CatalogMap[]> {
  const detailed = (await getDetailedMaps()) as Array<{
    name: string;
    tier_info?: Record<string, unknown>;
    rating_info?: Record<string, unknown>;
  }>;
  return detailed
    .filter((m) => m?.name)
    .map((m) => {
      const sol = pickClassDifficulty(m.tier_info, m.rating_info, 3);
      const dem = pickClassDifficulty(m.tier_info, m.rating_info, 4);
      return {
        name: m.name,
        solTier: sol.tier,
        demTier: dem.tier,
        solRating: sol.rating,
        demRating: dem.rating,
      };
    });
}

/** Refined Tempus/Plaza recommendations (practice / improve / points). */
export function RecommendPanel() {
  const storedId = loadStoredId();
  const [classKey, setClassKey] = useState<JumpClass>("soldier");
  const [goal, setGoal] = useState<SuggestGoal>("practice");
  const [showFinished, setShowFinished] = useState(true);
  const [tierCapChoice, setTierCapChoice] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<CatalogMap[]>([]);
  const [plazaMaps, setPlazaMaps] = useState<PlazaMapInfo[]>([]);
  const [plazaRanks, setPlazaRanks] = useState<PlazaRanks | null>(null);
  const [records, setRecords] = useState<PlazaRecord[] | null>(null);
  const [recordsState, setRecordsState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [player, setPlayer] = useState<PlayerHit | null>(null);
  const [stats, setStats] = useState<{
    class_rank_info?: Record<string, { rank?: number; points?: number; total?: number; title?: string }>;
    pr_stats?: { map?: { count?: number } };
    player_info?: { name?: string; id?: number };
  } | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [status, setStatus] = useState("Set a Tempus profile on Home, or search a player here.");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchBusy, setSearchBusy] = useState(false);

  useEffect(() => {
    loadCatalog()
      .then(setCatalog)
      .catch(() => setError("Could not load Tempus map catalog."));
  }, []);

  useEffect(() => {
    if (!storedId) return;
    void adoptPlayer({ id: storedId, name: `Player ${storedId}` }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function adoptPlayer(hit: PlayerHit, fromStore = false) {
    setBusy(true);
    setError(null);
    setHits([]);
    setQuery("");
    setPlayer(hit);
    setRecords(null);
    setPlazaRanks(null);
    setRecordsState("loading");
    setTierCapChoice(null);
    setSelectedTags([]);
    setStatus(`Loading Tempus profile and finished maps for ${hit.name}.`);
    setDetail("");
    try {
      if (!fromStore) {
        await resolveAndSetPlayer(String(hit.id));
      }
      const [plaza, playerStats] = await Promise.all([
        fetchRelayPlayerRecords(hit.id).catch(() => null),
        getPlayerStats(hit.id) as Promise<typeof stats>,
      ]);
      if (plaza) {
        setRecords((plaza.records || []) as PlazaRecord[]);
        setPlazaMaps((plaza.maps || []) as PlazaMapInfo[]);
        setPlazaRanks(plaza.ranks || null);
        setRecordsState("ready");
      } else {
        setRecords(null);
        setPlazaRanks(null);
        setRecordsState("failed");
        try {
          setPlazaMaps(await fetchRelayMaps());
        } catch {
          setPlazaMaps([]);
        }
      }
      if (!playerStats?.class_rank_info) throw new Error("stats");
      setStats(playerStats);
      setPlayer({
        id: hit.id,
        name: playerStats.player_info?.name || hit.name,
      });
    } catch {
      setError("The Tempus profile did not load.");
      setRecordsState("failed");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || /^\d+$/.test(q) || /^7656119\d{10}$/.test(q)) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearchBusy(true);
      searchPlayersAndMaps(q)
        .then((data) => {
          if (cancelled) return;
          const players = ((data as { players?: PlayerHit[] }).players || [])
            .filter((p) => p && typeof p.id === "number" && typeof p.name === "string")
            .slice(0, 12);
          setHits(players);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setSearchBusy(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  async function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchBusy(true);
    setError(null);
    try {
      if (/^\d{1,8}$/.test(q) || /^7656119\d{10}$/.test(q)) {
        const res = await resolveAndSetPlayer(q);
        const name =
          (res.stats as { player_info?: { name?: string } })?.player_info?.name || `Player ${res.id}`;
        await adoptPlayer({ id: res.id, name });
        return;
      }
      const data = (await searchPlayersAndMaps(q)) as { players?: PlayerHit[] };
      const players = (data.players || []).filter(
        (p) => p && typeof p.id === "number" && typeof p.name === "string",
      );
      if (!players.length) {
        setHits([]);
        setError("Tempus returned no players for that name.");
        return;
      }
      const exact = players.filter((p) => p.name.toLowerCase() === q.toLowerCase());
      if (exact.length === 1) {
        await adoptPlayer(exact[0]);
        return;
      }
      setHits(players.slice(0, 12));
      setStatus("Choose the Tempus player.");
    } catch {
      setError("The Tempus player search did not respond.");
    } finally {
      setSearchBusy(false);
    }
  }

  const result = useMemo(() => {
    if (!player || !stats) return null;
    const classId = classKey === "demoman" ? "4" : "3";
    const classRank = stats.class_rank_info?.[classId] || {};
    const completions = stats.pr_stats?.map?.count ?? null;
    const plazaStanding = plazaRanks?.[classKey];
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
    const label = classKey === "demoman" ? "Demoman" : "Soldier";
    const title = titleFromRank(rank).title;
    const source = plazaStanding ? "Tempus Plaza" : "the Tempus profile";

    if (recordsState === "ready" && records && establishedTier(records, classKey) > 0) {
      const selected = selectSuggestions(catalog, {
        jumpClass: classKey,
        goal,
        records,
        plazaMaps,
        maxTier: tierCapChoice,
        tags: selectedTags,
        gap,
        limit: 60,
        includeFinished: showFinished,
      });
      return { kind: "rich" as const, selected, rank, points, title, label, completions, gap, source };
    }

    const band = suggestBand(rank, completions, goal);
    const finished = recordsState === "ready" ? finishedMapNames(records, classKey) : null;
    const maps = catalog
      .filter((map) => {
        if (!showFinished && finished?.[map.name]) return false;
        const tier = classKey === "demoman" ? map.demTier : map.solTier;
        if (!tier) return false;
        return tier >= band.min && tier <= band.max;
      })
      .sort((a, b) => {
        const at = (classKey === "demoman" ? a.demTier : a.solTier) || 99;
        const bt = (classKey === "demoman" ? b.demTier : b.solTier) || 99;
        return at - bt || a.name.localeCompare(b.name);
      })
      .slice(0, 60)
      .map(
        (map): SuggestionItem => ({
          map,
          tier: (classKey === "demoman" ? map.demTier : map.solTier) || 1,
          rating: (classKey === "demoman" ? map.demRating : map.solRating) || 4,
          placement: 15,
          group: "G5",
          points: null,
          tags: [],
          finished: !!finished?.[map.name],
        }),
      );
    return {
      kind: "band" as const,
      selected: {
        established: 0,
        cap: band.max >= 99 ? 10 : band.max,
        tagCounts: {},
        items: maps,
      },
      rank,
      points,
      title,
      label,
      completions,
      band,
      gap,
      source,
    };
  }, [
    player,
    stats,
    classKey,
    goal,
    catalog,
    plazaMaps,
    plazaRanks,
    records,
    recordsState,
    tierCapChoice,
    selectedTags,
    showFinished,
  ]);

  useEffect(() => {
    if (!player || !result) return;
    const { title, label, rank, points, selected, source } = result;
    let sentence = title
      ? `${player.name} is ${title}, ${label}`
      : `${player.name} is ${label}`;
    if (rank) sentence += ` rank ${rank.toLocaleString()}`;
    if (points != null) {
      sentence += ` with ${Math.round(points).toLocaleString()} points on ${source}`;
    }
    sentence += ".";
    if (result.kind === "band") {
      const band = result.band;
      const tierText =
        band.min === band.max
          ? `tier ${band.min}`
          : band.max >= 99
            ? `tier ${band.min} and above`
            : `tiers ${band.min}–${band.max}`;
      sentence += ` Suggested ${tierText}.`;
      setDetail(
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
      const usual = usualGroup(records, classKey);
      let richDetail = `Finished ${label} maps put the comfortable tier at ${selected.established}${
        usual ? `, and the usual group is ${usual}` : ""
      }. Suggestions stay at tier ${selected.cap} and below.`;
      if (goal === "points") {
        richDetail +=
          " Point values use the Tempus Plaza calculator for the usual group on that tier.";
        if (result.gap != null && result.gap > 0) {
          richDetail += ` About ${Math.round(result.gap).toLocaleString()} points remain to the next Plaza rank step.`;
        }
      }
      richDetail += showFinished
        ? " Finished maps stay visible until you hide them."
        : " Finished maps are hidden for this visit.";
      setDetail(richDetail);
    }
    setStatus(sentence);
  }, [player, result, records, classKey, recordsState, showFinished, goal]);

  const tagEntries = useMemo(() => {
    if (!result || result.kind !== "rich") return [];
    return Object.entries(result.selected.tagCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 16);
  }, [result]);

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  const items = result?.selected.items || [];
  const established = result?.selected.established || 0;

  return (
    <div className="surface-dense" style={{ marginTop: "2rem" }}>
      <header className="page-head" style={{ paddingTop: 0 }}>
        <h2 style={{ fontFamily: "var(--font-title)", margin: 0 }}>Recommend</h2>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Practice, step-up, or points goals from Tempus ranks and Plaza finishes.
        </p>
      </header>

      <form className="toolbar" onSubmit={onSearchSubmit} style={{ position: "relative" }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Tempus player by name, ID, or Steam64"
          aria-label="Recommend player search"
          style={{ flex: 1, minWidth: 200 }}
          autoComplete="off"
        />
        <button type="submit" className="btn btn-cta" disabled={searchBusy || busy}>
          {searchBusy || busy ? "…" : "Lookup"}
        </button>
        {hits.length > 0 && (
          <ul className="profile-suggest-list" role="listbox" aria-label="Tempus player matches">
            {hits.map((hit) => (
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

      <div className="seg" style={{ marginTop: "0.75rem" }}>
        <button
          type="button"
          className={`seg-btn${classKey === "soldier" ? " active" : ""}`}
          onClick={() => setClassKey("soldier")}
        >
          Soldier
        </button>
        <button
          type="button"
          className={`seg-btn${classKey === "demoman" ? " active" : ""}`}
          onClick={() => setClassKey("demoman")}
        >
          Demoman
        </button>
      </div>

      {player && (
        <>
          <div className="seg" style={{ marginTop: "0.5rem" }}>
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
                onClick={() => setGoal(id)}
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

          {result?.kind === "rich" && established > 0 && (
            <div className="toolbar" style={{ marginTop: "0.65rem" }}>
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

          {tagEntries.length > 0 && (
            <div className="toolbar" style={{ marginTop: "0.5rem" }}>
              {tagEntries.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  className={`tag-pill${selectedTags.includes(tag) ? " active" : ""}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag} · {count}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <p className="panel" style={{ marginTop: "0.85rem" }}>
        {status}
      </p>
      {detail && (
        <p className="muted" style={{ fontSize: "0.88rem", marginTop: 0 }}>
          {detail}
        </p>
      )}
      {error && <p className="error-box">{error}</p>}

      <div className="card-grid">
        {items.map((item) => (
          <div key={item.map.name} className="map-card">
            <strong>{item.map.name}</strong>
            <div className="muted" style={{ fontSize: "0.85rem", marginTop: "0.35rem" }}>
              T{item.tier} · R{item.rating}
              {item.points != null ? ` · ${formatSuggestPoints(item.points)} pts` : ""}
              {item.group ? ` · ${item.group}` : ""}
              {item.finished ? " · finished" : ""}
            </div>
            {item.tags.length > 0 && (
              <div className="muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                {item.tags.slice(0, 3).join(" · ")}
              </div>
            )}
            <a
              className="btn"
              style={{ marginTop: "0.5rem" }}
              href={`https://tempus2.xyz/maps/${encodeURIComponent(item.map.name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tempus
            </a>
          </div>
        ))}
      </div>
      {player && !items.length && !busy && (
        <p className="muted">No maps match this suggestion.</p>
      )}
    </div>
  );
}
