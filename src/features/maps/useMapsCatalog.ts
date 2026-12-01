/**
 * Loads the Tempus + Plaza map catalog, courses, bonuses, and Plaza backgrounds.
 */
import { useEffect, useMemo, useState } from "react";
import { getDetailedMaps, pickClassDifficulty } from "../../data/tempus/tempusClient";
import {
  fetchRelayBonuses,
  fetchRelayCourses,
  fetchRelayMaps,
  type RelayMap,
  type RelayZone,
} from "../../data/plaza/plazaRelay";
import { resolveMapBackground } from "../../data/plaza/plazaMaps";
import type { PlazaMapInfo, ZoneType } from "../../data/points/recommendLogic";

/* ---- shared types ---- */

export type MapTag = { name: string; color?: string; class?: string };

export type MapRow = {
  name: string;
  solTier?: number | null;
  demTier?: number | null;
  solRating?: number | null;
  demRating?: number | null;
  id?: number | null;
  authors?: string;
  tags: MapTag[];
  intendedClass?: number | null;
  solCompletions?: number | null;
  demCompletions?: number | null;
  courses?: number | null;
  bonuses?: number | null;
  dateAdded?: number | null;
  cardKey: string;
  zoneType?: ZoneType;
  zoneIndex?: number | null;
  zoneBaseKey?: string;
  viewClass?: "soldier" | "demoman";
};

/* ---- helpers ---- */

export function relayMapToPlaza(m: RelayMap): PlazaMapInfo {
  return {
    name: m.name,
    id: m.id,
    soldier_tier: m.soldier_tier,
    demoman_tier: m.demoman_tier,
    soldier_rating: m.soldier_rating,
    demoman_rating: m.demoman_rating,
    tags: m.tags,
    soldier_g1: m.soldier_g1,
    soldier_g2: m.soldier_g2,
    soldier_g3: m.soldier_g3,
    soldier_g4: m.soldier_g4,
    demoman_g1: m.demoman_g1,
    demoman_g2: m.demoman_g2,
    demoman_g3: m.demoman_g3,
    demoman_g4: m.demoman_g4,
  };
}

export function applyPlazaFields(row: MapRow, m: RelayMap) {
  const tags: MapTag[] = (m.tags || [])
    .filter((t) => t && typeof t.name === "string")
    .map((t) => ({ name: t.name, color: t.color, class: t.class }));
  row.tags = tags;
  if (m.id != null) row.id = m.id;
  if (m.soldier_tier != null) row.solTier = m.soldier_tier;
  if (m.demoman_tier != null) row.demTier = m.demoman_tier;
  if (m.soldier_rating != null) row.solRating = m.soldier_rating;
  if (m.demoman_rating != null) row.demRating = m.demoman_rating;
  if (m.intended_class != null) row.intendedClass = m.intended_class;
  if (m.soldier_completions != null) row.solCompletions = m.soldier_completions;
  if (m.demoman_completions != null) row.demCompletions = m.demoman_completions;
  if (m.course_count != null) row.courses = m.course_count;
  if (m.bonus_count != null) row.bonuses = m.bonus_count;
  if (m.date_added != null) row.dateAdded = m.date_added;
  if (Array.isArray(m.authors) && m.authors.length) row.authors = m.authors.join(", ");
}

export function fmtCount(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString();
}

