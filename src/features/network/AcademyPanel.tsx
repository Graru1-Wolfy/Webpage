import { Fragment, useEffect, useMemo, useState } from "react";
import { publicUrl } from "../../lib/publicUrl";
import { fetchRelayAcademyStatus, type AcademyLiveStatus } from "../../lib/plazaRelay";
import { cmpNum, cmpStr, sortIndicator, toggleSort, type SortDir } from "../../lib/tableSort";
import { ServerRosterExpand } from "./ServerRosterExpand";

type AcademySortKey = "name" | "region" | "map" | "players";

type AcademySeedServer = {
  name: string;
  kind?: string;
  region?: string;
  host: string;
  port: number;
  mapHint?: string;
};

type AcademySeed = {
  site: string;
  cdn: string;
  discord: string;
  notes?: string;
  servers: AcademySeedServer[];
};

const KINDS = ["all", "dedicated", "classic", "rotation", "lounge", "pvp"] as const;

function addressOf(s: AcademySeedServer): string {
  return `${s.host}:${s.port}`;
}

function kindOf(s: AcademySeedServer): string {
  if (s.kind) return s.kind;
  const n = s.name.toLowerCase();
  if (n.includes("pvp")) return "pvp";
  if (n.includes("lounge")) return "lounge";
  if (n.includes("rotation") || n.includes("top picks")) return "rotation";
  if (n.includes("classic") || n.includes("mga")) return "classic";
  if (n.includes("dedicated") || n.includes("공식")) return "dedicated";
  return "other";
}

