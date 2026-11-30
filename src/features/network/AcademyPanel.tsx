import { Fragment, useEffect, useMemo, useState } from "react";
import { publicUrl } from "../../lib/publicUrl";
import { cmpStr, sortIndicator, toggleSort, type SortDir } from "../../lib/tableSort";
import { ServerRosterExpand } from "./ServerRosterExpand";

type AcademySortKey = "name" | "region" | "kind";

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
  const [region, setRegion] = useState("all");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sortKey, setSortKey] = useState<AcademySortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function loadSeed() {
    setBusy(true);
    setError(null);
    fetch(publicUrl("data/academy-servers.json"), { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error("seed");
        return (await r.json()) as AcademySeed;
      })
      .then((meta) => {
        if (!meta || !Array.isArray(meta.servers) || meta.servers.length < 3) throw new Error("seed");
        setSeed(meta);
      })
      .catch(() => {
        setSeed(null);
        setError("Unable to get Jump Academy server directory.");
      })
      .finally(() => setBusy(false));
  }

  useEffect(() => {
    loadSeed();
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
      return true;
    });
    list.sort((a, b) => {
      if (sortKey === "region") return cmpStr(a.region || "", b.region || "", sortDir);
      if (sortKey === "kind") return cmpStr(kindOf(a), kindOf(b), sortDir);
      return cmpStr(a.name || "", b.name || "", sortDir);
    });
    return list;
  }, [seed, region, kind, sortKey, sortDir]);

  return (
    <div className="surface-dense">
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-title)" }}>Jump Academy Network</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Directory of teaching-first servers (JA2, Classic + MGA, Sol/Demo rotations, Lounge). Jump Academy
          does not publish a live status API, so map, player count, and roster show as Unable to get.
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
          <button type="button" className="btn" onClick={loadSeed}>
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
        <span className="muted">{filtered.length} servers · live status unavailable</span>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <table className="dense-table">
          <thead>
            <tr>
              {(
                [
                  ["name", "Server"],
                  ["region", "Region"],
                  ["kind", "Kind"],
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
              <th>Map</th>
              <th>Players</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => {
              const addr = addressOf(s);
              const connect = `steam://connect/${addr}`;
              const consoleCmd = `connect ${addr}`;
              const open = expanded === addr;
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
                    <td>{kindOf(s)}</td>
                    <td>Unable to get</td>
                    <td>Unable to get</td>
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
                      mapLabel="Unable to get"
                      players={null}
                      unavailable
                      unavailableReason="Unable to get live Jump Academy status (no public live API)."
                      colSpan={6}
                    />
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {seed?.notes && (
        <p className="muted" style={{ fontSize: "0.82rem", marginTop: "0.75rem" }}>
          {seed.notes}
        </p>
      )}
    </div>
  );
}
