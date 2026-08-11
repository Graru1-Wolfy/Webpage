import { Link } from "react-router-dom";

const TOOLS = [
  { to: "/tools/bounce", title: "Bounce", blurb: "Preference-ranked setups + height search" },
  { to: "/tools/recommend", title: "Recommend", blurb: "Next maps by points / rank goal" },
  { to: "/cfg", title: "CFG editor", blurb: "CodeMirror binds, packs, VFS" },
  { to: "/tools/huds", title: "HUDs", blurb: "Curated jump-friendly HUDs" },
  { to: "/tools/community", title: "Community", blurb: "Fancy BCheck, Tempus, Academy, Jump Fortress" },
];

export function ToolsPage() {
  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Tools</h1>
        <p>Practice and optimize — bounce, recommend, CFG, HUDs, community links.</p>
      </header>
      <div className="launcher-grid">
        {TOOLS.map((t) => (
          <Link key={t.to} to={t.to} className="home-tile">
            <strong>{t.title}</strong>
            <span>{t.blurb}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
