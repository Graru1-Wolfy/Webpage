import { useMemo } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AcademyPanel } from "./AcademyPanel";
import { JumpFortressPanel } from "./JumpFortressPanel";

type Net = "academy" | "jumpfortress";

const NETS: { id: Net; label: string }[] = [
  { id: "academy", label: "Jump Academy" },
  { id: "jumpfortress", label: "Jump Fortress" },
];

export function NetworkPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab");
  const netParam = params.get("net");

  const net = useMemo(() => {
    return (NETS.some((n) => n.id === netParam) ? netParam : "academy") as Net;
  }, [netParam]);

  if (netParam === "tempus" || tab) {
    if (tab === "maps") return <Navigate to="/maps" replace />;
    if (tab === "ranks") return <Navigate to="/servers?tab=ranks" replace />;
    return <Navigate to="/servers" replace />;
  }

  return (
    <div>
      <header className="page-head">
        <h1>Communities</h1>
        <p>
          Jump Academy teaching network and Jump Fortress competition. For the Plaza map catalog and
          live Tempus servers, use <Link to="/maps">Maps</Link>
          {" · "}
          <Link to="/servers">Servers</Link>.
        </p>
      </header>
      <div className="seg" role="tablist" aria-label="Community">
        {NETS.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`seg-btn${net === n.id ? " active" : ""}`}
            onClick={() => setParams({ net: n.id })}
          >
            {n.label}
          </button>
        ))}
      </div>
      {net === "academy" && <AcademyPanel />}
      {net === "jumpfortress" && <JumpFortressPanel />}
    </div>
  );
}
