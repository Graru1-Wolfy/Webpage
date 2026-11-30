import { useEffect, useState, type FormEvent } from "react";
import { searchPlayersAndMaps } from "../../lib/tempusClient";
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

type PlayerHit = { id: number; name: string };

export function ProfileCard() {
  const [id, setId] = useState<number | null>(() => loadStoredId());
  const [stats, setStats] = useState<Stats | null>(() => (getCachedStats() as Stats) || null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchBusy, setSearchBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeProfile(() => {
      setId(loadStoredId());
      setStats((getCachedStats() as Stats) || null);
    });
    return () => {
      unsubscribe();
    };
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

  useEffect(() => {
    if (id != null) {
      setHits([]);
      return;
    }
    const q = query.trim();
    if (q.length < 2 || /^\d+$/.test(q) || /^7656119\d{10}$/.test(q) || /^STEAM_/i.test(q)) {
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
  }, [query, id]);

  async function adopt(raw: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await resolveAndSetPlayer(raw);
      setId(res.id);
      setStats(res.stats as Stats);
      setQuery("");
      setHits([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    if (/^\d{1,8}$/.test(q) || /^7656119\d{10}$/.test(q) || /^STEAM_/i.test(q)) {
      await adopt(q);
      return;
    }

    setBusy(true);
    setError(null);
    try {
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
        await adopt(String(exact[0].id));
        return;
      }
      setHits(players.slice(0, 12));
      setError(null);
    } catch {
      setError("The Tempus player search did not respond.");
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
        <form onSubmit={onSubmit} className="toolbar" style={{ position: "relative" }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tempus ID, Steam64, or name"
            aria-label="Profile lookup"
            style={{ flex: 1, minWidth: 180 }}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-cta" disabled={busy || searchBusy}>
            {busy || searchBusy ? "…" : "Set"}
          </button>
          {hits.length > 0 && (
            <ul className="profile-suggest-list" role="listbox" aria-label="Tempus player matches">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    className="profile-suggest-item"
                    onClick={() => void adopt(String(hit.id))}
                  >
                    <strong>{hit.name}</strong>
                    <span className="muted">#{hit.id}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
      {error && <p className="error-box" style={{ marginTop: "0.75rem" }}>{error}</p>}
      {id == null && hits.length > 1 && !error && (
        <p className="muted" style={{ marginTop: "0.5rem", fontSize: "0.85rem" }}>
          Choose the Tempus player.
        </p>
      )}
    </div>
  );
}
