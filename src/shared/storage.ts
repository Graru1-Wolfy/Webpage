/** Jump HUB — localStorage keys + clear helpers (typed). */

/** Known localStorage keys written by Jump HUB modules. */
export const STORAGE_KEYS: string[] = [
  "jumphub.profile.playerId",
];

export function isJumpHubStorageKey(key: string | null): boolean {
  return Boolean(key && (key.startsWith("jumphub.") || key.startsWith("jumphub-")));
}

/**
 * Remove Jump HUB localStorage keys. Optionally reload so views re-init cleanly.
 * Also sweeps any `jumphub.*` / `jumphub-*` ghost keys from earlier versions.
 */
export function clearLocalData({ reload = false } = {}): string[] {
  const removed = new Set<string>();
  try {
    for (const key of STORAGE_KEYS) {
      if (localStorage.getItem(key) != null) {
        localStorage.removeItem(key);
        removed.add(key);
      }
    }
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (isJumpHubStorageKey(key)) {
        localStorage.removeItem(key!);
        removed.add(key!);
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

export function confirmClearLocalData(): boolean {
  const ok = window.confirm(
    "Clear all Jump HUB data stored in this browser?\n\n" +
      "This removes your saved Tempus profile ID on this origin.",
  );
  if (!ok) return false;
  clearLocalData({ reload: true });
  return true;
}
