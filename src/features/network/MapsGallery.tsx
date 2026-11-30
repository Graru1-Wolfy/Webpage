import { useEffect, useMemo, useState } from "react";
import { getDetailedMaps, getPlayerStats } from "../../lib/tempusClient";
import { fetchRelayMaps } from "../../lib/plazaRelay";
import { plazaMapUrl, resolveMapBackground } from "../../lib/plazaMaps";
import { MapTagFilterModal } from "./MapTagFilterModal";
import { loadStoredId } from "../../lib/profileStore";
import { suggestedMinTierFromRank, titleFromRank } from "../../lib/rankTitles";

type MapRow = {
  name: string;
  id?: number | null;
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
  authors?: string;
  tags: string[];
  completions?: number;
};

type SortKey = "name" | "sol-tier" | "dem-tier" | "newest" | "popular";

function pickTier(tierInfo: Record<string, unknown> | undefined, classId: number) {
  const info = (tierInfo?.[String(classId)] || tierInfo) as
    | { tier?: number; rating?: number }
    | undefined;
  return { tier: info?.tier ?? null, rating: info?.rating ?? null };
}

/**
 * Prefer Tempus detailedList (allowed from github.io). Enrich tags via Plaza relay when
 * the browser is allowed to reach *.workers.dev (NoScript often blocks it).
 */
async function loadMapsCatalog(): Promise<{ maps: MapRow[]; note: string | null }> {
  const detailed = (await getDetailedMaps()) as Array<{
    name: string;
    id?: number;
    authors?: Array<{ name?: string }> | string;
    tier_info?: Record<string, unknown>;
  }>;

  const byName = new Map<string, MapRow>();
  for (const m of detailed) {
    if (!m?.name) continue;
    const sol = pickTier(m.tier_info, 3);
    const dem = pickTier(m.tier_info, 4);
    const authors = Array.isArray(m.authors)
      ? m.authors.map((a) => a.name).filter(Boolean).join(", ")
      : typeof m.authors === "string"
        ? m.authors
        : "Unknown";
    byName.set(m.name, {
      name: m.name,
      id: m.id ?? null,
      solTier: sol.tier,
      demTier: dem.tier,
      solRating: sol.rating,
      demRating: dem.rating,
      authors: authors || "Unknown",
      tags: [],
      completions: 0,
    });
  }

  let note: string | null = null;
  try {
    const plaza = await fetchRelayMaps();
    for (const m of plaza) {
      const row = byName.get(m.name);
      const tags = (m.tags || []).map((t) => t.name).filter(Boolean);
      if (row) {
        row.tags = tags;
        if (m.id != null) row.id = m.id;
        if (m.soldier_tier != null) row.solTier = m.soldier_tier;
        if (m.demoman_tier != null) row.demTier = m.demoman_tier;
        if (m.soldier_rating != null) row.solRating = m.soldier_rating;
        if (m.demoman_rating != null) row.demRating = m.demoman_rating;
      } else {
        byName.set(m.name, {
          name: m.name,
          id: m.id ?? null,
          solTier: m.soldier_tier ?? null,
          demTier: m.demoman_tier ?? null,
          solRating: m.soldier_rating ?? null,
          demRating: m.demoman_rating ?? null,
          authors: "Unknown",
          tags,
          completions: 0,
        });
      }
    }
  } catch {
    note =
      "Plaza tag relay blocked (extensions like NoScript often block *.workers.dev). Showing Tempus catalog; allow confusion-quartz.workers.dev for Plaza tags.";
  }

  return { maps: [...byName.values()], note };
}

