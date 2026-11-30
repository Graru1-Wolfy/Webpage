import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { publicUrl } from "../../lib/publicUrl";

type AcademyServer = {
  name: string;
  kind: string;
  region: string;
  host: string;
  port: number;
  mapHint?: string;
};

type AcademyData = {
  site: string;
  cdn: string;
  discord: string;
  notes: string;
  servers: AcademyServer[];
};

const KINDS = ["all", "dedicated", "classic", "rotation", "lounge", "pvp"];

export function AcademyPanel() {
  const [data, setData] = useState<AcademyData | null>(null);
  const [region, setRegion] = useState("all");
  const [kind, setKind] = useState("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(publicUrl("data/academy-servers.json"))
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then(setData)
      .catch(() => setError("Could not load Academy server seed list."));
  }, []);

  const regions = useMemo(() => {
    if (!data) return [];
    return ["all", ...new Set(data.servers.map((s) => s.region))];
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.servers.filter((s) => {
      if (region !== "all" && s.region !== region) return false;
      if (kind !== "all" && s.kind !== kind) return false;
      return true;
    });
  }, [data, region, kind]);

  return (
    <div className="surface-dense">
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-title)" }}>Jump Academy Network</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Teaching-first servers — JA2 dedicated courses, Classic + MGA, Sol/Demo rotations, Lounge.
          Say hi to JumpBOT in spawn. Unofficial listing; join via official site when unsure.
        </p>
        <div className="toolbar">
          {data && (
            <>
              <a className="btn btn-cta" href={data.site} target="_blank" rel="noopener noreferrer">
                jumpacademy.tf
              </a>
              <a className="btn" href={data.cdn} target="_blank" rel="noopener noreferrer">
                Map CDN
              </a>
              <a className="btn" href={data.discord} target="_blank" rel="noopener noreferrer">
                Discord
              </a>
            </>
          )}
          <Link className="btn" to="/learn">
            Learn paths
          </Link>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="toolbar">
        <select value={region} onChange={(e) => setRegion(e.target.value)}>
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
        <span className="muted">{filtered.length} servers</span>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <table className="dense-table">
          <thead>
            <tr>
              <th>Server</th>
              <th>Kind</th>
              <th>Region</th>
              <th>Hint</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => {
              const connect = `steam://connect/${s.host}:${s.port}`;
              const consoleCmd = `connect ${s.host}:${s.port}`;
              return (
                <tr key={`${s.host}:${s.port}:${s.name}`}>
                  <td>{s.name}</td>
                  <td>
                    <span className="badge">{s.kind}</span>
                  </td>
                  <td>{s.region}</td>
                  <td className="muted">{s.mapHint || "—"}</td>
                  <td>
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
              );
            })}
          </tbody>
        </table>
      </div>
      {data?.notes && (
        <p className="muted" style={{ fontSize: "0.82rem", marginTop: "0.75rem" }}>
          {data.notes}
        </p>
      )}
    </div>
  );
}
