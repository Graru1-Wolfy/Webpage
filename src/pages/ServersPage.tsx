import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { TempusPanel } from "../features/servers/TempusPanel";
import { AcademyPanel } from "../features/servers/AcademyPanel";
import { JumpFortressPanel } from "../features/servers/JumpFortressPanel";

type Source = "tempus" | "academy" | "jumpfortress";

const SOURCES: { id: Source; label: string }[] = [
  { id: "tempus", label: "Tempus" },
  { id: "academy", label: "Jump Academy" },
  { id: "jumpfortress", label: "Jump Fortress" },
];

export function ServersPage() {
  const [params, setParams] = useSearchParams();
  const source = useMemo(() => {
    const raw = params.get("net");
    return (SOURCES.some((s) => s.id === raw) ? raw : "tempus") as Source;
  }, [params]);

  const tab = params.get("tab");
  const title =
    source === "academy"
      ? "Jump Academy"
      : source === "jumpfortress"
        ? "Jump Fortress"
        : tab === "ranks"
          ? "Ranks"
          : "Servers";

  return (
    <div>
      <header className="page-head">
        <h1>{title}</h1>
        <p>Live Tempus servers and ranks, plus Jump Academy and Jump Fortress listings.</p>
      </header>

      <div className="seg" role="tablist" aria-label="Server source">
        {SOURCES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`seg-btn${source === s.id ? " active" : ""}`}
            onClick={() => {
              const next = new URLSearchParams();
              if (s.id !== "tempus") next.set("net", s.id);
              else if (tab === "ranks") next.set("tab", "ranks");
              setParams(next);
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {source === "tempus" && <TempusPanel hideMapsTab />}
      {source === "academy" && <AcademyPanel />}
      {source === "jumpfortress" && <JumpFortressPanel />}
    </div>
  );
}
