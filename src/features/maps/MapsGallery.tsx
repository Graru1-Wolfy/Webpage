import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  finishBandLabel, formatTimeLeft, groupName, groupPointGain,
  improveCutoffRank, nextGroupStep, normalizeZoneType, zoneFinishKey,
  type JumpClass, type PlazaMapInfo, type PlazaRecord, type ZoneType,
} from "../../data/points/recommendLogic";
import { formatPoints, formatRank, plazaPlayerUrl, tempusPlayerUrl } from "../profile/profileStore";
import { nextBetterChoice, titleFromRank } from "../../shared/rankTitles";
import { cycleTriFlag, cycleTriMap, triClassName, type Tri, type TriMap } from "../../shared/filterTriState";
import { groupTimeCacheKey } from "../../data/plaza/plazaRelay";

import { useMapsCatalog, type MapRow } from "./useMapsCatalog";
import { usePlayerFinishes } from "./usePlayerFinishes";
import { useGroupTimeCutoffs } from "./useGroupTimeCutoffs";
import { useMapFiltersSort, PLAYER_SORTS, TODO_SORTS, type MapSort } from "./useMapFiltersSort";
import { usePointsTodo, rankChoices, formatSuggestPoints } from "./usePointsTodo";

import { MapCard } from "./MapCard";
import { MapDetailModal } from "./MapDetailModal";
import { MapTagFilterModal } from "./MapTagFilterModal";
import { DEMOMAN_ICON, SOLDIER_ICON } from "./classIcons";

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0] as const;
const RATINGS = [1, 2, 3, 4] as const;
const RANK_CHOICES = rankChoices();

function splitZoneClassCards(rows: MapRow[], viewClass: JumpClass): MapRow[] {
  return rows.map((row) => {
    const baseKey = row.zoneBaseKey ?? row.cardKey;
    return { ...row, cardKey: `${baseKey}:${viewClass}`, zoneBaseKey: baseKey, viewClass };
  });
}

