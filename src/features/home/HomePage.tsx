import { Link } from "react-router-dom";
import { ProfileCard } from "../profile/ProfileCard";

const PRIMARY = [
  {
    to: "/maps",
    title: "Maps",
    blurb: "Plaza catalog — backgrounds, tiers, tags",
  },
  {
    to: "/servers",
    title: "Servers",
    blurb: "Live Tempus servers and ranks",
  },
  {
    to: "/learn",
    title: "Learn",
    blurb: "Soldier & Demo paths, mechanics",
  },
  {
    to: "/tools",
    title: "Tools",
    blurb: "Bounce, recommend, HUDs, community",
  },
];

const SECONDARY = [
  { to: "/cfg", label: "CFG editor" },
  { to: "/tools/recommend", label: "Recommend maps" },
  { to: "/network?net=academy", label: "Jump Academy" },
  { to: "/network?net=jumpfortress", label: "Jump Fortress" },
];

export function HomePage() {
  return (
    <div className="surface-airy">
      <section className="hero">
        <h1 className="hero-brand">Jump HUB</h1>
        <p className="hero-lead">
          TF2 rocket & sticky jump — maps, live servers, learning paths, and practice tools.
        </p>
        <div className="home-cta-row">
          <Link to="/maps" className="btn btn-cta">
            Browse maps
          </Link>
          <Link to="/servers" className="btn">
            Live servers
          </Link>
        </div>
        <div className="launcher-grid home-primary-grid">
          {PRIMARY.map((t) => (
            <Link key={t.to} to={t.to} className="home-tile">
              <strong>{t.title}</strong>
              <span>{t.blurb}</span>
            </Link>
          ))}
        </div>
        <p className="home-secondary muted">
          Also:{" "}
          {SECONDARY.map((s, i) => (
            <span key={s.to}>
              {i > 0 ? " · " : null}
              <Link to={s.to}>{s.label}</Link>
            </span>
          ))}
        </p>
      </section>
      <ProfileCard />
    </div>
  );
}
