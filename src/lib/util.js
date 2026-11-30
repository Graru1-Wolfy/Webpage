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

/** @deprecated Prefer named imports; kept for gradual migration / CFG standalone. */
export const JumpHubUtil = {
  VERSION,
  EXTERNAL_REL,
  escapeHtml,
};

// Hybrid: CodeMirror-era tooling and older call sites may still read window.
if (typeof window !== "undefined") {
  window.JumpHubUtil = {
    ...(window.JumpHubUtil || {}),
    VERSION,
    EXTERNAL_REL,
    escapeHtml,
  };
}
