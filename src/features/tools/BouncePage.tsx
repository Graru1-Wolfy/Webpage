import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_FILTERS,
  DEFAULT_PREFS,
  PREF_GROUPS,
  filterAndRank,
  loadFilters,
  loadPrefs,
  parseHeightQuery,
  saveFilters,
  savePrefs,
  type BounceFilters,
  type BounceSetup,
  type PrefState,
} from "../../lib/bounceLogic";
import { bouncePhysicsTip } from "../../lib/physics-notes.js";
import { lisToHubSetup, loadLisHeight, normalizeLisHeight } from "../../lib/lis-db.js";
import { publicUrl } from "../../lib/publicUrl";

export function BouncePage() {
  const [seedSetups, setSeedSetups] = useState<BounceSetup[]>([]);
  const [lisSetups, setLisSetups] = useState<BounceSetup[]>([]);
  const [lisStatus, setLisStatus] = useState<"idle" | "loading" | "ready" | "empty" | "error">("idle");
  const [prefs, setPrefs] = useState(loadPrefs);
  const [filters, setFilters] = useState<BounceFilters>(loadFilters);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<BounceSetup | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(publicUrl("data/bounce-setups.json"))
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then((data) => setSeedSetups(Array.isArray(data) ? data : data.setups || []))
      .catch(() => setError("Could not load bounce setups."));
  }, []);

  useEffect(() => {
    const h = parseHeightQuery(query);
    if (h == null) {
      setLisSetups([]);
      setLisStatus("idle");
      return;
    }
    const height = normalizeLisHeight(h);
    if (height == null) return;
    let cancelled = false;
    setLisStatus("loading");
    loadLisHeight(height)
      .then((rows: unknown[]) => {
        if (cancelled) return;
        const mapped = (rows || []).map((raw) => lisToHubSetup(raw, height) as BounceSetup);
        setLisSetups(mapped);
        setLisStatus(mapped.length ? "ready" : "empty");
      })
      .catch(() => {
        if (!cancelled) {
          setLisSetups([]);
          setLisStatus("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  const setups = lisSetups.length ? [...lisSetups, ...seedSetups] : seedSetups;

  const ranked = useMemo(
    () => filterAndRank(setups, query, prefs, filters).slice(0, 40),
    [setups, query, prefs, filters],
  );

  function cyclePref(key: string) {
    const order: PrefState[] = ["yes", "neutral", "no"];
    const cur = prefs[key] || "neutral";
    const next = order[(order.indexOf(cur) + 1) % order.length];
    const updated = { ...prefs, [key]: next };
    setPrefs(updated);
    savePrefs(updated);
  }

  function updateFilters(patch: Partial<BounceFilters>) {
    const next = {
      ...filters,
      ...patch,
      flags: { ...filters.flags, ...(patch.flags || {}) },
    };
    setFilters(next);
    saveFilters(next);
  }

  return (
    <div className="surface-dense">
      <header className="page-head">
        <h1>Bounce</h1>
        <p>Preference-ranked setups. Search a height like <code>256</code> or <code>h256</code>.</p>
      </header>
      <p className="panel muted" style={{ fontSize: "0.88rem" }}>
        {bouncePhysicsTip()}
      </p>
      {error && <p className="error-box">{error}</p>}
      {lisStatus === "loading" && <p className="muted">Loading Fancy BCheck LIS height shard…</p>}
      {lisStatus === "ready" && (
        <p className="muted">Merged {lisSetups.length} LIS setups for this height.</p>
      )}
      {lisStatus === "error" && (
        <p className="error-box">LIS shard unavailable — showing seed catalog only.</p>
      )}

      <div className="toolbar">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or height…"
          style={{ flex: 1, minWidth: 160 }}
        />
        <select
          value={filters.weapon}
          onChange={(e) => updateFilters({ weapon: e.target.value })}
        >
          <option value="all">All weapons</option>
          <option value="stock">Stock</option>
          <option value="original">Original</option>
          <option value="beggars">Beggar&apos;s</option>
          <option value="mangler">Mangler</option>
        </select>
        <select value={filters.type} onChange={(e) => updateFilters({ type: e.target.value })}>
          <option value="all">All types</option>
          <option value="bounce">Bounce</option>
          <option value="bhop">Bhop</option>
          <option value="jb">Jumpbug</option>
        </select>
      </div>

      <div className="toolbar">
        {Object.keys(DEFAULT_FILTERS.flags).map((flag) => (
          <button
            key={flag}
            type="button"
            className={`chip${filters.flags[flag] ? " active" : ""}`}
            onClick={() =>
              updateFilters({ flags: { ...filters.flags, [flag]: !filters.flags[flag] } })
            }
          >
            {flag}
          </button>
        ))}
      </div>

      <details className="panel" style={{ marginBottom: "1rem" }}>
        <summary>Preferences (yes / neutral / no)</summary>
        {PREF_GROUPS.map((g) => (
          <div key={g.name} style={{ marginTop: "0.75rem" }}>
            <strong>{g.name}</strong>
            <div className="toolbar">
              {g.prefs.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="chip"
                  onClick={() => cyclePref(p.key)}
                >
                  {p.label}: {prefs[p.key] || DEFAULT_PREFS[p.key]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </details>

      <div className="card-grid">
        {ranked.map(({ setup, score, heightDelta }) => (
          <button
            key={setup.id}
            type="button"
            className={`map-card${selected?.id === setup.id ? " selected" : ""}`}
            onClick={() => setSelected(setup)}
            style={{ textAlign: "left", cursor: "pointer", color: "inherit" }}
          >
            <strong>{setup.name}</strong>
            <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.35rem" }}>
              score {score}
              {setup.height != null ? ` · h${setup.height}` : ""}
              {heightDelta != null ? ` · Δ${heightDelta}` : ""}
              {" · "}
              {setup.weapon || "any"} / {setup.type || "bounce"}
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <div className="panel" style={{ marginTop: "1rem" }}>
          <h3 style={{ marginTop: 0 }}>{selected.name}</h3>
          <p className="muted">{selected.notes}</p>
          {selected.steps?.length ? (
            <ol>
              {selected.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          ) : null}
          {selected.binds?.length ? (
            <pre
              style={{
                background: "var(--bg-elev)",
                padding: "0.75rem",
                borderRadius: "8px",
                overflow: "auto",
              }}
            >
              {selected.binds.join("\n")}
            </pre>
          ) : null}
          <a
            className="btn"
            href="https://bjorn-martinsson.github.io/Fancy-BCheck/index.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            Fancy BCheck
          </a>
        </div>
      )}
    </div>
  );
}
