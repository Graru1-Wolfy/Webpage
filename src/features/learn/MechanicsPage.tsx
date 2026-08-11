import { useState } from "react";
import { Link } from "react-router-dom";
import { MECHANICS } from "../../lib/learn-content.js";
import { DisciplineBar, matchesDiscipline } from "./DisciplineBar";

export function MechanicsPage() {
  const [disc, setDisc] = useState("all");
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Mechanics</h1>
        <p>Bounce, C-tap, pogo, sticky basics, and more — expand a card for detail.</p>
      </header>
      <DisciplineBar value={disc} onChange={setDisc} />
      <div className="card-grid">
        {MECHANICS.filter((m) => matchesDiscipline(m.disciplines, disc)).map((m) => (
          <article key={m.id} className={`mech-card accent-${m.accent || "overall"}`}>
            <button
              type="button"
              className="btn"
              style={{ width: "100%", justifyContent: "space-between", marginBottom: "0.5rem" }}
              onClick={() => setOpen(open === m.id ? null : m.id)}
              aria-expanded={open === m.id}
            >
              <strong>{m.title}</strong>
              <span className="muted">{m.meta}</span>
            </button>
            <p style={{ margin: "0 0 0.5rem", fontSize: "0.92rem" }}>{m.blurb}</p>
            {open === m.id && (
              <>
                <p className="muted" style={{ fontSize: "0.88rem" }}>{m.detail}</p>
                <div className="toolbar">
                  {m.links?.map((link: { label: string; href: string; nav?: string; tool?: string }) =>
                    link.nav === "tools" && link.tool === "bounce" ? (
                      <Link key={link.label} className="btn" to="/tools/bounce">
                        {link.label}
                      </Link>
                    ) : link.nav === "cfg" ? (
                      <Link key={link.label} className="btn" to="/cfg">
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        key={link.label}
                        className="btn"
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {link.label}
                      </a>
                    ),
                  )}
                </div>
              </>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
