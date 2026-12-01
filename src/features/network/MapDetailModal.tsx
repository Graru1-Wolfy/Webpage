import type { CSSProperties } from "react";
import { plazaMapUrl } from "../../lib/plazaMaps";
import { DEMOMAN_ICON, SOLDIER_ICON, intendedFromPlaza } from "./classIcons";

export type MapDetailTag = { name: string; color?: string; class?: string };

export type MapDetailZoneEntry = {
  type: "course" | "bonus";
  index: number;
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
  solCompletions?: number | null;
  demCompletions?: number | null;
  solFinish?: string;
  demFinish?: string;
};

export type MapDetailRow = {
  name: string;
  id?: number | null;
  authors?: string;
  tags: MapDetailTag[];
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
  solCompletions?: number | null;
  demCompletions?: number | null;
  courses?: number | null;
  bonuses?: number | null;
  dateAdded?: number | null;
  intendedClass?: number | null;
  /** Detailed zone list; when present, replaces the plain course/bonus count display. */
  zoneList?: MapDetailZoneEntry[];
};

type Props = {
  map: MapDetailRow;
  backgroundUrl?: string;
  solClimb?: string;
  demClimb?: string;
  onClose: () => void;
};

function formatDateAdded(unix: number | null | undefined) {
  if (typeof unix !== "number" || !Number.isFinite(unix) || unix <= 0) return null;
  const date = new Date(unix * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fmtCount(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString();
}

export function MapDetailModal({ map, backgroundUrl, solClimb, demClimb, onClose }: Props) {
  const intended = intendedFromPlaza(map.intendedClass);
  const dateLabel = formatDateAdded(map.dateAdded);

  return (
    <div className="tag-modal-root" role="presentation" onClick={onClose}>
      <div
        className="map-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`map-detail-hero${backgroundUrl ? " has-map-bg" : ""}`}
          style={
            backgroundUrl
              ? ({ ["--map-bg" as string]: `url("${backgroundUrl}")` } as CSSProperties)
              : undefined
          }
        >
          <header className="map-detail-hero-bar map-card-top">
            <h2 id="map-detail-title" className="plaza-map-name">
              {map.name}
            </h2>
            <div className="map-detail-hero-icons">
              <span className="map-card-intended" aria-label={`Intended: ${intended}`}>
                {(intended === "soldier" || intended === "both") && (
                  <img src={SOLDIER_ICON} alt="Soldier intended" className="class-icon-badge" width={22} height={22} />
                )}
                {(intended === "demoman" || intended === "both") && (
                  <img src={DEMOMAN_ICON} alt="Demoman intended" className="class-icon-badge" width={22} height={22} />
                )}
              </span>
              <button type="button" className="btn" onClick={onClose} aria-label="Close">
                ×
              </button>
            </div>
          </header>
        </div>

        <div className="map-detail-body map-card-stack">
          <p className="map-detail-authors">
            <strong>Authors</strong>
            <span>{map.authors || "Unknown"}</span>
          </p>

          <div className="map-card-class-labels">
            <span>Soldier</span>
            <span>Demoman</span>
          </div>

          <div className="map-card-classes">
            <div className={`map-card-class sol${solClimb ? " is-finished" : ""}`}>
              <div className="map-card-pills">
                <span className={`tier-badge tier-${map.solTier ?? 0}`}>T{map.solTier ?? "—"}</span>
                <span className={`rating-badge rating-${map.solRating ?? 0}`}>R{map.solRating ?? "—"}</span>
              </div>
              <div className="map-card-completions">{fmtCount(map.solCompletions)} completions</div>
              <span className={`map-card-finish-badge${solClimb ? "" : " is-empty"}`} title="Soldier finish">
                {solClimb || "\u00a0"}
              </span>
            </div>
            <div className={`map-card-class demo${demClimb ? " is-finished" : ""}`}>
              <div className="map-card-pills">
                <span className={`tier-badge tier-${map.demTier ?? 0}`}>T{map.demTier ?? "—"}</span>
                <span className={`rating-badge rating-${map.demRating ?? 0}`}>R{map.demRating ?? "—"}</span>
              </div>
              <div className="map-card-completions">{fmtCount(map.demCompletions)} completions</div>
              <span className={`map-card-finish-badge${demClimb ? "" : " is-empty"}`} title="Demoman finish">
                {demClimb || "\u00a0"}
              </span>
            </div>
          </div>

          {map.zoneList && map.zoneList.length > 0 ? (
            <div className="map-detail-zones">
              {(["course", "bonus"] as const).map((ztype) => {
                const items = map.zoneList!.filter((z) => z.type === ztype);
                if (!items.length) return null;
                return (
                  <div key={ztype} className="map-detail-zone-section">
                    <h3 className="map-detail-zone-heading">
                      {ztype === "course" ? "Courses" : "Bonuses"} ({items.length})
                    </h3>
                    <div className="map-detail-zone-list">
                      {items.map((z) => (
                        <div key={`${z.type}:${z.index}`} className="map-detail-zone-block">
                          <span className="map-detail-zone-label">
                            {ztype === "course" ? `C${z.index}` : `B${z.index}`}
                          </span>
                          <div className="map-card-classes">
                            <div className={`map-card-class sol${z.solFinish ? " is-finished" : ""}`}>
                              <div className="map-card-pills">
                                <span className={`tier-badge tier-${z.solTier ?? 0}`}>T{z.solTier ?? "—"}</span>
                                <span className={`rating-badge rating-${z.solRating ?? 0}`}>
                                  R{z.solRating ?? "—"}
                                </span>
                              </div>
                              <div className="map-card-completions">
                                {fmtCount(z.solCompletions)} completions
                              </div>
                              <span
                                className={`map-card-finish-badge${z.solFinish ? "" : " is-empty"}`}
                                title="Soldier finish"
                              >
                                {z.solFinish || "\u00a0"}
                              </span>
                            </div>
                            <div className={`map-card-class demo${z.demFinish ? " is-finished" : ""}`}>
                              <div className="map-card-pills">
                                <span className={`tier-badge tier-${z.demTier ?? 0}`}>T{z.demTier ?? "—"}</span>
                                <span className={`rating-badge rating-${z.demRating ?? 0}`}>
                                  R{z.demRating ?? "—"}
                                </span>
                              </div>
                              <div className="map-card-completions">
                                {fmtCount(z.demCompletions)} completions
                              </div>
                              <span
                                className={`map-card-finish-badge${z.demFinish ? "" : " is-empty"}`}
                                title="Demoman finish"
                              >
                                {z.demFinish || "\u00a0"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="map-card-zones">
              <div>
                <span className="map-card-zone-label">Courses</span>
                <strong>{fmtCount(map.courses)}</strong>
              </div>
              <div>
                <span className="map-card-zone-label">Bonuses</span>
                <strong>{fmtCount(map.bonuses)}</strong>
              </div>
            </div>
          )}

          {map.tags.length > 0 && (
            <div className="map-card-tags">
              {map.tags.map((tag) => (
                <span
                  key={tag.name}
                  className="map-tag-pill"
                  style={tag.color ? { borderColor: tag.color, color: tag.color } : undefined}
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}

          {dateLabel && <p className="map-card-date">Date Added: {dateLabel}</p>}

          <div className="map-detail-actions">
            <a
              className="btn btn-cta"
              href={`https://tempus2.xyz/maps/${encodeURIComponent(map.name)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tempus
            </a>
            <a
              className="btn"
              href={plazaMapUrl(map.name, map.id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Plaza
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
