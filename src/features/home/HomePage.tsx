import { Link } from "react-router-dom";
import { ProfileCard } from "../profile/ProfileCard";

const TILES = [
  { to: "/network", title: "Network", blurb: "Tempus · Jump Academy · Jump Fortress" },
  { to: "/learn", title: "Learn", blurb: "Soldier & Demo paths, mechanics, resources" },
  { to: "/tools/bounce", title: "Bounce", blurb: "Setups, prefs, height search" },
  { to: "/tools/recommend", title: "Recommend", blurb: "Next maps & Plaza points" },
  { to: "/cfg", title: "CFG", blurb: "Binds, packs, CodeMirror editor" },
  { to: "/tools", title: "Tools", blurb: "HUDs, community links, more" },
];

export function HomePage() {
  return (
    <div className="surface-airy">
      <section className="hero">
        <h1 className="hero-brand">Jump HUB</h1>
        <p className="hero-lead">
          Teach, practice, and compete in TF2 rocket & sticky jump — Tempus ranks, Academy
          servers, Jump Fortress events, bounce tools, and CFG.
        </p>
        <div className="launcher-grid">
          {TILES.map((t) => (
            <Link key={t.to} to={t.to} className="home-tile">
              <strong>{t.title}</strong>
              <span>{t.blurb}</span>
            </Link>
          ))}
        </div>
      </section>
      <ProfileCard />
    </div>
  );
}