export function MapsGallery() {
  const catalog = useMapsCatalog();
  const { maps, setMaps, plazaMaps, setPlazaMaps, courseRows, bonusRows, zoneInfoByCard, bg, plazaByName, busy, error, relayNote, loadBackgrounds } = catalog;

  const [zoneKind, setZoneKind] = useState<ZoneType>("map");
  const [recommendClassState, setRecommendClassState] = useState<JumpClass>("soldier");
  const jumpClass = recommendClassState;

  const displayItems = useMemo((): MapRow[] => {
    if (zoneKind === "course") return splitZoneClassCards(courseRows, jumpClass);
    if (zoneKind === "bonus") return splitZoneClassCards(bonusRows, jumpClass);
    return maps;
  }, [zoneKind, maps, courseRows, bonusRows, jumpClass]);

  const playerFinishes = usePlayerFinishes({
    maps, setMaps, setPlazaMaps, courseRows, bonusRows, displayItems, jumpClass,
  });
  const {
    player, stats, records, plazaRanks, recordsState,
    playerQuery, setPlayerQuery, playerHits, playerBusy,
    recommendStatus, setRecommendStatus, recommendDetail, setRecommendDetail,
    recommendClass, setRecommendClass,
    adoptPlayer, onPlayerSubmit,
    finishesByMap, finishesByKey, finishByMap, finishByCard,
  } = playerFinishes;

  // Sync class state with playerFinishes
  useEffect(() => { setRecommendClassState(recommendClass); }, [recommendClass]);

  const pointsTodo = usePointsTodo({
    player, stats, records, plazaRanks, recordsState, jumpClass,
    recommendStatus, setRecommendStatus, recommendDetail, setRecommendDetail,
    finishesByMap, finishesByKey, finishByMap,
    maps, courseRows, bonusRows, displayItems,
    groupTimeCache: {}, plazaByName, timeLeftFor: () => null,
  });

  const { suggestPointsByCard, recommendOn, setRecommendOn } = pointsTodo;

  // Cutoff pump reads last render's list (gap sort uses the full filtered set).
  // Filters then sort with the cache that pump fills.
  const [climbScope, setClimbScope] = useState<{
    page: MapRow[];
    filtered: MapRow[];
    selected: string | null;
    mapSort: string;
  }>({ page: [], filtered: [], selected: null, mapSort: "name" });

  const cutoffs = useGroupTimeCutoffs({
    records, recordsState, finishesByMap, finishesByKey, finishByCard,
    plazaByName, maps, courseRows, bonusRows,
    pageItems: climbScope.page,
    filtered: climbScope.filtered,
    selected: climbScope.selected,
    mapSort: climbScope.mapSort,
    jumpClass, zoneKind,
  });

  const { groupTimeCache, timeLeftFor, isCutoffPending, plazaInfoForRecord, groupTimeFlight, groupTimeMiss } = cutoffs;

  const filters = useMapFiltersSort({
    maps, displayItems, jumpClass, player,
    finishByCard, finishesByMap, finishByMap,
    suggestPointsByCard,
    groupTimeCache,
    timeLeftFor,
    recordsState, records, busy,
    isCutoffPending,
    recommendOn,
    zoneKind, setZoneKind,
  });

  const {
    query, setQuery, solTiers, setSolTiers, demTiers, setDemTiers,
    solRatings, setSolRatings, demRatings, setDemRatings,
    intendedSol, setIntendedSol, intendedDem, setIntendedDem,
    plazaTags, setPlazaTags, plazaTagsExclude, setPlazaTagsExclude,
    tagModal, setTagModal,
    selected, setSelected,
    finishedFilter, setFinishedFilter,
    hideZeroTodo, setHideZeroTodo,
    mapSort, setMapSort, mapSortDir, setMapSortDir,
    filtered, sortHold, gapSortLoading,
    tagCounts, pageItems, hasMore, loadMoreRef,
    clearFilters, pickRandom,
  } = filters;

  useEffect(() => {
    setClimbScope({ page: pageItems, filtered, selected, mapSort });
  }, [pageItems, filtered, selected, mapSort]);

  // Load backgrounds for visible page items
  useEffect(() => loadBackgrounds(pageItems), [pageItems]);

  /* ---- climb label helpers ---- */
  function recordClass(row: PlazaRecord): JumpClass {
    return row.class === "demoman" ? "demoman" : "soldier";
  }

  function finishGroupLabel(row: PlazaRecord | undefined): string {
    if (!row) return "";
    return finishBandLabel(row.placement ?? null) || row.group || groupName(row.placement ?? null) || "Done";
  }

  function classClimbLabel(row: PlazaRecord | undefined): string {
    if (!row) return "";
    const group = finishGroupLabel(row);
    if (!group) return "";
    const step = nextGroupStep(row.placement ?? null);
    const rating = typeof row.rating === "number" && row.rating >= 1 ? `R${Math.floor(row.rating)}` : "";
    if (!step) return [group, rating].filter(Boolean).join(" · ");
    const left = timeLeftFor(row);
    if (left != null) {
      if (left <= 0) return `${group} · ≤${step.label}`;
      const label = formatTimeLeft(left);
      return label ? `${group} · ${label}→${step.label}` : [group, rating].filter(Boolean).join(" · ");
    }
    const cls = recordClass(row);
    const ztype = normalizeZoneType(row.type);
    const info = plazaInfoForRecord(row);
    const rank = info && typeof info.id === "number" ? improveCutoffRank(info, cls, step) : null;
    const key = info && typeof info.id === "number" && rank != null
      ? groupTimeCacheKey(cls, { id: info.id, rank, type: ztype, index: ztype === "map" ? null : row.index ?? null })
      : null;
    if (!key) return [group, rating].filter(Boolean).join(" · ");
    const miss = groupTimeMiss.current[key];
    const pending = !(key in groupTimeCache) && (key in groupTimeFlight.current || !miss || miss.tries < 4);
    if (pending) return `${group} · …→${step.label}`;
    return [group, rating].filter(Boolean).join(" · ");
  }

  /* ---- modal derivations ---- */
  const selectedRow = selected != null
    ? (maps.find((m) => m.cardKey === selected) ??
      courseRows.find((m) => m.cardKey === selected || `${m.cardKey}:soldier` === selected || `${m.cardKey}:demoman` === selected) ??
      bonusRows.find((m) => m.cardKey === selected || `${m.cardKey}:soldier` === selected || `${m.cardKey}:demoman` === selected) ??
      null)
    : null;

  const modalMapRow = (() => {
    if (!selectedRow) return null;
    if (!selectedRow.zoneType || selectedRow.zoneType === "map") return selectedRow;
    return maps.find((m) => m.name === selectedRow.name && (!m.zoneType || m.zoneType === "map")) ?? selectedRow;
  })();

  const modalZoneList = (() => {
    if (!modalMapRow || (modalMapRow.zoneType && modalMapRow.zoneType !== "map")) return undefined;
    const name = modalMapRow.name;
    const zones = [...courseRows.filter((z) => z.name === name), ...bonusRows.filter((z) => z.name === name)];
    if (!zones.length) return undefined;
    return zones.map((z) => ({
      type: z.zoneType as "course" | "bonus",
      index: z.zoneIndex ?? 0,
      solTier: z.solTier, demTier: z.demTier,
      solRating: z.solRating, demRating: z.demRating,
      solCompletions: z.solCompletions, demCompletions: z.demCompletions,
      solFinish: classClimbLabel(finishesByKey[zoneFinishKey(z.name, z.zoneType, z.zoneIndex, "soldier")]) || undefined,
      demFinish: classClimbLabel(finishesByKey[zoneFinishKey(z.name, z.zoneType, z.zoneIndex, "demoman")]) || undefined,
    }));
  })();

  const selectedFinishes = modalMapRow ? finishesByMap[modalMapRow.name] : undefined;

  const { todoList, todoOpen, setTodoOpen, solTodos, demTodos, activeTodos,
    liveTodoPoints, todoPoints, remainingGap, activeTargetLabel,
    addTodo, removeTodo, clearTodos,
    titleTarget, setTitleTarget, customRank, setCustomRank,
    targetState, recommendResult, improvements,
  } = pointsTodo;

  /* ---- render ---- */
  return (
    <div className="maps-gallery surface-dense">
      {/* Points bar */}
      <div className="panel maps-recommend-bar" style={{ marginBottom: "1rem" }}>
        <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
          <strong>Points</strong>
          <div className="seg">
            <button type="button" className={`seg-btn${recommendOn ? " active" : ""}`} onClick={() => setRecommendOn(true)} disabled={!player} title={player ? "Show points target and to-do" : "Lookup a player first"}>On</button>
            <button type="button" className={`seg-btn${!recommendOn ? " active" : ""}`} onClick={() => setRecommendOn(false)}>Off</button>
          </div>
        </div>

        <form className="toolbar" onSubmit={onPlayerSubmit} style={{ position: "relative", marginTop: "0.65rem" }}>
          <input value={playerQuery} onChange={(e) => setPlayerQuery(e.target.value)} placeholder={player ? `Player: ${player.name} (#${player.id}) — search to switch` : "Tempus player name, ID, or Steam64"} aria-label="Player search for Points and Finished filter" style={{ flex: 1, minWidth: 200 }} autoComplete="off" />
          <button type="submit" className="btn btn-cta" disabled={playerBusy}>{playerBusy ? "…" : "Lookup"}</button>
          {playerHits.length > 0 && (
            <ul className="profile-suggest-list" role="listbox" aria-label="Tempus player matches">
              {playerHits.map((hit) => (
                <li key={hit.id}><button type="button" className="profile-suggest-item" onClick={() => void adoptPlayer(hit)}><strong>{hit.name}</strong><span className="muted">#{hit.id}</span></button></li>
              ))}
            </ul>
          )}
        </form>

        {player && stats && (
          <div className="points-profile-card" style={{ marginTop: "0.65rem" }}>
            <p style={{ margin: "0 0 0.45rem" }}>
              <strong>{player.name}</strong> <span className="muted">#{player.id}</span>
              {stats.rank_info?.rank != null && <> · <span className="text-overall">{titleFromRank(stats.rank_info.rank).title}</span></>}
            </p>
            <p className="profile-class-line text-sol"><img src={SOLDIER_ICON} alt="" width={18} height={18} /><span>{titleFromRank(stats.class_rank_info?.["3"]?.rank).title} · {formatRank(stats.class_rank_info?.["3"]?.rank, stats.class_rank_info?.["3"]?.total)} · {formatPoints(stats.class_rank_info?.["3"]?.points)} pts</span></p>
            <p className="profile-class-line text-demo"><img src={DEMOMAN_ICON} alt="" width={18} height={18} /><span>{titleFromRank(stats.class_rank_info?.["4"]?.rank).title} · {formatRank(stats.class_rank_info?.["4"]?.rank, stats.class_rank_info?.["4"]?.total)} · {formatPoints(stats.class_rank_info?.["4"]?.points)} pts</span></p>
            <div className="toolbar" style={{ marginTop: "0.55rem", flexWrap: "wrap", gap: "0.4rem" }}>
              <div className="seg">
                <button type="button" className={`seg-btn recommend-class-btn${recommendClass === "soldier" ? " active" : ""}`} onClick={() => setRecommendClass("soldier")} title="Soldier records"><img src={SOLDIER_ICON} alt="" width={18} height={18} />Soldier</button>
                <button type="button" className={`seg-btn recommend-class-btn${recommendClass === "demoman" ? " active" : ""}`} onClick={() => setRecommendClass("demoman")} title="Demoman records"><img src={DEMOMAN_ICON} alt="" width={18} height={18} />Demoman</button>
              </div>
              <a className="btn" href={tempusPlayerUrl(player.id)} target="_blank" rel="noopener noreferrer">Tempus</a>
              <a className="btn" href={plazaPlayerUrl(player.id)} target="_blank" rel="noopener noreferrer">Plaza</a>
            </div>
          </div>
        )}

        {recommendOn && player && (
          <div className="points-target-panel" style={{ marginTop: "0.65rem" }}>
            <div className="toolbar" style={{ flexWrap: "wrap", gap: "0.45rem" }}>
              <label className="muted" style={{ fontSize: "0.85rem" }}>
                Target title
                <select value={titleTarget ?? ""} onChange={(e) => { setCustomRank(""); setTitleTarget(e.target.value ? Number(e.target.value) : null); }} style={{ marginLeft: "0.35rem" }}>
                  <option value="">Auto ({nextBetterChoice(recommendResult?.rank)?.label || "next"})</option>
                  {RANK_CHOICES.map((choice) => (<option key={choice.maxRank} value={choice.maxRank}>{choice.label} · ranks {choice.minRank.toLocaleString()}–{choice.maxRank.toLocaleString()}</option>))}
                </select>
              </label>
              <label className="muted" style={{ fontSize: "0.85rem" }}>
                or rank #
                <input value={customRank} onChange={(e) => { setCustomRank(e.target.value); if (e.target.value.trim()) setTitleTarget(null); }} inputMode="numeric" placeholder="e.g. 1300" style={{ marginLeft: "0.35rem", width: "5.5rem" }} />
              </label>
            </div>
            <p style={{ margin: "0.45rem 0 0", fontSize: "0.88rem" }}>
              Aiming for <strong>{activeTargetLabel}</strong>
              {targetState === "loading" ? " · loading points…" : targetState === "ready" && recommendResult?.gap != null ? ` · ${Math.round(recommendResult.gap).toLocaleString()} pts gap` : targetState === "missing" ? " · points unavailable" : ""}
              {remainingGap != null && activeTodos.length > 0 ? ` · ${Math.round(remainingGap).toLocaleString()} pts left after ${jumpClass === "demoman" ? "Demo" : "Sol"} to-do` : ""}
            </p>
            {todoList.length > 0 && (
              <div className="points-todo-wrap">
                <div className="toolbar" style={{ gap: "0.4rem", flexWrap: "wrap" }}>
                  <button type="button" className="btn points-todo-toggle" aria-expanded={todoOpen} onClick={() => setTodoOpen((open) => !open)}>To-do (Sol {solTodos.length} · Demo {demTodos.length}){todoOpen ? " ▾" : " ▸"}</button>
                  <button type="button" className="btn" onClick={() => clearTodos()}>Remove all</button>
                </div>
                {todoOpen && (
                  <div className="points-todo-sections">
                    {([["soldier", "Soldier", solTodos, SOLDIER_ICON], ["demoman", "Demoman", demTodos, DEMOMAN_ICON]] as const).map(([cls, label, items, icon]) => (
                      <div key={cls} className="points-todo-section">
                        <div className="points-todo-section-head">
                          <span className="profile-class-line" style={{ margin: 0 }}><img src={icon} alt="" width={16} height={16} /><strong>{label} ({items.length})</strong></span>
                          {items.length > 0 && (<button type="button" className="btn" onClick={() => clearTodos(cls)}>Clear</button>)}
                        </div>
                        {items.length === 0 ? (
                          <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: "0.82rem" }}>No {label.toLowerCase()} maps in to-do.</p>
                        ) : (
                          <ul className="points-todo-list">
                            {items.map((item) => (
                              <li key={`${cls}:${item.key}`}>
                                <span>{item.name}{item.zoneType === "course" && item.zoneIndex ? ` · C${item.zoneIndex}` : item.zoneType === "bonus" && item.zoneIndex ? ` · B${item.zoneIndex}` : ""}{liveTodoPoints(item) > 0 ? ` · ${formatSuggestPoints(liveTodoPoints(item))} pts` : ""}</span>
                                <button type="button" className="btn" onClick={() => removeTodo(item.key, cls)}>Remove</button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {recommendOn && recommendDetail && <p className="muted" style={{ margin: "0.45rem 0 0", fontSize: "0.85rem" }}>{recommendDetail}</p>}
        {!recommendOn && recommendStatus && !stats && <p style={{ margin: "0.65rem 0 0", fontSize: "0.92rem" }}>{recommendStatus}</p>}
      </div>

      {/* Filters */}
      <div className="maps-filter-section panel">
        <div className="maps-filter-row maps-filter-tiers">
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Soldier tiers</h3>
            <div className="tier-filters">
              {TIERS.map((t) => (<button key={`sol-t-${t}`} type="button" className={`tier-badge tier-${t}${triClassName(solTiers[t])}`} aria-pressed={solTiers[t] === "include"} title="Click: include → exclude → none" onClick={() => setSolTiers((prev) => cycleTriMap(prev, t))}>{t}</button>))}
            </div>
          </div>
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Demoman tiers</h3>
            <div className="tier-filters">
              {TIERS.map((t) => (<button key={`dem-t-${t}`} type="button" className={`tier-badge tier-${t}${triClassName(demTiers[t])}`} aria-pressed={demTiers[t] === "include"} title="Click: include → exclude → none" onClick={() => setDemTiers((prev) => cycleTriMap(prev, t))}>{t}</button>))}
            </div>
          </div>
        </div>

        <div className="maps-filter-row maps-filter-ratings">
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Soldier ratings</h3>
            <div className="rating-filters">{RATINGS.map((r) => (<button key={`sol-r-${r}`} type="button" className={`rating-badge rating-${r}${triClassName(solRatings[r])}`} aria-pressed={solRatings[r] === "include"} title="Click: include → exclude → none" onClick={() => setSolRatings((prev) => cycleTriMap(prev, r))}>{r}</button>))}</div>
          </div>
          <div className="maps-filter-group maps-filter-intended">
            <h3 className="maps-filter-title">Intended Class</h3>
            <div className="intended-class-buttons">
              <button type="button" className={`intended-class-btn icon-only${triClassName(intendedSol || undefined)}`} aria-pressed={intendedSol === "include"} title="Soldier intended" onClick={() => setIntendedSol((prev) => cycleTriFlag(prev))}><img src={SOLDIER_ICON} alt="Soldier intended" width={28} height={28} /></button>
              <button type="button" className={`intended-class-btn icon-only${triClassName(intendedDem || undefined)}`} aria-pressed={intendedDem === "include"} title="Demoman intended" onClick={() => setIntendedDem((prev) => cycleTriFlag(prev))}><img src={DEMOMAN_ICON} alt="Demoman intended" width={28} height={28} /></button>
            </div>
          </div>
          <div className="maps-filter-group">
            <h3 className="maps-filter-title">Demoman ratings</h3>
            <div className="rating-filters">{RATINGS.map((r) => (<button key={`dem-r-${r}`} type="button" className={`rating-badge rating-${r}${triClassName(demRatings[r])}`} aria-pressed={demRatings[r] === "include"} title="Click: include → exclude → none" onClick={() => setDemRatings((prev) => cycleTriMap(prev, r))}>{r}</button>))}</div>
          </div>
        </div>

        <div className="maps-compact-controls">
          <div className="seg maps-zone-toggle" role="group" aria-label="Zone type">
            {(["map", "course", "bonus"] as const).map((kind) => (<button key={kind} type="button" className={`seg-btn${zoneKind === kind ? " active" : ""}`} onClick={() => setZoneKind(kind)}>{kind === "map" ? "Maps" : kind === "course" ? "Courses" : "Bonuses"}</button>))}
          </div>
          <button type="button" className={`filter-btn${plazaTags.length || plazaTagsExclude.length ? " active" : ""}`} onClick={() => setTagModal(true)}>Tags{plazaTags.length || plazaTagsExclude.length ? ` (+${plazaTags.length}/−${plazaTagsExclude.length})` : ""}</button>
          <button type="button" className="filter-btn" onClick={clearFilters}>Clear</button>
          <span className="filter-count">{filtered.length}/{displayItems.length || 0}</span>
          <label className="search-input-wrapper">
            <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search..." aria-label="Search maps" className="search-input" />
          </label>
          <button type="button" className={`filter-btn finished-filter-btn${triClassName(finishedFilter || undefined)}`} title={player ? "Finished: shown → finished only → hidden → shown" : "Lookup a player to filter by finished maps"} aria-pressed={finishedFilter === "include"} disabled={!player} onClick={() => setFinishedFilter((prev) => cycleTriFlag(prev))}>{finishedFilter == null ? "Finished" : finishedFilter === "include" ? "Finished only" : "Hide finished"}</button>
          <button type="button" className={`filter-btn${hideZeroTodo ? " active" : ""}`} title={recommendOn ? "Hide cards whose To-do gain is +0" : "Turn Points on to filter"} aria-pressed={hideZeroTodo} disabled={!recommendOn} onClick={() => setHideZeroTodo((v) => !v)}>Hide +0 To-do</button>
          <label className="maps-sort-label">
            Sort
            <select value={`${mapSort}:${mapSortDir}`} onChange={(e) => { const [key, dir] = e.target.value.split(":") as [MapSort, "asc" | "desc"]; if (!player && PLAYER_SORTS.has(key)) return; if (!recommendOn && TODO_SORTS.has(key)) return; setMapSort(key); setMapSortDir(dir); }} aria-label="Sort maps">
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="completions:desc">Completions high→low</option>
              <option value="completions:asc">Completions low→high</option>
              {player && (<><option value="gap:asc">Time gap low→high</option><option value="gap:desc">Time gap high→low</option><option value="group:desc">Group G5→WR</option><option value="group:asc">Group WR→G5</option></>)}
              {recommendOn && (<><option value="todo:desc">To-do high→low</option><option value="todo:asc">To-do low→high</option></>)}
              <option value="tier:asc">Tier low→high</option>
              <option value="tier:desc">Tier high→low</option>
              <option value="rating:asc">Rating low→high</option>
              <option value="rating:desc">Rating high→low</option>
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
            </select>
          </label>
          <button type="button" className="filter-btn" onClick={pickRandom} disabled={!filtered.length}>Random</button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}
      {relayNote && !error && <p className="muted">{relayNote}</p>}
      {sortHold.holding && <p className="muted" role="status">{sortHold.message}</p>}

      {/* Card grid */}
      <div className="maps-card-grid" hidden={sortHold.holding} aria-busy={sortHold.holding}>
        {!sortHold.holding && pageItems.map((m) => {
          const isZone = m.zoneType === "course" || m.zoneType === "bonus";
          const solFinish = isZone ? finishesByKey[zoneFinishKey(m.name, m.zoneType, m.zoneIndex, "soldier")] : finishesByMap[m.name]?.soldier;
          const demFinish = isZone ? finishesByKey[zoneFinishKey(m.name, m.zoneType, m.zoneIndex, "demoman")] : finishesByMap[m.name]?.demoman;
          const todoClass = m.viewClass ?? jumpClass;
          return (
            <MapCard
              key={m.cardKey}
              m={m}
              bgUrl={bg[m.name]}
              selected={selected === m.cardKey}
              onSelect={() => setSelected(m.cardKey)}
              solFinish={solFinish}
              demFinish={demFinish}
              solClimb={classClimbLabel(solFinish)}
              demClimb={classClimbLabel(demFinish)}
              jumpClass={jumpClass}
              recommendOn={recommendOn}
              todoPts={suggestPointsByCard[m.cardKey]}
              isTodoAdded={todoList.some((t) => t.key === m.cardKey && t.jumpClass === todoClass)}
              onAddTodo={addTodo}
              onRemoveTodo={removeTodo}
            />
          );
        })}
      </div>

      {!sortHold.holding && hasMore && <div ref={loadMoreRef} className="maps-load-more muted" aria-hidden={false}>Loading more maps…</div>}
      {!sortHold.holding && !hasMore && filtered.length > 0 && <p className="muted" style={{ textAlign: "center", marginTop: "0.85rem" }}>Showing all {filtered.length} {zoneKind === "course" ? "courses" : zoneKind === "bonus" ? "bonuses" : "maps"}</p>}
      {!sortHold.holding && !filtered.length && <p className="muted">No maps match these filters.</p>}

      {modalMapRow && (
        <MapDetailModal
          map={{ ...modalMapRow, zoneList: modalZoneList }}
          backgroundUrl={bg[modalMapRow.name]}
          solClimb={classClimbLabel(selectedFinishes?.soldier) || undefined}
          demClimb={classClimbLabel(selectedFinishes?.demoman) || undefined}
          onClose={() => setSelected(null)}
        />
      )}

      <MapTagFilterModal open={tagModal} plazaTags={plazaTags} plazaTagsExclude={plazaTagsExclude} tagCounts={tagCounts} onChangePlaza={(include, exclude) => { setPlazaTags(include); setPlazaTagsExclude(exclude); }} onClose={() => setTagModal(false)} />
    </div>
  );
}
