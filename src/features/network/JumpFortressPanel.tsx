import { useEffect, useState } from "react";
import { publicUrl } from "../../lib/publicUrl";

type Event = {
  id: string;
  title: string;
  status: "live" | "upcoming" | "vod";
  when: string;
  classes: string[];
  prize: string;
  format: string;
  stream: string;
  notes: string;
};

type JFData = {
  org: string;
  discord: string;
  twitch: string;
  blurb: string;
  events: Event[];
};

export function JumpFortressPanel() {
  const [data, setData] = useState<JFData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(publicUrl("data/jumpfortress-events.json"))
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then(setData)
      .catch(() => setError("Could not load Jump Fortress events."));
  }, []);

  return (
    <div className="surface-dense">
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-title)" }}>Jump Fortress</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          {data?.blurb ||
            "Competitive rocket & sticky jumping — 1v1 time-attack, community prize pools, Sol & Demo brackets."}
        </p>
        <div className="toolbar">
          {data && (
            <>
              <a className="btn btn-cta" href={data.discord} target="_blank" rel="noopener noreferrer">
                Discord
              </a>
              <a className="btn" href={data.twitch} target="_blank" rel="noopener noreferrer">
                EssentialsTF Twitch
              </a>
            </>
          )}
        </div>
        <p className="muted" style={{ fontSize: "0.88rem", marginBottom: 0 }}>
          How it works: practice on Tempus / Academy → enter open brackets on Discord → race 1v1
          time-attacks on shared map pools → climb to Play-Offs / World Cup. Unofficial hub — not
          affiliated with Jump Fortress.
        </p>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="card-grid">
        {data?.events.map((ev) => (
          <article key={ev.id} className="event-card">
            <span className={`badge status-${ev.status}`}>{ev.status}</span>
            <h3 style={{ fontFamily: "var(--font-title)", fontSize: "1.1rem", margin: "0.45rem 0" }}>
              {ev.title}
            </h3>
            <p className="muted" style={{ margin: "0 0 0.5rem", fontSize: "0.88rem" }}>
              {ev.when} · {ev.prize}
            </p>
            <p style={{ margin: "0 0 0.5rem", fontSize: "0.9rem" }}>{ev.format}</p>
            <p className="muted" style={{ fontSize: "0.85rem" }}>{ev.notes}</p>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              {ev.classes.map((c) => (
                <span key={c} className={`chip accent-${c === "soldier" ? "sol" : "demo"}`}>
                  {c}
                </span>
              ))}
              <a className="btn" href={ev.stream} target="_blank" rel="noopener noreferrer">
                Watch
              </a>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
