import { Link, useSearchParams } from "react-router-dom";
import { TempusPanel } from "./TempusPanel";

/** Live Tempus servers + ranks (Maps lives at /maps). */
export function ServersPage() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  const title = tab === "ranks" ? "Ranks" : "Servers";

  return (
    <div>
      <header className="page-head">
        <h1>{title}</h1>
        <p>
          Live Tempus servers and leaderboards.{" "}
          <Link to="/maps">Maps catalog</Link>
          {" · "}
          <Link to="/network?net=academy">Jump Academy</Link>
          {" · "}
          <Link to="/network?net=jumpfortress">Jump Fortress</Link>
        </p>
      </header>
      <TempusPanel hideMapsTab />
    </div>
  );
}
