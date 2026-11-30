import type { A2sPlayer, A2sServerRow } from "../../lib/a2sSnapshot";
import { formatDuration } from "../../lib/a2sSnapshot";

type Props = {
  mapLabel: string;
  a2s: A2sServerRow | null | undefined;
  retrieved?: string | null;
  colSpan: number;
};

export function ServerRosterExpand({ mapLabel, a2s, retrieved, colSpan }: Props) {
  const list: A2sPlayer[] = Array.isArray(a2s?.playerList) ? a2s!.playerList! : [];
  return (
    <tr className="server-expand-row">
      <td colSpan={colSpan}>
        <div className="server-expand-panel">
          <div className="expand-map">
            <span className="muted" style={{ fontSize: "0.8rem" }}>
              Active map
            </span>
            <span className="expand-map-name">{mapLabel || a2s?.map || "—"}</span>
          </div>
          {list.length > 0 ? (
            <table className="dense-table expand-players-table" style={{ marginTop: "0.65rem" }}>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Score</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p, i) => (
                  <tr key={`${p.name}-${i}`}>
                    <td>{p.name}</td>
                    <td>{p.score != null ? p.score : "—"}</td>
                    <td className="muted">{formatDuration(p.duration) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted" style={{ margin: "0.65rem 0 0", fontSize: "0.88rem" }}>
              No roster in the latest server snapshot
              {a2s?.online === false ? " (server offline or unreachable)." : "."}
            </p>
          )}
          {retrieved && (
            <p className="muted" style={{ margin: "0.55rem 0 0", fontSize: "0.78rem" }}>
              Roster snapshot {retrieved}
            </p>
          )}
        </div>
      </td>
    </tr>
  );
}
