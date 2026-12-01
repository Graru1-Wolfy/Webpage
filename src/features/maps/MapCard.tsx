import type { CSSProperties } from "react";
import { intendedFromPlaza } from "./classIcons";
import { DEMOMAN_ICON, SOLDIER_ICON } from "./classIcons";
import { fmtCount, type MapRow } from "./useMapsCatalog";
import { formatSuggestPoints } from "../../data/points/recommendLogic";
import type { JumpClass, PlazaRecord, ZoneType } from "../../data/points/recommendLogic";

type Props = {
  m: MapRow;
  bgUrl: string | undefined;
  selected: boolean;
  onSelect: () => void;
  solFinish: PlazaRecord | undefined;
  demFinish: PlazaRecord | undefined;
  solClimb: string;
  demClimb: string;
  jumpClass: JumpClass;
  recommendOn: boolean;
  todoPts: number | undefined;
  isTodoAdded: boolean;
  onAddTodo: (key: string, name: string, pts: number | undefined, zoneType: ZoneType, zoneIndex: number | null | undefined, cls: JumpClass) => void;
  onRemoveTodo: (key: string, cls: JumpClass) => void;
};

export function MapCard({
  m, bgUrl, selected, onSelect,
  solFinish, demFinish, solClimb, demClimb,
  jumpClass, recommendOn, todoPts,
  isTodoAdded, onAddTodo, onRemoveTodo,
}: Props) {
  const style = bgUrl
    ? ({ ["--map-bg" as string]: `url("${bgUrl}")` } as CSSProperties)
    : undefined;
  const isZone = m.zoneType === "course" || m.zoneType === "bonus";
  const viewClass = m.viewClass;
  const activeFinish = viewClass === "demoman" ? demFinish : viewClass === "soldier" ? solFinish : null;
  const activeClimb = viewClass === "demoman" ? demClimb : viewClass === "soldier" ? solClimb : "";
  const activeTier = viewClass === "demoman" ? m.demTier : m.solTier;
  const activeRating = viewClass === "demoman" ? m.demRating : m.solRating;
  const activeCompletions = viewClass === "demoman" ? m.demCompletions : m.solCompletions;
  const todoClass = viewClass ?? jumpClass;
  const intended = intendedFromPlaza(m.intendedClass);
  const todoPtsLabel = typeof todoPts === "number" ? `+${formatSuggestPoints(todoPts)}` : "";
  const cardTitle = m.zoneType === "course"
    ? `${m.name} · C${m.zoneIndex}`
    : m.zoneType === "bonus"
      ? `${m.name} · B${m.zoneIndex}`
      : m.name;

  return (
    <button
      key={m.cardKey}
      type="button"
      className={`plaza-map-card rich${bgUrl ? " has-map-bg" : ""}${selected ? " selected" : ""}`}
      style={style}
      onClick={onSelect}
    >
      <span className="plaza-map-overlay rich">
        <span className="map-card-top">
          <span className="plaza-map-name">{cardTitle}</span>
          <span className="map-card-intended" aria-label={`Intended: ${intended}`}>
            {(intended === "soldier" || intended === "both") && (
              <img src={SOLDIER_ICON} alt="Soldier intended" className="class-icon-badge" width={22} height={22} />
            )}
            {(intended === "demoman" || intended === "both") && (
              <img src={DEMOMAN_ICON} alt="Demoman intended" className="class-icon-badge" width={22} height={22} />
            )}
          </span>
        </span>

        <span className="map-card-stack">
          {viewClass ? (
            <span className="map-card-classes map-card-classes-single">
              <span className={`map-card-class ${viewClass === "demoman" ? "demo" : "sol"}${activeFinish ? " is-finished" : ""}`}>
                <span className="map-card-pills">
                  <span className={`tier-badge tier-${activeTier ?? 0}`}>T{activeTier ?? "—"}</span>
                  <span className={`rating-badge rating-${activeRating ?? 0}`}>R{activeRating ?? "—"}</span>
                </span>
                <span className="map-card-completions">{fmtCount(activeCompletions)} completions</span>
                <span className={`map-card-finish-badge${activeClimb ? "" : " is-empty"}`} title={`${viewClass === "demoman" ? "Demoman" : "Soldier"} finish`}>
                  {activeClimb || "\u00a0"}
                </span>
              </span>
            </span>
          ) : (
            <>
              <span className="map-card-class-labels">
                <span>Soldier</span>
                <span>Demoman</span>
              </span>
              <span className="map-card-classes">
                <span className={`map-card-class sol${solFinish ? " is-finished" : ""}`}>
                  <span className="map-card-pills">
                    <span className={`tier-badge tier-${m.solTier ?? 0}`}>T{m.solTier ?? "—"}</span>
                    <span className={`rating-badge rating-${m.solRating ?? 0}`}>R{m.solRating ?? "—"}</span>
                  </span>
                  <span className="map-card-completions">{fmtCount(m.solCompletions)}</span>
                  <span className={`map-card-finish-badge${solClimb ? "" : " is-empty"}`} title="Soldier finish">
                    {solClimb || "\u00a0"}
                  </span>
                </span>
                <span className={`map-card-class demo${demFinish ? " is-finished" : ""}`}>
                  <span className="map-card-pills">
                    <span className={`tier-badge tier-${m.demTier ?? 0}`}>T{m.demTier ?? "—"}</span>
                    <span className={`rating-badge rating-${m.demRating ?? 0}`}>R{m.demRating ?? "—"}</span>
                  </span>
                  <span className="map-card-completions">{fmtCount(m.demCompletions)}</span>
                  <span className={`map-card-finish-badge${demClimb ? "" : " is-empty"}`} title="Demoman finish">
                    {demClimb || "\u00a0"}
                  </span>
                </span>
              </span>
            </>
          )}

          {!isZone && (
            <span className="map-card-zones">
              <span>
                <span className="map-card-zone-label">Courses</span>
                <strong>{fmtCount(m.courses)}</strong>
              </span>
              <span>
                <span className="map-card-zone-label">Bonuses</span>
                <strong>{fmtCount(m.bonuses)}</strong>
              </span>
            </span>
          )}

          {m.tags.length > 0 && (
            <span className="map-card-tags">
              {m.tags.slice(0, 3).map((tag) => (
                <span key={tag.name} className="map-tag-pill" style={tag.color ? { borderColor: tag.color, color: "#fff" } : undefined}>
                  {tag.name}
                </span>
              ))}
            </span>
          )}

          {recommendOn && typeof todoPts === "number" && (
            <span className="map-card-finish-row">
              <span className="map-card-todo-row">
                {isTodoAdded ? (
                  <button type="button" className="btn" onClick={(e) => { e.stopPropagation(); onRemoveTodo(m.cardKey, todoClass); }}>
                    Remove
                  </button>
                ) : (
                  <button type="button" className="btn btn-cta" onClick={(e) => { e.stopPropagation(); onAddTodo(m.cardKey, m.name, todoPts, m.zoneType ?? "map", m.zoneIndex, todoClass); }}>
                    To-do {todoPtsLabel}
                  </button>
                )}
              </span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
