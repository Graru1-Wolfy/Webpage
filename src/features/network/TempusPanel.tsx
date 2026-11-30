import { Fragment, useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import {
  connectHost,
  getRanks,
  getServers,
  hasLiveGameInfo,
  livePlayerCount,
  liveRosterPlayers,
  parseServerKind,
  steamConnect,
  type TempusServer,
} from "../../lib/tempusClient";
import { formatPoints, formatRank, getCachedStats, loadStoredId, subscribeProfile } from "../../lib/profileStore";
import { cmpNum, cmpStr, sortIndicator, toggleSort, type SortDir } from "../../lib/tableSort";
import { MapsGallery } from "./MapsGallery";
import { ServerRosterExpand } from "./ServerRosterExpand";
import { titleFromRank } from "../../lib/rankTitles";

type Tab = "servers" | "maps" | "ranks";
type ServerSortKey = "name" | "kind" | "map" | "players";

function parseTab(raw: string | null): Tab {
  if (raw === "maps" || raw === "ranks" || raw === "servers") return raw;
  return "servers";
}

function serverName(s: TempusServer) {
  return s.server_info?.name || s.name || s.title || s.shortname || "Server";
}

function serverMap(s: TempusServer) {
  if (!hasLiveGameInfo(s)) return "Unable to get";
  return s.game_info?.currentMap || s.current_map || s.map || "—";
}

function players(s: TempusServer) {
  if (!hasLiveGameInfo(s)) return "Unable to get";
  const n = s.game_info?.playerCount ?? s.player_count ?? 0;
  const max = s.game_info?.maxPlayers ?? s.max_players;
  return max != null ? `${n}/${max}` : String(n);
}

function playerCount(s: TempusServer) {
  if (!hasLiveGameInfo(s)) return -1;
  return Number(s.game_info?.playerCount ?? s.player_count ?? 0) || 0;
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
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ranks, setRanks] = useState<Array<{ rank?: number; name?: string; points?: number; id?: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [populatedOnly, setPopulatedOnly] = useState(false);
  const [rankBoard, setRankBoard] = useState<3 | 4 | "overall">(3);
  const [sortKey, setSortKey] = useState<ServerSortKey>("players");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [profileId, setProfileId] = useState<number | null>(() => loadStoredId());
  const [profileStats, setProfileStats] = useState(() => getCachedStats() as {
    player_info?: { name?: string };
    class_rank_info?: Record<string, { rank?: number; points?: number; total?: number }>;
    rank_info?: { rank?: number; points?: number; total?: number };
  } | null);

  useEffect(() => {
    return subscribeProfile(() => {
      setProfileId(loadStoredId());
      setProfileStats((getCachedStats() as typeof profileStats) || null);
    });
  }, []);

  async function loadServers() {
    setBusy(true);
    setError(null);
    try {
      setServers(await getServers());
    } catch {
      setError("Unable to get live Tempus server data. Try again or open tempus2.xyz.");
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
    const list = servers
      .filter((s) => !s.server_info?.hidden)
      .filter((s) => {
        const name = serverName(s).toLowerCase();
        const map = serverMap(s).toLowerCase();
        const roster = liveRosterPlayers(s) || [];
        const rosterHit = q && roster.some((p) => p.name.toLowerCase().includes(q));
        if (q && !name.includes(q) && !map.includes(q) && !rosterHit) return false;
        const k = parseServerKind(serverName(s));
        if (kind !== "all" && k !== kind) return false;
        if (populatedOnly && playerCount(s) <= 0) return false;
        return true;
      });

    list.sort((a, b) => {
      if (sortKey === "name") return cmpStr(serverName(a), serverName(b), sortDir);
      if (sortKey === "kind") {
        return cmpStr(parseServerKind(serverName(a)), parseServerKind(serverName(b)), sortDir);
      }
      if (sortKey === "map") return cmpStr(serverMap(a), serverMap(b), sortDir);
      const liveA = hasLiveGameInfo(a) ? 1 : 0;
      const liveB = hasLiveGameInfo(b) ? 1 : 0;
      if (liveB !== liveA) return liveB - liveA;
      return cmpNum(playerCount(a), playerCount(b), sortDir);
    });
    return list;
  }, [servers, query, kind, populatedOnly, sortKey, sortDir]);

  const selfRankRow = useMemo(() => {
    if (!profileId || !profileStats) return null;
    if (rankBoard === "overall") {
      const info = profileStats.rank_info;
      if (typeof info?.rank !== "number") return null;
      return {
        id: profileId,
        name: profileStats.player_info?.name || `Player ${profileId}`,
        rank: info.rank,
        points: info.points,
        total: info.total,
      };
    }
    const info = profileStats.class_rank_info?.[String(rankBoard)];
    if (typeof info?.rank !== "number") return null;
    return {
      id: profileId,
      name: profileStats.player_info?.name || `Player ${profileId}`,
      rank: info.rank,
      points: info.points,
      total: info.total,
    };
  }, [profileId, profileStats, rankBoard]);

  if (hideMapsTab && tab === "maps") {
    return <Navigate to="/maps" replace />;
  }

  const localTabs: Tab[] = hideMapsTab ? ["servers", "ranks"] : ["servers", "maps", "ranks"];

  function onSort(next: ServerSortKey) {
    const toggled = toggleSort(sortKey, sortDir, next);
    setSortKey(toggled.key);
    setSortDir(toggled.dir);
  }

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
              {filteredServers.length} servers · {livePlayerCount(filteredServers)} players · live
            </span>
          </div>
          <div className="panel" style={{ overflowX: "auto" }}>
            <table className="dense-table">
              <thead>
                <tr>
                  {(
                    [
                      ["name", "Server"],
                      ["kind", "Kind"],
                      ["map", "Map"],
                      ["players", "Players"],
                    ] as const
                  ).map(([key, label]) => (
                    <th key={key}>
                      <button type="button" className="table-sort-btn" onClick={() => onSort(key)}>
                        {label}
                        {sortIndicator(sortKey === key, sortDir)}
                      </button>
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredServers.map((s, i) => {
                  const k = parseServerKind(serverName(s));
                  const connect = steamConnect(s);
                  const addr = connectHost(s);
                  const rowKey = addr || String(s.id ?? i);
                  const open = expanded === rowKey;
                  const live = hasLiveGameInfo(s);
                  const mapLabel = serverMap(s);
                  const roster = liveRosterPlayers(s);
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
                          mapLabel={live ? mapLabel : "Unable to get"}
                          players={live ? roster || [] : null}
                          unavailable={!live}
                          unavailableReason="Unable to get live status from Tempus for this server."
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
                {selfRankRow && (
                  <tr className="rank-row-self">
                    <td>{formatRank(selfRankRow.rank, selfRankRow.total)}</td>
                    <td className="muted">{titleFromRank(selfRankRow.rank).title}</td>
                    <td>
                      <a
                        href={`https://tempus2.xyz/players/${selfRankRow.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {selfRankRow.name}
                      </a>
                      <span className="badge" style={{ marginLeft: "0.4rem" }}>
                        you
                      </span>
                    </td>
                    <td>
                      {selfRankRow.points != null
                        ? formatPoints(selfRankRow.points)
                        : "—"}
                    </td>
                  </tr>
                )}
                {ranks.map((p, i) => {
                  const title = titleFromRank(p.rank ?? i + 1).title;
                  const isSelf = profileId != null && p.id === profileId;
                  return (
                    <tr key={p.id ?? i} className={isSelf ? "rank-row-self" : undefined}>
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
          {!selfRankRow && (
            <p className="muted" style={{ fontSize: "0.85rem", marginTop: "0.65rem" }}>
              Lookup a Tempus profile on Home or Maps to pin your rank at the top of this board.
            </p>
          )}
        </>
      )}
    </div>
  );
}
