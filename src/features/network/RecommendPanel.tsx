import { useEffect, useState } from "react";
import {
  getClassRankProgress,
  planMapsForNextRank,
  recommendMaps,
  type RecMap,
} from "../../lib/tempusClient";
import { loadStoredId } from "../../lib/profileStore";
import {
  clearChallenge,
  createChallengeFromMaps,
  loadChallenge,
  setChallengeMapDone,
} from "../../lib/challenge.js";
import { suggestedMinTierFromRank, titleFromRank } from "../../lib/rankTitles";

/** Recommend / challenge block embedded on the Maps page. */
export function RecommendPanel() {
  const [classKey, setClassKey] = useState<"soldier" | "demoman">("soldier");
  const [maps, setMaps] = useState<RecMap[]>([]);
  const [plan, setPlan] = useState<{ maps: RecMap[]; totalGain: number; pointsToNext: number } | null>(
    null,
  );
  const [progress, setProgress] = useState<Awaited<ReturnType<typeof getClassRankProgress>> | null>(
    null,
  );
  const [challenge, setChallenge] = useState(() => loadChallenge());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const playerId = loadStoredId();

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const list = await recommendMaps({ classKey, playerId });
      const open = list.filter((m) => !m.completed && (m.estGain || 0) > 0);
      setMaps(open.slice(0, 40));
      if (playerId) {
        try {
          const prog = await getClassRankProgress(classKey, playerId);
          setProgress(prog);
          setPlan(
            prog.ptsNeeded != null
              ? planMapsForNextRank(list, prog.ptsNeeded)
              : planMapsForNextRank(list, 25),
          );
        } catch {
          setProgress(null);
          setPlan(planMapsForNextRank(list, 25));
        }
      } else {
        setProgress(null);
        setPlan(planMapsForNextRank(list, 25));
      }
    } catch {
      setMaps([]);
      setPlan(null);
      setProgress(null);
      setError("Recommend needs Tempus map data. Try Refresh, or check Tempus connectivity.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classKey]);

  return (
    <div className="surface-dense" style={{ marginTop: "2rem" }}>
      <header className="page-head" style={{ paddingTop: 0 }}>
        <h2 style={{ fontFamily: "var(--font-title)", margin: 0 }}>Recommend</h2>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Unfinished maps by estimated Plaza points and optional rank goals.
        </p>
      </header>

      <div className="seg">
        <button
          type="button"
          className={`seg-btn${classKey === "soldier" ? " active" : ""}`}
          onClick={() => setClassKey("soldier")}
        >
          Soldier
        </button>
        <button
          type="button"
          className={`seg-btn${classKey === "demoman" ? " active" : ""}`}
          onClick={() => setClassKey("demoman")}
        >
          Demoman
        </button>
        <button type="button" className="btn" onClick={run} disabled={busy}>
          Refresh
        </button>
      </div>

      {!playerId && (
        <p className="muted">Set a Tempus profile on Home for completion-aware recommendations.</p>
      )}
      {progress && (
        <p className="panel">
          {titleFromRank(progress.rank).title} · Rank #{progress.rank ?? "—"} ·{" "}
          {Math.round(progress.points).toLocaleString()} pts · suggested T
          {suggestedMinTierFromRank(progress.rank)}+ · target #{progress.targetRank}
          {progress.ptsNeeded != null ? ` · ~${Math.round(progress.ptsNeeded)} pts to go` : ""}
        </p>
      )}
      {error && <p className="error-box">{error}</p>}

      {plan && (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <strong>
              Plan · ~{plan.totalGain.toFixed(1)} pts across {plan.maps.length} maps
            </strong>
            <button
              type="button"
              className="btn btn-cta"
              onClick={() => {
                const c = createChallengeFromMaps({
                  maps: plan.maps,
                  classKey,
                  targetRank: progress?.targetRank ?? null,
                  targetMode: "next",
                  ptsNeeded: plan.pointsToNext,
                  playerId,
                });
                setChallenge(c);
              }}
            >
              Save challenge
            </button>
          </div>
          <ul>
            {plan.maps.map((m) => (
              <li key={m.name}>
                {m.name} · T{m.tier ?? "—"} · +{m.estGain.toFixed(1)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {challenge && (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <div className="toolbar" style={{ justifyContent: "space-between" }}>
            <strong>{challenge.title || "Challenge"}</strong>
            <button
              type="button"
              className="btn"
              onClick={() => {
                clearChallenge();
                setChallenge(null);
              }}
            >
              Clear
            </button>
          </div>
          <ul>
            {challenge.maps.map((m: { name: string; done: boolean; estGain?: number }) => (
              <li key={m.name}>
                <label>
                  <input
                    type="checkbox"
                    checked={!!m.done}
                    onChange={(e) =>
                      setChallenge(setChallengeMapDone(challenge, m.name, e.target.checked))
                    }
                  />{" "}
                  {m.name} {m.estGain != null ? `(+${m.estGain})` : ""}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card-grid">
        {maps.map((m) => (
          <div key={m.name} className="map-card">
            <strong>{m.name}</strong>
            <div className="muted" style={{ fontSize: "0.85rem", marginTop: "0.35rem" }}>
              T{m.tier ?? "—"} · R{m.rating ?? "—"} · +{m.estGain.toFixed(1)} pts
            </div>
            <a
              className="btn"
              style={{ marginTop: "0.5rem" }}
              href={`https://tempus2.xyz/maps/${encodeURIComponent(m.name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tempus
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
