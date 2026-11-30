import { useEffect, useMemo, useState } from "react";
import { getDetailedMaps, getPlayerStats, pickClassDifficulty } from "../../lib/tempusClient";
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
    rating_info?: Record<string, unknown>;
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

async function resolveBackgroundsLimited(
  names: string[],
  concurrency: number,
  onHit: (name: string, url: string) => void,
  cancelled: () => boolean,
) {
  let index = 0;
  async function worker() {
    while (index < names.length) {
      if (cancelled()) return;
      const name = names[index++];
      const url = await resolveMapBackground(name);
      if (cancelled()) return;
      if (url) onHit(name, url);
    }
  }
  const n = Math.max(1, Math.min(concurrency, names.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
}

export function MapsGallery() {
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [relayNote, setRelayNote] = useState<string | null>(null);
  const [bg, setBg] = useState<Record<string, string>>({});
  const [plazaTags, setPlazaTags] = useState<string[]>([]);
  const [tagModal, setTagModal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [solTiers, setSolTiers] = useState<number[]>([]);
  const [demTiers, setDemTiers] = useState<number[]>([]);
  const [solRatings, setSolRatings] = useState<number[]>([]);
  const [demRatings, setDemRatings] = useState<number[]>([]);
  const [wantSol, setWantSol] = useState(false);
  const [wantDemo, setWantDemo] = useState(false);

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
    return maps.filter((m) => {
      if (q && !m.name.toLowerCase().includes(q) && !(m.authors || "").toLowerCase().includes(q)) {
        return false;
      }
      if (!matchesTier(m.solTier, solTiers)) return false;
      if (!matchesTier(m.demTier, demTiers)) return false;
      if (!matchesRating(m.solRating, solRatings)) return false;
      if (!matchesRating(m.demRating, demRatings)) return false;
      if (wantSol && !(m.solTier != null && m.solTier > 0)) return false;
      if (wantDemo && !(m.demTier != null && m.demTier > 0)) return false;
      if (plazaTags.length) {
        const have = new Set(m.tags.map((t) => t.toLowerCase()));
        if (!plazaTags.every((t) => have.has(t.toLowerCase()))) return false;
      }
      return true;
    });
  }, [maps, query, solTiers, demTiers, solRatings, demRatings, wantSol, wantDemo, plazaTags]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(0);
  }, [query, solTiers, demTiers, solRatings, demRatings, wantSol, wantDemo, plazaTags]);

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
    // Intentionally only re-run when the visible page set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageItems]);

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

  const selectedRow = maps.find((m) => m.name === selected) || null;

  return (
    <div className="maps-gallery surface-dense">
      {suggestNote && (
        <p className="maps-suggest muted" style={{ marginTop: 0 }}>
          {suggestNote}
        </p>
      )}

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