export function MapsGallery() {
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [relayNote, setRelayNote] = useState<string | null>(null);
  const [bg, setBg] = useState<Record<string, string>>({});
  const [plazaTags, setPlazaTags] = useState<string[]>([]);
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);

  useEffect(() => {
    setBusy(true);
    setError(null);
    loadMapsCatalog()
      .then(({ maps: list, note }) => {
        setMaps(list);
        setRelayNote(note);
      })
      .catch(() => setError("Could not load Tempus map catalog."))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    const id = loadStoredId();
    if (!id) return;
    getPlayerStats(id)
      .then((stats) => {
        const s = stats as {
          player_info?: { name?: string };
          class_rank_info?: Record<string, { rank?: number; points?: number }>;
        };
        const solRank = s.class_rank_info?.["3"]?.rank;
        const demRank = s.class_rank_info?.["4"]?.rank;
        const name = s.player_info?.name || "Player";
        setSuggestNote(
          `${name} · Sol ${titleFromRank(solRank).title} (suggested T${suggestedMinTierFromRank(solRank)}+) · Demo ${titleFromRank(demRank).title} (suggested T${suggestedMinTierFromRank(demRank)}+)`,
        );
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    let list = maps.filter((m) => {
      if (q && !m.name.toLowerCase().includes(q) && !(m.authors || "").toLowerCase().includes(q)) {
        return false;
      }
      if (plazaTags.length) {
        const have = new Set(m.tags.map((t) => t.toLowerCase()));
        if (!plazaTags.every((t) => have.has(t.toLowerCase()))) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sort === "sol-tier") return (a.solTier || 99) - (b.solTier || 99);
      if (sort === "dem-tier") return (a.demTier || 99) - (b.demTier || 99);
      if (sort === "newest") return (b.id || 0) - (a.id || 0);
      if (sort === "popular") return (b.completions || 0) - (a.completions || 0);
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [maps, query, sort, plazaTags]);

  useEffect(() => {
    let cancelled = false;
    const slice = filtered.slice(0, 60);
    (async () => {
      for (const m of slice) {
        if (cancelled || bg[m.name]) continue;
        const url = await resolveMapBackground(m.name);
        if (!cancelled && url) {
          setBg((prev) => (prev[m.name] ? prev : { ...prev, [m.name]: url }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filtered, bg]);

  const selectedRow = maps.find((m) => m.name === selected) || null;

  return (
    <div className="maps-gallery surface-dense">
      {suggestNote && (
        <p className="maps-suggest muted" style={{ marginTop: 0 }}>
          {suggestNote}
        </p>
      )}

      <div className="maps-toolbar panel">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search maps…"
          aria-label="Search maps"
        />
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="name">Sort: Name</option>
          <option value="sol-tier">Sort: Soldier tier</option>
          <option value="dem-tier">Sort: Demo tier</option>
          <option value="newest">Sort: Newest</option>
        </select>
        <button type="button" className="btn" onClick={() => setTagModal(true)}>
          Filter tags{plazaTags.length ? ` (${plazaTags.length})` : ""}
        </button>
        <span className="muted">{filtered.length} maps</span>
      </div>

      {error && <p className="error-box">{error}</p>}
      {relayNote && !error && <p className="muted">{relayNote}</p>}
      {busy && <p className="muted">Loading maps…</p>}

      <div className="maps-card-grid">
        {filtered.slice(0, 90).map((m) => {
          const url = bg[m.name];
          const style = url
            ? ({ ["--map-bg" as string]: `url("${url}")` } as React.CSSProperties)
            : undefined;
          return (
            <button
              key={m.name}
              type="button"
              className={`plaza-map-card${url ? " has-map-bg" : ""}${selected === m.name ? " selected" : ""}`}
              style={style}
              onClick={() => setSelected(m.name)}
            >
              <span className="plaza-map-overlay">
                <span className="plaza-map-name">{m.name}</span>
                <span className="plaza-map-author">{m.authors}</span>
                <span className="plaza-map-meta">
                  <span className="text-sol">S T{m.solTier ?? "—"} R{m.solRating ?? "—"}</span>
                  <span className="text-demo">D T{m.demTier ?? "—"} R{m.demRating ?? "—"}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {selectedRow && (
        <div className="panel" style={{ marginTop: "1rem" }}>
          <h3 style={{ marginTop: 0 }}>{selectedRow.name}</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            {selectedRow.authors}
            {selectedRow.tags.length ? ` · ${selectedRow.tags.join(", ")}` : ""}
          </p>
          <div className="toolbar">
            <a
              className="btn btn-cta"
              href={`https://tempus2.xyz/maps/${encodeURIComponent(selectedRow.name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tempus
            </a>
            <a
              className="btn"
              href={plazaMapUrl(selectedRow.name, selectedRow.id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Plaza
            </a>
          </div>
        </div>
      )}

      <MapTagFilterModal
        open={tagModal}
        plazaTags={plazaTags}
        onChangePlaza={setPlazaTags}
        onClose={() => setTagModal(false)}
      />
    </div>
  );
}
