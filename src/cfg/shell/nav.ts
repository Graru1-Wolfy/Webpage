export const VIEWS = ["home", "editor", "about"] as const;

export type View = (typeof VIEWS)[number];

export function normalizeView(name: string): View {
  const n = String(name || "").toLowerCase().replace(/^#/, "");
  if (!n) return "home";
  return (VIEWS as readonly string[]).includes(n) ? (n as View) : "home";
}

export function readHashView(): View {
  if (typeof location === "undefined") return "home";
  return normalizeView(location.hash);
}

export function goTo(view: View): void {
  const next = normalizeView(view);
  if (readHashView() !== next) {
    location.hash = next;
  } else if (!location.hash) {
    location.hash = next;
  }
}
