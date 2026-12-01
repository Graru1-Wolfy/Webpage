/** Resolve a path under `public/` against Vite `base` (e.g. `/Webpage/` on Pages). */
export function publicUrl(path: string): string {
  const clean = String(path || "").replace(/^\/+/, "");
  const base = import.meta.env.BASE_URL || "/";
  if (base === "/") return `/${clean}`;
  return `${base.replace(/\/?$/, "/")}${clean}`;
}
