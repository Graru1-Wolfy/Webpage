import { useEffect, useState, type CSSProperties } from "react";
import { getMapOverview } from "../../lib/tempusClient";
import { fetchRelayMaps, type RelayMap } from "../../lib/plazaRelay";
import { plazaMapUrl, resolveMapBackground } from "../../lib/plazaMaps";
import { DEMOMAN_ICON, SOLDIER_ICON, intendedFromPlaza } from "./classIcons";
import { MapDetailModal, type MapDetailRow } from "./MapDetailModal";

type ExpandMapInfo = MapDetailRow;

let plazaIndexPromise: Promise<Map<string, RelayMap>> | null = null;
const overviewCache = new Map<string, ExpandMapInfo | null>();

function plazaIndex(): Promise<Map<string, RelayMap>> {
  if (!plazaIndexPromise) {
    plazaIndexPromise = fetchRelayMaps()
      .then((rows) => {
        const map = new Map<string, RelayMap>();
        for (const row of rows || []) {
          if (row?.name) map.set(row.name, row);
        }
        return map;
      })
      .catch(() => new Map<string, RelayMap>());
  }
  return plazaIndexPromise;
}

function tierFromInfo(info: Record<string, unknown> | undefined, classId: number, className: string): number | null {
  if (!info) return null;
  const byName = info[className];
  if (typeof byName === "number" && Number.isFinite(byName)) return Math.floor(byName);
  const byId = info[String(classId)];
  if (typeof byId === "number" && Number.isFinite(byId)) return Math.floor(byId);
  return null;
}

function fromPlaza(row: RelayMap): ExpandMapInfo {
  return {
    name: row.name,
    id: row.id ?? null,
    authors: Array.isArray(row.authors) && row.authors.length ? row.authors.join(", ") : "Unknown",
    tags: Array.isArray(row.tags)
      ? row.tags
          .filter((t) => t && typeof t.name === "string")
          .map((t) => ({ name: t.name, color: t.color, class: t.class }))
      : [],
    solTier: row.soldier_tier ?? null,
    demTier: row.demoman_tier ?? null,
    solRating: row.soldier_rating ?? null,
    demRating: row.demoman_rating ?? null,
    solCompletions: row.soldier_completions ?? null,
    demCompletions: row.demoman_completions ?? null,
    courses: row.course_count ?? null,
    bonuses: row.bonus_count ?? null,
    dateAdded: row.date_added ?? null,
    intendedClass: row.intended_class ?? null,
  };
}

async function loadExpandMap(name: string): Promise<ExpandMapInfo | null> {
  const key = String(name || "").trim();
  if (!key || key === "—" || /^unable to get$/i.test(key)) return null;
  if (overviewCache.has(key)) return overviewCache.get(key) ?? null;

  const plaza = (await plazaIndex()).get(key) || null;
  let info: ExpandMapInfo | null = plaza ? fromPlaza(plaza) : null;

  try {
    const raw = (await getMapOverview(key)) as {
      map_info?: { id?: number; name?: string; date_added?: number };
      tier_info?: Record<string, unknown>;
      rating_info?: Record<string, unknown>;
      authors?: Array<{ name?: string }> | string;
      zone_counts?: { course?: number; bonus?: number };
    };
    const mapName = raw?.map_info?.name || key;
    const authors = Array.isArray(raw?.authors)
      ? raw.authors.map((a) => a?.name).filter(Boolean).join(", ")
      : typeof raw?.authors === "string"
        ? raw.authors
        : "";
    const zones = raw?.zone_counts || {};
    const base: ExpandMapInfo = {
      name: mapName,
      id: raw?.map_info?.id ?? info?.id ?? null,
      authors: authors || info?.authors || "Unknown",
      tags: info?.tags || [],
      solTier: tierFromInfo(raw?.tier_info, 3, "soldier") ?? info?.solTier ?? null,
      demTier: tierFromInfo(raw?.tier_info, 4, "demoman") ?? info?.demTier ?? null,
      solRating: tierFromInfo(raw?.rating_info, 3, "soldier") ?? info?.solRating ?? null,
      demRating: tierFromInfo(raw?.rating_info, 4, "demoman") ?? info?.demRating ?? null,
      solCompletions: info?.solCompletions ?? null,
      demCompletions: info?.demCompletions ?? null,
      courses: typeof zones.course === "number" ? zones.course : info?.courses ?? null,
      bonuses: typeof zones.bonus === "number" ? zones.bonus : info?.bonuses ?? null,
      dateAdded: typeof raw?.map_info?.date_added === "number" ? Math.floor(raw.map_info.date_added) : info?.dateAdded ?? null,
      intendedClass: info?.intendedClass ?? null,
    };
    info = base;
  } catch {
    /* Tempus overview optional — Plaza row alone is still useful */
  }

  overviewCache.set(key, info);
  return info;
}

