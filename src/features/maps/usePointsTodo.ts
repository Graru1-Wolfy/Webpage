/**
 * Points mode: target boundary, todo list, suggest-points scoring, improvements.
 */
import { useEffect, useMemo, useState } from "react";
import { getRanks } from "../../data/tempus/tempusClient";
import {
  choiceByMaxRank, nextBetterChoice, rankChoices, titleFromRank,
} from "../../shared/rankTitles";
import {
  estimateMapPoints, formatSuggestPoints, groupPointGain,
  usualGroup, zoneFinishKey,
  type CatalogMap, type ImprovementItem, type JumpClass,
  type PlazaMapInfo, type PlazaRecord, type ZoneType,
} from "../../data/points/recommendLogic";
import type { MapRow } from "./useMapsCatalog";
import type { PlayerStats, PlazaRanks } from "./usePlayerFinishes";

export { rankChoices, formatSuggestPoints };

export type TodoItem = {
  key: string;
  name: string;
  points: number;
  jumpClass: JumpClass;
  zoneType: ZoneType;
  zoneIndex?: number | null;
};

type RankBoundary = {
  rank: number | null;
  points: number | null;
  belowRank: number | null;
  belowPoints: number | null;
};

function rankBoundary(
  players: Array<{ rank?: number; points?: number }> | null | undefined,
  maxRank: number,
): RankBoundary {
  let at: { rank: number; points: number } | null = null;
  let after: { rank: number; points: number } | null = null;
  for (const player of players || []) {
    if (!player || typeof player.rank !== "number" || typeof player.points !== "number") continue;
    if (player.rank <= maxRank && (!at || player.rank > at.rank)) at = { rank: player.rank, points: player.points };
    if (player.rank > maxRank && (!after || player.rank < after.rank)) after = { rank: player.rank, points: player.points };
  }
  return { rank: at?.rank ?? null, points: at?.points ?? null, belowRank: after?.rank ?? null, belowPoints: after?.points ?? null };
}

async function fetchRankBoundary(classId: 3 | 4, maxRank: number): Promise<RankBoundary> {
  const read = async (start: number) => {
    const data = (await getRanks(classId, start)) as { players?: Array<{ rank?: number; points?: number }> };
    return rankBoundary(data.players, maxRank);
  };
  const first = await read(maxRank);
  if ((first.points != null && first.belowPoints != null) || maxRank <= 1) return first;
  const wider = await read(Math.max(1, maxRank - 49));
  return { rank: first.rank ?? wider.rank, points: first.points ?? wider.points, belowRank: first.belowRank ?? wider.belowRank, belowPoints: first.belowPoints ?? wider.belowPoints };
}

