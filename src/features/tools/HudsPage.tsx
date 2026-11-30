import { useEffect, useState } from "react";
import { publicUrl } from "../../lib/publicUrl";

type Hud = {
  id: string;
  name: string;
  blurb: string;
  url: string;
  preview?: string;
  tags?: string[];
};

export function HudsPage() {
  const [huds, setHuds] = useState<Hud[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(publicUrl("data/huds.json"))
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then(setHuds)
      .catch(() => setError("Could not load HUDs."));
  }, []);

  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>HUDs</h1>
        <p>Curated TF2 HUDs often used for jump practice. Install from the author&apos;s page.</p>
      </header>
      {error && <p className="error-box">{error}</p>}
      <div className="card-grid">
        {huds.map((h) => (
          <a
            key={h.id}
            className="hud-card"
            href={h.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {h.preview && (
              <img
                src={h.preview}
                alt=""
                style={{
                  width: "100%",
                  height: 120,
                  objectFit: "cover",
                  borderRadius: 8,
                  marginBottom: 8,
                  background: "var(--bg-elev)",
                }}
              />
            )}
            <strong>{h.name}</strong>
            <p className="muted" style={{ fontSize: "0.88rem", margin: "0.35rem 0" }}>
              {h.blurb}
            </p>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              {(h.tags || []).map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
