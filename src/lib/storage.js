/* Jump HUB — localStorage keys + clear helpers */

/** Known localStorage keys written by Jump HUB modules. */
export const STORAGE_KEYS = [
  "jumphub.profile.playerId",
  "jumphub.mapTags",
  "jumphub-bounce-prefs-v3",
  "jumphub-bounce-prefs-v2",
  "jumphub-bounce-filters-v1",
  "jumphub-rec-rank-target-v1",
  "jumphub-rec-challenge-v1",
  "jumphub.cfg.vfs.v1",
];

export function isJumpHubStorageKey(key) {
  return Boolean(key && (key.startsWith("jumphub.") || key.startsWith("jumphub-")));
}

/**
 * Remove Jump HUB localStorage keys. Optionally reload so tools re-init cleanly.
 * @returns {string[]} removed keys
 */
export function clearLocalData({ reload = false } = {}) {
  const removed = new Set();
  try {
    STORAGE_KEYS.forEach((key) => {
      if (localStorage.getItem(key) != null) {
        localStorage.removeItem(key);
        removed.add(key);
      }
    });
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (isJumpHubStorageKey(key)) {
        localStorage.removeItem(key);
        removed.add(key);
      }
    }
  } catch {
    /* private mode / quota */
  }
  if (reload && typeof window !== "undefined") {
    window.location.reload();
  }
  return [...removed];
}

export function confirmClearLocalData() {
  const ok = window.confirm(
    "Clear all Jump HUB data stored in this browser?\n\n" +
      "This removes your saved Tempus profile ID, map tags, bounce preferences, Recommend challenge checklist, and CFG editor files on this origin."
  );
  if (!ok) return false;
  clearLocalData({ reload: true });
  return true;
}

// Merge onto JumpHubUtil for CFG / legacy callers
if (typeof window !== "undefined") {
  window.JumpHubUtil = {
    ...(window.JumpHubUtil || {}),
    STORAGE_KEYS,
    clearLocalData,
    confirmClearLocalData,
    isJumpHubStorageKey,
  };
}