export function usePointsTodo(deps: {
  player: { id: number; name: string } | null;
  stats: PlayerStats | null;
  records: PlazaRecord[] | null;
  plazaRanks: PlazaRanks | null;
  recordsState: string;
  jumpClass: JumpClass;
  recommendStatus: string;
  setRecommendStatus: (s: string) => void;
  recommendDetail: string;
  setRecommendDetail: (s: string) => void;
  finishesByMap: Record<string, { soldier?: PlazaRecord; demoman?: PlazaRecord }>;
  finishesByKey: Record<string, PlazaRecord>;
  finishByMap: Record<string, PlazaRecord>;
  maps: MapRow[];
  courseRows: MapRow[];
  bonusRows: MapRow[];
  displayItems: MapRow[];
  groupTimeCache: Record<string, number>;
  plazaByName: Record<string, PlazaMapInfo>;
  timeLeftFor: (row: PlazaRecord | undefined) => number | null;
}) {
  const {
    player, stats, records, plazaRanks, recordsState, jumpClass,
    setRecommendStatus, setRecommendDetail,
    finishesByMap, finishesByKey, finishByMap,
    maps, courseRows, bonusRows, displayItems,
    groupTimeCache, plazaByName, timeLeftFor,
  } = deps;

  const [recommendOn, setRecommendOn] = useState(false);
  const [titleTarget, setTitleTarget] = useState<number | null>(null);
  const [customRank, setCustomRank] = useState("");
  const [targetBoundary, setTargetBoundary] = useState<RankBoundary | null>(null);
  const [targetState, setTargetState] = useState<"idle" | "loading" | "ready" | "missing">("idle");
  const [todoList, setTodoList] = useState<TodoItem[]>([]);
  const [todoOpen, setTodoOpen] = useState(false);

  const RANK_CHOICES = useMemo(() => rankChoices(), []);

  const improvements = useMemo((): ImprovementItem[] => {
    if (recordsState !== "ready" || !records) return [];
    const catalog: Record<string, CatalogMap> = Object.create(null);
    for (const map of maps) catalog[map.name] = map;
    const items: ImprovementItem[] = [];
    const seen: Record<string, true> = Object.create(null);
    for (const row of records) {
      if (!row || (row.type && row.type !== "map")) continue;
      if (seen[row.map] || !catalog[row.map] || finishByMap[row.map] !== row) continue;
      const gain = groupPointGain(row);
      const left = timeLeftFor(row);
      if (!gain || !(gain.gain > 0) || left == null) continue;
      seen[row.map] = true;
      items.push({ map: catalog[row.map], tier: Math.floor(Number(row.tier)) || 1, gain: gain.gain, timeLeft: left, group: gain.group, points: gain.points, improve: true });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, recordsState, maps, finishByMap, groupTimeCache, plazaByName, jumpClass]);

  const recommendResult = useMemo(() => {
    if (!recommendOn || !player || !stats) return null;
    const classId = jumpClass === "demoman" ? "4" : "3";
    const classRank = stats.class_rank_info?.[classId] || {};
    const plazaStanding = plazaRanks?.[jumpClass];
    const rank = typeof plazaStanding?.rank === "number" ? plazaStanding.rank : typeof classRank.rank === "number" ? classRank.rank : null;
    const points = typeof plazaStanding?.points === "number" ? plazaStanding.points : typeof classRank.points === "number" ? classRank.points : null;
    const targetPts = targetState === "ready" && typeof targetBoundary?.points === "number" ? targetBoundary.points : null;
    const gap = targetPts != null && points != null
      ? targetPts - points
      : plazaStanding && typeof plazaStanding.points === "number" && typeof plazaStanding.next_points === "number"
        ? plazaStanding.next_points - plazaStanding.points
        : null;
    const label = jumpClass === "demoman" ? "Demoman" : "Soldier";
    const title = titleFromRank(rank).title;
    const source = plazaStanding ? "Tempus Plaza" : "the Tempus profile";
    const usual = recordsState === "ready" ? usualGroup(records, jumpClass) : "";
    return { rank, points, title, label, gap, source, usual };
  }, [recommendOn, player, stats, jumpClass, plazaRanks, recordsState, records, targetBoundary, targetState]);

  useEffect(() => {
    if (!player || !recommendResult || !recommendOn) {
      if (!recommendOn) { setRecommendStatus(""); setRecommendDetail(""); }
      return;
    }
    const { title, label, rank, points, source, usual, gap } = recommendResult;
    let sentence = title ? `${player.name} is ${title}, ${label}` : `${player.name} is ${label}`;
    if (rank) sentence += ` rank ${rank.toLocaleString()}`;
    if (points != null) sentence += ` with ${Math.round(points).toLocaleString()} points on ${source}`;
    sentence += ".";
    let detail = "Points tracks a target and to-do totals. Map filters (including Finished) still control the list.";
    if (usual) detail += ` Usual finished group: ${usual}.`;
    if (gap != null && gap > 0) detail += ` About ${Math.round(gap).toLocaleString()} points remain to the chosen target.`;
    if (recordsState === "loading") detail += " Finished maps from Tempus Plaza are still loading.";
    setRecommendStatus(sentence);
    setRecommendDetail(detail);
  }, [player, recommendResult, recommendOn, recordsState, setRecommendStatus, setRecommendDetail]);

  function resolveSuggestPoints(
    cardKey: string, name: string, zoneType: ZoneType,
    zoneIndex: number | null | undefined, cls: JumpClass,
  ): number | null {
    const finished = zoneType === "map"
      ? finishesByMap[name]?.[cls]
      : finishesByKey[zoneFinishKey(name, zoneType, zoneIndex, cls)];
    if (finished) {
      const gain = groupPointGain(finished);
      if (gain) return gain.gain;
      return 0;
    }
    const catalogRow = zoneType === "map"
      ? maps.find((m) => m.cardKey === cardKey || m.name === name)
      : zoneType === "course"
        ? courseRows.find((m) => m.name === name && m.zoneIndex === zoneIndex)
        : bonusRows.find((m) => m.name === name && m.zoneIndex === zoneIndex);
    if (!catalogRow) return null;
    let total = estimateMapPoints(catalogRow, cls, records, zoneType) ?? 0;
    if (zoneType === "map") {
      for (const course of courseRows) {
        if (course.name !== name) continue;
        const courseDone = finishesByKey[zoneFinishKey(name, "course", course.zoneIndex, cls)];
        if (courseDone) continue;
        const coursePts = estimateMapPoints(course, cls, records, "course");
        if (typeof coursePts === "number" && coursePts > 0) total += coursePts;
      }
    }
    return total > 0 ? Math.round(total * 100) / 100 : null;
  }

  const suggestPointsByCard = useMemo(() => {
    const out: Record<string, number> = Object.create(null);
    if (!recommendOn) return out;
    for (const map of displayItems) {
      const cls = map.viewClass ?? jumpClass;
      const pts = resolveSuggestPoints(map.cardKey, map.name, map.zoneType ?? "map", map.zoneIndex, cls);
      if (pts != null) out[map.cardKey] = pts;
    }
    for (const item of todoList) {
      if (out[item.key] != null) continue;
      const pts = resolveSuggestPoints(item.key, item.name, item.zoneType, item.zoneIndex, item.jumpClass);
      if (pts != null) out[item.key] = pts;
    }
    for (const item of improvements) {
      if (item.gain > 0) out[item.map.name] = item.gain;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    recommendOn, displayItems, jumpClass, records,
    finishesByMap, finishesByKey, improvements, todoList,
    maps, courseRows, bonusRows,
  ]);

  useEffect(() => {
    if (!recommendOn || !player) { setTargetBoundary(null); setTargetState("idle"); return; }
    const custom = Number(customRank);
    const auto = recommendResult?.rank != null ? nextBetterChoice(recommendResult.rank) : null;
    const maxRank = Number.isFinite(custom) && custom >= 1 ? Math.floor(custom) : titleTarget != null ? titleTarget : auto?.maxRank ?? null;
    if (maxRank == null) { setTargetBoundary(null); setTargetState("idle"); return; }
    let cancelled = false;
    setTargetState("loading");
    const classId = jumpClass === "demoman" ? 4 : 3;
    fetchRankBoundary(classId as 3 | 4, maxRank)
      .then((boundary) => { if (!cancelled) { setTargetBoundary(boundary); setTargetState(boundary.points == null ? "missing" : "ready"); } })
      .catch(() => { if (!cancelled) { setTargetBoundary(null); setTargetState("missing"); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recommendOn, player, jumpClass, titleTarget, customRank, recommendResult?.rank]);

  const solTodos = todoList.filter((t) => t.jumpClass === "soldier");
  const demTodos = todoList.filter((t) => t.jumpClass === "demoman");
  const activeTodos = jumpClass === "demoman" ? demTodos : solTodos;
  const liveTodoPoints = (item: TodoItem) => {
    const live = suggestPointsByCard[item.key];
    if (typeof live === "number" && live > 0) return live;
    return item.points > 0 ? item.points : 0;
  };
  const todoPoints = activeTodos.reduce((sum, item) => sum + liveTodoPoints(item), 0);
  const remainingGap = recommendResult?.gap != null ? Math.max(0, recommendResult.gap - todoPoints) : null;
  const activeTargetLabel = (() => {
    const custom = Number(customRank);
    if (Number.isFinite(custom) && custom >= 1) return `rank #${Math.floor(custom).toLocaleString()}`;
    if (titleTarget != null) return choiceByMaxRank(titleTarget)?.label || `rank ≤ ${titleTarget}`;
    const auto = recommendResult?.rank != null ? nextBetterChoice(recommendResult.rank) : null;
    return auto?.label || "next title";
  })();

  function addTodo(key: string, name: string, points: number | null | undefined, zoneType: ZoneType, zoneIndex?: number | null, todoClass: JumpClass = jumpClass) {
    if (todoList.some((t) => t.key === key && t.jumpClass === todoClass)) return;
    const pts = typeof points === "number" && points > 0 ? points : 0;
    setTodoList((prev) => [...prev, { key, name, points: pts, jumpClass: todoClass, zoneType, zoneIndex: zoneIndex ?? null }]);
  }

  function removeTodo(key: string, cls: JumpClass = jumpClass) {
    setTodoList((prev) => prev.filter((t) => !(t.key === key && t.jumpClass === cls)));
  }

  function clearTodos(cls?: JumpClass) {
    if (!cls) { setTodoList([]); return; }
    setTodoList((prev) => prev.filter((t) => t.jumpClass !== cls));
  }

  return {
    recommendOn, setRecommendOn,
    titleTarget, setTitleTarget,
    customRank, setCustomRank,
    targetState, targetBoundary,
    todoList, todoOpen, setTodoOpen,
    solTodos, demTodos, activeTodos,
    liveTodoPoints, todoPoints, remainingGap, activeTargetLabel,
    addTodo, removeTodo, clearTodos,
    suggestPointsByCard, improvements, recommendResult,
    RANK_CHOICES,
  };
}
