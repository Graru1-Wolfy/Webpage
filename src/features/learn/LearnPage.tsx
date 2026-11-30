import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  LEARN_TRACKS,
  MECHANICS,
  RESOURCE_GROUPS,
  RESOURCES,
} from "../../lib/learn-content.js";
import { DisciplineBar, matchesDiscipline } from "./DisciplineBar";
import { AcademyPanel } from "../network/AcademyPanel";
import { JumpFortressPanel } from "../network/JumpFortressPanel";
import { publicUrl } from "../../lib/publicUrl";

type ExtraLink = {
  title: string;
  blurb?: string;
  href: string;
  meta?: string;
  type?: string;
  section?: string;
  accent?: string;
  disciplines?: string[];
};

export function LearnPage() {
  const [disc, setDisc] = useState("all");
  const [encyLinks, setEncyLinks] = useState<ExtraLink[]>([]);
  const [community, setCommunity] = useState<"academy" | "jumpfortress">("academy");

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const el = document.getElementById(hash);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    fetch(publicUrl("data/jump-encyclopedia/links.json"))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const rows: ExtraLink[] = [];
        const walk = (arr: unknown) => {
          if (!Array.isArray(arr)) return;
          for (const item of arr) {
            if (item && typeof item === "object" && "href" in item && "title" in item) {
              const o = item as ExtraLink;
              rows.push({
                title: o.title,
                href: o.href,
                blurb: o.blurb || "",
                meta: o.meta || "Link",
                type: o.type || o.section || "Encyclopedia",
                accent: "overall",
                disciplines: ["rocket", "demo", "mapping"],
              });
            } else if (item && typeof item === "object" && "links" in item) {
              walk((item as { links: unknown }).links);
            }
          }
        };
        if (Array.isArray(data)) walk(data);
        else if (data.sections) walk(data.sections);
        else walk(Object.values(data));
        setEncyLinks(rows.slice(0, 40));
      })
      .catch(() => {});
  }, []);

  const allResources = useMemo(() => [...RESOURCES, ...encyLinks], [encyLinks]);

  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Learn</h1>
        <p>Paths, mechanics, resources, and community networks in one place.</p>
      </header>

      <nav className="learn-toc muted" aria-label="Learn sections">
        <a href="#paths">Paths</a>
        {" · "}
        <a href="#mechanics">Mechanics</a>
        {" · "}
        <a href="#resources">Resources</a>
        {" · "}
        <a href="#communities">Communities</a>
      </nav>

      <DisciplineBar value={disc} onChange={setDisc} />

      <section id="paths" className="learn-section">
        <h2 className="learn-section-title">Paths</h2>
        <p className="muted learn-section-blurb">
          Sequenced starts from jump.tf, Tempus, Jump Academy, and the wiki.
        </p>
        <div className="card-grid">
          {LEARN_TRACKS.map((track) => {
            const items = track.items.filter((i) => matchesDiscipline(i.disciplines, disc));
            if (!items.length) return null;
            return (
              <article key={track.id} className="learn-track">
                <h3 className="learn-card-title">{track.title}</h3>
                <p className="muted learn-card-blurb">{track.blurb}</p>
                <ul className="learn-list">
                  {items.map((item) => (
                    <li key={item.href}>
                      <a href={item.href} target="_blank" rel="noopener noreferrer">
                        {item.title}
                        {item.startHere ? " · Start here" : ""}
                      </a>
                      <div className="muted tiny">{item.blurb}</div>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section id="mechanics" className="learn-section">
        <h2 className="learn-section-title">Mechanics</h2>
        <p className="muted learn-section-blurb">
          Open a card for detail. Related tools stay secondary.
        </p>
        <div className="card-grid">
          {MECHANICS.filter((m) => matchesDiscipline(m.disciplines, disc)).map((m) => (
            <article key={m.id} className={`mech-card accent-${m.accent || "overall"}`}>
              <h3 className="learn-card-title">{m.title}</h3>
              <p className="muted tiny" style={{ margin: "0 0 0.35rem" }}>
                {m.meta}
              </p>
              <p className="learn-card-blurb">{m.blurb}</p>
              <details className="mech-details">
                <summary>More detail</summary>
                <p className="muted" style={{ fontSize: "0.88rem" }}>
                  {m.detail}
                </p>
                {m.links?.length ? (
                  <div className="toolbar">
                    {m.links.map((link: { label: string; href: string; nav?: string; tool?: string }) =>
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
                ) : null}
              </details>
            </article>
          ))}
        </div>
      </section>

      <section id="resources" className="learn-section">
        <h2 className="learn-section-title">Resources</h2>
        <p className="muted learn-section-blurb">External hubs, docs, and encyclopedia links.</p>
        {RESOURCE_GROUPS.map((group) => {
          const items = allResources.filter(
            (r) => (r.type || "Community") === group.id && matchesDiscipline(r.disciplines, disc),
          );
          if (!items.length) return null;
          return (
            <div key={group.id} style={{ marginBottom: "1.25rem" }}>
              <h3 className="learn-card-title">{group.id}</h3>
              <p className="muted learn-card-blurb">{group.blurb}</p>
              <div className="card-grid">
                {items.map((r) => {
                  const internal = r.href.startsWith("/");
                  const body = (
                    <>
                      <span className="muted tiny">{r.meta}</span>
                      <strong style={{ display: "block", margin: "0.2rem 0" }}>{r.title}</strong>
                      <span className="muted" style={{ fontSize: "0.88rem" }}>
                        {r.blurb}
                      </span>
                    </>
                  );
                  return internal ? (
                    <Link key={r.title + r.href} to={r.href} className="resource-card">
                      {body}
                    </Link>
                  ) : (
                    <a
                      key={r.title + r.href}
                      href={r.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="resource-card"
                    >
                      {body}
                    </a>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      <section id="communities" className="learn-section">
        <h2 className="learn-section-title">Communities</h2>
        <p className="muted learn-section-blurb">
          Jump Academy teaching network and Jump Fortress competition.
        </p>
        <div className="seg" role="tablist" aria-label="Community">
          <button
            type="button"
            className={`seg-btn${community === "academy" ? " active" : ""}`}
            onClick={() => setCommunity("academy")}
          >
            Jump Academy
          </button>
          <button
            type="button"
            className={`seg-btn${community === "jumpfortress" ? " active" : ""}`}
            onClick={() => setCommunity("jumpfortress")}
          >
            Jump Fortress
          </button>
        </div>
        {community === "academy" ? <AcademyPanel /> : <JumpFortressPanel />}
      </section>
    </div>
  );
}
