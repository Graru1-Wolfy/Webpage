/* Jump HUB — localStorage keys + clear helpers */

/** Known localStorage keys written by Jump HUB modules. */
export const STORAGE_KEYS = [
  "jumphub.profile.playerId",
  "jumphub.mapTags",
];

export function isJumpHubStorageKey(key) {
  return Boolean(key && (key.startsWith("jumphub.") || key.startsWith("jumphub-")));
}

/**
 * Remove Jump HUB localStorage keys. Optionally reload so views re-init cleanly.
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
      "This removes your saved Tempus profile ID and map tags on this origin.",
  );
  if (!ok) return false;
  clearLocalData({ reload: true });
  return true;
}
