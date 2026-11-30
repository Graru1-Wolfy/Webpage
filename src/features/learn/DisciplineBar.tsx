const OPTIONS = [
  { id: "all", label: "All" },
  { id: "rocket", label: "Rocket" },
  { id: "demo", label: "Demo" },
  { id: "mapping", label: "Mapping" },
];

export function DisciplineBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="seg" role="group" aria-label="Discipline">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`seg-btn${value === o.id ? " active" : ""}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function matchesDiscipline(disciplines: string[] | undefined, filter: string) {
  if (filter === "all") return true;
  return (disciplines || []).includes(filter);
}
