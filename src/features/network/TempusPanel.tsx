import { Fragment, useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import {
  connectHost,
  getRanks,
  getServers,
  livePlayerCount,
  parseServerKind,
  steamConnect,
  type TempusServer,
} from "../../lib/tempusClient";
import { a2sByAddress, loadA2sSnapshot, type A2sSnapshot } from "../../lib/a2sSnapshot";
import { MapsGallery } from "./MapsGallery";
import { ServerRosterExpand } from "./ServerRosterExpand";
import { titleFromRank } from "../../lib/rankTitles";

type Tab = "servers" | "maps" | "ranks";

function parseTab(raw: string | null): Tab {
  if (raw === "maps" || raw === "ranks" || raw === "servers") return raw;
  return "servers";
}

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

type Props = {
  /** When true, Maps is a primary route (/maps) — hide the nested Maps tab. */
  hideMapsTab?: boolean;
};

export function TempusPanel({ hideMapsTab = false }: Props) {
  const [params, setParams] = useSearchParams();
  const tab = parseTab(params.get("tab"));
  const setTab = (next: Tab) => {
    const nextParams = new URLSearchParams(params);
    if (next === "servers") nextParams.delete("tab");
    else nextParams.set("tab", next);
    setParams(nextParams, { replace: true });
  };
  const [servers, setServers] = useState<TempusServer[]>([]);
  const [a2sSnap, setA2sSnap] = useState<A2sSnapshot | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ranks, setRanks] = useState<Array<{ rank?: number; name?: string; points?: number; id?: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [populatedOnly, setPopulatedOnly] = useState(false);
  const [rankBoard, setRankBoard] = useState<3 | 4 | "overall">(3);

  const a2sMap = useMemo(() => a2sByAddress(a2sSnap), [a2sSnap]);

  async function loadServers() {
    setBusy(true);
    setError(null);
    try {
      const [list, snap] = await Promise.all([getServers(), loadA2sSnapshot("data/tempus-a2s.json")]);
      setServers(list);
      setA2sSnap(snap);
    } catch {
      setError("Could not reach Tempus servers API. Try again or open tempus2.xyz.");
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
    setError(null);
    if (tab === "servers") loadServers();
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
        const addr = connectHost(s) || "";
        const roster = a2sMap.get(addr);
        const rosterHit =
          q &&
          roster?.playerList?.some((p) => p.name.toLowerCase().includes(q));
        if (q && !name.includes(q) && !map.includes(q) && !rosterHit) return false;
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
  }, [servers, query, kind, populatedOnly, a2sMap]);

  if (hideMapsTab && tab === "maps") {
    return <Navigate to="/maps" replace />;
  }

  const localTabs: Tab[] = hideMapsTab ? ["servers", "ranks"] : ["servers", "maps", "ranks"];

  return (
    <div className="surface-dense">
      <div className="seg" role="tablist" aria-label="Tempus section">
        {localTabs.map((t) => (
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

      {error && tab !== "maps" && <p className="error-box">{error}</p>}
      {busy && tab !== "maps" && <p className="muted">Loading…</p>}

      {tab === "servers" && (
        <>
          <div className="toolbar">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter servers / maps / players"
              aria-label="Filter servers"
            />
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Server kind">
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
              {a2sSnap?.retrieved ? ` · A2S ${a2sSnap.retrieved}` : ""}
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
                  const addr = connectHost(s);
                  const rowKey = addr || String(s.id ?? i);
                  const a2s = addr ? a2sMap.get(addr) : undefined;
                  const open = expanded === rowKey;
                  const mapLabel = serverMap(s) !== "—" ? serverMap(s) : a2s?.map || "—";
                  return (
                    <Fragment key={rowKey}>
                      <tr
                        className={`server-row${open ? " is-expanded" : ""}`}
                        onClick={() => setExpanded(open ? null : rowKey)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setExpanded(open ? null : rowKey);
                          }
                        }}
                        tabIndex={0}
                        aria-expanded={open}
                      >
                        <td>
                          <span className="server-caret" aria-hidden />
                          {serverName(s)}
                          {a2s?.password ? (
                            <span className="badge" style={{ marginLeft: "0.4rem" }}>
                              pw
                            </span>
                          ) : null}
                        </td>
                        <td className={`kind-${k}`}>{k}</td>
                        <td>{mapLabel}</td>
                        <td>{players(s)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {connect && (
                            <a className="btn btn-cta" href={connect}>
                              Join
                            </a>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <ServerRosterExpand
                          mapLabel={mapLabel}
                          a2s={a2s}
                          retrieved={a2sSnap?.retrieved}
                          colSpan={5}
                        />
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "maps" && !hideMapsTab && <MapsGallery />}

      {tab === "ranks" && (
        <>
          <div className="seg" role="tablist" aria-label="Rank board">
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
                  <th>Title</th>
                  <th>Player</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {ranks.map((p, i) => {
                  const title = titleFromRank(p.rank ?? i + 1).title;
                  return (
                    <tr key={p.id ?? i}>
                      <td>{p.rank ?? i + 1}</td>
                      <td className="muted">{title}</td>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
