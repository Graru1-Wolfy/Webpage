import { useEffect, useState } from "react";
import {
  clearProfile,
  formatPoints,
  formatRank,
  getCachedStats,
  loadStoredId,
  plazaPlayerUrl,
  refreshStoredProfile,
  resolveAndSetPlayer,
  subscribeProfile,
  tempusPlayerUrl,
} from "../../lib/profileStore";
import { suggestedMinTierFromRank, titleFromRank } from "../../lib/rankTitles";

type Stats = {
  player_info?: { id?: number; name?: string; steamid?: string };
  class_rank_info?: Record<string, { rank?: number; points?: number; total?: number; title?: string }>;
  rank_info?: { rank?: number; points?: number; total?: number };
};

export function ProfileCard() {
  const [id, setId] = useState<number | null>(() => loadStoredId());
  const [stats, setStats] = useState<Stats | null>(() => (getCachedStats() as Stats) || null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeProfile(() => {
      setId(loadStoredId());
      setStats((getCachedStats() as Stats) || null);
    });
  }, []);

  useEffect(() => {
    if (!loadStoredId()) return;
    setBusy(true);
    refreshStoredProfile()
      .then((res) => {
        if (res) {
          setId(res.id);
          setStats(res.stats as Stats);
        }
      })
      .catch(() => setError("Could not refresh Tempus profile"))
      .finally(() => setBusy(false));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await resolveAndSetPlayer(query);
      setId(res.id);
      setStats(res.stats as Stats);
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setBusy(false);
    }
  }

  const sol = stats?.class_rank_info?.["3"];
  const dem = stats?.class_rank_info?.["4"];
  const overall = stats?.rank_info;
  const name = stats?.player_info?.name;
  const solTitle = titleFromRank(sol?.rank);
  const demTitle = titleFromRank(dem?.rank);
  const overallTitle = titleFromRank(overall?.rank);
  const solSuggest = suggestedMinTierFromRank(sol?.rank);
  const demSuggest = suggestedMinTierFromRank(dem?.rank);

  return (
    <div className="profile-card surface-dense">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <strong>Tempus profile</strong>
        {id != null && (
          <button type="button" className="btn" onClick={() => clearProfile()}>
            Clear
          </button>
        )}
      </div>
      {id != null && stats ? (
        <div>
          <p style={{ margin: "0 0 0.5rem" }}>
            <strong>{name || `Player ${id}`}</strong>{" "}
            <span className="muted">#{id}</span>
            {" · "}
            <span className="text-overall">{overallTitle.title}</span>
          </p>
          <p className="muted" style={{ margin: "0 0 0.35rem", fontSize: "0.9rem" }}>
            <span className="text-sol">
              Sol {solTitle.title} · {formatRank(sol?.rank, sol?.total)} ·{" "}
              {formatPoints(sol?.points)} pts
            </span>
          </p>
          <p className="muted" style={{ margin: "0 0 0.35rem", fontSize: "0.9rem" }}>
            <span className="text-demo">
              Demo {demTitle.title} · {formatRank(dem?.rank, dem?.total)} ·{" "}
              {formatPoints(dem?.points)} pts
            </span>
          </p>
          <p className="muted" style={{ margin: "0 0 0.75rem", fontSize: "0.85rem" }}>
            Suggested tiers: Sol T{solSuggest}+ · Demo T{demSuggest}+
          </p>
          <div className="toolbar">
            <a className="btn" href={tempusPlayerUrl(id)} target="_blank" rel="noopener noreferrer">
              Tempus
            </a>
            <a className="btn" href={plazaPlayerUrl(id)} target="_blank" rel="noopener noreferrer">
              Plaza
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="toolbar">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tempus ID, Steam64, or name (e.g. Mithreum -pp)"
            aria-label="Profile lookup"
            style={{ flex: 1, minWidth: 180 }}
          />
          <button type="submit" className="btn btn-cta" disabled={busy}>
            {busy ? "…" : "Set"}
          </button>
        </form>
      )}
      {error && <p className="error-box" style={{ marginTop: "0.75rem" }}>{error}</p>}
    </div>
  );
}
