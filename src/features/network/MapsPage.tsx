import { Link } from "react-router-dom";
import { MapsGallery } from "./MapsGallery";

export function MapsPage() {
  return (
    <div className="surface-dense">
      <header className="page-head">
        <h1>Maps</h1>
        <p>
          Plaza catalog with backgrounds, tiers, and tags.{" "}
          <Link to="/servers">Servers</Link>
          {" · "}
          <Link to="/tools/recommend">Recommend</Link>
        </p>
      </header>
      <MapsGallery />
    </div>
  );
}
