import type { CSSProperties } from "react";
import { plazaMapUrl } from "../../lib/plazaMaps";
import { DEMOMAN_ICON, SOLDIER_ICON, intendedFromPlaza } from "./classIcons";

export type MapDetailTag = { name: string; color?: string; class?: string };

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
};

type Props = {
  map: MapDetailRow;
  backgroundUrl?: string;
  finishNote?: string;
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

export function MapDetailModal({ map, backgroundUrl, finishNote, onClose }: Props) {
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
          <header className="map-detail-hero-bar">
            <h2 id="map-detail-title">{map.name}</h2>
            <div className="map-detail-hero-icons">
              {intended === "soldier" && (
                <img src={SOLDIER_ICON} alt="Soldier intended" className="class-icon-badge" width={36} height={36} />
              )}
              {intended === "demoman" && (
                <img src={DEMOMAN_ICON} alt="Demoman intended" className="class-icon-badge" width={36} height={36} />
              )}
              {!intended && (
                <>
                  <img src={SOLDIER_ICON} alt="" className="class-icon-badge muted-icon" width={28} height={28} />
                  <img src={DEMOMAN_ICON} alt="" className="class-icon-badge muted-icon" width={28} height={28} />
                </>
              )}
              <button type="button" className="btn" onClick={onClose} aria-label="Close">
                ×
              </button>
            </div>
          </header>
        </div>

        <div className="map-detail-body">
          <p className="map-detail-authors">
            <strong>Authors</strong>
            <span>{map.authors || "Unknown"}</span>
          </p>

          <div className="map-card-classes">
            <div className="map-card-class sol">
              <div className="map-card-class-head">
                <img src={SOLDIER_ICON} alt="" width={22} height={22} />
                <span>Soldier</span>
              </div>
              <div className="map-card-pills">
                <span className={`tier-badge tier-${map.solTier ?? 0}`}>T{map.solTier ?? "—"}</span>
                <span className={`rating-badge rating-${map.solRating ?? 0}`}>R{map.solRating ?? "—"}</span>
              </div>
              <div className="map-card-completions">{fmtCount(map.solCompletions)} completions</div>
            </div>
            <div className="map-card-class demo">
              <div className="map-card-class-head">
                <img src={DEMOMAN_ICON} alt="" width={22} height={22} />
                <span>Demoman</span>
              </div>
              <div className="map-card-pills">
                <span className={`tier-badge tier-${map.demTier ?? 0}`}>T{map.demTier ?? "—"}</span>
                <span className={`rating-badge rating-${map.demRating ?? 0}`}>R{map.demRating ?? "—"}</span>
              </div>
              <div className="map-card-completions">{fmtCount(map.demCompletions)} completions</div>
            </div>
          </div>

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

          {finishNote && <p className="map-card-finish">{finishNote}</p>}
          {dateLabel && <p className="map-card-date">Date Added: {dateLabel}</p>}

          <div className="toolbar" style={{ marginTop: "1rem" }}>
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
