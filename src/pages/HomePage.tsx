import { Link } from "react-router-dom";
import { ProfileCard } from "../features/profile/ProfileCard";

export function HomePage() {
  return (
    <div className="surface-airy">
      <section className="hero">
        <h1 className="hero-brand">Jump HUB</h1>
        <p className="hero-lead">TF2 jump maps and live servers — Tempus, Academy, and Jump Fortress.</p>
        <div className="home-cta-row">
          <Link to="/maps" className="btn btn-cta">
            Browse maps
          </Link>
          <Link to="/servers" className="btn">
            Live servers
          </Link>
        </div>
      </section>
      <ProfileCard />
    </div>
  );
}