async function loadMapsCatalog(): Promise<{
  maps: MapRow[];
  plazaMaps: PlazaMapInfo[];
  note: string | null;
}> {
  const detailed = (await getDetailedMaps()) as Array<{
    name: string;
    id?: number;
    authors?: Array<{ name?: string }> | string;
    tier_info?: Record<string, unknown>;
    rating_info?: Record<string, unknown>;
    zone_counts?: { course?: number; bonus?: number };
  }>;

  const byName = new Map<string, MapRow>();
  for (const m of detailed) {
    if (!m?.name) continue;
    const sol = pickClassDifficulty(m.tier_info, m.rating_info, 3);
    const dem = pickClassDifficulty(m.tier_info, m.rating_info, 4);
    const authors = Array.isArray(m.authors)
      ? m.authors.map((a) => a.name).filter(Boolean).join(", ")
      : typeof m.authors === "string"
        ? m.authors
        : "Unknown";
    const zones = m.zone_counts || {};
    byName.set(m.name, {
      name: m.name,
      id: m.id ?? null,
      solTier: sol.tier,
      demTier: dem.tier,
      solRating: sol.rating,
      demRating: dem.rating,
      authors: authors || "Unknown",
      tags: [],
      courses: typeof zones.course === "number" ? zones.course : null,
      bonuses: typeof zones.bonus === "number" ? zones.bonus : null,
      solCompletions: null,
      demCompletions: null,
      dateAdded: null,
      intendedClass: null,
      cardKey: m.name,
      zoneType: "map",
      zoneIndex: null,
    });
  }

  let note: string | null = null;
  let plazaMaps: PlazaMapInfo[] = [];
  try {
    const plaza = await fetchRelayMaps();
    plazaMaps = plaza.map(relayMapToPlaza);
    for (const m of plaza) {
      const row = byName.get(m.name);
      if (row) {
        applyPlazaFields(row, m);
      } else {
        const created: MapRow = {
          name: m.name, id: m.id ?? null,
          solTier: m.soldier_tier ?? null, demTier: m.demoman_tier ?? null,
          solRating: m.soldier_rating ?? null, demRating: m.demoman_rating ?? null,
          authors: "Unknown", tags: [], courses: null, bonuses: null,
          solCompletions: null, demCompletions: null, dateAdded: null, intendedClass: null,
          cardKey: m.name, zoneType: "map", zoneIndex: null,
        };
        applyPlazaFields(created, m);
        byName.set(m.name, created);
      }
    }
  } catch {
    note =
      "Plaza tag relay blocked (extensions like NoScript often block *.workers.dev). Showing Tempus catalog; allow confusion-quartz.workers.dev for Plaza tags.";
  }

  return { maps: [...byName.values()], plazaMaps, note };
}

