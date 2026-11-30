import { ServerExpandMapCard } from "./ServerExpandMapCard";

export type LiveRosterPlayer = {
  name: string;
  score?: number;
  duration?: number;
};

type Props = {
  /** Live map name for the expand map card. Empty / placeholders skip the card. */
  mapName?: string | null;
  players: LiveRosterPlayer[] | null;
  /** True when live roster/map status could not be fetched. */
  unavailable?: boolean;
  unavailableReason?: string;
  colSpan: number;
};

export function ServerRosterExpand({
  mapName = "",
  players,
  unavailable = false,
  unavailableReason = "Unable to get live server data.",
  colSpan,
}: Props) {
  const list = Array.isArray(players) ? players : [];
  const showMapCard = !unavailable && !!String(mapName || "").trim() && String(mapName) !== "—";

  return (
    <tr className="server-expand-row">
      <td colSpan={colSpan}>
        <div className={`server-expand-panel${showMapCard ? " has-map-card" : ""}`}>
          {showMapCard && <ServerExpandMapCard mapName={String(mapName)} />}
          <div className="server-expand-roster">
            {unavailable ? (
              <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                {unavailableReason}
              </p>
            ) : list.length > 0 ? (
              <table className="dense-table expand-players-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    {list.some((p) => p.score != null) ? <th>Score</th> : null}
                    {list.some((p) => p.duration != null) ? <th>Time</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {list.map((p, i) => (
                    <tr key={`${p.name}-${i}`}>
                      <td>{p.name}</td>
                      {list.some((row) => row.score != null) ? (
                        <td>{p.score != null ? p.score : "—"}</td>
                      ) : null}
                      {list.some((row) => row.duration != null) ? (
                        <td className="muted">{formatDuration(p.duration) || "—"}</td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                No players on this server right now.
              </p>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}

function formatDuration(seconds: number | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
}
