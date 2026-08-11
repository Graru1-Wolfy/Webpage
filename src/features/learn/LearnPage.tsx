import { useState } from "react";
import { Link } from "react-router-dom";
import { LEARN_TRACKS } from "../../lib/learn-content.js";
import { DisciplineBar, matchesDiscipline } from "./DisciplineBar";

export function LearnPage() {
  const [disc, setDisc] = useState("all");

  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Learn</h1>
        <p>Sequenced paths from jump.tf, Tempus, Jump Academy, and the wiki.</p>
      </header>
      <DisciplineBar value={disc} onChange={setDisc} />
      <p className="muted" style={{ marginBottom: "1rem" }}>
        Also browse <Link to="/mechanics">Mechanics</Link> and <Link to="/resources">Resources</Link>.
      </p>
      <div className="card-grid">
        {LEARN_TRACKS.map((track) => {
          const items = track.items.filter((i) => matchesDiscipline(i.disciplines, disc));
          if (!items.length) return null;
          return (
            <article key={track.id} className="learn-track">
              <h2 style={{ fontFamily: "var(--font-title)", fontSize: "1.15rem", margin: "0 0 0.35rem" }}>
                {track.title}
              </h2>
              <p className="muted" style={{ margin: "0 0 0.75rem", fontSize: "0.9rem" }}>
                {track.blurb}
              </p>
              <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                {items.map((item) => (
                  <li key={item.href} style={{ marginBottom: "0.5rem" }}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer">
                      {item.title}
                      {item.startHere ? " · Start here" : ""}
                    </a>
                    <div className="muted" style={{ fontSize: "0.82rem" }}>
                      {item.blurb}
                    </div>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
