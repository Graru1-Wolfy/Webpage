/** Tempus Plaza map backgrounds + gameplay tags. */

export const PLAZA_SITE = "https://tempusplaza.com";

export function mapBackgroundUrls(mapName: string): string[] {
  const name = String(mapName || "").trim();
  if (!name) return [];
  return [
    `${PLAZA_SITE}/map-backgrounds/medium/${encodeURIComponent(name)}.webp`,
    `${PLAZA_SITE}/map-backgrounds/${encodeURIComponent(name)}.webp`,
  ];
}

export function plazaMapUrl(mapName: string, mapId?: number | null) {
  if (mapId != null && Number(mapId) > 0) {
    return `${PLAZA_SITE}/maps/${mapId}`;
  }
  return `${PLAZA_SITE}/maps/${encodeURIComponent(mapName)}`;
}

/** Plaza-style gameplay tags from the Filter-by-Tags UI. */
export const PLAZA_TAG_GROUPS = [
  {
    id: "soldier",
    label: "Soldier",
    accent: "sol",
    tags: [
      "Wallshot",
      "Wallpogo",
      "Sync",
      "Prefire",
      "Speedshot",
      "Floorpogo",
      "Jurf",
      "Edgebug",
      "Wallbug",
      "Texturebug",
      "Bounce",
    ],
  },
  {
    id: "demoman",
    label: "Demoman",
    accent: "demo",
    tags: ["Airpogo", "Hardpogo", "Vertical", "Downair", "Pogo", "Compact"],
  },
  {
    id: "both",
    label: "Both classes",
    accent: "overall",
    tags: ["Mixed", "Hole", "Phase", "Limited ammo", "Strafe", "Collab"],
  },
  {
    id: "extra",
    label: "Extra",
    accent: "muted",
    tags: ["KZ", "Gimmick", "Button", "Classic", "Endurance"],
  },
] as const;

export const ALL_PLAZA_TAGS = PLAZA_TAG_GROUPS.flatMap((g) => g.tags);

const bgCache = new Map<string, string | "fail">();

/** Resolve first loadable Plaza background URL for a map name. */
export function resolveMapBackground(mapName: string): Promise<string | null> {
  const cached = bgCache.get(mapName);
  if (cached === "fail") return Promise.resolve(null);
  if (cached) return Promise.resolve(cached);

  const urls = mapBackgroundUrls(mapName);
  return new Promise((resolve) => {
    let i = 0;
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      if (value) bgCache.set(mapName, value);
      else bgCache.set(mapName, "fail");
      resolve(value);
    };
    const tryNext = () => {
      if (i >= urls.length) {
        finish(null);
        return;
      }
      const url = urls[i++];
      const img = new Image();
      // Avoid referrer-based hotlink blocks when the CDN checks Origin/Referer.
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";
      const timer = window.setTimeout(() => {
        img.onload = null;
        img.onerror = null;
        tryNext();
      }, 8000);
      img.onload = () => {
        window.clearTimeout(timer);
        finish(url);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        tryNext();
      };
      img.src = url;
    };
    tryNext();
  });
}
