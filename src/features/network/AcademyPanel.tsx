import { Fragment, useEffect, useMemo, useState } from "react";
import { publicUrl } from "../../lib/publicUrl";
import { loadA2sSnapshot, type A2sServerRow, type A2sSnapshot } from "../../lib/a2sSnapshot";
import { cmpNum, cmpStr, sortIndicator, toggleSort, type SortDir } from "../../lib/tableSort";
import { ServerRosterExpand } from "./ServerRosterExpand";

type AcademySortKey = "name" | "region" | "map" | "players";

type AcademySeed = {
  site: string;
  cdn: string;
  discord: string;
};

const KINDS = ["all", "dedicated", "classic", "rotation", "lounge", "pvp"] as const;

function inferKind(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("pvp")) return "pvp";
  if (n.includes("lounge")) return "lounge";
  if (n.includes("rotation") || n.includes("top picks")) return "rotation";
  if (n.includes("classic") || n.includes("mga")) return "classic";
  if (n.includes("dedicated") || n.includes("공식")) return "dedicated";
  return "other";
}

function inferRegion(server: A2sServerRow): string {
  const name = server.name || "";
  const location = server.location || server.country || "";
  const hay = `${name} | ${location}`;
  if (/US\s*East|New York|Atlanta/i.test(hay)) return "US East";
  if (/US\s*Central|Dallas/i.test(hay)) return "US Central";
  if (/US\s*West|Los Angeles/i.test(hay)) return "US West";
  if (/\bEU\b|United Kingdom|London|Frankfurt|Netherlands/i.test(hay)) return "EU";
  if (/\bAU\b|Australia|Sydney/i.test(hay)) return "AU";
  if (/\bAsia\b|Singapore/i.test(hay)) return "Asia";
  if (/\bKOR\b|Korea|Seoul/i.test(hay)) return "KOR";
  return location || "Unknown";
}

function playersLabel(s: A2sServerRow): string {
  if (!s.online) return "Offline";
  const n = Number(s.players ?? 0);
  const max = s.maxPlayers;
  return max != null ? `${n}/${max}` : String(n);
}

export function AcademyPanel() {
  const [snapshot, setSnapshot] = useState<A2sSnapshot | null>(null);
  const [seed, setSeed] = useState<AcademySeed | null>(null);
  const [region, setRegion] = useState("all");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [populatedOnly, setPopulatedOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sortKey, setSortKey] = useState<AcademySortKey>("players");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setBusy(true);
    setError(null);
    Promise.all([
      loadA2sSnapshot("data/jump-academy.json"),
      fetch(publicUrl("data/academy-servers.json"))
        .then(async (r) => (r.ok ? ((await r.json()) as AcademySeed) : null))
        .catch(() => null),
    ])
      .then(([snap, meta]) => {
        if (!snap) throw new Error("snapshot");
        setSnapshot(snap);
        setSeed(meta);
      })
      .catch(() => setError("Could not load Jump Academy Steam A2S snapshot."))
      .finally(() => setBusy(false));
  }, []);

  const regions = useMemo(() => {
    if (!snapshot) return ["all"];
    const set = new Set(snapshot.servers.map(inferRegion));
    return ["all", ...[...set].sort()];
  }, [snapshot]);

  const filtered = useMemo(() => {
    if (!snapshot) return [];
    const list = snapshot.servers.filter((s) => {
      if (region !== "all" && inferRegion(s) !== region) return false;
      if (kind !== "all" && inferKind(s.name) !== kind) return false;
      if (populatedOnly && !(s.online && Number(s.players ?? 0) > 0)) return false;
      return true;
    });
    list.sort((a, b) => {
      if (sortKey === "name") return cmpStr(a.name || "", b.name || "", sortDir);
      if (sortKey === "region") return cmpStr(inferRegion(a), inferRegion(b), sortDir);
      if (sortKey === "map") return cmpStr(a.map || "", b.map || "", sortDir);
      const ao = a.online ? 1 : 0;
      const bo = b.online ? 1 : 0;
      if (bo !== ao) return bo - ao;
      return cmpNum(Number(a.players ?? 0), Number(b.players ?? 0), sortDir);
    });
    return list;
  }, [snapshot, region, kind, populatedOnly, sortKey, sortDir]);

  const onlinePlayers = useMemo(
    () => filtered.reduce((sum, s) => sum + (s.online ? Number(s.players ?? 0) : 0), 0),
    [filtered],
  );

  return (
    <div className="surface-dense">
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-title)" }}>Jump Academy Network</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Teaching-first servers — JA2 dedicated courses, Classic + MGA, Sol/Demo rotations, Lounge.
          Expand a row for the Steam A2S roster and active map.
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
          {snapshot?.retrieved ? ` · A2S ${snapshot.retrieved}` : ""}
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
              const connect = `steam://connect/${s.address}`;
              const consoleCmd = `connect ${s.address}`;
              const open = expanded === s.address;
              const mapLabel = s.online ? s.map || "—" : "—";
              return (
                <Fragment key={s.address}>
                  <tr
                    className={`server-row${open ? " is-expanded" : ""}`}
                    onClick={() => setExpanded(open ? null : s.address)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpanded(open ? null : s.address);
                      }
                    }}
                    tabIndex={0}
                    aria-expanded={open}
                  >
                    <td>
                      <span className="server-caret" aria-hidden />
                      {s.name}
                      {s.password ? (
                        <span className="badge" style={{ marginLeft: "0.4rem" }}>
                          pw
                        </span>
                      ) : null}
                    </td>
                    <td>{inferRegion(s)}</td>
                    <td>{mapLabel}</td>
                    <td>{playersLabel(s)}</td>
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
                      mapLabel={mapLabel}
                      a2s={s}
                      retrieved={snapshot?.retrieved}
                      colSpan={5}
                    />
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {snapshot?.note && (
        <p className="muted" style={{ fontSize: "0.82rem", marginTop: "0.75rem" }}>
          {snapshot.note}
        </p>
      )}
    </div>
  );
}
