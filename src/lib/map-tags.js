/* Jump HUB — map tag store (localStorage) */


  const KEY = "jumphub.mapTags";
  const SUGGESTED = [
    "favorite", "practice", "main", "bounce", "sync",
    "soldier", "demo", "T1", "T2", "T3", "T4", "T5", "T6"
  ];

  const listeners = new Set();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function save(store) {
    localStorage.setItem(KEY, JSON.stringify(store));
    listeners.forEach((fn) => fn(store));
  }

  function normalizeTag(tag) {
    return String(tag || "").trim().toLowerCase().replace(/\s+/g, "-");
  }

  function getTags(mapName) {
    const store = load();
    return [...(store[mapName] || [])];
  }

  function setTags(mapName, tags) {
    const store = load();
    const cleaned = [...new Set(tags.map(normalizeTag).filter(Boolean))];
    if (cleaned.length) store[mapName] = cleaned;
    else delete store[mapName];
    save(store);
    return cleaned;
  }

  function addTag(mapName, tag) {
    const t = normalizeTag(tag);
    if (!t) return getTags(mapName);
    const tags = getTags(mapName);
    if (!tags.includes(t)) tags.push(t);
    return setTags(mapName, tags);
  }

  function removeTag(mapName, tag) {
    const t = normalizeTag(tag);
    return setTags(mapName, getTags(mapName).filter((x) => x !== t));
  }

  function allTaggedMaps() {
    return Object.keys(load()).sort();
  }

  function allUsedTags() {
    const set = new Set();
    Object.values(load()).forEach((arr) => arr.forEach((t) => set.add(t)));
    return [...set].sort();
  }

  /** AND filter: map must have every selected tag */
  function listMapsByTags(requiredTags) {
    const need = requiredTags.map(normalizeTag).filter(Boolean);
    if (!need.length) return allTaggedMaps();
    const store = load();
    return Object.keys(store)
      .filter((map) => need.every((t) => store[map].includes(t)))
      .sort();
  }

  function mapHasTags(mapName, requiredTags) {
    const tags = getTags(mapName);
    return requiredTags.map(normalizeTag).every((t) => tags.includes(t));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function exportJson() {
    return JSON.stringify(load(), null, 2);
  }

  function importJson(text) {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object") throw new Error("Invalid tag file");
    const next = {};
    for (const [map, tags] of Object.entries(data)) {
      if (!Array.isArray(tags)) continue;
      const cleaned = [...new Set(tags.map(normalizeTag).filter(Boolean))];
      if (cleaned.length) next[map] = cleaned;
    }
    save(next);
    return next;
  }

  function clearAll() {
    save({});
  }

  export const JumpHubTags = {
    KEY,
    SUGGESTED,
    getTags,
    setTags,
    addTag,
    removeTag,
    allTaggedMaps,
    allUsedTags,
    listMapsByTags,
    mapHasTags,
    subscribe,
    exportJson,
    importJson,
    clearAll,
    normalizeTag,
  };

if (typeof window !== "undefined") {
  window.JumpHubTags = JumpHubTags;
}