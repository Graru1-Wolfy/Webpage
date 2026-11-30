import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { RESOURCE_GROUPS, RESOURCES } from "../../lib/learn-content.js";
import { DisciplineBar, matchesDiscipline } from "./DisciplineBar";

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

const EXTRA: ExtraLink[] = [
  {
    title: "Jump Academy Network",
    blurb: "Teaching servers, JA2 / Classic, JumpBOT — browse in Network.",
    href: "/network?net=academy",
    meta: "Hub",
    type: "Community",
    accent: "overall",
    disciplines: ["rocket", "demo", "mapping"],
  },
  {
    title: "Jump Fortress",
    blurb: "Competitive cups, World Cup / Play-Offs, Discord.",
    href: "/network?net=jumpfortress",
    meta: "Compete",
    type: "Community",
    accent: "overall",
    disciplines: ["rocket", "demo"],
  },
];

export function ResourcesPage() {
  const [disc, setDisc] = useState("all");
  const [encyLinks, setEncyLinks] = useState<ExtraLink[]>([]);

  useEffect(() => {
    fetch("/data/jump-encyclopedia/links.json")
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

  const all = useMemo(() => [...EXTRA, ...RESOURCES, ...encyLinks], [encyLinks]);

  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Resources</h1>
        <p>Networks, community hubs, docs, tools, and encyclopedia links.</p>
      </header>
      <DisciplineBar value={disc} onChange={setDisc} />
      {RESOURCE_GROUPS.map((group) => {
        const items = all.filter(
          (r) => (r.type || "Community") === group.id && matchesDiscipline(r.disciplines, disc),
        );
        if (!items.length) return null;
        return (
          <section key={group.id} style={{ marginBottom: "1.5rem" }}>
            <h2 style={{ fontFamily: "var(--font-title)", fontSize: "1.2rem", margin: "0 0 0.25rem" }}>
              {group.id}
            </h2>
            <p className="muted" style={{ margin: "0 0 0.75rem", fontSize: "0.9rem" }}>
              {group.blurb}
            </p>
            <div className="card-grid">
              {items.map((r) => {
                const internal = r.href.startsWith("/");
                const body = (
                  <>
                    <span className="muted" style={{ fontSize: "0.78rem" }}>
                      {r.meta}
                    </span>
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
          </section>
        );
      })}
    </div>
  );
}
