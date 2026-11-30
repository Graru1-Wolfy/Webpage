/* Jump HUB — Recommend rank-challenge checklist (localStorage) */
const CHALLENGE_KEY = "jumphub-rec-challenge-v1";

/**
 * @typedef {{
 *   name: string,
 *   tier?: number|null,
 *   rating?: number|null,
 *   estGain?: number,
 *   done: boolean,
 *   doneAt?: string|null,
 * }} ChallengeMap
 *
 * @typedef {{
 *   id: string,
 *   title: string,
 *   classKey: string,
 *   targetRank: number|null,
 *   targetMode: "next"|"custom",
 *   ptsNeeded: number|null,
 *   playerId: number|null,
 *   createdAt: string,
 *   maps: ChallengeMap[],
 * }} RankChallenge
 */

function loadChallenge() {
  try {
    const raw = localStorage.getItem(CHALLENGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.maps)) return null;
    return /** @type {RankChallenge} */ (parsed);
  } catch {
    return null;
  }
}

function saveChallenge(challenge) {
  try {
    if (!challenge) {
      localStorage.removeItem(CHALLENGE_KEY);
      return;
    }
    localStorage.setItem(CHALLENGE_KEY, JSON.stringify(challenge));
  } catch {
    /* private mode / quota */
  }
}

function clearChallenge() {
  saveChallenge(null);
}

/**
 * @param {{
 *   maps: Array<{ name: string, tier?: number|null, rating?: number|null, estGain?: number, estPoints?: number, completed?: boolean }>,
 *   classKey: string,
 *   targetRank?: number|null,
 *   targetMode?: "next"|"custom",
 *   ptsNeeded?: number|null,
 *   playerId?: number|null,
 *   title?: string,
 * }} opts
 * @returns {RankChallenge|null}
 */
function createChallengeFromMaps(opts) {
  const maps = (opts.maps || [])
    .filter((m) => m?.name)
    .map((m) => ({
      name: String(m.name),
      tier: m.tier ?? null,
      rating: m.rating ?? null,
      estGain: Number(m.estGain ?? m.estPoints ?? 0) || 0,
      done: Boolean(m.completed),
      doneAt: m.completed ? new Date().toISOString() : null,
    }));
  if (!maps.length) return null;

  const classKey = opts.classKey === "demoman" ? "demoman" : "soldier";
  const classLabel = classKey === "demoman" ? "Demo" : "Sol";
  const targetRank =
    opts.targetRank != null && Number.isFinite(Number(opts.targetRank))
      ? Math.max(1, Math.floor(Number(opts.targetRank)))
      : null;
  const targetMode = opts.targetMode === "custom" ? "custom" : "next";
  const title =
    opts.title ||
    (targetRank != null
      ? `${classLabel} → #${targetRank}`
      : `${classLabel} rank challenge`);

  /** @type {RankChallenge} */
  const challenge = {
    id: `ch-${Date.now().toString(36)}`,
    title,
    classKey,
    targetRank,
    targetMode,
    ptsNeeded:
      opts.ptsNeeded != null && Number.isFinite(Number(opts.ptsNeeded))
        ? Number(opts.ptsNeeded)
        : null,
    playerId:
      opts.playerId != null && Number(opts.playerId) > 0
        ? Number(opts.playerId)
        : null,
    createdAt: new Date().toISOString(),
    maps,
  };
  saveChallenge(challenge);
  return challenge;
}

/** @param {RankChallenge} challenge @param {string} mapName @param {boolean} done */
function setChallengeMapDone(challenge, mapName, done) {
  if (!challenge) return null;
  const key = String(mapName || "").toLowerCase();
  let changed = false;
  const maps = challenge.maps.map((m) => {
    if (String(m.name).toLowerCase() !== key) return m;
    if (Boolean(m.done) === Boolean(done)) return m;
    changed = true;
    return {
      ...m,
      done: Boolean(done),
      doneAt: done ? new Date().toISOString() : null,
    };
  });
  if (!changed) return challenge;
  const next = { ...challenge, maps };
  saveChallenge(next);
  return next;
}

/** @param {RankChallenge} challenge @param {string} mapName */
function removeChallengeMap(challenge, mapName) {
  if (!challenge) return null;
  const key = String(mapName || "").toLowerCase();
  const maps = challenge.maps.filter(
    (m) => String(m.name).toLowerCase() !== key
  );
  if (maps.length === challenge.maps.length) return challenge;
  if (!maps.length) {
    clearChallenge();
    return null;
  }
  const next = { ...challenge, maps };
  saveChallenge(next);
  return next;
}

/**
 * Mark checklist items done when Plaza/recommend says completed.
 * @param {RankChallenge} challenge
 * @param {Array<{ name: string, completed?: boolean }>} recommendList
 */
function syncChallengeWithCompletions(challenge, recommendList) {
  if (!challenge || !Array.isArray(recommendList)) return challenge;
  const doneByName = new Map();
  for (const m of recommendList) {
    if (!m?.name) continue;
    doneByName.set(String(m.name).toLowerCase(), Boolean(m.completed));
  }
  let changed = false;
  const maps = challenge.maps.map((item) => {
    const key = String(item.name).toLowerCase();
    if (!doneByName.has(key)) return item;
    const completed = doneByName.get(key);
    if (!completed || item.done) return item;
    changed = true;
    return { ...item, done: true, doneAt: new Date().toISOString() };
  });
  if (!changed) return challenge;
  const next = { ...challenge, maps };
  saveChallenge(next);
  return next;
}

function challengeProgress(challenge) {
  const total = challenge?.maps?.length || 0;
  const done = (challenge?.maps || []).filter((m) => m.done).length;
  const estLeft = (challenge?.maps || [])
    .filter((m) => !m.done)
    .reduce((s, m) => s + (Number(m.estGain) || 0), 0);
  const estDone = (challenge?.maps || [])
    .filter((m) => m.done)
    .reduce((s, m) => s + (Number(m.estGain) || 0), 0);
  return { total, done, remaining: total - done, estLeft, estDone };
}

export {
  CHALLENGE_KEY,
  loadChallenge,
  saveChallenge,
  clearChallenge,
  createChallengeFromMaps,
  setChallengeMapDone,
  removeChallengeMap,
  syncChallengeWithCompletions,
  challengeProgress,
};