export function AcademyPanel() {
  const [seed, setSeed] = useState<AcademySeed | null>(null);
  const [liveByAddress, setLiveByAddress] = useState<Map<string, AcademyLiveStatus>>(new Map());
  const [liveNote, setLiveNote] = useState<string | null>(null);
  const [region, setRegion] = useState("all");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [populatedOnly, setPopulatedOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sortKey, setSortKey] = useState<AcademySortKey>("players");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  async function loadAll() {
    setBusy(true);
    setError(null);
    setLiveNote(null);
    try {
      const res = await fetch(publicUrl("data/academy-servers.json"), { cache: "no-store" });
      if (!res.ok) throw new Error("seed");
      const meta = (await res.json()) as AcademySeed;
      if (!meta || !Array.isArray(meta.servers) || meta.servers.length < 3) throw new Error("seed");
      setSeed(meta);

      const addresses = meta.servers.map(addressOf);
      try {
        const live = await fetchRelayAcademyStatus(addresses);
        const map = new Map<string, AcademyLiveStatus>();
        for (const row of live.servers) {
          if (row?.address) map.set(row.address, row);
        }
        setLiveByAddress(map);
        const ok = [...map.values()].filter((s) => !s.unavailable).length;
        setLiveNote(
          live.retrieved
            ? `GameTracker live · ${ok}/${addresses.length} · ${live.retrieved}`
            : `GameTracker live · ${ok}/${addresses.length}`,
        );
      } catch {
        setLiveByAddress(new Map());
        setLiveNote("Unable to get live GameTracker status.");
      }
    } catch {
      setSeed(null);
      setLiveByAddress(new Map());
      setError("Unable to get Jump Academy server directory.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const regions = useMemo(() => {
    if (!seed) return ["all"];
    const set = new Set(seed.servers.map((s) => s.region || "Unknown"));
    return ["all", ...[...set].sort()];
  }, [seed]);

  const filtered = useMemo(() => {
    if (!seed) return [];
    const list = seed.servers.filter((s) => {
      if (region !== "all" && (s.region || "Unknown") !== region) return false;
      if (kind !== "all" && kindOf(s) !== kind) return false;
      const live = liveByAddress.get(addressOf(s));
      if (populatedOnly) {
        if (!live || live.unavailable || !live.online || !(Number(live.players) > 0)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      const la = liveByAddress.get(addressOf(a));
      const lb = liveByAddress.get(addressOf(b));
      if (sortKey === "name") return cmpStr(a.name || "", b.name || "", sortDir);
      if (sortKey === "region") return cmpStr(a.region || "", b.region || "", sortDir);
      if (sortKey === "map") {
        return cmpStr(la?.unavailable ? "" : la?.map || "", lb?.unavailable ? "" : lb?.map || "", sortDir);
      }
      const ao = la && !la.unavailable && la.online ? 1 : 0;
      const bo = lb && !lb.unavailable && lb.online ? 1 : 0;
      if (bo !== ao) return bo - ao;
      return cmpNum(Number(la?.players ?? -1), Number(lb?.players ?? -1), sortDir);
    });
    return list;
  }, [seed, region, kind, populatedOnly, liveByAddress, sortKey, sortDir]);

  const onlinePlayers = useMemo(
    () =>
      filtered.reduce((sum, s) => {
        const live = liveByAddress.get(addressOf(s));
        if (!live || live.unavailable || !live.online) return sum;
        return sum + (Number(live.players) || 0);
      }, 0),
    [filtered, liveByAddress],
  );

  return (
    <div className="surface-dense">
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-title)" }}>Jump Academy Network</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Teaching-first servers — live map, players, and roster from GameTracker when available. Otherwise
          fields show Unable to get.
        </p>
        <div className="toolbar">
          {seed && (
            <>
              <a className="btn btn-cta" href={seed.site} target="_blank" rel="noopener noreferrer">
                jumpacademy.tf
              </a>
              <a className="btn" href={seed.cdn} target="_blank" rel="noopener noreferrer">
                Map CDN
              </a>
              <a className="btn" href={seed.discord} target="_blank" rel="noopener noreferrer">
                Discord
              </a>
            </>
          )}
          <button type="button" className="btn" onClick={() => void loadAll()}>
            Refresh
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}
      {busy && <p className="muted">Loading…</p>}

      <div className="toolbar">
        <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
          {regions.map((r) => (
            <option key={r} value={r}>
              {r === "all" ? "All regions" : r}
            </option>
          ))}
        </select>
        <div className="seg" style={{ marginBottom: 0 }}>
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className={`seg-btn${kind === k ? " active" : ""}`}
              onClick={() => setKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <label className="chip">
          <input
            type="checkbox"
            checked={populatedOnly}
            onChange={(e) => setPopulatedOnly(e.target.checked)}
          />{" "}
          Populated
        </label>
        <span className="muted">
          {filtered.length} servers · {onlinePlayers} players
          {liveNote ? ` · ${liveNote}` : ""}
        </span>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <table className="dense-table">
          <thead>
            <tr>
              {(
                [
                  ["name", "Server"],
                  ["region", "Region"],
                  ["map", "Map"],
                  ["players", "Players"],
                ] as const
              ).map(([key, label]) => (
                <th key={key}>
                  <button
                    type="button"
                    className="table-sort-btn"
                    onClick={() => {
                      const next = toggleSort(sortKey, sortDir, key);
                      setSortKey(next.key);
                      setSortDir(next.dir);
                    }}
                  >
                    {label}
                    {sortIndicator(sortKey === key, sortDir)}
                  </button>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => {
              const addr = addressOf(s);
              const live = liveByAddress.get(addr);
              const unavailable = !live || live.unavailable;
              const connect = `steam://connect/${addr}`;
              const consoleCmd = `connect ${addr}`;
              const open = expanded === addr;
              const mapLabel = unavailable ? "Unable to get" : live.online ? live.map || "—" : "—";
              const playersLabel = unavailable
                ? "Unable to get"
                : live.online
                  ? live.maxPlayers != null
                    ? `${live.players ?? 0}/${live.maxPlayers}`
                    : String(live.players ?? 0)
                  : "Offline";
              return (
                <Fragment key={addr}>
                  <tr
                    className={`server-row${open ? " is-expanded" : ""}`}
                    onClick={() => setExpanded(open ? null : addr)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpanded(open ? null : addr);
                      }
                    }}
                    tabIndex={0}
                    aria-expanded={open}
                  >
                    <td>
                      <span className="server-caret" aria-hidden />
                      {s.name}
                    </td>
                    <td>{s.region || "Unknown"}</td>
                    <td>{mapLabel}</td>
                    <td>{playersLabel}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <a className="btn btn-cta" href={connect}>
                        Join
                      </a>{" "}
                      <button
                        type="button"
                        className="btn"
                        title={consoleCmd}
                        onClick={() => navigator.clipboard?.writeText(consoleCmd)}
                      >
                        Copy
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <ServerRosterExpand
                      mapName={!unavailable && live.online ? live.map || "" : ""}
                      players={unavailable ? null : live.playerList || []}
                      unavailable={unavailable || !live.online}
                      unavailableReason={
                        unavailable
                          ? "Unable to get live status from GameTracker for this server."
                          : "Server appears offline on GameTracker."
                      }
                      colSpan={5}
                    />
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