function fmtCount(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString();
}

type Props = {
  mapName: string;
};

export function ServerExpandMapCard({ mapName }: Props) {
  const [info, setInfo] = useState<ExpandMapInfo | null>(null);
  const [bg, setBg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const name = String(mapName || "").trim();
  const usable = !!name && name !== "—" && !/^unable to get$/i.test(name);

  useEffect(() => {
    if (!usable) {
      setInfo(null);
      setBg(null);
      return;
    }
    let cancelled = false;
    setBusy(true);
    void (async () => {
      const [card, url] = await Promise.all([loadExpandMap(name), resolveMapBackground(name)]);
      if (cancelled) return;
      setInfo(card);
      setBg(url);
      setBusy(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [name, usable]);

  if (!usable) return null;

  const row: ExpandMapInfo = info || {
    name,
    tags: [],
    authors: "Unknown",
  };
  const intended = intendedFromPlaza(row.intendedClass);
  const style = bg
    ? ({ ["--map-bg" as string]: `url("${bg}")` } as CSSProperties)
    : undefined;

  return (
    <div className="server-expand-map">
      <button
        type="button"
        className={`plaza-map-card rich server-expand-map-card${bg ? " has-map-bg" : ""}`}
        style={style}
        onClick={() => setDetailOpen(true)}
        aria-label={`Open details for ${row.name}`}
      >
        <span className="plaza-map-overlay rich">
          <span className="map-card-top">
            <span className="plaza-map-name">{row.name}</span>
            <span className="map-card-intended" aria-label={`Intended: ${intended}`}>
              {(intended === "soldier" || intended === "both") && (
                <img src={SOLDIER_ICON} alt="" className="class-icon-badge" width={22} height={22} />
              )}
              {(intended === "demoman" || intended === "both") && (
                <img src={DEMOMAN_ICON} alt="" className="class-icon-badge" width={22} height={22} />
              )}
            </span>
          </span>

          <span className="map-card-stack">
            <span className="map-card-class-labels">
              <span>Soldier</span>
              <span>Demoman</span>
            </span>
            <span className="map-card-classes">
              <span className="map-card-class sol">
                <span className="map-card-pills">
                  <span className={`tier-badge tier-${row.solTier ?? 0}`}>T{row.solTier ?? "—"}</span>
                  <span className={`rating-badge rating-${row.solRating ?? 0}`}>R{row.solRating ?? "—"}</span>
                </span>
                <span className="map-card-completions">{fmtCount(row.solCompletions)}</span>
              </span>
              <span className="map-card-class demo">
                <span className="map-card-pills">
                  <span className={`tier-badge tier-${row.demTier ?? 0}`}>T{row.demTier ?? "—"}</span>
                  <span className={`rating-badge rating-${row.demRating ?? 0}`}>R{row.demRating ?? "—"}</span>
                </span>
                <span className="map-card-completions">{fmtCount(row.demCompletions)}</span>
              </span>
            </span>

            {(row.courses != null || row.bonuses != null) && (
              <span className="map-card-zones">
                <span>
                  <span className="map-card-zone-label">Courses</span>
                  <strong>{fmtCount(row.courses)}</strong>
                </span>
                <span>
                  <span className="map-card-zone-label">Bonuses</span>
                  <strong>{fmtCount(row.bonuses)}</strong>
                </span>
              </span>
            )}

            {row.tags.length > 0 && (
              <span className="map-card-tags">
                {row.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag.name}
                    className="map-tag-pill"
                    style={tag.color ? { borderColor: tag.color, color: "#fff" } : undefined}
                  >
                    {tag.name}
                  </span>
                ))}
              </span>
            )}

            {busy && !info && <span className="muted" style={{ fontSize: "0.8rem" }}>Loading map…</span>}
          </span>
        </span>
      </button>
      <div className="server-expand-map-links" onClick={(e) => e.stopPropagation()}>
        <a
          className="btn"
          href={`https://tempus2.xyz/maps/${encodeURIComponent(row.name)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Tempus
        </a>
        <a className="btn" href={plazaMapUrl(row.name, row.id)} target="_blank" rel="noopener noreferrer">
          Plaza
        </a>
      </div>

      {detailOpen && (
        <MapDetailModal map={row} backgroundUrl={bg || undefined} onClose={() => setDetailOpen(false)} />
      )}
    </div>
  );
}
