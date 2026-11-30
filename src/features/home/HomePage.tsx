import { Link } from "react-router-dom";
import { ProfileCard } from "../profile/ProfileCard";

export function HomePage() {
  return (
    <div className="surface-airy">
      <section className="hero">
        <h1 className="hero-brand">Jump HUB</h1>
        <p className="hero-lead">
          TF2 rocket & sticky jump maps, live Tempus servers, learning paths, and practice tools.
        </p>
        <div className="home-cta-row">
          <Link to="/maps" className="btn btn-cta">
            Browse maps
          </Link>
          <Link to="/servers" className="btn">
            Live servers
          </Link>
          <Link to="/learn" className="btn">
            Learn
          </Link>
        </div>
      </section>
      <ProfileCard />
    </div>
  );
}
