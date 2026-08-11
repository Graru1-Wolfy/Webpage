import { useEffect, useMemo, useState } from "react";
import {
  formatDuration,
  getDetailedMaps,
  getMapOverview,
  getRanks,
  getServers,
  livePlayerCount,
  parseServerKind,
  steamConnect,
  type TempusServer,
} from "../../lib/tempusClient";
import { JumpHubTags } from "../../lib/map-tags.js";

type Tab = "servers" | "maps" | "ranks";

type MapRow = {
  name: string;
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
};

function serverName(s: TempusServer) {
  return s.server_info?.name || s.name || s.title || s.shortname || "Server";
}

function serverMap(s: TempusServer) {
  return s.game_info?.currentMap || s.current_map || s.map || "—";
}

function players(s: TempusServer) {
  const n = s.game_info?.playerCount ?? s.player_count ?? 0;
  const max = s.game_info?.maxPlayers ?? s.max_players;
  return max != null ? `${n}/${max}` : String(n);
}

export function TempusPanel() {
  const [tab, setTab] = useState<Tab>("servers");
  const [servers, setServers] = useState<TempusServer[]>([]);
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [ranks, setRanks] = useState<Array<{ rank?: number; name?: string; points?: number; id?: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [populatedOnly, setPopulatedOnly] = useState(false);
  const [rankBoard, setRankBoard] = useState<3 | 4 | "overall">(3);
  const [selectedMap, setSelectedMap] = useState<string | null>(null);
  const [overview, setOverview] = useState<unknown>(null);
  const [tagFilter, setTagFilter] = useState<string[]>([]);

  async function loadServers() {
    setBusy(true);
    setError(null);
    try {
      setServers(await getServers());
    } catch {
      setError("Could not reach Tempus servers API. Try again or open tempus2.xyz.");
    } finally {
      setBusy(false);
    }
  }

  async function loadMaps() {
    setBusy(true);
    setError(null);
    try {
      const data = (await getDetailedMaps()) as Array<{
        name: string;
        tier_info?: Record<string, { tier?: number; rating?: number }>;
      }>;
      setMaps(
        data.map((m) => ({
          name: m.name,
          solTier: m.tier_info?.["3"]?.tier ?? null,
          demTier: m.tier_info?.["4"]?.tier ?? null,
          solRating: m.tier_info?.["3"]?.rating ?? null,
          demRating: m.tier_info?.["4"]?.rating ?? null,
        })),
      );
    } catch {
      setError("Could not load Tempus maps.");
    } finally {
      setBusy(false);
    }
  }

  async function loadRanks(board = rankBoard) {
    setBusy(true);
    setError(null);
    try {
      const data = (await getRanks(board, 0)) as {
        players?: Array<{ rank?: number; name?: string; points?: number; id?: number }>;
        rankinfo?: Array<{ rank?: number; name?: string; points?: number; id?: number }>;
      };
      setRanks(data.players || data.rankinfo || []);
    } catch {
      setError("Could not load ranks.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (tab === "servers") loadServers();
    if (tab === "maps") loadMaps();
    if (tab === "ranks") loadRanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, rankBoard]);

  const filteredServers = useMemo(() => {
    const q = query.toLowerCase();
    return servers
      .filter((s) => s.game_info && !s.server_info?.hidden)
      .filter((s) => {
        const name = serverName(s).toLowerCase();
        const map = serverMap(s).toLowerCase();
        if (q && !name.includes(q) && !map.includes(q)) return false;
        const k = parseServerKind(serverName(s));
        if (kind !== "all" && k !== kind) return false;
        if (populatedOnly) {
          const n = Number(s.game_info?.playerCount ?? s.player_count ?? 0);
          if (n <= 0) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.game_info?.playerCount ?? 0) - Number(a.game_info?.playerCount ?? 0),
      );
  }, [servers, query, kind, populatedOnly]);

  const filteredMaps = useMemo(() => {
    const q = query.toLowerCase();
    return maps.filter((m) => {
      if (q && !m.name.toLowerCase().includes(q)) return false;
      if (tagFilter.length && !JumpHubTags.mapHasTags(m.name, tagFilter)) return false;
      return true;
    });
  }, [maps, query, tagFilter]);

  async function openMap(name: string) {
    setSelectedMap(name);
    setOverview(null);
    try {
      setOverview(await getMapOverview(name));
    } catch {
      setOverview({ error: true });
    }
  }

  function exportTags() {
    const blob = new Blob([JumpHubTags.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jumphub-map-tags.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="surface-dense">
      <div className="seg" role="tablist">
        {(["servers", "maps", "ranks"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            className={`seg-btn${tab === t ? " active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {error && <p className="error-box">{error}</p>}
      {busy && <p className="muted">Loading…</p>}

      {tab === "servers" && (
        <>
          <div className="toolbar">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter servers / maps"
            />
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="all">All kinds</option>
              <option value="beginner">Beginner</option>
              <option value="rank">Rank</option>
              <option value="open">Open</option>
            </select>
            <label className="chip">
              <input
                type="checkbox"
                checked={populatedOnly}
                onChange={(e) => setPopulatedOnly(e.target.checked)}
              />{" "}
              Populated
            </label>
            <button type="button" className="btn" onClick={loadServers}>
              Refresh
            </button>
            <span className="muted">
              {filteredServers.length} servers · {livePlayerCount(filteredServers)} players
            </span>
          </div>
          <div className="panel" style={{ overflowX: "auto" }}>
            <table className="dense-table">
              <thead>
                <tr>
                  <th>Server</th>
                  <th>Kind</th>
                  <th>Map</th>
                  <th>Players</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredServers.map((s, i) => {
                  const k = parseServerKind(serverName(s));
                  const connect = steamConnect(s);
                  return (
                    <tr key={String(s.id ?? i)}>
                      <td>{serverName(s)}</td>
                      <td className={`kind-${k}`}>{k}</td>
                      <td>{serverMap(s)}</td>
                      <td>{players(s)}</td>
                      <td>
                        {connect && (
                          <a className="btn btn-cta" href={connect}>
                            Join
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "maps" && (
        <>
          <div className="toolbar">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search maps"
            />
            <button type="button" className="btn" onClick={exportTags}>
              Export tags
            </button>
            <label className="btn">
              Import tags
              <input
                type="file"
                accept="application/json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    JumpHubTags.importJson(await file.text());
                    setTagFilter([...tagFilter]);
                  } catch {
                    setError("Invalid tag file");
                  }
                }}
              />
            </label>
            {JumpHubTags.SUGGESTED.slice(0, 8).map((tag: string) => (
              <button
                key={tag}
                type="button"
                className={`chip${tagFilter.includes(tag) ? " active" : ""}`}
                onClick={() =>
                  setTagFilter((prev) =>
                    prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                  )
                }
              >
                {tag}
              </button>
            ))}
          </div>
          <div className="card-grid">
            {filteredMaps.slice(0, 60).map((m) => (
              <button
                key={m.name}
                type="button"
                className={`map-card${selectedMap === m.name ? " selected" : ""}`}
                onClick={() => openMap(m.name)}
                style={{ textAlign: "left", cursor: "pointer", color: "inherit" }}
              >
                <strong>{m.name}</strong>
                <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.35rem" }}>
                  <span className="text-sol">S T{m.solTier ?? "—"}</span>
                  {" · "}
                  <span className="text-demo">D T{m.demTier ?? "—"}</span>
                </div>
                <div className="toolbar" style={{ marginTop: "0.5rem", marginBottom: 0 }}>
                  <button
                    type="button"
                    className="chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      JumpHubTags.addTag(m.name, "favorite");
                      setTagFilter((t) => [...t]);
                    }}
                  >
                    ★ tag
                  </button>
                </div>
              </button>
            ))}
          </div>
          {selectedMap && (
            <div className="panel" style={{ marginTop: "1rem" }}>
              <h3 style={{ marginTop: 0 }}>{selectedMap}</h3>
              {overview && typeof overview === "object" && !(overview as { error?: boolean }).error ? (
                <MapOverviewView data={overview as Record<string, unknown>} />
              ) : (
                <p className="muted">Loading overview…</p>
              )}
              <a
                className="btn"
                href={`https://tempus2.xyz/maps/${encodeURIComponent(selectedMap)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open on Tempus
              </a>
            </div>
          )}
        </>
      )}

      {tab === "ranks" && (
        <>
          <div className="seg">
            {(
              [
                [3, "Soldier"],
                [4, "Demo"],
                ["overall", "Overall"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={String(id)}
                type="button"
                className={`seg-btn${rankBoard === id ? " active" : ""}`}
                onClick={() => setRankBoard(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="panel" style={{ overflowX: "auto" }}>
            <table className="dense-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {ranks.map((p, i) => (
                  <tr key={p.id ?? i}>
                    <td>{p.rank ?? i + 1}</td>
                    <td>
                      {p.id != null ? (
                        <a
                          href={`https://tempus2.xyz/players/${p.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {p.name || p.id}
                        </a>
                      ) : (
                        p.name
                      )}
                    </td>
                    <td>{p.points != null ? Math.round(Number(p.points)).toLocaleString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function MapOverviewView({ data }: { data: Record<string, unknown> }) {
  const zones = (data.zones || data) as Record<string, unknown>;
  const mapInfo = (data.map_info || data) as { name?: string };
  const soldier = (zones as { soldier?: { duration?: number; name?: string } }).soldier
    || (data as { soldier?: { duration?: number; name?: string } }).soldier;
  const demoman = (zones as { demoman?: { duration?: number; name?: string } }).demoman
    || (data as { demoman?: { duration?: number; name?: string } }).demoman;

  return (
    <div className="muted" style={{ fontSize: "0.9rem", marginBottom: "0.75rem" }}>
      <div>{mapInfo.name || "Map overview"}</div>
      {soldier && (
        <div className="text-sol">
          Sol WR {formatDuration(soldier.duration)} {soldier.name ? `· ${soldier.name}` : ""}
        </div>
      )}
      {demoman && (
        <div className="text-demo">
          Demo WR {formatDuration(demoman.duration)} {demoman.name ? `· ${demoman.name}` : ""}
        </div>
      )}
      {!soldier && !demoman && <div>Open Tempus for full WR / video / completions.</div>}
    </div>
  );
}
