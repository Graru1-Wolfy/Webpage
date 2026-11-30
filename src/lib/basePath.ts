/** Vite `base` with trailing slash; empty string means site root. */
export function appBasename(): string | undefined {
  const base = import.meta.env.BASE_URL || "/";
  if (base === "/") return undefined;
  return base.replace(/\/$/, "");
}

/** Resolve a site-root path against the deployed base (for plain redirects / anchors). */
export function withBase(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const base = appBasename() || "";
  return `${base}${clean}`;
}
