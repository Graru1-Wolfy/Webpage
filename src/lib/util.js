/* Jump HUB — shared helpers */

export const VERSION = "1.0.0";

/** Preferred rel for target=_blank navigations. */
export const EXTERNAL_REL = "noopener noreferrer";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
