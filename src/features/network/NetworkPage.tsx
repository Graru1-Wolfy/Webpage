import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { TempusPanel } from "./TempusPanel";
import { AcademyPanel } from "./AcademyPanel";
import { JumpFortressPanel } from "./JumpFortressPanel";

type Net = "tempus" | "academy" | "jumpfortress";

const NETS: { id: Net; label: string }[] = [
  { id: "tempus", label: "Tempus" },
  { id: "academy", label: "Jump Academy" },
  { id: "jumpfortress", label: "Jump Fortress" },
];

export function NetworkPage() {
  const [params, setParams] = useSearchParams();
  const net = useMemo(() => {
    const raw = params.get("net") || "tempus";
    return (NETS.some((n) => n.id === raw) ? raw : "tempus") as Net;
  }, [params]);

  return (
    <div>
      <header className="page-head">
        <h1>Network</h1>
        <p>Tempus ranks & servers · Jump Academy teaching network · Jump Fortress competition.</p>
      </header>
      <div className="seg" role="tablist" aria-label="Network source">
        {NETS.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`seg-btn${net === n.id ? " active" : ""}`}
            onClick={() => {
              const next = new URLSearchParams();
              if (n.id !== "tempus") next.set("net", n.id);
              const tab = params.get("tab");
              if (n.id === "tempus" && tab) next.set("tab", tab);
              setParams(next);
            }}
          >
            {n.label}
          </button>
        ))}
      </div>
      {net === "tempus" && <TempusPanel />}
      {net === "academy" && <AcademyPanel />}
      {net === "jumpfortress" && <JumpFortressPanel />}
    </div>
  );
}
