/* Jump HUB — Tempus API + Network dashboard */
import { escapeHtml, EXTERNAL_REL } from "./util.js";
import { JumpHubTags } from "./map-tags.js";

const EXT_REL = EXTERNAL_REL;

  const BASE = "https://tempus2.xyz/api/v0";
  /**
   * Plaza WR videos live here (`soldier_video` / `demoman_video`); CORS allows only tempusplaza.com.
   * Direct fetch is tried first; on failure Jump HUB falls back to corsproxy.io (disclosed in PRIVACY.md).
   */
  const PLAZA_API = "https://api.tempusplaza.com";
  const FALLBACK_LINKS = `
    <p class="error-box">
      Could not reach Tempus API from this browser.
      Open <a href="https://tempus2.xyz/" target="_blank" rel="${EXT_REL}">Tempus</a>,
      <a href="https://tempusplaza.com/" target="_blank" rel="${EXT_REL}">Plaza</a>, or
      <a href="https://tempus-demos.xyz/" target="_blank" rel="${EXT_REL}">Demos</a>.
    </p>`;

  const RATE_LIMIT_LINKS = `
    <p class="error-box">
      Tempus rate-limited this browser (HTTP 429). Wait a few seconds, then refresh —
      or open <a href="https://tempus2.xyz/" target="_blank" rel="${EXT_REL}">Tempus</a> /
      <a href="https://tempusplaza.com/" target="_blank" rel="${EXT_REL}">Plaza</a> directly.
    </p>`;

  let lastApiStatus = 0;
  /** Global Tempus throttle — only one XHR at a time + gap; 429 sets a shared cooldown. */
  let tempusQueue = Promise.resolve();
  let tempusCooldownUntil = 0;
  const TEMPUS_GAP_MS = 300;
  const tempusInflight = new Map(); // path → Promise (dedupe concurrent identical GETs)

  let mapsCache = null;
  let mapIndex = null; // name -> { solTier, demTier, solRating, demRating }
  /** mapId -> { soldier, demoman } YouTube ids from Plaza (videos only) */
  const plazaVideoCache = new Map();
  /**
   * Plaza GET /players/{id}/all-records — one request for all map completions.
   * Tempus OpenAPI only exposes per-map zone records (≈60 XHRs → 429).
   * Value: Map(`${soldier|demoman}:${mapName}` → {
   *   duration, rank, placement, points, ratingPoints
   * }) — `points` is Plaza-claimed total for that time/rank.
   */
  const plazaPlayerRecordsCache = new Map();
  const plazaPlayerRecordsInflight = new Map();
  let activeMap = null;
  let activeRankClass = 3; // map WR / top-5 focus (3 | 4)
  let rankBoard = 3; // ranks table board (3 | 4 | "overall")
  const RANKS_PAGE_SIZE = 50; // Tempus ranks endpoints always return 50
  let ranksPage = 1;
  let ranksQuery = "";
  let ranksViewMode = "browse"; // browse | search
  let ranksSearchRows = null;
  let activeTagFilters = new Set();
  let tagsPickerOpen = false;
  let mapCompletionToken = 0;
  /** Session cache: `${playerId}:${class}` → Map(mapName → completion record) */
  const playerMapCompletionCache = new Map();
  /**
   * Plaza Points calculator (tempusplaza.com maps calculator):
   *   points = completion[type][tier-1] + rating[type][rating-1] * placementPercent[placement]
   * First finish / no top time → placement term is 0 (completion only).
   * For already-completed maps prefer Plaza all-records `points` (authoritative claimed).
   */
  const PLAZA_COMPLETION = {
    map: [1, 2.5, 5, 10, 25, 50, 100, 200, 300, 400],
    course: [0.5, 1, 2, 5, 12, 25, 50, 100, 150, 200],
    bonus: [0.2, 0.5, 1, 2, 5, 10, 20, 50, 75, 100],
  };
  const PLAZA_RATING = {
    map: [1000, 700, 200, 0],
    course: [500, 250, 75, 0],
    bonus: [200, 75, 20, 0],
  };
  /** Rank → share of rating points (Plaza). Unknown ranks contribute 0. */
  const PLAZA_PLACEMENT = {
    1: 1,
    2: 0.5,
    3: 0.4,
    4: 0.35,
    5: 0.32,
    6: 0.29,
    7: 0.27,
    8: 0.25,
    9: 0.24,
    10: 0.23,
  };
  /** @deprecated use calculatePlazaPoints — kept for older call sites */
  const PLAZA_MAP_COMPLETION_POINTS = PLAZA_COMPLETION.map;
  let serverTimer = null;
  let serversCache = [];
  let ranksCache = null;
  let serverQuery = "";
  let mapsQuery = "";
  let mapsViewMode = "grid"; // grid | list
  let mapsZoneMode = "maps"; // maps | courses | bonuses
  let mapsSort = "newest"; // newest | name | sol-tier | dem-tier | sol-rating | dem-rating | sol-points | dem-points | bonuses | courses
  let mapsIntent = "all"; // all | soldier | demo | mixed
  let mapsPage = 1;
  let mapsPageSize = 20;
  let mapsFiltersOpen = false;
  let mapsSolTiers = new Set();
  let mapsDemTiers = new Set();
  let mapsSolRatings = new Set();
  let mapsDemRatings = new Set();
  /** Plaza points-calculator–style extras: both-classes | has-video | has-bonuses | multi-course | sol-rated | dem-rated */
  let mapsExtras = new Set();
  const mapBgCache = new Map(); // name -> url string | "fail"
  let populatedOnly = false;
  let serverKind = "all";
  let serverTierMax = 0;
  /**
   * Region filter (Tempus OpenAPI v0):
   * - "" → all
   * - "@europe" / "@us" / "@asia" / … → continental group
   * - "Germany" → exact `server_info.country` from GET /servers/statusList
   * @see https://tempus2.xyz/apidocs/
   */
  let serverRegion = "";
  let regionDefaultApplied = false;
  let expandedServerId = null;
  let expandPanelTab = "players"; // players | map | connect

  /**
   * Groups over Tempus `server_info.country` strings from
   * GET https://tempus2.xyz/api/v0/servers/statusList
   * (schema: apidocs → servers/statusList → server_info.country).
   */
  const REGION_GROUPS = [
    {
      id: "europe",
      label: "Europe",
      countries: [
        "United Kingdom",
        "Germany",
        "France",
        "Netherlands",
        "Sweden",
        "Finland",
        "Norway",
        "Denmark",
        "Poland",
        "Russia",
        "Spain",
        "Italy",
        "Portugal",
        "Belgium",
        "Austria",
        "Switzerland",
        "Czech Republic",
        "Ireland",
        "Ukraine",
        "Romania",
        "Hungary",
        "Turkey",
        "Israel",
      ],
    },
    {
      id: "us",
      label: "US",
      countries: ["United States", "Canada", "Mexico"],
    },
    {
      id: "asia",
      label: "Asia",
      countries: [
        "Japan",
        "South Korea",
        "China",
        "Taiwan",
        "Singapore",
        "Hong Kong",
        "India",
        "United Arab Emirates",
        "Bahrain",
      ],
    },
    {
      id: "oceania",
      label: "Oceania",
      countries: ["Australia", "New Zealand"],
    },
    {
      id: "south-america",
      label: "South America",
      countries: ["Brazil", "Argentina", "Chile"],
    },
    {
      id: "africa",
      label: "Africa",
      countries: ["South Africa"],
    },
  ];

  const COUNTRY_TO_REGION = (() => {
    const map = Object.create(null);
    for (const g of REGION_GROUPS) {
      for (const c of g.countries) map[c] = g.id;
    }
    return map;
  })();

  /**
   * Tempus `server_info.shortname` prefixes from statusList (US1, DE3, FRA1, HKG2…).
   * Longest prefix first — used when `country` is empty.
   */
  const SHORTNAME_REGION_PREFIXES = [
    ["HKG", "asia"],
    ["BHR", "asia"],
    ["FRA", "europe"],
    ["GBR", "europe"],
    ["DEV", "other"],
    ["US", "us"],
    ["AU", "oceania"],
    ["NZ", "oceania"],
    ["DE", "europe"],
    ["EU", "europe"],
    ["FI", "europe"],
    ["SE", "europe"],
    ["RU", "europe"],
    ["JP", "asia"],
    ["KR", "asia"],
    ["SG", "asia"],
    ["AE", "asia"],
    ["BR", "south-america"],
    ["AR", "south-america"],
    ["ZA", "africa"],
  ];

  /** ISO 3166-1 alpha-2 → Tempus `server_info.country` / player `country` names */
  const REGION_CODE_TO_COUNTRY = {
    US: "United States",
    GB: "United Kingdom",
    UK: "United Kingdom",
    DE: "Germany",
    AU: "Australia",
    CA: "Canada",
    FR: "France",
    NL: "Netherlands",
    SE: "Sweden",
    FI: "Finland",
    NO: "Norway",
    DK: "Denmark",
    PL: "Poland",
    RU: "Russia",
    BR: "Brazil",
    ES: "Spain",
    IT: "Italy",
    PT: "Portugal",
    BE: "Belgium",
    AT: "Austria",
    CH: "Switzerland",
    CZ: "Czech Republic",
    IE: "Ireland",
    NZ: "New Zealand",
    JP: "Japan",
    KR: "South Korea",
    CN: "China",
    TW: "Taiwan",
    SG: "Singapore",
    HK: "Hong Kong",
    AR: "Argentina",
    CL: "Chile",
    MX: "Mexico",
    ZA: "South Africa",
    UA: "Ukraine",
    RO: "Romania",
    HU: "Hungary",
    TR: "Turkey",
    IL: "Israel",
    IN: "India",
    AE: "United Arab Emirates",
    BH: "Bahrain",
  };

  /** Common IANA timezones → Tempus country (when locale region is missing/ambiguous) */
  const TIMEZONE_TO_COUNTRY = {
    "America/New_York": "United States",
    "America/Chicago": "United States",
    "America/Denver": "United States",
    "America/Los_Angeles": "United States",
    "America/Phoenix": "United States",
    "America/Anchorage": "United States",
    "America/Honolulu": "United States",
    "America/Toronto": "Canada",
    "America/Vancouver": "Canada",
    "America/Edmonton": "Canada",
    "America/Winnipeg": "Canada",
    "America/Halifax": "Canada",
    "America/Sao_Paulo": "Brazil",
    "America/Argentina/Buenos_Aires": "Argentina",
    "America/Santiago": "Chile",
    "America/Mexico_City": "Mexico",
    "Europe/London": "United Kingdom",
    "Europe/Berlin": "Germany",
    "Europe/Paris": "France",
    "Europe/Amsterdam": "Netherlands",
    "Europe/Stockholm": "Sweden",
    "Europe/Helsinki": "Finland",
    "Europe/Oslo": "Norway",
    "Europe/Copenhagen": "Denmark",
    "Europe/Warsaw": "Poland",
    "Europe/Moscow": "Russia",
    "Europe/Madrid": "Spain",
    "Europe/Rome": "Italy",
    "Europe/Lisbon": "Portugal",
    "Europe/Brussels": "Belgium",
    "Europe/Vienna": "Austria",
    "Europe/Zurich": "Switzerland",
    "Europe/Prague": "Czech Republic",
    "Europe/Dublin": "Ireland",
    "Europe/Kyiv": "Ukraine",
    "Europe/Bucharest": "Romania",
    "Europe/Budapest": "Hungary",
    "Europe/Istanbul": "Turkey",
    "Australia/Sydney": "Australia",
    "Australia/Melbourne": "Australia",
    "Australia/Brisbane": "Australia",
    "Australia/Perth": "Australia",
    "Pacific/Auckland": "New Zealand",
    "Asia/Tokyo": "Japan",
    "Asia/Seoul": "South Korea",
    "Asia/Shanghai": "China",
    "Asia/Taipei": "Taiwan",
    "Asia/Singapore": "Singapore",
    "Asia/Hong_Kong": "Hong Kong",
    "Asia/Jerusalem": "Israel",
    "Asia/Kolkata": "India",
    "Africa/Johannesburg": "South Africa",
  };

  function detectDeviceCountry() {
    try {
      const lang = String(navigator.language || navigator.userLanguage || "");
      const localeRegion = lang.includes("-") ? lang.split("-").pop().toUpperCase() : "";
      if (localeRegion && REGION_CODE_TO_COUNTRY[localeRegion]) {
        return REGION_CODE_TO_COUNTRY[localeRegion];
      }
    } catch {
      /* ignore */
    }
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TIMEZONE_TO_COUNTRY[tz]) return TIMEZONE_TO_COUNTRY[tz];
    } catch {
      /* ignore */
    }
    return "";
  }

  function regionFromShortname(shortname) {
    const sn = String(shortname || "").toUpperCase();
    if (!sn) return "";
    for (const [prefix, region] of SHORTNAME_REGION_PREFIXES) {
      if (sn.startsWith(prefix)) return region;
    }
    return "";
  }

  function regionGroupIdForCountry(country) {
    const c = String(country || "");
    if (!c) return "other";
    return COUNTRY_TO_REGION[c] || "other";
  }

  /** Resolve region for a statusList row (enriched or raw). */
  function regionGroupIdForServer(s) {
    const country = s.country || s.server_info?.country || s.info?.country || "";
    if (country && COUNTRY_TO_REGION[country]) return COUNTRY_TO_REGION[country];
    const short =
      s.shortname || s.info?.shortname || s.server_info?.shortname || "";
    const fromShort = regionFromShortname(short);
    if (fromShort && fromShort !== "other") return fromShort;
    if (country) return "other";
    return fromShort || "other";
  }

  function regionGroupLabel(id) {
    return REGION_GROUPS.find((g) => g.id === id)?.label || id;
  }

  /** Active filter token → human label for UI notes. */
  function serverRegionFilterLabel() {
    if (!serverRegion) return "All regions";
    if (serverRegion.startsWith("@")) {
      const id = serverRegion.slice(1);
      return id === "other" ? "Other" : regionGroupLabel(id);
    }
    return serverRegion;
  }

  function serverMatchesRegionFilter(s) {
    if (!serverRegion) return true;
    const country = s.country || s.server_info?.country || s.info?.country || "";
    if (serverRegion.startsWith("@")) {
      const id = serverRegion.slice(1);
      return regionGroupIdForServer(s) === id;
    }
    return country === serverRegion;
  }

  function applyDefaultRegionFromDevice() {
    if (regionDefaultApplied) return;
    regionDefaultApplied = true;
    const preferred = detectDeviceCountry();
    if (!preferred) return;
    const group = regionGroupIdForCountry(preferred);
    const onlineCountries = new Set(
      onlineServers(serversCache)
        .map((s) => s.server_info?.country)
        .filter(Boolean)
    );
    // Prefer continental group when any server in that group is online
    if (group !== "other") {
      const groupCountries = REGION_GROUPS.find((g) => g.id === group)?.countries || [];
      if (groupCountries.some((c) => onlineCountries.has(c))) {
        serverRegion = `@${group}`;
        return;
      }
    }
    if (onlineCountries.has(preferred)) serverRegion = preferred;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function apiErrorFallbackHtml() {
    return lastApiStatus === 429 ? RATE_LIMIT_LINKS : FALLBACK_LINKS;
  }

  function noteTempusCooldown(ms) {
    const until = Date.now() + Math.max(0, ms);
    if (until > tempusCooldownUntil) tempusCooldownUntil = until;
  }

  async function waitTempusSlot() {
    const wait = tempusCooldownUntil - Date.now();
    if (wait > 0) await sleep(wait);
  }

  /** Single in-flight Tempus GET (no queue). */
  async function apiFetchOnce(path, { retries = 5 } = {}) {
    const url = `${BASE}/${path.replace(/^\//, "")}`;
    let lastErr;
    for (let attempt = 0; attempt < retries; attempt++) {
      await waitTempusSlot();
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        lastApiStatus = res.status;
        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("Retry-After") || 0);
          const waitMs = Math.max(
            (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 + attempt * 2) * 1000,
            1500 * (attempt + 1)
          );
          noteTempusCooldown(waitMs);
          lastErr = new Error("Tempus 429");
          continue;
        }
        if (!res.ok) throw new Error(`Tempus ${res.status}`);
        return res.json();
      } catch (err) {
        lastErr = err;
        if (String(err?.message || "").includes("429")) {
          /* cooldown already set */
        } else if (attempt < retries - 1) {
          noteTempusCooldown(400 * (attempt + 1));
        }
      }
    }
    throw lastErr || new Error(lastApiStatus === 429 ? "Tempus 429" : "Tempus request failed");
  }

  /**
   * Tempus GET — serialized queue (1 at a time), path dedupe, 429 shared cooldown.
   * Parallel bursts are what trip Tempus; never fan out raw fetch() to BASE.
   */
  function api(path, opts) {
    const key = String(path || "").replace(/^\//, "");
    if (tempusInflight.has(key)) return tempusInflight.get(key);

    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const prev = tempusQueue;
    tempusQueue = prev.then(() => gate);

    const work = (async () => {
      await prev.catch(() => {});
      try {
        return await apiFetchOnce(key, opts);
      } finally {
        noteTempusCooldown(TEMPUS_GAP_MS);
        release();
      }
    })();

    tempusInflight.set(key, work);
    work.finally(() => {
      if (tempusInflight.get(key) === work) tempusInflight.delete(key);
    });
    return work;
  }

  function formatDuration(sec) {
    if (sec == null || Number.isNaN(sec)) return "—";
    const s = Number(sec);
    const m = Math.floor(s / 60);
    const r = (s % 60).toFixed(3);
    return m > 0 ? `${m}:${r.padStart(6, "0")}` : Number(r).toFixed(3);
  }

  /** Normalize Tempus YouTube IDs; reject junk so we never emit a broken iframe. */
  function youtubeVideoId(raw) {
    if (raw == null) return "";
    const s = String(raw).trim();
    if (!s) return "";
    const fromUrl = s.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    const id = fromUrl ? fromUrl[1] : s;
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : "";
  }

  /** Plaza stores missing videos as null or the string "null". */
  function plazaVideoId(raw) {
    if (raw == null) return "";
    const s = String(raw).trim();
    if (!s || s.toLowerCase() === "null") return "";
    return youtubeVideoId(s);
  }

  function mergeMapVideos(plaza, tempus) {
    return {
      soldier: plazaVideoId(plaza?.soldier) || youtubeVideoId(tempus?.soldier) || "",
      demoman: plazaVideoId(plaza?.demoman) || youtubeVideoId(tempus?.demoman) || "",
    };
  }

  async function fetchJsonPreferDirect(url) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      /* Plaza blocks non-plaza Origins; fall through to public CORS proxy (see PRIVACY.md). */
    }
    // Public third-party proxy — disclosed to users; prefer direct Plaza when Origin allows it.
    const proxy = `https://corsproxy.io/?${encodeURIComponent(url)}`;
    const res2 = await fetch(proxy);
    if (!res2.ok) throw new Error(`Plaza proxy ${res2.status}`);
    return res2.json();
  }

  /** Plaza map page source: GET /maps/{id} → soldier_video / demoman_video */
  async function getPlazaMapVideos(mapId) {
    const id = Number(mapId);
    if (!Number.isFinite(id) || id <= 0) return null;
    if (plazaVideoCache.has(id)) return plazaVideoCache.get(id);
    try {
      const data = await fetchJsonPreferDirect(`${PLAZA_API}/maps/${id}`);
      const row = data?.map && typeof data.map === "object" ? data.map : data;
      const vids = {
        soldier: plazaVideoId(row?.soldier_video),
        demoman: plazaVideoId(row?.demoman_video),
      };
      plazaVideoCache.set(id, vids);
      return vids;
    } catch {
      return null;
    }
  }

  function ytEmbedSrc(videoId) {
    const params = new URLSearchParams({ rel: "0" });
    // YouTube Error 153: embed needs a real http(s) origin/referrer (not file://).
    const origin = typeof location !== "undefined" ? location.origin : "";
    if (/^https?:\/\//i.test(origin)) params.set("origin", origin);
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params}`;
  }

  function ytEmbedHtml(videoId, label) {
    const id = youtubeVideoId(videoId);
    if (!id) return "";
    const title = escapeHtml(`${label} WR video`);
    const src = escapeHtml(ytEmbedSrc(id));
    const watch = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
    return `
      <div class="map-video">
        <div class="map-video-label">${escapeHtml(label)}</div>
        <div class="map-video-frame">
          <iframe
            src="${src}"
            title="${title}"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
            referrerpolicy="strict-origin-when-cross-origin"
          ></iframe>
        </div>
        <a class="map-video-open tiny muted" href="${watch}" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      </div>`;
  }

  function mapVideosHtml(videos) {
    const sol = ytEmbedHtml(videos?.soldier, "Soldier");
    const dem = ytEmbedHtml(videos?.demoman, "Demoman");
    if (!sol && !dem) return "";
    const both = sol && dem ? " has-both" : "";
    return `<div class="map-videos${both}" aria-label="WR videos">${sol}${dem}</div>`;
  }

  function mapClassLabel() {
    return activeRankClass === 4 ? "Demoman" : "Soldier";
  }

  function rankBoardLabel() {
    if (rankBoard === "overall") return "Overall";
    return rankBoard === 4 ? "Demoman" : "Soldier";
  }

  function pickTier(tierInfo, classId, nameKey) {
    if (!tierInfo) return null;
    const v = tierInfo[classId] ?? tierInfo[String(classId)] ?? tierInfo[nameKey];
    return v == null ? null : Number(v);
  }

  function buildMapIndex(list) {
    const idx = Object.create(null);
    (list || []).forEach((m) => {
      const name = m.name || m.map_info?.name;
      if (!name) return;
      idx[name] = {
        solTier: pickTier(m.tier_info, 3, "soldier"),
        demTier: pickTier(m.tier_info, 4, "demoman"),
        solRating: pickTier(m.rating_info, 3, "soldier"),
        demRating: pickTier(m.rating_info, 4, "demoman"),
      };
    });
    mapIndex = idx;
    return idx;
  }

  async function ensureMapIndex() {
    if (mapIndex) return mapIndex;
    const list = await getDetailedMaps();
    return buildMapIndex(list);
  }

  function mapMeta(mapName) {
    if (!mapName || !mapIndex) return null;
    return mapIndex[mapName] || null;
  }

  /** beginner | rank | open */
  function parseServerKind(name) {
    const n = String(name || "").toLowerCase();
    if (/beginner|beginners/.test(n)) return "beginner";
    if (/rank\s*\d+|apenas rank|rank only/.test(n)) return "rank";
    return "open";
  }

  function kindLabel(kind) {
    if (kind === "beginner") return "Beginner";
    if (kind === "rank") return "Rank-limited";
    return "Open";
  }

  function connectHost(server) {
    const info = server.server_info || {};
    const host = info.ipAddr || info.addr || "";
    const port = info.port || 27015;
    if (!host) return null;
    return { host, port, cmd: `connect ${host}:${port}`, steam: `steam://connect/${host}:${port}` };
  }

  function onlineServers(list) {
    return (list || [])
      .filter((s) => s.game_info && !s.server_info?.hidden)
      .sort((a, b) => (b.game_info.playerCount || 0) - (a.game_info.playerCount || 0));
  }

  function enrichServer(s) {
    const g = s.game_info;
    const info = s.server_info;
    const map = g.currentMap || "";
    const meta = mapMeta(map);
    const kind = parseServerKind(info.name);
    return {
      raw: s,
      g,
      info,
      map,
      kind,
      kindLabel: kindLabel(kind),
      country: info.country || "",
      connect: connectHost(s),
      solTier: meta?.solTier ?? null,
      demTier: meta?.demTier ?? null,
      solRating: meta?.solRating ?? null,
      demRating: meta?.demRating ?? null,
    };
  }

  function filteredServers() {
    const q = serverQuery.trim().toLowerCase();
    return onlineServers(serversCache)
      .map(enrichServer)
      .filter((s) => {
        if (populatedOnly && !(s.g.playerCount > 0)) return false;
        if (serverKind !== "all" && s.kind !== serverKind) return false;
        if (!serverMatchesRegionFilter(s)) return false;
        if (serverTierMax > 0) {
          const st = s.solTier;
          const dt = s.demTier;
          // keep if either class is within max, or unknown map meta
          if (st != null || dt != null) {
            const ok =
              (st != null && st <= serverTierMax) || (dt != null && dt <= serverTierMax);
            if (!ok) return false;
          }
        }
        if (!q) return true;
        const hay = `${s.info.name} ${s.country} ${s.info.shortname || ""} ${s.map} ${s.kindLabel}`.toLowerCase();
        return hay.includes(q);
      });
  }

  /** @see https://tempus2.xyz/apidocs/ — GET /servers/statusList */
  async function getServers() {
    return api("servers/statusList");
  }

  async function getRanks(board, start = 0) {
    const base = board === "overall" ? "ranks/overall" : `ranks/class/${board}`;
    const offset = Math.max(0, Number(start) || 0);
    const path = offset > 0 ? `${base}?start=${offset}` : base;
    return api(path);
  }

  /** Tempus: start=0/1 → ranks 1–50; start=N (N≥2) → begins at rank N. */
  function ranksApiStart(page) {
    const p = Math.max(1, Number(page) || 1);
    if (p <= 1) return 0;
    return (p - 1) * RANKS_PAGE_SIZE + 1;
  }

  function ranksTotalPages(count) {
    const n = Math.max(0, Number(count) || 0);
    return Math.max(1, Math.ceil(n / RANKS_PAGE_SIZE) || 1);
  }

  function tempusPlayerUrl(id) {
    return window.JumpHubProfile?.tempusPlayerUrl?.(id) ||
      `https://tempus2.xyz/players/${encodeURIComponent(id)}`;
  }

  function openPlayerProfile(playerId, extra = {}) {
    const id = Number(playerId);
    if (!Number.isFinite(id) || id <= 0) return;
    if (window.JumpHubProfile?.openProfileChooser) {
      window.JumpHubProfile.openProfileChooser({
        id,
        name: extra.name || "",
        steamid: extra.steamid || "",
      });
      return;
    }
    if (window.JumpHubProfile?.openPlayer) {
      window.JumpHubProfile.openPlayer(id, extra);
      return;
    }
    window.open(tempusPlayerUrl(id), "_blank", "noopener,noreferrer");
  }

  function boardRankFromStats(stats) {
    if (!stats) return { rank: null, points: null, title: "" };
    if (rankBoard === "overall") {
      const info = stats.rank_info || {};
      return { rank: info.rank ?? null, points: info.points ?? null, title: "" };
    }
    const classes = stats.class_rank_info || {};
    const info = classes[String(rankBoard)] || classes[rankBoard] || {};
    return { rank: info.rank ?? null, points: info.points ?? null, title: info.title || "" };
  }

  async function getMapOverview(name) {
    return api(`maps/name/${encodeURIComponent(name)}/fullOverview`);
  }

  function profilePlayerId() {
    const id = window.JumpHubProfile?.loadStoredId?.();
    return id != null && Number(id) > 0 ? Number(id) : null;
  }

  function classKeyToPlazaClass(cls) {
    return cls === 4 || cls === "4" || cls === "demoman" || cls === "demo"
      ? "demoman"
      : "soldier";
  }

  function plazaRecordKey(className, mapName) {
    return `${className}:${String(mapName || "").toLowerCase()}`;
  }

  /**
   * One Plaza bulk fetch for all map times.
   * Tempus apidocs only offer per-map zone records — those 429 after ~60 calls.
   */
  async function getPlazaPlayerMapRecords(playerId) {
    const id = Number(playerId);
    if (!Number.isFinite(id) || id <= 0) return null;
    if (plazaPlayerRecordsCache.has(id)) return plazaPlayerRecordsCache.get(id);
    if (plazaPlayerRecordsInflight.has(id)) return plazaPlayerRecordsInflight.get(id);

    const work = (async () => {
      try {
        const data = await fetchJsonPreferDirect(`${PLAZA_API}/players/${id}/all-records`);
        const list = Array.isArray(data) ? data : [];
        const byKey = new Map();
        for (const r of list) {
          if (!r || r.type !== "map") continue;
          const cls = String(r.class || "").toLowerCase();
          if (cls !== "soldier" && cls !== "demoman") continue;
          const name = r.map_name;
          if (!name) continue;
          const key = plazaRecordKey(cls, name);
          const duration = r.duration != null ? Number(r.duration) : null;
          const rank = r.rank != null ? Number(r.rank) : null;
          const placement = r.placement != null ? Number(r.placement) : null;
          const points = r.points != null ? Number(r.points) : null;
          const ratingPoints =
            r.rating_points != null ? Number(r.rating_points) : null;
          const prev = byKey.get(key);
          if (
            !prev ||
            (duration != null && (prev.duration == null || duration < prev.duration))
          ) {
            byKey.set(key, {
              completed: true,
              duration,
              rank,
              placement: Number.isFinite(placement) ? placement : null,
              points: Number.isFinite(points) ? points : null,
              ratingPoints: Number.isFinite(ratingPoints) ? ratingPoints : null,
            });
          }
        }
        plazaPlayerRecordsCache.set(id, byKey);
        return byKey;
      } catch {
        return null;
      } finally {
        plazaPlayerRecordsInflight.delete(id);
      }
    })();

    plazaPlayerRecordsInflight.set(id, work);
    return work;
  }

  function clearPlayerCompletionCache(playerId = null) {
    if (playerId == null) {
      playerMapCompletionCache.clear();
      plazaPlayerRecordsCache.clear();
      plazaPlayerRecordsInflight.clear();
      return;
    }
    const id = Number(playerId);
    plazaPlayerRecordsCache.delete(id);
    plazaPlayerRecordsInflight.delete(id);
    const prefix = `${playerId}:`;
    for (const key of [...playerMapCompletionCache.keys()]) {
      if (key.startsWith(prefix)) playerMapCompletionCache.delete(key);
    }
  }

  /**
   * Completions from Plaza all-records (1 XHR), not Tempus per-map zone spam.
   * Returns { completed, duration, rank, placement, points, ratingPoints, unknown }.
   */
  async function getCachedPlayerMapCompletion(mapName, playerId, cls) {
    const className = classKeyToPlazaClass(cls);
    const cacheKey = `${playerId}:${className}`;
    let bucket = playerMapCompletionCache.get(cacheKey);
    if (!bucket) {
      bucket = new Map();
      playerMapCompletionCache.set(cacheKey, bucket);
    }
    const mapKey = String(mapName || "").toLowerCase();
    if (bucket.has(mapKey)) return bucket.get(mapKey);

    const emptyMiss = {
      completed: false,
      duration: null,
      rank: null,
      placement: null,
      points: null,
      ratingPoints: null,
      unknown: false,
    };

    const plaza = await getPlazaPlayerMapRecords(playerId);
    if (!plaza) {
      return { ...emptyMiss, unknown: true };
    }
    for (const [k, rec] of plaza) {
      if (!k.startsWith(`${className}:`)) continue;
      const name = k.slice(className.length + 1);
      bucket.set(name, {
        completed: true,
        duration: rec.duration,
        rank: rec.rank,
        placement: rec.placement ?? null,
        points: rec.points ?? null,
        ratingPoints: rec.ratingPoints ?? null,
        unknown: false,
      });
    }
    if (bucket.has(mapKey)) return bucket.get(mapKey);
    bucket.set(mapKey, emptyMiss);
    return emptyMiss;
  }

  function completionCellHtml(cls, label, rec) {
    if (!rec) {
      return `<span class="map-completion-cell ${cls} is-empty">
        <span class="label">${label}</span>
        <span class="status">No time</span>
      </span>`;
    }
    const rank =
      rec.rank != null ? `#${Number(rec.rank).toLocaleString()}` : "—";
    const pts =
      rec.points != null && Number.isFinite(Number(rec.points))
        ? `${Number(rec.points).toLocaleString(undefined, {
            maximumFractionDigits: 1,
          })} pts`
        : null;
    return `<span class="map-completion-cell ${cls}">
      <span class="label">${label}</span>
      <span class="time">${escapeHtml(formatDuration(rec.duration))}</span>
      <span class="rank">${escapeHtml(rank)}${
        pts ? ` · ${escapeHtml(pts)}` : ""
      }</span>
    </span>`;
  }

  async function refreshMapCompletion() {
    const el = document.getElementById("map-completion");
    if (!el) return;
    const token = ++mapCompletionToken;
    const mapName = activeMap?.map_info?.name;
    const playerId = profilePlayerId();

    if (!mapName || !playerId) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }

    el.hidden = false;
    el.innerHTML = `<div class="map-completion-inner is-loading">
      <span class="map-completion-kicker">Your times</span>
      <span class="muted tiny">Loading…</span>
    </div>`;

    try {
      const plaza = await getPlazaPlayerMapRecords(playerId);
      if (token !== mapCompletionToken) return;
      if (!plaza) throw new Error("Plaza records unavailable");
      const sol = plaza.get(plazaRecordKey("soldier", mapName));
      const demo = plaza.get(plazaRecordKey("demoman", mapName));
      el.innerHTML = `<div class="map-completion-inner">
        <span class="map-completion-kicker">Your times · ${escapeHtml(mapName)}</span>
        <div class="map-completion-cells" aria-label="Your map completions">
          ${completionCellHtml("sol", "Sol", sol || null)}
          ${completionCellHtml("demo", "Demo", demo || null)}
        </div>
      </div>`;
    } catch {
      if (token !== mapCompletionToken) return;
      el.innerHTML = `<div class="map-completion-inner is-error">
        <span class="map-completion-kicker">Your times</span>
        <span class="map-completion-error">Could not load completions. Try again shortly.</span>
      </div>`;
    }
  }

  async function getDetailedMaps() {
    if (mapsCache) return mapsCache;
    mapsCache = await api("maps/detailedList");
    buildMapIndex(mapsCache);
    return mapsCache;
  }

  function setUpdated() {
    const el = document.getElementById("net-updated");
    if (el) el.textContent = `Updated ${new Date().toLocaleTimeString()}`;
  }

  function livePlayerCount() {
    return onlineServers(serversCache).reduce((n, s) => n + (s.game_info.playerCount || 0), 0);
  }

  function updateHomeNetworkTile() {
    const el = document.getElementById("home-net-players");
    const tile = document.getElementById("tile-network");
    if (!serversCache.length) {
      if (el) el.textContent = "Players —";
      tile?.classList.remove("is-live");
      return;
    }
    const players = livePlayerCount();
    const servers = onlineServers(serversCache).length;
    const tileText = `${players.toLocaleString()} player${players === 1 ? "" : "s"} · ${servers} servers`;
    if (el) el.textContent = tileText;
    tile?.classList.toggle("is-live", players > 0);
  }

  function renderStats() {
    const el = document.getElementById("net-stats");
    const online = onlineServers(serversCache);
    const players = livePlayerCount();
    const busy = online.filter((s) => (s.game_info.playerCount || 0) > 0).length;
    updateHomeNetworkTile();
    if (!el) return;
    el.innerHTML = `
      <span class="stat-chip"><span class="stat-val">${online.length}</span><span class="stat-label">servers</span></span>
      <span class="stat-chip"><span class="stat-val">${players}</span><span class="stat-label">players</span></span>
      <span class="stat-chip"><span class="stat-val">${busy}</span><span class="stat-label">populated</span></span>
    `;
  }

  function normalizeMapEntry(m) {
    const name = m.name || m.map_info?.name || "";
    const z = m.zone_counts || {};
    const solTier = pickTier(m.tier_info, 3, "soldier");
    const demTier = pickTier(m.tier_info, 4, "demoman");
    let intent = "mixed";
    if (solTier != null && demTier != null) {
      if (solTier < demTier) intent = "soldier";
      else if (demTier < solTier) intent = "demo";
      else intent = "mixed";
    } else if (solTier != null) intent = "soldier";
    else if (demTier != null) intent = "demo";
    return {
      id: m.id ?? 0,
      name,
      solTier,
      demTier,
      solRating: pickTier(m.rating_info, 3, "soldier"),
      demRating: pickTier(m.rating_info, 4, "demoman"),
      courses: Number(z.course || 0),
      bonuses: Number(z.bonus || 0),
      authors: (m.authors || []).map((a) => a.name).filter(Boolean),
      videos: m.videos || {},
      intent,
      hasVideo: !!(m.videos?.soldier || m.videos?.demoman),
      raw: m,
    };
  }

  function setInFilter(set, value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    if (set.has(n)) set.delete(n);
    else set.add(n);
  }

  function matchesTierSet(value, set) {
    if (!set.size) return true;
    if (value == null) return set.has(0);
    return set.has(Number(value));
  }

  function matchesRatingSet(value, set) {
    if (!set.size) return true;
    if (value == null) return false;
    return set.has(Number(value));
  }

  function sortMaps(list) {
    const tierOr = (v) => (v == null ? 99 : Number(v));
    // Plaza: R1 pays most rating pts, R4 pays 0. Unrated last.
    const ratingBestFirst = (a, b) => {
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return Number(a) - Number(b);
    };
    const pointsDesc = (pa, pb) => (pb || 0) - (pa || 0);
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (mapsSort) {
        case "sol-tier":
          return tierOr(a.solTier) - tierOr(b.solTier) || a.name.localeCompare(b.name);
        case "dem-tier":
          return tierOr(a.demTier) - tierOr(b.demTier) || a.name.localeCompare(b.name);
        case "sol-rating":
          return (
            ratingBestFirst(a.solRating, b.solRating) ||
            tierOr(a.solTier) - tierOr(b.solTier) ||
            a.name.localeCompare(b.name)
          );
        case "dem-rating":
          return (
            ratingBestFirst(a.demRating, b.demRating) ||
            tierOr(a.demTier) - tierOr(b.demTier) ||
            a.name.localeCompare(b.name)
          );
        case "sol-points": {
          const pa = mapCompletionPoints(a.solTier);
          const pb = mapCompletionPoints(b.solTier);
          return (
            pointsDesc(pa, pb) ||
            ratingBestFirst(a.solRating, b.solRating) ||
            a.name.localeCompare(b.name)
          );
        }
        case "dem-points": {
          const pa = mapCompletionPoints(a.demTier);
          const pb = mapCompletionPoints(b.demTier);
          return (
            pointsDesc(pa, pb) ||
            ratingBestFirst(a.demRating, b.demRating) ||
            a.name.localeCompare(b.name)
          );
        }
        case "bonuses":
          return b.bonuses - a.bonuses || a.name.localeCompare(b.name);
        case "courses":
          return b.courses - a.courses || a.name.localeCompare(b.name);
        case "name":
          return a.name.localeCompare(b.name);
        case "newest":
        default:
          return (b.id || 0) - (a.id || 0) || a.name.localeCompare(b.name);
      }
    });
    return sorted;
  }

  function matchesExtras(m) {
    if (!mapsExtras.size) return true;
    if (mapsExtras.has("both-classes") && !(m.solTier != null && m.demTier != null)) return false;
    if (mapsExtras.has("has-video") && !m.hasVideo) return false;
    if (mapsExtras.has("has-bonuses") && !(m.bonuses > 0)) return false;
    if (mapsExtras.has("multi-course") && !(m.courses > 1)) return false;
    if (mapsExtras.has("sol-rated") && m.solRating == null) return false;
    if (mapsExtras.has("dem-rated") && m.demRating == null) return false;
    return true;
  }

  function filteredMaps() {
    const q = mapsQuery.trim().toLowerCase();
    const list = (mapsCache || []).map(normalizeMapEntry).filter((m) => m.name);
    const tagged = list.filter((m) => {
      if (activeTagFilters.size && !JumpHubTags.mapHasTags(m.name, [...activeTagFilters])) return false;
      if (!matchesTierSet(m.solTier, mapsSolTiers)) return false;
      if (!matchesTierSet(m.demTier, mapsDemTiers)) return false;
      if (!matchesRatingSet(m.solRating, mapsSolRatings)) return false;
      if (!matchesRatingSet(m.demRating, mapsDemRatings)) return false;
      if (!matchesExtras(m)) return false;
      if (mapsZoneMode === "courses" && !(m.courses > 0)) return false;
      if (mapsZoneMode === "bonuses" && !(m.bonuses > 0)) return false;
      if (mapsIntent !== "all" && m.intent !== mapsIntent) return false;
      if (q) {
        const authors = m.authors.join(" ").toLowerCase();
        if (!m.name.toLowerCase().includes(q) && !authors.includes(q)) return false;
      }
      return true;
    });
    return sortMaps(tagged);
  }

  /** Tempus Plaza card backgrounds: /map-backgrounds/medium/{name}.webp */
  function mapBackgroundUrls(mapName) {
    const name = encodeURIComponent(mapName);
    return [
      `https://tempusplaza.com/map-backgrounds/medium/${name}.webp`,
      `https://tempusplaza.com/map-backgrounds/${name}.webp`,
    ];
  }

  function applyMapCardBackgrounds(root) {
    root?.querySelectorAll(".map-card[data-map]").forEach((card) => {
      const name = card.dataset.map;
      if (!name) return;
      const cached = mapBgCache.get(name);
      if (cached === "fail") return;
      if (cached && cached !== "fail") {
        card.dataset.mapBgUrl = cached;
        card.style.setProperty("--map-bg", `url("${cached}")`);
        card.classList.add("has-map-bg");
        return;
      }
      const urls = mapBackgroundUrls(name);
      let i = 0;
      const tryNext = () => {
        if (i >= urls.length) {
          mapBgCache.set(name, "fail");
          card.classList.remove("has-map-bg");
          card.style.removeProperty("--map-bg");
          return;
        }
        const url = urls[i++];
        const img = new Image();
        img.onload = () => {
          mapBgCache.set(name, url);
          card.dataset.mapBgUrl = url;
          card.style.setProperty("--map-bg", `url("${url}")`);
          card.classList.add("has-map-bg");
        };
        img.onerror = tryNext;
        img.src = url;
      };
      tryNext();
    });
  }

  function serversOnMap(mapName, { applyRegion = true } = {}) {
    if (!mapName) return [];
    return onlineServers(serversCache)
      .map(enrichServer)
      .filter((s) => s.map === mapName)
      .filter((s) => (applyRegion ? serverMatchesRegionFilter(s) : true))
      .sort((a, b) => (b.g.playerCount || 0) - (a.g.playerCount || 0));
  }

  /** Aggregate live servers → unique maps (players / server count). */
  function mapsCurrentlyRunning({ applyRegion = true } = {}) {
    const byMap = new Map();
    for (const s of onlineServers(serversCache).map(enrichServer)) {
      if (!s.map) continue;
      if (applyRegion && !serverMatchesRegionFilter(s)) continue;
      const cur = byMap.get(s.map) || {
        map: s.map,
        players: 0,
        servers: 0,
        solTier: s.solTier,
        demTier: s.demTier,
      };
      cur.players += Number(s.g.playerCount) || 0;
      cur.servers += 1;
      if (cur.solTier == null && s.solTier != null) cur.solTier = s.solTier;
      if (cur.demTier == null && s.demTier != null) cur.demTier = s.demTier;
      byMap.set(s.map, cur);
    }
    return [...byMap.values()].sort(
      (a, b) =>
        b.players - a.players || b.servers - a.servers || a.map.localeCompare(b.map)
    );
  }

  function renderMapsCurrentlyRunning() {
    const root = document.getElementById("maps-currently-running");
    const list = document.getElementById("maps-running-list");
    const meta = document.getElementById("maps-running-meta");
    if (!root || !list) return;

    if (!serversCache.length) {
      root.hidden = false;
      if (meta) meta.textContent = "Waiting for live servers…";
      list.innerHTML = `<div class="skeleton-stack maps-running-skel"><div class="sk"></div></div>`;
      return;
    }

    const all = mapsCurrentlyRunning({ applyRegion: false });
    const rows = mapsCurrentlyRunning({ applyRegion: true });
    const regionNote = serverRegion ? ` · ${serverRegionFilterLabel()}` : "";
    root.hidden = false;

    if (!all.length) {
      if (meta) meta.textContent = "No maps on live Tempus servers right now";
      list.innerHTML = `<p class="muted tiny maps-running-empty">Nothing online yet — check the Servers tab.</p>`;
      return;
    }

    if (!rows.length) {
      if (meta) {
        meta.textContent = `0 / ${all.length} maps${regionNote}`;
      }
      list.innerHTML = `<p class="muted tiny maps-running-empty">No maps in ${escapeHtml(
        serverRegionFilterLabel()
      )}. Switch region on the Servers tab or map detail.</p>`;
      return;
    }

    if (meta) {
      const players = rows.reduce((n, r) => n + r.players, 0);
      meta.textContent = `${rows.length} map${rows.length === 1 ? "" : "s"} · ${players} player${
        players === 1 ? "" : "s"
      }${serverRegion ? ` / ${all.length} worldwide` : ""}${regionNote}`;
    }

    const selected = activeMap?.map_info?.name || "";
    list.innerHTML = rows
      .map((r) => {
        const on = r.map === selected ? " is-active" : "";
        const tiers = [
          r.solTier != null ? tierBadge(r.solTier, "sol") : "",
          r.demTier != null ? tierBadge(r.demTier, "demo") : "",
        ]
          .filter(Boolean)
          .join("");
        return `<button type="button" class="maps-running-chip map-quick${on}" data-map="${escapeHtml(
          r.map
        )}" title="${escapeHtml(r.map)}">
          <span class="maps-running-name">${escapeHtml(r.map)}</span>
          <span class="maps-running-stats">
            <span class="maps-running-players">${r.players}<span class="muted">p</span></span>
            <span class="muted">${r.servers} srv</span>
            ${tiers ? `<span class="maps-running-tiers">${tiers}</span>` : ""}
          </span>
        </button>`;
      })
      .join("");
    bindMapQuicks(list);
  }

  function tierBadge(tier, cls = "") {
    if (tier == null) return `<span class="tier-badge tier-none ${cls}">T—</span>`;
    const t = Number(tier);
    const safe = Number.isFinite(t) ? Math.max(0, Math.min(10, t)) : 0;
    return `<span class="tier-badge tier-${safe} ${cls}">T${safe}</span>`;
  }

  function ratingBadge(rating, cls = "") {
    if (rating == null) return `<span class="rating-badge rating-none ${cls}">R—</span>`;
    const r = Number(rating);
    const safe = Number.isFinite(r) ? Math.max(1, Math.min(4, r)) : 1;
    return `<span class="rating-badge rating-${safe} ${cls}">R${safe}</span>`;
  }

  function renderTierFilterRow(el, values, activeSet, kind) {
    if (!el) return;
    el.innerHTML = values
      .map((v) => {
        const on = activeSet.has(v) ? "active" : "";
        const label = String(v);
        const badgeClass = kind === "rating" ? `rating-badge rating-${v || "none"}` : `tier-badge tier-${v}`;
        return `<button type="button" class="filter-chip ${badgeClass} ${on}" data-filter-value="${v}" aria-pressed="${!!on}">${label}</button>`;
      })
      .join("");
  }

  function renderMapsFilters() {
    renderTierFilterRow(document.getElementById("maps-sol-tiers"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0], mapsSolTiers, "tier");
    renderTierFilterRow(document.getElementById("maps-dem-tiers"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0], mapsDemTiers, "tier");
    renderTierFilterRow(document.getElementById("maps-sol-ratings"), [1, 2, 3, 4], mapsSolRatings, "rating");
    renderTierFilterRow(document.getElementById("maps-dem-ratings"), [1, 2, 3, 4], mapsDemRatings, "rating");
  }

  function renderExtraFilters() {
    document.querySelectorAll("#maps-extra-filters [data-filter-extra]").forEach((btn) => {
      const on = mapsExtras.has(btn.dataset.filterExtra);
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  function clearMapsFilters() {
    mapsSolTiers.clear();
    mapsDemTiers.clear();
    mapsSolRatings.clear();
    mapsDemRatings.clear();
    mapsExtras.clear();
    mapsZoneMode = "maps";
    mapsIntent = "all";
    mapsSort = "newest";
    mapsQuery = "";
    mapsPage = 1;
    const search = document.getElementById("map-search");
    if (search) search.value = "";
    const sort = document.getElementById("maps-sort");
    if (sort) sort.value = "newest";
    document.querySelectorAll("#maps-zone-toggle .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mapsZone === "maps");
    });
    document.querySelectorAll("#maps-intent-toggle .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mapsIntent === "all");
    });
    renderMapsFilters();
    renderExtraFilters();
    renderMapsBrowse();
  }

  function resetMapsPage() {
    mapsPage = 1;
  }

  function mapsPageWindow(current, total, max = 7) {
    if (total <= max) return Array.from({ length: total }, (_, i) => i + 1);
    const half = Math.floor(max / 2);
    let from = Math.max(1, current - half);
    let to = Math.min(total, from + max - 1);
    from = Math.max(1, to - max + 1);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }

  function paginateMaps(maps) {
    const size = Math.max(1, mapsPageSize || 20);
    const total = maps.length;
    const totalPages = Math.max(1, Math.ceil(total / size) || 1);
    if (mapsPage > totalPages) mapsPage = totalPages;
    if (mapsPage < 1) mapsPage = 1;
    const startIdx = total ? (mapsPage - 1) * size : 0;
    const endIdx = total ? Math.min(startIdx + size, total) : 0;
    return {
      pageMaps: maps.slice(startIdx, endIdx),
      start: total ? startIdx + 1 : 0,
      end: endIdx,
      total,
      totalPages,
    };
  }

  function ensureMapsPageForMap(name) {
    if (!name || !mapsCache) return false;
    const maps = filteredMaps();
    const idx = maps.findIndex((m) => m.name === name);
    if (idx < 0) return false;
    const next = Math.floor(idx / Math.max(1, mapsPageSize || 20)) + 1;
    if (next === mapsPage) return false;
    mapsPage = next;
    return true;
  }

  function setMapsBrowseVisible(visible) {
    const browse = document.getElementById("maps-browse");
    const pager = document.getElementById("maps-pager");
    if (browse) browse.hidden = !visible;
    if (!visible && pager) {
      pager.hidden = true;
      pager.innerHTML = "";
    }
  }

  function renderMapsPager(pageInfo) {
    const pager = document.getElementById("maps-pager");
    if (!pager) return;
    const { start, end, total, totalPages } = pageInfo;
    if (!total || totalPages <= 1) {
      pager.hidden = true;
      pager.innerHTML = "";
      return;
    }
    pager.hidden = false;
    const pages = mapsPageWindow(mapsPage, totalPages);
    const nums = pages
      .map((p, i) => {
        const prev = pages[i - 1];
        const gap = prev != null && p - prev > 1 ? `<span class="maps-page-ellipsis" aria-hidden="true">…</span>` : "";
        const on = p === mapsPage ? "active" : "";
        return `${gap}<button type="button" class="maps-page-btn ${on}" data-maps-page="${p}" aria-label="Page ${p}"${
          p === mapsPage ? ' aria-current="page"' : ""
        }>${p}</button>`;
      })
      .join("");
    pager.innerHTML = `
      <span class="maps-pager-range">${start.toLocaleString()}–${end.toLocaleString()} of ${total.toLocaleString()}</span>
      <div class="maps-pager-controls">
        <button type="button" class="maps-page-btn" data-maps-page="prev" aria-label="Previous page" ${
          mapsPage <= 1 ? "disabled" : ""
        }>‹</button>
        ${nums}
        <button type="button" class="maps-page-btn" data-maps-page="next" aria-label="Next page" ${
          mapsPage >= totalPages ? "disabled" : ""
        }>›</button>
      </div>`;
    pager.querySelectorAll("[data-maps-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.dataset.mapsPage;
        if (raw === "prev") mapsPage = Math.max(1, mapsPage - 1);
        else if (raw === "next") mapsPage = Math.min(totalPages, mapsPage + 1);
        else {
          const n = Number(raw);
          if (!Number.isFinite(n)) return;
          mapsPage = n;
        }
        renderMapsBrowse();
        document.getElementById("maps-browse")?.scrollTo({ top: 0 });
      });
    });
  }

  function renderActiveMapFilters() {
    const el = document.getElementById("maps-active-filters");
    if (!el) return;
    const chips = [];
    const pushSet = (set, prefix) => {
      [...set]
        .sort((a, b) => a - b)
        .forEach((v) => chips.push(`${prefix}${v}`));
    };
    pushSet(mapsSolTiers, "Sol T");
    pushSet(mapsDemTiers, "Demo T");
    pushSet(mapsSolRatings, "Sol R");
    pushSet(mapsDemRatings, "Demo R");
    const extraLabels = {
      "both-classes": "Both classes",
      "has-video": "WR video",
      "has-bonuses": "Has bonuses",
      "multi-course": "Multi-course",
      "sol-rated": "Sol rated",
      "dem-rated": "Demo rated",
    };
    [...mapsExtras].forEach((k) => chips.push(extraLabels[k] || k));
    if (mapsZoneMode !== "maps") chips.push(mapsZoneMode);
    if (mapsIntent !== "all") chips.push(mapsIntent);
    if (activeTagFilters.size) chips.push(...[...activeTagFilters].map((t) => `#${t}`));
    el.innerHTML = chips.length
      ? chips.map((c) => `<span class="maps-active-chip">${escapeHtml(c)}</span>`).join("")
      : `<span class="muted tiny">No filters</span>`;
  }

  function updateMapSuggest() {
    const dl = document.getElementById("map-search-suggest");
    if (!dl || !mapsCache) return;
    const q = mapsQuery.trim().toLowerCase();
    const names = (mapsCache || [])
      .map((m) => m.name || m.map_info?.name)
      .filter(Boolean)
      .filter((n) => !q || n.toLowerCase().includes(q))
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 40);
    dl.innerHTML = names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  }

  function intentPill(intent) {
    const label = intent === "soldier" ? "Soldier" : intent === "demo" ? "Demo" : "Mixed";
    return `<span class="intent-pill intent-${intent}">${label}</span>`;
  }

  function mapCardHtml(m, selected) {
    const on = m.name === selected ? "active" : "";
    const tags = JumpHubTags.getTags(m.name).slice(0, 3);
    const authors = m.authors.slice(0, 2).join(", ") || "—";
    const video = m.hasVideo ? `<span class="map-video-dot" title="Has WR video" aria-label="Has video"></span>` : "";
    const cachedUrl = mapBgCache.has(m.name) && mapBgCache.get(m.name) !== "fail" ? mapBgCache.get(m.name) : "";
    const bgAttr = cachedUrl ? ` data-map-bg-url="${escapeHtml(cachedUrl)}" style="--map-bg:url('${escapeHtml(cachedUrl)}')"` : "";
    const bgClass = cachedUrl ? " has-map-bg" : "";
    return `<button type="button" class="map-card plaza-card ${on}${bgClass}" data-map="${escapeHtml(m.name)}" title="${escapeHtml(m.name)}"${bgAttr}>
      <span class="map-card-overlay" aria-hidden="true"></span>
      <span class="map-card-body">
        <span class="map-card-head">
          <span class="map-card-name">${escapeHtml(m.name)}</span>
          ${video}
          ${intentPill(m.intent)}
        </span>
        <span class="map-card-classes">
          <span class="class-block sol">
            <span class="class-label">Soldier</span>
            <span class="class-badges">${tierBadge(m.solTier)} ${ratingBadge(m.solRating)}</span>
          </span>
          <span class="class-block demo">
            <span class="class-label">Demoman</span>
            <span class="class-badges">${tierBadge(m.demTier)} ${ratingBadge(m.demRating)}</span>
          </span>
        </span>
        <span class="map-card-foot">
          <span class="map-card-stats">
            <span>C <strong>${m.courses}</strong></span>
            <span>B <strong>${m.bonuses}</strong></span>
            <span class="map-card-authors muted tiny">by ${escapeHtml(authors)}</span>
          </span>
          ${
            tags.length
              ? `<span class="map-card-tags">${tags.map((t) => `<span class="map-tag">${escapeHtml(t)}</span>`).join("")}</span>`
              : `<span class="map-card-tags map-card-tags-empty" aria-hidden="true"></span>`
          }
        </span>
      </span>
    </button>`;
  }

  function mapListHtml(maps, selected) {
    return `
      <table class="data-table dense maps-table">
        <thead>
          <tr>
            <th>Map</th>
            <th>Sol</th>
            <th>Demo</th>
            <th>C</th>
            <th>B</th>
            <th>Class</th>
          </tr>
        </thead>
        <tbody>
          ${maps
            .map((m) => {
              const on = m.name === selected ? "active" : "";
              return `<tr class="map-list-row ${on}" data-map="${escapeHtml(m.name)}" tabindex="0">
                <td>
                  <div class="cell-title map-list-title">
                    <span class="map-list-thumb" data-map-thumb="${escapeHtml(m.name)}" aria-hidden="true"></span>
                    <span>${escapeHtml(m.name)}${m.hasVideo ? ' <span class="map-video-dot inline" title="Has WR video"></span>' : ""}</span>
                  </div>
                  <div class="muted tiny">${escapeHtml(m.authors.slice(0, 2).join(", ") || "—")}</div>
                </td>
                <td><span class="class-badges">${tierBadge(m.solTier)} ${ratingBadge(m.solRating)}</span></td>
                <td><span class="class-badges">${tierBadge(m.demTier)} ${ratingBadge(m.demRating)}</span></td>
                <td>${m.courses}</td>
                <td>${m.bonuses}</td>
                <td>${intentPill(m.intent)}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>`;
  }

  function applyMapListThumbs(root) {
    root?.querySelectorAll("[data-map-thumb]").forEach((el) => {
      const name = el.dataset.mapThumb;
      if (!name || mapBgCache.get(name) === "fail") return;
      const cached = mapBgCache.get(name);
      if (cached && cached !== "fail") {
        el.style.backgroundImage = `url("${cached}")`;
        el.classList.add("has-thumb");
        return;
      }
      const urls = mapBackgroundUrls(name);
      let i = 0;
      const tryNext = () => {
        if (i >= urls.length) {
          mapBgCache.set(name, "fail");
          return;
        }
        const url = urls[i++];
        const img = new Image();
        img.onload = () => {
          mapBgCache.set(name, url);
          el.style.backgroundImage = `url("${url}")`;
          el.classList.add("has-thumb");
        };
        img.onerror = tryNext;
        img.src = url;
      };
      tryNext();
    });
  }

  function highlightSelectedMap(selected) {
    const root = document.getElementById("maps-browse");
    if (!root) return;
    root.querySelectorAll(".map-card, .map-list-row").forEach((node) => {
      node.classList.toggle("active", node.dataset.map === selected);
    });
    const active = root.querySelector(".map-card.active, .map-list-row.active");
    active?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function bindMapsBrowse(root) {
    root?.querySelectorAll(".map-card, .map-list-row").forEach((node) => {
      const open = () => {
        const map = node.dataset.map;
        if (map) loadMap(map);
      };
      node.addEventListener("click", open);
      node.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        open();
      });
    });
  }

  function renderMapsBrowse() {
    const el = document.getElementById("maps-browse");
    const countEl = document.getElementById("maps-count");
    if (!el) return;

    el.classList.toggle("maps-browse-grid", mapsViewMode === "grid");
    el.classList.toggle("maps-browse-list", mapsViewMode === "list");
    updateMapSuggest();
    renderActiveMapFilters();

    const catalogTotal = (mapsCache || []).length;
    setMapsBrowseVisible(true);

    if (!mapsCache) {
      el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
      if (countEl) countEl.textContent = "Loading maps…";
      renderMapsPager({ start: 0, end: 0, total: 0, totalPages: 1 });
      return;
    }

    const maps = filteredMaps();
    const selected = activeMap?.map_info?.name || "";
    const pageInfo = paginateMaps(maps);
    const { pageMaps, start, end, total } = pageInfo;
    if (countEl) {
      countEl.textContent = total
        ? `${start.toLocaleString()}–${end.toLocaleString()} of ${total.toLocaleString()} · ${total.toLocaleString()}/${catalogTotal.toLocaleString()}`
        : `0/${catalogTotal.toLocaleString()}`;
    }

    if (!maps.length) {
      el.innerHTML = `<div class="maps-empty">
        <p class="muted">No maps match.</p>
        <button type="button" class="btn btn-small" id="maps-empty-clear">Clear filters</button>
      </div>`;
      el.querySelector("#maps-empty-clear")?.addEventListener("click", clearMapsFilters);
      renderMapsPager({ start: 0, end: 0, total: 0, totalPages: 1 });
      return;
    }

    el.innerHTML =
      mapsViewMode === "list"
        ? mapListHtml(pageMaps, selected)
        : pageMaps.map((m) => mapCardHtml(m, selected)).join("");
    bindMapsBrowse(el);
    if (mapsViewMode === "grid") applyMapCardBackgrounds(el);
    else applyMapListThumbs(el);
    renderMapsPager(pageInfo);
    if (selected) highlightSelectedMap(selected);
  }

  function setMapsFiltersOpen(open) {
    mapsFiltersOpen = open;
    const panel = document.getElementById("maps-filters");
    const btn = document.getElementById("maps-filters-toggle");
    panel?.classList.toggle("is-open", open);
    btn?.setAttribute("aria-expanded", String(open));
    if (btn) btn.textContent = open ? "Hide filters" : "Filters";
  }

  async function loadMapsBrowse() {
    const el = document.getElementById("maps-browse");
    if (el && !mapsCache) {
      setMapsBrowseVisible(true);
      el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
    }
    try {
      await getDetailedMaps();
      renderMapsFilters();
      renderExtraFilters();
      setMapsFiltersOpen(mapsFiltersOpen);
      renderMapsBrowse();
    } catch {
      if (el) {
        setMapsBrowseVisible(true);
        el.innerHTML = apiErrorFallbackHtml();
      }
    }
  }

  function pickRandomMap() {
    const maps = filteredMaps();
    if (!maps.length) return;
    const pick = maps[Math.floor(Math.random() * maps.length)];
    loadMap(pick.name);
  }

  function classStat(tier, rating, label = "") {
    const labelHtml = label ? `<span class="tiny muted">${escapeHtml(label)}</span>` : "";
    if (tier == null && rating == null) {
      return `<div class="class-stat">${labelHtml}<span class="muted">—</span></div>`;
    }
    const t = tier != null ? `T${tier}` : "T?";
    const r = rating != null ? `R${rating}` : "R?";
    return `<div class="class-stat">${labelHtml}<span class="badge">${t}·${r}</span></div>`;
  }

  function serverIdOf(s) {
    return s.info?.id ?? s.raw?.server_info?.id ?? null;
  }

  function playerProfileLink(user) {
    if (window.JumpHubProfile?.profileLinkHtml) {
      return window.JumpHubProfile.profileLinkHtml({
        id: user.id,
        name: user.name || "unknown",
        steamid: user.steamid || "",
      });
    }
    const name = escapeHtml(user.name || "unknown");
    if (user.id) {
      return `<a class="tagged-link jh-profile-link" href="${escapeHtml(tempusPlayerUrl(user.id))}" data-jh-profile="${escapeHtml(String(user.id))}" data-jh-name="${escapeHtml(user.name || "")}" data-jh-steamid="${escapeHtml(user.steamid || "")}">${name}</a>`;
    }
    return `<span>${name}</span>`;
  }

  function expandPlayersHtml(s) {
    const users = s.g?.users || [];
    if (!users.length) {
      return `<p class="muted tiny">No players listed right now.</p>`;
    }
    return `
      <table class="data-table dense expand-players-table">
        <thead><tr><th>Player</th><th>Steam</th></tr></thead>
        <tbody>
          ${users
            .map(
              (u) => `<tr>
                <td>${playerProfileLink(u)}</td>
                <td class="mono tiny muted">${escapeHtml(u.steamid || "—")}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>`;
  }

  function expandMapHtml(s) {
    const map = s.map || "";
    if (!map) return `<p class="muted tiny">No map reported.</p>`;
    return `
      <div class="expand-map">
        <div class="expand-map-name">${escapeHtml(map)}</div>
        <div class="tier-row">
          ${classStat(s.solTier, s.solRating)}
          ${classStat(s.demTier, s.demRating)}
        </div>
        <div class="expand-actions">
          <button type="button" class="btn btn-small map-quick" data-map="${escapeHtml(map)}">Open in Maps</button>
          <a class="btn btn-small" href="https://tempus2.xyz/maps/${encodeURIComponent(map)}" target="_blank" rel="noopener noreferrer">Tempus</a>
        </div>
      </div>`;
  }

  function expandConnectHtml(s) {
    const c = s.connect;
    if (!c) return `<p class="muted tiny">Connect info unavailable.</p>`;
    return `
      <div class="expand-connect">
        <code class="connect-cmd">${escapeHtml(c.cmd)}</code>
        <div class="connect-actions">
          <a class="btn btn-small btn-connect" href="${escapeHtml(c.steam)}">Join via Steam</a>
          <button type="button" class="btn btn-small btn-copy" data-connect="${escapeHtml(c.cmd)}">Copy connect</button>
        </div>
        <p class="muted tiny">${escapeHtml(c.host)}:${escapeHtml(String(c.port))} · ${escapeHtml(s.country || "—")}</p>
      </div>`;
  }

  function expandPanelHtml(s) {
    const id = serverIdOf(s);
    const tab = expandPanelTab;
    const body =
      tab === "map" ? expandMapHtml(s) : tab === "connect" ? expandConnectHtml(s) : expandPlayersHtml(s);
    return `
      <div class="server-expand-panel" data-expand-for="${escapeHtml(String(id))}">
        <div class="seg server-expand-tabs" role="tablist" aria-label="Server details">
          <button type="button" class="seg-btn ${tab === "players" ? "active" : ""}" data-expand-tab="players">Players</button>
          <button type="button" class="seg-btn ${tab === "map" ? "active" : ""}" data-expand-tab="map">Map</button>
          <button type="button" class="seg-btn ${tab === "connect" ? "active" : ""}" data-expand-tab="connect">Connect</button>
        </div>
        <div class="server-expand-body">${body}</div>
      </div>`;
  }

  function serverRows(list, { limit = 0, rich = true } = {}) {
    const rows = limit ? list.slice(0, limit) : list;
    if (!rows.length) return `<p class="muted">No servers match.</p>`;

    if (!rich) {
      return `
        <table class="data-table dense">
          <thead><tr><th>Server</th><th>Map</th><th>Ply</th></tr></thead>
          <tbody>
            ${rows
              .map((s) => {
                const hot = (s.g.playerCount || 0) > 0 ? "hot" : "";
                return `<tr class="${hot}">
                  <td>
                    <div class="cell-title">${escapeHtml(s.info.name)}</div>
                    <div class="muted tiny">${escapeHtml(s.country)} · ${escapeHtml(s.kindLabel)}</div>
                  </td>
                  <td><button type="button" class="tagged-link map-quick" data-map="${escapeHtml(s.map)}">${escapeHtml(s.map || "—")}</button></td>
                  <td><span class="badge ${s.g.playerCount ? "" : "off"}">${s.g.playerCount ?? 0}/${s.g.maxPlayers ?? "—"}</span></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;
    }

    return `
      <table class="data-table dense servers-table">
        <thead>
          <tr>
            <th></th>
            <th>Server</th>
            <th>Region</th>
            <th>Map</th>
            <th>Ply</th>
            <th>Kind</th>
            <th>Soldier</th>
            <th>Demo</th>
            <th>Connect</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((s) => {
              const id = serverIdOf(s);
              const open = id != null && Number(expandedServerId) === Number(id);
              const hot = (s.g.playerCount || 0) > 0 ? "hot" : "";
              const c = s.connect;
              const connectBtns = c
                ? `<div class="connect-actions">
                    <a class="btn btn-small btn-connect" href="${escapeHtml(c.steam)}" title="${escapeHtml(c.cmd)}">Steam</a>
                    <button type="button" class="btn btn-small btn-copy" data-connect="${escapeHtml(c.cmd)}">Copy</button>
                  </div>`
                : `<span class="muted tiny">n/a</span>`;
              return `
              <tr class="server-row ${hot} ${open ? "is-expanded" : ""}" data-server-id="${escapeHtml(String(id))}" tabindex="0" aria-expanded="${open}">
                <td class="server-caret-cell"><span class="server-caret" aria-hidden="true"></span></td>
                <td>
                  <div class="cell-title">${escapeHtml(s.info.name)}</div>
                  <div class="muted tiny">${escapeHtml(s.info.shortname || "")}</div>
                </td>
                <td class="region-cell">${(() => {
                  const g = regionGroupIdForServer(s);
                  const gl = g === "other" ? "" : regionGroupLabel(g);
                  const country = s.country || "—";
                  return gl
                    ? `<div class="cell-title">${escapeHtml(gl)}</div><div class="muted tiny">${escapeHtml(country)}</div>`
                    : escapeHtml(country);
                })()}</td>
                <td><button type="button" class="tagged-link map-quick" data-map="${escapeHtml(s.map)}">${escapeHtml(s.map || "—")}</button></td>
                <td><span class="badge ${s.g.playerCount ? "" : "off"}">${s.g.playerCount ?? 0}/${s.g.maxPlayers ?? "—"}</span></td>
                <td><span class="kind-pill kind-${s.kind}">${escapeHtml(s.kindLabel)}</span></td>
                <td>${classStat(s.solTier, s.solRating)}</td>
                <td>${classStat(s.demTier, s.demRating)}</td>
                <td>${connectBtns}</td>
              </tr>
              <tr class="server-expand-row ${open ? "is-open" : ""}" data-expand-row="${escapeHtml(String(id))}" ${open ? "" : "hidden"}>
                <td colspan="9">${open ? expandPanelHtml(s) : ""}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>`;
  }

  function bindServerExpand(root) {
    root?.querySelectorAll(".server-row").forEach((row) => {
      const toggle = () => {
        const id = Number(row.dataset.serverId);
        if (!Number.isFinite(id)) return;
        if (Number(expandedServerId) === id) {
          expandedServerId = null;
        } else {
          expandedServerId = id;
          expandPanelTab = "players";
        }
        renderServers();
      };

      row.addEventListener("click", (e) => {
        if (e.target.closest("a, button, input, select, textarea, label")) return;
        toggle();
      });

      row.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (e.target.closest("a, button, input, select, textarea, label")) return;
        e.preventDefault();
        toggle();
      });
    });

    root?.querySelectorAll("[data-expand-tab]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        expandPanelTab = btn.dataset.expandTab || "players";
        renderServers();
      });
    });
  }

  function setNetTab(section) {
    const key =
      section === "maps" || section === "net-maps"
        ? "maps"
        : section === "ranks" || section === "net-ranks"
          ? "ranks"
          : "servers";

    document.querySelectorAll("#net-tabs .net-tab").forEach((tab) => {
      const on = tab.dataset.netTab === key;
      tab.classList.toggle("active", on);
      tab.setAttribute("aria-selected", String(on));
    });

    document.querySelectorAll(".net-panel").forEach((panel) => {
      const on = panel.dataset.netPanel === key;
      panel.classList.toggle("active", on);
      panel.hidden = !on;
    });
  }

  function focusMapSection(mapName) {
    if (mapName) {
      mapsQuery = "";
      const search = document.getElementById("map-search");
      if (search) search.value = "";
      loadMap(mapName);
    }
    setNetTab("maps");
  }

  function bindMapQuicks(root) {
    root?.querySelectorAll(".map-quick").forEach((btn) => {
      btn.addEventListener("click", () => {
        const map = btn.dataset.map;
        if (!map) return;
        focusMapSection(map);
      });
    });
  }

  function bindConnectActions(root) {
    root?.querySelectorAll(".btn-copy").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cmd = btn.dataset.connect;
        if (!cmd) return;
        try {
          await navigator.clipboard.writeText(cmd);
          const prev = btn.textContent;
          btn.textContent = "Copied";
          btn.classList.add("copied");
          setTimeout(() => {
            btn.textContent = prev;
            btn.classList.remove("copied");
          }, 1200);
        } catch {
          window.prompt("Copy connect command:", cmd);
        }
      });
    });
  }

  function onlineCountriesList() {
    return [
      ...new Set(
        onlineServers(serversCache)
          .map((s) => s.server_info?.country)
          .filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b));
  }

  function regionChipsInnerHtml() {
    const countries = onlineCountriesList();
    const activeGroup = serverRegion.startsWith("@") ? serverRegion.slice(1) : "";
    const countryPool = activeGroup
      ? countries.filter((c) => regionGroupIdForCountry(c) === activeGroup)
      : countries;

    const online = onlineServers(serversCache).map(enrichServer);
    const groupsOnline = new Set(online.map((s) => regionGroupIdForServer(s)));
    const groupBtns = REGION_GROUPS.filter((g) => groupsOnline.has(g.id))
      .map(
        (g) =>
          `<button type="button" class="tag-chip region-chip-group ${
            serverRegion === `@${g.id}` ? "active" : ""
          }" data-region="@${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
      )
      .join("");
    const otherOnline = online.some((s) => regionGroupIdForServer(s) === "other");
    const otherBtn = otherOnline
      ? `<button type="button" class="tag-chip region-chip-group ${
          serverRegion === "@other" ? "active" : ""
        }" data-region="@other">Other</button>`
      : "";

    const countryBtns = countryPool
      .map(
        (c) =>
          `<button type="button" class="tag-chip region-chip-country ${
            serverRegion === c ? "active" : ""
          }" data-region="${escapeHtml(c)}">${escapeHtml(c)}</button>`
      )
      .join("");

    return `
      <div class="region-chip-row" role="group" aria-label="World regions">
        <button type="button" class="tag-chip ${serverRegion ? "" : "active"}" data-region="">All regions</button>
        ${groupBtns}${otherBtn}
      </div>
      ${
        countryBtns
          ? `<div class="region-chip-row region-chip-row--countries" role="group" aria-label="Countries">
        ${countryBtns}
      </div>`
          : ""
      }`;
  }

  function bindRegionChipClicks(root) {
    if (!root) return;
    root.querySelectorAll("[data-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        serverRegion = btn.dataset.region || "";
        afterRegionFilterChange();
      });
    });
  }

  function afterRegionFilterChange() {
    renderServers();
    renderMapsCurrentlyRunning();
    if (activeMap) renderMapDetail(activeMap);
    else renderRegionChips();
  }

  function renderRegionChips() {
    const wraps = [
      document.getElementById("server-regions"),
      document.getElementById("map-server-regions"),
    ].filter(Boolean);
    const html = regionChipsInnerHtml();
    for (const wrap of wraps) {
      wrap.innerHTML = html;
      bindRegionChipClicks(wrap);
    }
  }

  function renderServers() {
    const el = document.getElementById("servers-body");
    if (!el) return;
    const list = filteredServers();
    if (
      expandedServerId != null &&
      !list.some((s) => Number(serverIdOf(s)) === Number(expandedServerId))
    ) {
      expandedServerId = null;
    }
    el.innerHTML = `
      <div class="servers-meta muted tiny">${list.length} server${
        list.length === 1 ? "" : "s"
      } shown${serverRegion ? ` · ${escapeHtml(serverRegionFilterLabel())}` : ""} · click a row to expand</div>
      ${serverRows(list, { rich: true })}`;
    bindMapQuicks(el);
    bindConnectActions(el);
    bindServerExpand(el);
  }

  function ranksPageWindow(current, total, max = 7) {
    if (total <= max) return Array.from({ length: total }, (_, i) => i + 1);
    const half = Math.floor(max / 2);
    let from = Math.max(1, current - half);
    let to = Math.min(total, from + max - 1);
    from = Math.max(1, to - max + 1);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }

  function bindRanksRowActions(root) {
    const extrasFrom = (el) => {
      const row = el.closest("tr.ranks-row");
      return {
        name: el.dataset.jhName || row?.dataset.jhName || el.textContent?.trim() || "",
        steamid: el.dataset.jhSteamid || row?.dataset.jhSteamid || "",
      };
    };
    root?.querySelectorAll("[data-player-open]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPlayerProfile(el.dataset.playerOpen, extrasFrom(el));
      });
    });
    root?.querySelectorAll("tr.ranks-row[data-player-id]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("a,button")) return;
        openPlayerProfile(row.dataset.playerId, {
          name: row.dataset.jhName || "",
          steamid: row.dataset.jhSteamid || "",
        });
      });
      row.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        openPlayerProfile(row.dataset.playerId, {
          name: row.dataset.jhName || "",
          steamid: row.dataset.jhSteamid || "",
        });
      });
    });
  }

  function renderRanksPager({ start, end, total, totalPages }) {
    const pager = document.getElementById("ranks-pager");
    if (!pager) return;
    if (ranksViewMode !== "browse" || !total || totalPages <= 1) {
      pager.hidden = true;
      pager.innerHTML = "";
      return;
    }
    pager.hidden = false;
    const pages = ranksPageWindow(ranksPage, totalPages);
    const nums = pages
      .map((p, i) => {
        const prev = pages[i - 1];
        const gap = prev != null && p - prev > 1 ? `<span class="maps-page-ellipsis" aria-hidden="true">…</span>` : "";
        const on = p === ranksPage ? "active" : "";
        return `${gap}<button type="button" class="maps-page-btn ${on}" data-ranks-page="${p}" aria-label="Page ${p}"${
          p === ranksPage ? ' aria-current="page"' : ""
        }>${p}</button>`;
      })
      .join("");
    pager.innerHTML = `
      <span class="maps-pager-range">${start.toLocaleString()}–${end.toLocaleString()} of ${total.toLocaleString()}</span>
      <div class="maps-pager-controls">
        <button type="button" class="maps-page-btn" data-ranks-page="prev" aria-label="Previous page" ${
          ranksPage <= 1 ? "disabled" : ""
        }>‹</button>
        ${nums}
        <button type="button" class="maps-page-btn" data-ranks-page="next" aria-label="Next page" ${
          ranksPage >= totalPages ? "disabled" : ""
        }>›</button>
      </div>`;
    pager.querySelectorAll("[data-ranks-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.dataset.ranksPage;
        const totalPagesNow = ranksTotalPages(ranksCache?.count);
        if (raw === "prev") ranksPage = Math.max(1, ranksPage - 1);
        else if (raw === "next") ranksPage = Math.min(totalPagesNow, ranksPage + 1);
        else {
          const n = Number(raw);
          if (!Number.isFinite(n)) return;
          ranksPage = n;
        }
        loadRanks(rankBoard, { keepPage: true });
        document.getElementById("ranks-body")?.scrollTo({ top: 0 });
      });
    });
  }

  function updateRanksSearchChrome() {
    const clearBtn = document.getElementById("ranks-search-clear");
    const input = document.getElementById("ranks-search");
    if (input && input.value !== ranksQuery) input.value = ranksQuery;
    if (clearBtn) clearBtn.hidden = ranksViewMode !== "search" && !ranksQuery;
  }

  function ranksRowHtml(p) {
    const id = p.id;
    const rawName = p.name || "Unknown";
    const name = escapeHtml(rawName);
    const steamid = p.steamid || "";
    const rank = p.rank != null ? Number(p.rank).toLocaleString() : "—";
    const points =
      p.points != null && !Number.isNaN(Number(p.points))
        ? Math.round(Number(p.points)).toLocaleString()
        : "—";
    const title = p.title ? `<span class="ranks-title muted tiny">${escapeHtml(p.title)}</span>` : "";
    const tempus =
      id != null
        ? `<a class="btn btn-small btn-ghost jh-profile-link" href="${escapeHtml(tempusPlayerUrl(id))}" data-jh-profile="${escapeHtml(String(id))}" data-jh-name="${escapeHtml(rawName)}" data-jh-steamid="${escapeHtml(steamid)}">Tempus</a>`
        : "";
    const openBtn =
      id != null
        ? `<button type="button" class="btn btn-small btn-primary" data-player-open="${escapeHtml(String(id))}" data-jh-name="${escapeHtml(rawName)}" data-jh-steamid="${escapeHtml(steamid)}">Profile</button>`
        : "";
    return `<tr class="ranks-row" data-player-id="${escapeHtml(String(id ?? ""))}" data-jh-name="${escapeHtml(rawName)}" data-jh-steamid="${escapeHtml(steamid)}" tabindex="0">
      <td class="rank-num">${rank}</td>
      <td class="ranks-player-cell">
        <button type="button" class="ranks-player-btn" data-player-open="${escapeHtml(String(id ?? ""))}" data-jh-name="${escapeHtml(rawName)}" data-jh-steamid="${escapeHtml(steamid)}">${name}</button>
        ${title}
      </td>
      <td class="points">${points}</td>
      <td class="ranks-actions">${openBtn}${tempus}</td>
    </tr>`;
  }

  function renderRanksTable() {
    const el = document.getElementById("ranks-body");
    const label = document.getElementById("ranks-class-label");
    const boardName = rankBoardLabel();
    if (label) label.textContent = boardName;
    if (!el) return;
    updateRanksSearchChrome();

    if (ranksViewMode === "search") {
      const players = ranksSearchRows || [];
      if (!players.length) {
        el.innerHTML = `<p class="muted">No players matched “${escapeHtml(ranksQuery)}”.</p>`;
        renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });
        return;
      }
      el.innerHTML = `
        <div class="ranks-meta muted tiny">${players.length} match${players.length === 1 ? "" : "es"} · ${escapeHtml(boardName)} · click a row to open profile</div>
        <table class="data-table dense ranks-table">
          <thead><tr><th>#</th><th>Player</th><th>Points</th><th></th></tr></thead>
          <tbody>${players.map(ranksRowHtml).join("")}</tbody>
        </table>`;
      bindRanksRowActions(el);
      renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });
      return;
    }

    const players = ranksCache?.players || [];
    const total = Number(ranksCache?.count) || 0;
    const totalPages = ranksTotalPages(total);
    if (ranksPage > totalPages) ranksPage = totalPages;
    if (!players.length) {
      el.innerHTML = `<p class="muted">No ranking data.</p>`;
      renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });
      return;
    }
    const startRank = players[0]?.rank ?? (ranksPage - 1) * RANKS_PAGE_SIZE + 1;
    const endRank = players[players.length - 1]?.rank ?? startRank;
    el.innerHTML = `
      <div class="ranks-meta muted tiny">${total.toLocaleString()} ranked · ${escapeHtml(boardName)} · click a row to open profile</div>
      <table class="data-table dense ranks-table">
        <thead><tr><th>#</th><th>Player</th><th>Points</th><th></th></tr></thead>
        <tbody>${players.map(ranksRowHtml).join("")}</tbody>
      </table>`;
    bindRanksRowActions(el);
    renderRanksPager({ start: startRank, end: endRank, total, totalPages });
  }

  async function enrichSearchPlayers(players) {
    const slice = (players || []).slice(0, 8);
    const rows = [];
    for (const p of slice) {
      try {
        const stats = await api(`players/id/${p.id}/rank`);
        const board = boardRankFromStats(stats);
        rows.push({
          id: p.id,
          name: p.name || stats?.player_info?.name || "Unknown",
          steamid: p.steamid || stats?.player_info?.steamid || "",
          rank: board.rank,
          points: board.points,
          title: board.title,
        });
      } catch {
        rows.push({
          id: p.id,
          name: p.name || "Unknown",
          steamid: p.steamid || "",
          rank: null,
          points: null,
          title: "",
        });
      }
    }
    rows.sort((a, b) => {
      if (a.rank == null && b.rank == null) return String(a.name).localeCompare(String(b.name));
      if (a.rank == null) return 1;
      if (b.rank == null) return -1;
      return a.rank - b.rank;
    });
    return rows;
  }

  async function runRanksSearch(raw) {
    const q = String(raw || "").trim();
    ranksQuery = q;
    const el = document.getElementById("ranks-body");
    const clearBtn = document.getElementById("ranks-search-clear");
    if (clearBtn) clearBtn.hidden = !q;

    if (!q) {
      ranksViewMode = "browse";
      ranksSearchRows = null;
      ranksPage = 1;
      await loadRanks(rankBoard, { keepPage: true });
      return;
    }

    ranksViewMode = "search";
    if (el) el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
    renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });

    const hashRank = q.match(/^#\s*(\d{1,7})$/);
    if (hashRank) {
      const rank = Number(hashRank[1]);
      ranksViewMode = "browse";
      ranksSearchRows = null;
      ranksPage = Math.max(1, Math.ceil(rank / RANKS_PAGE_SIZE));
      ranksQuery = q;
      await loadRanks(rankBoard, { keepPage: true });
      updateRanksSearchChrome();
      return;
    }

    if (/^\d{1,8}$/.test(q)) {
      const id = Number(q);
      try {
        const stats = await api(`players/id/${id}/rank`);
        const board = boardRankFromStats(stats);
        const info = stats.player_info || {};
        ranksSearchRows = [
          {
            id: info.id ?? id,
            name: info.name || `Player ${id}`,
            steamid: info.steamid || "",
            rank: board.rank,
            points: board.points,
            title: board.title,
          },
        ];
        renderRanksTable();
        return;
      } catch {
        /* fall through to name search / rank jump */
      }
      if (id > 0 && id <= 500000) {
        const asRank = id;
        ranksViewMode = "browse";
        ranksSearchRows = null;
        ranksPage = Math.max(1, Math.ceil(asRank / RANKS_PAGE_SIZE));
        await loadRanks(rankBoard, { keepPage: true });
        updateRanksSearchChrome();
        return;
      }
    }

    try {
      const data = await api(`search/playersAndMaps/${encodeURIComponent(q)}`);
      const players = Array.isArray(data?.players) ? data.players : [];
      ranksSearchRows = await enrichSearchPlayers(players);
      renderRanksTable();
    } catch {
      if (el) el.innerHTML = apiErrorFallbackHtml();
      renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });
    }
  }

  function tagOptionList() {
    const used = JumpHubTags.allUsedTags();
    const suggested = JumpHubTags.SUGGESTED.map((t) => JumpHubTags.normalizeTag(t));
    return [...new Set([...suggested, ...used])].filter(Boolean).sort();
  }

  function afterTagChange() {
    renderTagFilterBar();
    renderMapTagEditor();
    resetMapsPage();
    renderMapsBrowse();
    renderActiveMapFilters();
    if (activeMap) renderMapDetail(activeMap);
  }

  function toggleFilterTag(raw) {
    const t = JumpHubTags.normalizeTag(raw);
    if (!t) return;
    if (activeTagFilters.has(t)) activeTagFilters.delete(t);
    else activeTagFilters.add(t);
    afterTagChange();
  }

  function renderTagFilterBar() {
    const bar = document.getElementById("tag-filter-bar");
    if (!bar || !JumpHubTags) return;
    const active = [...activeTagFilters].sort();
    const mapName = activeMap?.map_info?.name || "";
    const mapTags = mapName ? JumpHubTags.getTags(mapName) : [];
    const options = tagOptionList();

    bar.innerHTML = `
      ${active
        .map(
          (t) =>
            `<button type="button" class="tag-chip active removable" data-filter-tag="${escapeHtml(t)}" title="Remove filter">${escapeHtml(t)}<span class="x">×</span></button>`
        )
        .join("")}
      <div class="tags-add-wrap">
        <button type="button" class="tag-chip tag-add-btn" id="tags-add-btn" aria-expanded="${tagsPickerOpen}" aria-haspopup="dialog" aria-label="Add tags">+</button>
        ${
          tagsPickerOpen
            ? `<div class="tags-picker" role="dialog" aria-label="Add tags">
          <div class="tags-picker-section">
            <span class="tags-picker-label">Filter maps</span>
            <div class="tags-picker-chips">
              ${
                options
                  .map((t) => {
                    const on = activeTagFilters.has(t) ? "active" : "";
                    return `<button type="button" class="tag-chip ${on}" data-pick-filter="${escapeHtml(t)}">${escapeHtml(t)}</button>`;
                  })
                  .join("") || `<span class="muted tiny">No tags yet</span>`
              }
            </div>
          </div>
          <div class="tags-picker-section">
            <span class="tags-picker-label">${mapName ? `Add to ${escapeHtml(mapName)}` : "Add to map"}</span>
            ${
              mapName
                ? `<div class="tags-picker-chips">
                ${options
                  .filter((t) => !mapTags.includes(t))
                  .map(
                    (t) =>
                      `<button type="button" class="tag-chip" data-pick-add="${escapeHtml(t)}">+ ${escapeHtml(t)}</button>`
                  )
                  .join("")}
              </div>
              <input type="text" class="map-tag-input" id="tags-picker-input" placeholder="Custom tag" maxlength="32" autocomplete="off" />`
                : `<span class="muted tiny">Select a map first</span>`
            }
          </div>
        </div>`
            : ""
        }
      </div>`;

    bar.querySelector("#tags-add-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      tagsPickerOpen = !tagsPickerOpen;
      renderTagFilterBar();
      if (tagsPickerOpen) bar.querySelector("#tags-picker-input")?.focus();
    });

    bar.querySelectorAll("[data-filter-tag]").forEach((btn) => {
      btn.addEventListener("click", () => toggleFilterTag(btn.dataset.filterTag));
    });

    bar.querySelectorAll("[data-pick-filter]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFilterTag(btn.dataset.pickFilter);
      });
    });

    bar.querySelectorAll("[data-pick-add]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!mapName) return;
        JumpHubTags.addTag(mapName, btn.dataset.pickAdd);
        afterTagChange();
      });
    });

    bar.querySelector("#tags-picker-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        tagsPickerOpen = false;
        renderTagFilterBar();
        return;
      }
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (!mapName) return;
      JumpHubTags.addTag(mapName, e.target.value);
      e.target.value = "";
      afterTagChange();
    });

    bar.querySelector(".tags-picker")?.addEventListener("click", (e) => e.stopPropagation());
  }

  function renderMapTagEditor() {
    const el = document.getElementById("map-tag-editor");
    if (!el || !JumpHubTags) return;
    const name = activeMap?.map_info?.name;
    if (!name) {
      el.innerHTML = "";
      return;
    }

    const tags = JumpHubTags.getTags(name);
    el.innerHTML = `
      <span class="maps-tags-map muted tiny">${escapeHtml(name)}</span>
      ${tags
        .map(
          (t) =>
            `<button type="button" class="tag-chip on-map removable" data-remove="${escapeHtml(t)}" title="Remove tag">${escapeHtml(t)}<span class="x">×</span></button>`
        )
        .join("")}`;

    el.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        JumpHubTags.removeTag(name, btn.dataset.remove);
        afterTagChange();
      });
    });
  }

  function bindTagsImportExport() {
    const fileInput = document.getElementById("tags-import-file");
    document.getElementById("tags-export")?.addEventListener("click", () => {
      const blob = new Blob([JumpHubTags.exportJson()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "jumphub-map-tags.json";
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById("tags-import")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        JumpHubTags.importJson(await file.text());
        renderTagFilterBar();
        renderMapTagEditor();
        renderMapsBrowse();
        if (activeMap) renderMapDetail(activeMap);
      } catch (e) {
        alert("Import failed: " + e.message);
      }
      fileInput.value = "";
    });
  }

  function wrBlock(run, label, cls) {
    if (!run) {
      return `<div class="wr-card ${cls}"><span class="wr-label">${label}</span><span class="wr-empty muted">No WR</span></div>`;
    }
    return `<div class="wr-card ${cls}">
      <span class="wr-label">${label}</span>
      <span class="wr-time">${formatDuration(run.duration)}</span>
      <span class="wr-name">${runPlayerLink(run)}</span>
    </div>`;
  }

  function runPlayerLink(run) {
    if (window.JumpHubProfile?.profileLinkHtml) {
      return window.JumpHubProfile.profileLinkHtml({
        id: run.user_id,
        name: run.name || "unknown",
        steamid: run.steamid || "",
      });
    }
    const name = escapeHtml(run.name || "unknown");
    if (run.user_id) {
      return `<a class="tagged-link jh-profile-link" href="${escapeHtml(tempusPlayerUrl(run.user_id))}" data-jh-profile="${escapeHtml(String(run.user_id))}" data-jh-name="${escapeHtml(run.name || "")}">${name}</a>`;
    }
    return name;
  }

  function liveServersHtml(mapName) {
    const allOnMap = serversOnMap(mapName, { applyRegion: false });
    const servers = serversOnMap(mapName, { applyRegion: true });
    const regionNote = serverRegion
      ? ` · ${escapeHtml(serverRegionFilterLabel())}`
      : "";
    if (!allOnMap.length) {
      return `<div class="map-live-servers">
        <div class="tiny muted">Live servers</div>
        <div class="region-chips map-region-chips" id="map-server-regions" aria-label="Region filter"></div>
        <p class="muted tiny">None online with this map.</p>
      </div>`;
    }
    if (!servers.length) {
      return `<div class="map-live-servers">
        <div class="tiny muted">Live servers · 0 / ${allOnMap.length}${regionNote}</div>
        <div class="region-chips map-region-chips" id="map-server-regions" aria-label="Region filter"></div>
        <p class="muted tiny">No servers in ${escapeHtml(serverRegionFilterLabel())}. Try All regions.</p>
      </div>`;
    }
    return `<div class="map-live-servers">
      <div class="tiny muted">Live servers · ${servers.length}${
        serverRegion ? ` / ${allOnMap.length}` : ""
      }${regionNote}</div>
      <div class="region-chips map-region-chips" id="map-server-regions" aria-label="Region filter"></div>
      <ul class="live-server-list">
        ${servers
          .map((s) => {
            const c = s.connect;
            const join = c
              ? `<a class="btn btn-small btn-connect" href="${escapeHtml(c.steam)}">Join</a>`
              : "";
            const group = regionGroupIdForServer(s);
            const groupLabel =
              group === "other" ? "" : ` · ${escapeHtml(regionGroupLabel(group))}`;
            return `<li>
              <div>
                <div class="cell-title">${escapeHtml(s.info.name)}</div>
                <div class="muted tiny">${escapeHtml(s.country || "—")}${groupLabel} · ${
              s.g.playerCount ?? 0
            }/${s.g.maxPlayers ?? "—"}</div>
              </div>
              ${join}
            </li>`;
          })
          .join("")}
      </ul>
    </div>`;
  }

  function renderMapDetail(overview) {
    // Prefer dedicated body so the MapInfo profile strip is not wiped.
    const body = document.getElementById("map-info-body");
    const fallback = document.getElementById("map-detail");
    const renderTargets = body ? [body] : fallback ? [fallback] : [];
    if (!renderTargets.length) return;

    const name = overview.map_info?.name || "unknown";
    const mapId = overview.map_info?.id;
    const tiers = overview.tier_info || {};
    const meta = mapMeta(name) || {};
    const zones = overview.zone_counts || {};
    const solTier = tiers.soldier ?? tiers["3"] ?? meta.solTier ?? null;
    const demTier = tiers.demoman ?? tiers["4"] ?? meta.demTier ?? null;
    const solRating = meta.solRating ?? null;
    const demRating = meta.demRating ?? null;
    const authors = (overview.authors || []).map((a) => a.name).join(", ") || "—";
    const solRuns = overview.soldier_runs || [];
    const demRuns = overview.demoman_runs || [];
    const focusRuns = activeRankClass === 4 ? demRuns : solRuns;
    const filterPass =
      !activeTagFilters.size || JumpHubTags.mapHasTags(name, [...activeTagFilters]);
    // Prefer Plaza WR ids (merged in loadMap); fall back to Tempus overview.videos
    const videos = overview.videos || {};
    const solVideoId = youtubeVideoId(videos.soldier);
    const demVideoId = youtubeVideoId(videos.demoman);
    const plazaHref = mapId
      ? `https://tempusplaza.com/maps/${encodeURIComponent(mapId)}`
      : `https://tempusplaza.com/maps/${encodeURIComponent(name)}`;
    const courses = Number(zones.course || 0);
    const bonuses = Number(zones.bonus || 0);
    const dateAdded = overview.map_info?.date_added
      ? new Date(overview.map_info.date_added * 1000).toLocaleDateString()
      : null;
    let intent = "mixed";
    if (solTier != null && demTier != null) {
      if (solTier < demTier) intent = "soldier";
      else if (demTier < solTier) intent = "demo";
    }

    const html = `
      <div class="map-hero-block plaza-detail">
        <div class="map-name-row">
          <h3>${escapeHtml(name)}</h3>
          ${intentPill(intent)}
          ${filterPass ? "" : `<span class="badge off">tag filter</span>`}
        </div>
        <div class="map-card-classes detail-classes">
          <span class="class-block sol">
            <span class="class-label">Soldier</span>
            <span class="class-badges">${tierBadge(solTier)} ${ratingBadge(solRating)}</span>
          </span>
          <span class="class-block demo">
            <span class="class-label">Demoman</span>
            <span class="class-badges">${tierBadge(demTier)} ${ratingBadge(demRating)}</span>
          </span>
        </div>
        <div class="map-card-stats detail-stats">
          <span>Courses <strong>${courses}</strong></span>
          <span>Bonuses <strong>${bonuses}</strong></span>
          ${dateAdded ? `<span class="muted tiny">Added ${escapeHtml(dateAdded)}</span>` : ""}
          <span class="muted tiny">by ${escapeHtml(authors)}</span>
        </div>
        <div class="wr-stack wr-stack-big">
          ${wrBlock(solRuns[0], "WR Soldier", "sol")}
          ${wrBlock(demRuns[0], "WR Demoman", "demo")}
        </div>
        <div class="top5">
          <div class="top5-head">
            <div class="tiny muted">Top 5 · ${mapClassLabel()}</div>
            <div class="seg map-class-toggle" id="map-class-toggle" aria-label="Top 5 class">
              <button type="button" class="seg-btn ${activeRankClass === 3 ? "active" : ""}" data-class="3">Soldier</button>
              <button type="button" class="seg-btn ${activeRankClass === 4 ? "active" : ""}" data-class="4">Demoman</button>
            </div>
          </div>
          <ol>
            ${focusRuns
              .slice(0, 5)
              .map(
                (r, i) =>
                  `<li><span class="top-rank">#${i + 1}</span> ${runPlayerLink(r)} <span class="wr-time-inline">${formatDuration(r.duration)}</span></li>`
              )
              .join("") || "<li class='muted'>No runs</li>"}
          </ol>
        </div>
        ${liveServersHtml(name)}
        <div class="map-links">
          <a href="https://tempus2.xyz/maps/${encodeURIComponent(name)}" target="_blank" rel="noopener noreferrer">Tempus</a>
          <a href="${escapeHtml(plazaHref)}" target="_blank" rel="noopener noreferrer">Plaza</a>
          <a href="https://tempus-demos.xyz/" target="_blank" rel="noopener noreferrer">Demos</a>
          ${
            solVideoId
              ? `<a href="https://www.youtube.com/watch?v=${encodeURIComponent(solVideoId)}" target="_blank" rel="noopener noreferrer">Sol video</a>`
              : ""
          }
          ${
            demVideoId
              ? `<a href="https://www.youtube.com/watch?v=${encodeURIComponent(demVideoId)}" target="_blank" rel="noopener noreferrer">Demo video</a>`
              : ""
          }
        </div>
        ${mapVideosHtml(videos)}
      </div>`;

    renderTargets.forEach((el) => {
      el.innerHTML = html;
      el.querySelector("#map-class-toggle")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-class]");
        if (!btn) return;
        activeRankClass = Number(btn.dataset.class) === 4 ? 4 : 3;
        renderMapDetail(overview);
      });
    });
    renderRegionChips();
    renderMapTagEditor();
  }

  async function loadMap(name) {
    const clean = (name || "").trim();
    if (!clean) return;
    const el = document.getElementById("map-info-body") || document.getElementById("map-detail");
    if (ensureMapsPageForMap(clean)) renderMapsBrowse();
    else highlightSelectedMap(clean);
    if (el) el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
    const completionEl = document.getElementById("map-completion");
    if (completionEl && profilePlayerId()) {
      completionEl.hidden = false;
      completionEl.innerHTML = `<div class="map-completion-inner is-loading">
        <span class="map-completion-kicker">Your times</span>
        <span class="muted tiny">Loading…</span>
      </div>`;
    } else if (completionEl) {
      completionEl.hidden = true;
      completionEl.innerHTML = "";
    }
    try {
      await ensureMapIndex();
      const overview = await getMapOverview(clean);
      const mapId = overview.map_info?.id;
      const plazaVids = mapId != null ? await getPlazaMapVideos(mapId) : null;
      activeMap = {
        ...overview,
        videos: mergeMapVideos(plazaVids, overview.videos),
      };
      renderMapDetail(activeMap);
      renderMapTagEditor();
      renderTagFilterBar();
      refreshMapCompletion();
      highlightSelectedMap(clean);
      renderMapsCurrentlyRunning();
    } catch {
      if (el) el.innerHTML = `<p class="error-box">Map not found: <strong>${escapeHtml(clean)}</strong></p>`;
      activeMap = null;
      renderMapTagEditor();
      renderTagFilterBar();
      refreshMapCompletion();
      renderMapsCurrentlyRunning();
    }
  }

  async function loadServers() {
    const el = document.getElementById("servers-body");
    if (el && !serversCache.length) {
      el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
    }
    try {
      await ensureMapIndex();
      serversCache = await getServers();
      applyDefaultRegionFromDevice();
      renderStats();
      renderRegionChips();
      renderServers();
      renderMapsCurrentlyRunning();
      if (activeMap) renderMapDetail(activeMap);
      setUpdated();
    } catch {
      if (el) el.innerHTML = apiErrorFallbackHtml();
      const tile = document.getElementById("home-net-players");
      if (tile) tile.textContent = lastApiStatus === 429 ? "Tempus rate-limited" : "Players unavailable";
      renderMapsCurrentlyRunning();
    }
  }

  async function loadRanks(board = rankBoard, { keepPage = false } = {}) {
    rankBoard = board === "overall" ? "overall" : Number(board) === 4 ? 4 : 3;
    if (!keepPage) ranksPage = 1;
    const el = document.getElementById("ranks-body");

    if (ranksViewMode === "search" && ranksQuery) {
      await runRanksSearch(ranksQuery);
      setUpdated();
      return;
    }

    ranksViewMode = "browse";
    if (el) el.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div></div>`;
    try {
      ranksCache = await getRanks(rankBoard, ranksApiStart(ranksPage));
      const totalPages = ranksTotalPages(ranksCache?.count);
      if (ranksPage > totalPages) {
        ranksPage = totalPages;
        ranksCache = await getRanks(rankBoard, ranksApiStart(ranksPage));
      }
      renderRanksTable();
      setUpdated();
    } catch {
      if (el) el.innerHTML = apiErrorFallbackHtml();
      renderRanksPager({ start: 0, end: 0, total: 0, totalPages: 1 });
    }
  }

  /**
   * Plaza points formula.
   * @param {{ type?: "map"|"course"|"bonus", tier?: number|null, rating?: number|null, placement?: number|null, includeCompletion?: boolean }} opts
   */
  function calculatePlazaPoints({
    type = "map",
    tier = null,
    rating = null,
    placement = null,
    includeCompletion = true,
  } = {}) {
    const zone = PLAZA_COMPLETION[type] ? type : "map";
    let pts = 0;
    const t = Math.floor(Number(tier));
    if (includeCompletion && Number.isFinite(t) && t >= 1) {
      const table = PLAZA_COMPLETION[zone];
      pts += table[Math.min(table.length, t) - 1] || 0;
    }
    const r = Math.floor(Number(rating));
    const place = placement != null ? Math.floor(Number(placement)) : null;
    if (place != null && place > 0 && Number.isFinite(r) && r >= 1 && r <= 4) {
      const ratePts = PLAZA_RATING[zone][r - 1] || 0;
      const pct = PLAZA_PLACEMENT[place] ?? 0;
      pts += ratePts * pct;
    }
    return pts;
  }

  /** Completion-only points for a map tier (first finish). */
  function mapCompletionPoints(tier) {
    return calculatePlazaPoints({ type: "map", tier, includeCompletion: true, placement: null });
  }

  /** @deprecated alias — completion-only first finish */
  function estimateMapCompletionPoints(tier) {
    return mapCompletionPoints(tier);
  }

  function isTop5Rank(rank) {
    const r = Number(rank);
    return Number.isFinite(r) && r >= 1 && r <= 5;
  }

  function attachEstPoints(maps) {
    for (const m of maps) {
      const completion = calculatePlazaPoints({
        type: "map",
        tier: m.tier,
        rating: m.rating,
        placement: null,
        includeCompletion: true,
      });
      const wrTotal = calculatePlazaPoints({
        type: "map",
        tier: m.tier,
        rating: m.rating,
        placement: 1,
        includeCompletion: true,
      });
      m.estPointsWr = wrTotal;
      m.isTop5 = false;

      if (!m.completed) {
        // First finish → completion gain only.
        m.estPoints = completion;
        m.estGain = completion;
        m.heldPoints = 0;
        m.heldPlacement = 0;
        m.claimedPoints = null;
        continue;
      }

      // Already beaten: no completion gain. Only top-5 times keep placement upside.
      const rank = m.playerRank != null ? Number(m.playerRank) : null;
      m.isTop5 = isTop5Rank(rank);

      // Prefer Plaza all-records claimed pts (time/rank → points + rating_points).
      const plazaClaimed =
        m.claimedPoints != null && Number.isFinite(Number(m.claimedPoints))
          ? Number(m.claimedPoints)
          : null;
      const plazaRating =
        m.claimedRatingPoints != null &&
        Number.isFinite(Number(m.claimedRatingPoints))
          ? Number(m.claimedRatingPoints)
          : null;

      let heldPlacement;
      if (plazaRating != null) {
        heldPlacement = plazaRating;
      } else if (plazaClaimed != null) {
        heldPlacement = Math.max(0, plazaClaimed - completion);
      } else {
        // Fallback: local top-10 placement table (under-counts deep ranks).
        const place =
          m.plazaPlacement != null && Number(m.plazaPlacement) > 0
            ? Number(m.plazaPlacement)
            : rank != null && rank > 0
              ? rank
              : null;
        heldPlacement =
          place != null
            ? calculatePlazaPoints({
                type: "map",
                tier: m.tier,
                rating: m.rating,
                placement: place,
                includeCompletion: false,
              })
            : 0;
      }

      const wrPlacement = calculatePlazaPoints({
        type: "map",
        tier: m.tier,
        rating: m.rating,
        placement: 1,
        includeCompletion: false,
      });
      // Full value already earned on this map (completion + current placement).
      m.heldPoints =
        plazaClaimed != null ? plazaClaimed : completion + heldPlacement;
      m.heldPlacement = heldPlacement;
      if (plazaClaimed != null) m.claimedPoints = plazaClaimed;
      if (m.isTop5) {
        m.estGain = Math.max(0, wrPlacement - heldPlacement);
        m.estPoints = m.estGain;
      } else {
        // Outside G5 — do not favour; no recommended gain.
        m.estGain = 0;
        m.estPoints = 0;
      }
    }
    return maps;
  }

  /**
   * Sum open-map completion gains + claimed pts on beaten maps in a recommend list.
   * @returns {{ total, openCount, byTier, wrTotal, claimedTotal, claimedCount }}
   */
  function estimateRecommendPointsGain(list) {
    if (!Array.isArray(list) || !list.length) {
      return {
        total: 0,
        openCount: 0,
        byTier: {},
        wrTotal: 0,
        claimedTotal: 0,
        claimedCount: 0,
      };
    }
    let total = 0;
    let wrTotal = 0;
    let openCount = 0;
    let claimedTotal = 0;
    let claimedCount = 0;
    const byTier = {};
    for (const m of list) {
      if (m.completed) {
        const claimed =
          Number(m.heldPoints ?? m.claimedPoints ?? 0) || 0;
        claimedTotal += claimed;
        claimedCount += 1;
        continue;
      }
      const pts =
        m.estPoints != null ? Number(m.estPoints) : mapCompletionPoints(m.tier);
      const wr =
        m.estPointsWr != null
          ? Number(m.estPointsWr)
          : calculatePlazaPoints({
              type: "map",
              tier: m.tier,
              rating: m.rating,
              placement: 1,
              includeCompletion: true,
            });
      total += pts;
      wrTotal += wr;
      openCount += 1;
      const key = String(m.tier ?? "?");
      byTier[key] = (byTier[key] || 0) + pts;
    }
    return { total, openCount, byTier, wrTotal, claimedTotal, claimedCount };
  }

  /**
   * Greedy plan to cover pointsToNext:
   * 1) open maps (completion gain)
   * 2) G5 beaten maps with WR upside only
   * Non-G5 beaten times are ignored.
   */
  function planMapsForNextRank(list, pointsToNext) {
    const need = Number(pointsToNext);
    if (!Number.isFinite(need) || need <= 0) {
      return { maps: [], points: 0, covers: true, need: need || 0 };
    }
    const open = (list || []).filter((m) => !m.completed);
    const g5 = (list || []).filter((m) => m.isTop5 && (m.estGain || 0) > 0);
    const byGain = (a, b) =>
      (b.estGain ?? b.estPoints ?? 0) - (a.estGain ?? a.estPoints ?? 0) ||
      a.name.localeCompare(b.name);
    const pool = [...open].sort(byGain).concat([...g5].sort(byGain));
    if (!pool.length) {
      return { maps: [], points: 0, covers: false, need };
    }
    const picked = [];
    let sum = 0;
    for (const m of pool) {
      if (sum >= need) break;
      const g = Number(m.estGain ?? m.estPoints ?? 0) || 0;
      if (g <= 0) continue;
      picked.push(m);
      sum += g;
    }
    return { maps: picked, points: sum, covers: sum >= need, need };
  }

  /**
   * Points remaining to a class ladder goal via Tempus ranks/class/{3|4}?start=N.
   * @param {string} classKey soldier|demoman|3|4
   * @param {{ targetRank?: number|"next"|null }} [opts]
   *   - omitted / "next" → goal is #rank−1
   *   - number → goal is that ladder slot (clamped ≥ 1)
   * Returns pointsToTarget (and pointsToNext alias for callers), title, etc.
   */
  async function getClassRankProgress(classKey, { targetRank: targetOpt } = {}) {
    const isDemo = classKey === "demoman" || classKey === "demo" || classKey === "4";
    const cls = isDemo ? 4 : 3;
    const stats = window.JumpHubProfile?.getStats?.();
    if (!stats) return null;

    const info = stats.class_rank_info?.[String(cls)] || stats.class_rank_info?.[cls] || {};
    const rank = info.rank != null ? Number(info.rank) : null;
    const points = info.points != null ? Number(info.points) : null;
    const totalRanked = info.total_ranked != null ? Number(info.total_ranked) : null;
    const title = info.title || "";

    const wantNext = targetOpt == null || targetOpt === "" || targetOpt === "next";
    const mode = wantNext ? "next" : "target";
    const base = { classId: cls, rank, points, totalRanked, title, mode };

    if (rank == null || points == null || Number.isNaN(rank) || Number.isNaN(points)) {
      return {
        ...base,
        unranked: true,
        pointsToNext: null,
        pointsToTarget: null,
        nextRank: null,
        targetRank: null,
      };
    }

    if (wantNext && rank <= 1) {
      return {
        ...base,
        atTop: true,
        alreadyThere: true,
        pointsToNext: 0,
        pointsToTarget: 0,
        nextRank: null,
        targetRank: 1,
      };
    }

    let goalRank = wantNext ? rank - 1 : Math.floor(Number(targetOpt));
    if (!Number.isFinite(goalRank) || goalRank < 1) goalRank = 1;

    // Already at or above the goal (lower # is better).
    if (goalRank >= rank) {
      return {
        ...base,
        atTop: rank <= 1,
        alreadyThere: true,
        targetRank: goalRank,
        nextRank: wantNext ? goalRank : rank - 1,
        pointsToNext: 0,
        pointsToTarget: 0,
        targetPoints: points,
        targetName: null,
        approximate: false,
      };
    }

    try {
      const data = await getRanks(cls, goalRank);
      const players = Array.isArray(data?.players) ? data.players : [];
      const atGoal =
        players.find((p) => Number(p.rank) === goalRank) ||
        players.find((p) => Number(p.rank) <= goalRank) ||
        players[0];
      const targetPoints = atGoal?.points != null ? Number(atGoal.points) : null;
      const pointsToTarget =
        targetPoints != null && !Number.isNaN(targetPoints)
          ? Math.max(0, targetPoints - points)
          : null;
      const approximate = targetPoints == null || Number(atGoal?.rank) !== goalRank;
      return {
        ...base,
        targetRank: goalRank,
        nextRank: goalRank,
        targetPoints,
        nextPoints: targetPoints,
        targetName: atGoal?.name || null,
        nextName: atGoal?.name || null,
        pointsToTarget,
        pointsToNext: pointsToTarget,
        approximate,
      };
    } catch {
      return {
        ...base,
        targetRank: goalRank,
        nextRank: goalRank,
        pointsToNext: null,
        pointsToTarget: null,
        error: true,
      };
    }
  }

  /**
   * Recommend maps in a tier band.
   * Map catalog: Tempus detailedList. Completions: Plaza all-records (1 request) —
   * Tempus per-map zone records 429 after ~60 XHRs (no bulk endpoint in apidocs).
   * With a profile: unfinished first, then completed.
   * onProgress?.({ checked, total, open, beaten, phase }) for UI updates.
   */
  async function recommendMaps({
    classKey = "soldier",
    minTier = 1,
    maxTier = 3,
    goal = "practice",
    limit = Infinity,
    playerId = undefined,
    onProgress = null,
  } = {}) {
    const maps = await getDetailedMaps();
    const filters = [...activeTagFilters];
    const isDemo = classKey === "demoman" || classKey === "demo" || classKey === "4";
    const tierKey = isDemo ? "4" : "3";
    const tierKeyAlt = isDemo ? "demoman" : "soldier";
    const cls = isDemo ? 4 : 3;
    const pid =
      playerId !== undefined
        ? playerId != null && Number(playerId) > 0
          ? Number(playerId)
          : null
        : profilePlayerId();

    const wantAll = !Number.isFinite(Number(limit)) || Number(limit) <= 0;
    const resultLimit = wantAll ? Infinity : Math.max(1, Math.floor(Number(limit)));

    const scored = maps
      .map((m) => {
        const name = m.name || m.map_info?.name;
        const tier =
          m.tier_info?.[tierKey] ??
          m.tier_info?.[tierKeyAlt] ??
          m.tier_info?.[Number(tierKey)] ??
          null;
        const rating =
          m.rating_info?.[tierKey] ??
          m.rating_info?.[tierKeyAlt] ??
          m.rating_info?.[Number(tierKey)] ??
          null;
        return {
          name,
          tier,
          rating,
          videos: m.videos || {},
          raw: m,
          completed: false,
          playerDuration: null,
          playerRank: null,
          plazaPlacement: null,
          claimedPoints: null,
          claimedRatingPoints: null,
          profileUsed: Boolean(pid),
          estPoints: calculatePlazaPoints({
            type: "map",
            tier,
            rating,
            placement: null,
            includeCompletion: true,
          }),
        };
      })
      .filter((m) => m.name && m.tier != null)
      .filter((m) => m.tier >= minTier && m.tier <= maxTier)
      .filter((m) => !filters.length || JumpHubTags.mapHasTags(m.name, filters));

    const byName = (a, b) => a.name.localeCompare(b.name);
    const byPractice = (a, b) =>
      a.tier - b.tier || (a.rating ?? 99) - (b.rating ?? 99) || byName(a, b);
    /** Gain column: open completion / G5 WR upside. */
    const byGain = (a, b) =>
      (b.estGain ?? b.estPoints ?? 0) - (a.estGain ?? a.estPoints ?? 0) ||
      (a.rating ?? 99) - (b.rating ?? 99) ||
      byName(a, b);
    /** Value column: open completion, beaten = Plaza-claimed pts for time/rank. */
    const rowValue = (m) =>
      m.completed
        ? Number(m.heldPoints ?? m.claimedPoints ?? 0) || 0
        : Number(m.estGain ?? m.estPoints ?? 0) || 0;
    const byValue = (a, b) =>
      rowValue(b) - rowValue(a) || (a.rating ?? 99) - (b.rating ?? 99) || byName(a, b);
    const sortOpen = (a, b) => {
      if (goal === "points") return byGain(a, b);
      if (goal === "value") return byValue(a, b);
      return byPractice(a, b);
    };

    scored.sort(sortOpen);

    if (!pid) {
      const out = wantAll ? scored : scored.slice(0, resultLimit);
      return attachEstPoints(out);
    }

    if (typeof onProgress === "function") {
      try {
        onProgress({
          checked: 0,
          total: scored.length,
          open: 0,
          beaten: 0,
          phase: "completions",
        });
      } catch {
        /* ignore */
      }
    }

    // One Plaza bulk fetch — never fan out Tempus zone-record XHRs.
    const plaza = await getPlazaPlayerMapRecords(pid);
    if (!plaza) {
      const out = wantAll ? scored : scored.slice(0, resultLimit);
      return attachEstPoints(out);
    }

    const incomplete = [];
    const completed = [];

    for (let i = 0; i < scored.length; i++) {
      const m = scored[i];
      const status = await getCachedPlayerMapCompletion(m.name, pid, cls);
      if (status.unknown) {
        incomplete.push(m);
        continue;
      }
      if (status.completed) {
        m.completed = true;
        m.playerDuration = status.duration;
        m.playerRank = status.rank;
        m.plazaPlacement = status.placement ?? null;
        m.claimedPoints = status.points ?? null;
        m.claimedRatingPoints = status.ratingPoints ?? null;
        m.estPoints = 0;
        completed.push(m);
      } else {
        m.completed = false;
        incomplete.push(m);
      }
    }

    attachEstPoints(incomplete);
    attachEstPoints(completed);

    if (typeof onProgress === "function") {
      try {
        onProgress({
          checked: scored.length,
          total: scored.length,
          open: incomplete.length,
          beaten: completed.length,
          phase: "done",
        });
      } catch {
        /* ignore */
      }
    }

    incomplete.sort(sortOpen);

    // Beaten maps: only G5 (top 5) stay favoured; everything else sinks.
    const g5 = completed.filter((m) => m.isTop5);
    const restBeaten = completed.filter((m) => !m.isTop5);

    g5.sort((a, b) => {
      if (goal === "value") return byValue(a, b);
      if (goal === "points") return byGain(a, b);
      const ra = a.playerRank != null ? Number(a.playerRank) : 99;
      const rb = b.playerRank != null ? Number(b.playerRank) : 99;
      // Practice: better rank first; then remaining WR upside.
      return ra - rb || (b.estGain || 0) - (a.estGain || 0) || byName(a, b);
    });

    restBeaten.sort((a, b) => {
      if (goal === "value") return byValue(a, b);
      // Deprioritised — no time favouritism unless sorting by value.
      return byName(a, b);
    });

    const merged = [...incomplete, ...g5, ...restBeaten];
    const out = wantAll ? merged : merged.slice(0, resultLimit);
    return out;
  }

  function getActiveTagFilters() {
    return [...activeTagFilters];
  }

  function initNetwork() {
    mountNetwork();
    window.JumpHubProfile?.mountProfileChip?.(document.getElementById("net-profile-chip"));
    const pageSizeEl = document.getElementById("maps-page-size");
    if (pageSizeEl) {
      const n = Number(pageSizeEl.value);
      if (Number.isFinite(n) && n > 0) mapsPageSize = n;
    }
    renderTagFilterBar();
    renderMapTagEditor();
    bindTagsImportExport();
    setNetTab("servers");
    // Boot: one request at a time via api() queue. Skip auto map detail
    // (fullOverview + Plaza + completions) — opens when the user picks a map.
    (async () => {
      await loadServers();
      await sleep(400);
      await loadRanks(rankBoard);
      await sleep(400);
      await loadMapsBrowse();
    })();

    document.addEventListener("click", (e) => {
      if (!tagsPickerOpen) return;
      if (e.target.closest?.("#tag-filter-bar .tags-add-wrap")) return;
      tagsPickerOpen = false;
      renderTagFilterBar();
    });

    window.JumpHubProfile?.subscribe?.(() => {
      clearPlayerCompletionCache();
      refreshMapCompletion();
    });

    document.getElementById("net-tabs")?.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-net-tab]");
      if (!tab) return;
      setNetTab(tab.dataset.netTab);
    });

    document.getElementById("refresh-servers")?.addEventListener("click", () => {
      (async () => {
        await loadServers();
        await loadRanks(rankBoard);
      })();
    });

    document.getElementById("map-search")?.addEventListener("input", (e) => {
      mapsQuery = e.target.value || "";
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("map-search")?.addEventListener("change", (e) => {
      const value = (e.target.value || "").trim();
      if (!value || !mapsCache) return;
      const hit = (mapsCache || []).find((m) => {
        const name = m.name || m.map_info?.name;
        return name && name.toLowerCase() === value.toLowerCase();
      });
      if (hit) loadMap(hit.name || hit.map_info?.name);
    });

    document.getElementById("maps-page-size")?.addEventListener("change", (e) => {
      const n = Number(e.target.value);
      mapsPageSize = Number.isFinite(n) && n > 0 ? n : 20;
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("maps-filters")?.addEventListener("click", (e) => {
      const extraBtn = e.target.closest("[data-filter-extra]");
      if (extraBtn) {
        const key = extraBtn.dataset.filterExtra;
        if (mapsExtras.has(key)) mapsExtras.delete(key);
        else mapsExtras.add(key);
        renderExtraFilters();
        resetMapsPage();
        renderMapsBrowse();
        return;
      }
      const btn = e.target.closest("[data-filter-value]");
      if (!btn) return;
      const row = btn.closest("[data-filter]");
      const kind = row?.dataset.filter;
      const value = btn.dataset.filterValue;
      if (kind === "sol-tier") setInFilter(mapsSolTiers, value);
      else if (kind === "dem-tier") setInFilter(mapsDemTiers, value);
      else if (kind === "sol-rating") setInFilter(mapsSolRatings, value);
      else if (kind === "dem-rating") setInFilter(mapsDemRatings, value);
      else return;
      renderMapsFilters();
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("maps-zone-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-maps-zone]");
      if (!btn) return;
      mapsZoneMode = btn.dataset.mapsZone || "maps";
      document.querySelectorAll("#maps-zone-toggle .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("maps-view-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-maps-view]");
      if (!btn) return;
      mapsViewMode = btn.dataset.mapsView === "list" ? "list" : "grid";
      document.querySelectorAll("#maps-view-toggle .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("maps-random")?.addEventListener("click", pickRandomMap);
    document.getElementById("maps-clear-filters")?.addEventListener("click", clearMapsFilters);

    document.getElementById("maps-filters-toggle")?.addEventListener("click", () => {
      setMapsFiltersOpen(!mapsFiltersOpen);
    });

    document.getElementById("maps-intent-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-maps-intent]");
      if (!btn) return;
      mapsIntent = btn.dataset.mapsIntent || "all";
      document.querySelectorAll("#maps-intent-toggle .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("maps-sort")?.addEventListener("change", (e) => {
      mapsSort = e.target.value || "newest";
      resetMapsPage();
      renderMapsBrowse();
    });

    document.getElementById("ranks-board-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-board]");
      if (!btn) return;
      document.querySelectorAll("#ranks-board-toggle .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      const raw = btn.dataset.board;
      loadRanks(raw === "overall" ? "overall" : Number(raw), { keepPage: false });
    });

    document.getElementById("ranks-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = document.getElementById("ranks-search")?.value || "";
      runRanksSearch(value);
    });

    document.getElementById("ranks-search-clear")?.addEventListener("click", () => {
      ranksQuery = "";
      ranksViewMode = "browse";
      ranksSearchRows = null;
      const input = document.getElementById("ranks-search");
      if (input) input.value = "";
      updateRanksSearchChrome();
      loadRanks(rankBoard, { keepPage: false });
    });

    document.getElementById("server-filter")?.addEventListener("input", (e) => {
      serverQuery = e.target.value;
      renderServers();
    });

    document.getElementById("server-populated")?.addEventListener("change", (e) => {
      populatedOnly = e.target.checked;
      renderServers();
    });

    document.getElementById("server-kind")?.addEventListener("change", (e) => {
      serverKind = e.target.value;
      renderServers();
    });

    document.getElementById("server-tier-max")?.addEventListener("change", (e) => {
      serverTierMax = Number(e.target.value) || 0;
      renderServers();
    });

    JumpHubTags.subscribe(() => {
      renderTagFilterBar();
      renderMapTagEditor();
      renderMapsBrowse();
      renderActiveMapFilters();
      if (activeMap) renderMapDetail(activeMap);
    });

    if (serverTimer) clearInterval(serverTimer);
    serverTimer = setInterval(loadServers, 60000);
  }

  export const JumpHubTempus = {
    api,
    getServers,
    getRanks,
    getMapOverview,
    getDetailedMaps,
    recommendMaps,
    calculatePlazaPoints,
    mapCompletionPoints,
    estimateMapCompletionPoints,
    estimateRecommendPointsGain,
    planMapsForNextRank,
    getClassRankProgress,
    loadMap,
    initNetwork,
    getActiveTagFilters,
    setNetTab,
    focusMapSection,
    formatDuration,
    escapeHtml,
    livePlayerCount,
    updateHomeNetworkTile,
    BASE,
  };

if (typeof window !== "undefined") {
  window.JumpHubTempus = JumpHubTempus;
}