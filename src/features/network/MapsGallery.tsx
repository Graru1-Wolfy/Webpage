import { useEffect, useMemo, useState } from "react";
import { PLAZA_API, getPlayerStats } from "../../lib/tempusClient";
import { plazaMapUrl, resolveMapBackground } from "../../lib/plazaMaps";
import { JumpHubTags } from "../../lib/map-tags.js";
import { MapTagFilterModal } from "./MapTagFilterModal";
import { loadStoredId } from "../../lib/profileStore";
import { suggestedMinTierFromRank, titleFromRank } from "../../lib/rankTitles";

type PlazaTag = { id?: number; name: string; color?: string; class?: string };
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

async function fetchPlazaMaps(): Promise<MapRow[]> {
  const res = await fetch(`${PLAZA_API}/maps`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Plaza ${res.status}`);
  const data = (await res.json()) as Array<{
    id?: number;
    name: string;
    soldier_tier?: number;
    demoman_tier?: number;
    soldier_rating?: number;
    demoman_rating?: number;
    soldier_completion_count?: number;
    demoman_completion_count?: number;
    tags?: PlazaTag[];
    authors?: Array<{ name?: string }>;
  }>;
  return data.map((m) => ({
    name: m.name,
    id: m.id ?? null,
    solTier: m.soldier_tier ?? null,
    demTier: m.demoman_tier ?? null,
    solRating: m.soldier_rating ?? null,
    demRating: m.demoman_rating ?? null,
    authors: (m.authors || []).map((a) => a.name).filter(Boolean).join(", ") || "Unknown",
    tags: (m.tags || []).map((t) => t.name).filter(Boolean),
    completions:
      Number(m.soldier_completion_count || 0) + Number(m.demoman_completion_count || 0),
  }));
}

export function MapsGallery() {
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("popular");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bg, setBg] = useState<Record<string, string>>({});
  const [plazaTags, setPlazaTags] = useState<string[]>([]);
  const [localTags, setLocalTags] = useState<string[]>([]);
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);

  useEffect(() => {
    setBusy(true);
    fetchPlazaMaps()
      .then(setMaps)
      .catch(() => setError("Could not load Plaza maps. Check api.tempusplaza.com."))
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
        const solTitle = titleFromRank(solRank);
        const demTitle = titleFromRank(demRank);
        const name = s.player_info?.name || "Player";
        setSuggestNote(
          `${name} · Sol ${solTitle.title} (suggested T${suggestedMinTierFromRank(solRank)}+) · Demo ${demTitle.title} (suggested T${suggestedMinTierFromRank(demRank)}+)`,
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
      if (localTags.length && !JumpHubTags.mapHasTags(m.name, localTags)) return false;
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
  }, [maps, query, sort, localTags, plazaTags]);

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

  const activeTagCount = plazaTags.length + localTags.length;
  const selectedRow = maps.find((m) => m.name === selected) || null;

  return (
    <div className="maps-gallery surface-dense">
      <header className="maps-gallery-head">
        <h2 className="maps-gallery-title">Maps</h2>
        {suggestNote && <p className="maps-suggest muted">{suggestNote}</p>}
      </header>

      <div className="maps-toolbar panel">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search maps…"
          aria-label="Search maps"
        />
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="popular">Sort: Popular</option>
          <option value="name">Sort: Name</option>
          <option value="sol-tier">Sort: Soldier tier</option>
          <option value="dem-tier">Sort: Demo tier</option>
          <option value="newest">Sort: Newest</option>
        </select>
        <button type="button" className="btn" onClick={() => setTagModal(true)}>
          Filter tags{activeTagCount ? ` (${activeTagCount})` : ""}
        </button>
        <span className="muted">{filtered.length} maps</span>
      </div>

      {error && <p className="error-box">{error}</p>}
      {busy && <p className="muted">Loading Plaza maps…</p>}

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
            <button
              type="button"
              className="btn"
              onClick={() => {
                JumpHubTags.addTag(selectedRow.name, "favorite");
                setLocalTags((t) => [...t]);
              }}
            >
              ★ Favorite
            </button>
          </div>
        </div>
      )}

      <MapTagFilterModal
        open={tagModal}
        plazaTags={plazaTags}
        localTags={localTags}
        onChangePlaza={setPlazaTags}
        onChangeLocal={setLocalTags}
        onClose={() => setTagModal(false)}
      />
    </div>
  );
}