async function resolveBackgroundsLimited(
  names: string[],
  concurrency: number,
  onHit: (name: string, url: string) => void,
  cancelled: () => boolean,
) {
  let index = 0;
  async function worker() {
    while (index < names.length) {
      const i = index++;
      const name = names[i];
      if (cancelled()) return;
      const url = await resolveMapBackground(name);
      if (cancelled() || !url) continue;
      onHit(name, url);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}

/* ---- hook ---- */

export function useMapsCatalog() {
  const [maps, setMaps] = useState<MapRow[]>([]);
  const [plazaMaps, setPlazaMaps] = useState<PlazaMapInfo[]>([]);
  const [courseRows, setCourseRows] = useState<MapRow[]>([]);
  const [bonusRows, setBonusRows] = useState<MapRow[]>([]);
  const [zoneInfoByCard, setZoneInfoByCard] = useState<Record<string, PlazaMapInfo>>({});
  const [bg, setBg] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [relayNote, setRelayNote] = useState<string | null>(null);

  useEffect(() => {
    setBusy(true);
    setError(null);
    Promise.all([
      loadMapsCatalog(),
      fetchRelayCourses().catch((): RelayZone[] => []),
      fetchRelayBonuses().catch((): RelayZone[] => []),
    ])
      .then(([{ maps: list, plazaMaps: plaza, note }, rawCourses, rawBonuses]) => {
        setMaps(list);
        setPlazaMaps(plaza);
        setRelayNote(note);

        const mapById = new Map<number, MapRow>();
        const mapByName = new Map<string, MapRow>();
        for (const m of list) {
          if (typeof m.id === "number") mapById.set(m.id, m);
          mapByName.set(m.name, m);
        }

        function zoneToRow(zone: RelayZone): MapRow | null {
          if (!zone.name || !zone.map_id || typeof zone.index !== "number" || zone.index < 1) return null;
          const parentMap = mapById.get(zone.map_id) ?? mapByName.get(zone.name);
          const cardKey = `${zone.type}:${zone.map_id}:${zone.index}`;
          return {
            name: zone.name, cardKey, zoneBaseKey: cardKey, zoneType: zone.type, zoneIndex: zone.index,
            id: zone.map_id,
            solTier: zone.soldier_tier ?? null, demTier: zone.demoman_tier ?? null,
            solRating: zone.soldier_rating ?? null, demRating: zone.demoman_rating ?? null,
            intendedClass: zone.intended_class ?? parentMap?.intendedClass ?? null,
            solCompletions: zone.soldier_completions ?? null, demCompletions: zone.demoman_completions ?? null,
            courses: null, bonuses: null,
            dateAdded: parentMap?.dateAdded ?? null, authors: parentMap?.authors ?? "Unknown", tags: [],
          };
        }

        const newCourseRows: MapRow[] = [];
        const newBonusRows: MapRow[] = [];
        const newZoneInfoByCard: Record<string, PlazaMapInfo> = Object.create(null);

        for (const zone of rawCourses) {
          const row = zoneToRow(zone);
          if (!row) continue;
          newCourseRows.push(row);
          newZoneInfoByCard[row.cardKey] = {
            name: row.cardKey, id: zone.map_id,
            soldier_g1: zone.soldier_g1 ?? null, soldier_g2: zone.soldier_g2 ?? null,
            soldier_g3: zone.soldier_g3 ?? null, soldier_g4: zone.soldier_g4 ?? null,
            demoman_g1: zone.demoman_g1 ?? null, demoman_g2: zone.demoman_g2 ?? null,
            demoman_g3: zone.demoman_g3 ?? null, demoman_g4: zone.demoman_g4 ?? null,
          };
        }
        for (const zone of rawBonuses) {
          const row = zoneToRow(zone);
          if (!row) continue;
          newBonusRows.push(row);
          newZoneInfoByCard[row.cardKey] = {
            name: row.cardKey, id: zone.map_id,
            soldier_g1: zone.soldier_g1 ?? null, soldier_g2: zone.soldier_g2 ?? null,
            soldier_g3: zone.soldier_g3 ?? null, soldier_g4: zone.soldier_g4 ?? null,
            demoman_g1: zone.demoman_g1 ?? null, demoman_g2: zone.demoman_g2 ?? null,
            demoman_g3: zone.demoman_g3 ?? null, demoman_g4: zone.demoman_g4 ?? null,
          };
        }

        setCourseRows(newCourseRows);
        setBonusRows(newBonusRows);
        setZoneInfoByCard(newZoneInfoByCard);
      })
      .catch(() => setError("Could not load Tempus map catalog."))
      .finally(() => setBusy(false));
  }, []);

  const plazaByName = useMemo(() => {
    const map: Record<string, PlazaMapInfo> = Object.create(null);
    for (const info of plazaMaps) {
      if (info?.name) map[info.name] = info;
    }
    for (const [key, info] of Object.entries(zoneInfoByCard)) {
      map[key] = info;
    }
    return map;
  }, [plazaMaps, zoneInfoByCard]);

  function loadBackgrounds(pageItems: MapRow[]) {
    let cancelled = false;
    const missing = pageItems.map((m) => m.name).filter((name) => !bg[name]);
    if (!missing.length) return () => {};
    resolveBackgroundsLimited(
      missing,
      6,
      (name, url) => {
        setBg((prev) => (prev[name] ? prev : { ...prev, [name]: url }));
      },
      () => cancelled,
    );
    return () => { cancelled = true; };
  }

  return {
    maps, setMaps, plazaMaps, setPlazaMaps,
    courseRows, bonusRows, zoneInfoByCard,
    bg, plazaByName,
    busy, error, relayNote,
    loadBackgrounds,
  };
}
