/* Jump HUB — Bounce checker */
import { escapeHtml } from "../../../core/util.js";
import {
  LIS_CDN,
  lisToHubSetup,
  loadLisHeight,
  normalizeLisHeight,
  scoreLisSetup,
} from "./lis-db.js";
import { bouncePhysicsTip } from "./physics-notes.js";

const escape = escapeHtml;

const PREFS_KEY = "jumphub-bounce-prefs-v3";
const PREFS_KEY_LEGACY = "jumphub-bounce-prefs-v2";
const FILTERS_KEY = "jumphub-bounce-filters-v1";

  /** yes = favor, no = penalize, neutral = ignore axis */
  const PREF_STATES = ["yes", "neutral", "no"];

  const PREF_GROUPS = [
    {
      name: "Launcher",
      prefs: [
        { key: "stock", label: "Stock", def: "yes", weight: 40, tip: "Favor stock rocket launcher setups." },
        { key: "original", label: "Original", def: "yes", weight: 25, tip: "Favor Original (center-fire) setups." },
        { key: "beggars", label: "Beggar's", def: "neutral", weight: 30, tip: "Favor Beggar's Bazooka load/release setups." },
        { key: "mangler", label: "Mangler", def: "neutral", weight: 30, tip: "Favor Cow Mangler setups." },
      ],
    },
    {
      name: "Bounce type",
      prefs: [
        { key: "typeBounce", label: "Bounce", def: "yes", weight: 20, tip: "Crouched bounce — fire into the landing window." },
        { key: "typeBhop", label: "Bhop", def: "yes", weight: 15, tip: "Bhop / standing-bounce friendly setups." },
        { key: "typeJb", label: "Jumpbug", def: "neutral", weight: 20, tip: "Jumpbug into bounce / power-bounce paths." },
      ],
    },
    {
      name: "Technique",
      prefs: [
        { key: "sync", label: "Sync", def: "yes", weight: 25, tip: "Prefire / multi-rocket sync setups." },
        { key: "ctap", label: "C-tap", def: "yes", weight: 25, tip: "C-tap leave for height / speed." },
        { key: "wall", label: "Wall", def: "no", weight: 20, tip: "Wall contact / wallpogo setups." },
        { key: "simple", label: "Simple", def: "yes", weight: 30, tip: "Few rockets, few binds — beginner-friendly." },
        { key: "auto", label: "Auto (hold M1)", def: "yes", weight: 25, tip: "Hold M1 (often looking down) to hit the bounce." },
      ],
    },
    {
      name: "Feel",
      prefs: [
        { key: "lowDiff", label: "Easier setups", def: "yes", weight: 20, tip: "Boost lower difficulty scores." },
        { key: "highSpeed", label: "High speed", def: "yes", weight: 18, tip: "Favor high horizontal carry." },
        { key: "compact", label: "Compact distance", def: "yes", weight: 12, tip: "Favor short horizontal distance / tight platforms." },
      ],
    },
  ];

  const PREF_META = Object.fromEntries(
    PREF_GROUPS.flatMap((g) => g.prefs.map((p) => [p.key, p]))
  );

  const DEFAULT_PREFS = Object.fromEntries(
    PREF_GROUPS.flatMap((g) => g.prefs.map((p) => [p.key, p.def]))
  );

  const DEFAULT_FILTERS = {
    weapon: "all",
    type: "all",
    flags: { sync: false, ctap: false, wall: false, simple: false, auto: false },
  };

  /** Seed catalog (Encyclopedia + hand-authored). */
  let seedSetups = [];
  /** Active list shown in results (seed and/or LIS for a height). */
  let setups = [];
  let lisHeight = null;
  let lisStatus = "idle"; // idle | loading | ready | empty | error
  let prefs = { ...DEFAULT_PREFS };
  let filters = JSON.parse(JSON.stringify(DEFAULT_FILTERS));
  let showLimit = 20;
  let selectedId = null;
  let searchTimer = null;
  let searchToken = 0;

  function normalizePrefState(value) {
    if (PREF_STATES.includes(value)) return value;
    if (typeof value === "number" && !Number.isNaN(value)) {
      if (value > 0) return "yes";
      if (value < 0) return "no";
      return "neutral";
    }
    if (value === true || value === "true" || value === "1") return "yes";
    if (value === false || value === "false" || value === "-1") return "no";
    return null;
  }

  function migrateLegacyPrefs(parsed) {
    const next = { ...DEFAULT_PREFS };
    for (const key of Object.keys(DEFAULT_PREFS)) {
      if (!(key in parsed)) continue;
      const state = normalizePrefState(parsed[key]);
      if (state) next[key] = state;
    }
    return next;
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        prefs = migrateLegacyPrefs(parsed);
        return;
      }
      const legacy = localStorage.getItem(PREFS_KEY_LEGACY);
      if (!legacy) return;
      const parsed = JSON.parse(legacy);
      prefs = migrateLegacyPrefs(parsed);
      savePrefs();
    } catch {
      /* ignore */
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }

  function loadFilters() {
    try {
      const raw = localStorage.getItem(FILTERS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      filters = {
        weapon: parsed.weapon || "all",
        type: parsed.type || "all",
        flags: { ...DEFAULT_FILTERS.flags, ...(parsed.flags || {}) },
      };
    } catch {
      /* ignore */
    }
  }

  function saveFilters() {
    try {
      localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
    } catch {
      /* ignore */
    }
  }

  /** +1 yes, -1 no, 0 neutral */
  function prefSign(key) {
    const state = prefs[key];
    if (state === "yes") return 1;
    if (state === "no") return -1;
    return 0;
  }

  function prefWeight(key) {
    return PREF_META[key]?.weight ?? 20;
  }

  /** Signed contribution for a boolean axis (present → +W / −W / 0). */
  function axisScore(key, present) {
    if (!present) return 0;
    return prefSign(key) * prefWeight(key);
  }

  function scoreSetup(s) {
    if (s.source === "lis" && s.lis) {
      return scoreLisSetup(s, prefSign, prefWeight);
    }

    let score = 0;
    const w = (s.weapon || "").toLowerCase();
    if (w === "stock") score += axisScore("stock", true);
    if (w === "original") score += axisScore("original", true);
    if (w === "beggars") score += axisScore("beggars", true);
    if (w === "mangler") score += axisScore("mangler", true);

    const t = (s.type || "bounce").toLowerCase();
    if (t === "bounce") score += axisScore("typeBounce", true);
    if (t === "bhop") score += axisScore("typeBhop", true);
    if (t === "jb") score += axisScore("typeJb", true);

    score += axisScore("sync", !!s.sync);
    score += axisScore("ctap", !!s.ctap);
    score += axisScore("wall", !!s.wall);
    score += axisScore("simple", !!s.simple);
    score += axisScore("auto", !!s.auto);

    const easySign = prefSign("lowDiff");
    if (easySign) {
      score += (6 - (s.difficulty || 3)) * (prefWeight("lowDiff") / 5) * easySign;
      if (s.speed === "low") score += prefWeight("lowDiff") * 0.15 * easySign;
    }

    score += axisScore("highSpeed", s.speed === "high");
    score += axisScore("compact", (s.distance || 999) <= 140);

    const simpleSign = prefSign("simple");
    if (simpleSign && (s.rockets || 1) <= 1) {
      score += prefWeight("simple") * 0.15 * simpleSign;
    }

    return Math.round(score * 10) / 10;
  }

  function heightDistance(setupH, queryH) {
    return Math.abs(Number(setupH) - Number(queryH));
  }

  function parseHeightQuery(query) {
    const m = String(query || "").trim().match(/^h?\s*(\d+)\s*$/i);
    if (!m) return null;
    return Number(m[1]);
  }

  function matchesFilters(s) {
    const w = (s.weapon || "").toLowerCase();
    if (filters.weapon !== "all" && w !== "any" && w !== filters.weapon) return false;
    if (filters.type !== "all" && (s.type || "bounce").toLowerCase() !== filters.type) return false;
    for (const [flag, on] of Object.entries(filters.flags)) {
      if (on && !s[flag]) return false;
    }
    return true;
  }

  function filterAndRank(query) {
    const q = (query || "").toLowerCase().trim();
    const heightQ = parseHeightQuery(q);
    const textQ = heightQ == null ? q : "";

    let ranked = setups
      .map((s) => {
        const score = scoreSetup(s);
        let heightBoost = 0;
        let heightDelta = null;
        if (heightQ != null) {
          heightDelta = heightDistance(s.height, heightQ);
          // Exact / near height ranked first (Fancy BCheck-style primary search)
          if (heightDelta === 0) heightBoost = 1000;
          else if (heightDelta <= 8) heightBoost = 400 - heightDelta * 10;
          else if (heightDelta <= 24) heightBoost = 120 - heightDelta;
          else heightBoost = -heightDelta;
        }
        return { ...s, score, sortScore: score + heightBoost, heightDelta };
      })
      .filter((s) => {
        if (!matchesFilters(s)) return false;
        if (heightQ != null && !textQ) return true;
        if (!textQ) return true;
        const hay = [
          s.name,
          s.weapon,
          s.type,
          s.notes,
          s.speed,
          ...(s.steps || []),
          String(s.height),
          String(s.distance),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(textQ);
      })
      .sort((a, b) => {
        if (heightQ != null && a.heightDelta !== b.heightDelta) {
          return a.heightDelta - b.heightDelta;
        }
        return b.sortScore - a.sortScore;
      });

    // Height search: keep near matches first; always surface at least a few nearest
    if (heightQ != null && !textQ) {
      const near = ranked.filter((s) => s.heightDelta <= 48);
      ranked = near.length ? near : ranked.slice(0, Math.min(6, ranked.length));
    }

    return ranked;
  }

  function typeLabel(type) {
    if (type === "bhop") return "Bhop";
    if (type === "jb") return "Jumpbug";
    return "Bounce";
  }

  function weaponClass(weapon) {
    const w = (weapon || "").toLowerCase();
    if (w === "stock") return "is-stock";
    if (w === "original") return "is-original";
    if (w === "beggars") return "is-beggars";
    if (w === "mangler") return "is-mangler";
    if (w === "any") return "is-accent";
    return "";
  }

  function tagHtml(s) {
    const tags = [];
    if (s.source === "lis") tags.push(`<span class="bounce-tag is-accent">LIS</span>`);
    else if (String(s.id || "").startsWith("ency-")) tags.push(`<span class="bounce-tag">ency</span>`);
    tags.push(`<span class="bounce-tag is-type">${escape(typeLabel(s.type))}</span>`);
    tags.push(
      `<span class="bounce-tag is-weapon ${weaponClass(s.weapon)}">${escape(s.weapon || "—")}</span>`
    );
    if (s.sync) tags.push(`<span class="bounce-tag">sync</span>`);
    if (s.ctap) tags.push(`<span class="bounce-tag">c-tap</span>`);
    if (s.wall) tags.push(`<span class="bounce-tag is-warn">wall</span>`);
    if (s.simple) tags.push(`<span class="bounce-tag is-ok">simple</span>`);
    if (s.auto) tags.push(`<span class="bounce-tag is-accent">auto</span>`);
    tags.push(`<span class="bounce-tag">R${s.rockets ?? 1}</span>`);
    tags.push(`<span class="bounce-tag">D${s.difficulty ?? "—"}</span>`);
    return tags.join("");
  }

  function speedRowHtml(s) {
    const rows = Array.isArray(s.speedRows) ? s.speedRows : [];
    if (!rows.length) return "";
    return `
      <div class="bounce-speed-row" aria-label="HSpeed timeline">
        <span class="muted tiny bounce-speed-label">HSpeed · yellow=crouched · blue=standing</span>
        <div class="bounce-speed-tags">
          ${rows
            .map((r) => {
              const cls =
                r.crouch === "duck" ? "is-duck" : r.crouch === "mixed" ? "is-mixed" : "is-stand";
              return `<span class="bounce-speed-tag ${cls}" title="${escape(
                r.firedCrouched ? "fired crouched" : "fired standing"
              )} / ${escape(r.hitCrouched ? "hit crouched" : "hit standing")}">${escape(
                r.label
              )}</span>`;
            })
            .join("")}
        </div>
      </div>`;
  }

  function bindCardsHtml(s) {
    const cards = Array.isArray(s.bindCards) ? s.bindCards : [];
    if (!cards.length) return "";
    return `
      <div class="bounce-bind-cards">
        ${cards
          .map(
            (b, i) => `
          <div class="bounce-bind-card">
            <strong>${escape(i === 0 ? "+walk" : "+strike")} · ${escape(b.name || "")}</strong>
            <p class="muted tiny">${escape(b.description || "")}</p>
          </div>`
          )
          .join("")}
      </div>`;
  }

  function bindBlock(s) {
    const binds = Array.isArray(s.binds) ? s.binds.filter(Boolean) : [];
    if (!binds.length) {
      return `<p class="muted tiny bounce-no-bind">No bind snippet — practice freehand / add your own in CFG.</p>`;
    }
    const code = binds.join("\n");
    const lisHint =
      s.source === "lis"
        ? `<p class="muted tiny bounce-bind-hint">Hold <strong>+walk</strong>, then <strong>tap</strong> <strong>+strike</strong> (release it). Default keys: mouse4 / mouse5 — change in the CFG if needed. <code>-cmd -1</code> is Fancy BCheck’s forced release style.</p>`
        : "";
    return `
      ${bindCardsHtml(s)}
      ${speedRowHtml(s)}
      <div class="bounce-bind">
        <div class="bounce-bind-head">
          <span>${s.source === "lis" ? "LIS aliases + binds" : "Suggested bind"}</span>
          <button type="button" class="btn btn-small bounce-copy" data-copy-setup="${escape(s.id)}">Copy bind</button>
        </div>
        ${lisHint}
        <pre class="bounce-code">${escape(code)}</pre>
      </div>`;
  }

  function stepsBlock(s) {
    const steps = Array.isArray(s.steps) ? s.steps : [];
    if (!steps.length) return "";
    return `
      <ol class="bounce-steps">
        ${steps.map((step) => `<li>${escape(step)}</li>`).join("")}
      </ol>`;
  }

  function renderList(root) {
    const query = root.querySelector("#bounce-search")?.value || "";
    const ranked = filterAndRank(query);
    const list = root.querySelector("#bounce-list");
    const meta = root.querySelector("#bounce-results-meta");
    const heightQ = parseHeightQuery(query);
    const mappedH = heightQ != null ? normalizeLisHeight(heightQ) : null;

    if (meta) {
      const shown = Math.min(showLimit, ranked.length);
      let heightNote = "";
      if (mappedH != null) {
        heightNote =
          mappedH !== heightQ
            ? ` · LIS <strong>H${mappedH}</strong> <span class="muted">(from ${heightQ})</span>`
            : ` · LIS <strong>H${mappedH}</strong>`;
        if (lisStatus === "loading") heightNote += " · loading…";
        else if (lisStatus === "error") heightNote += " · LIS unavailable";
        else if (lisStatus === "empty") heightNote += " · no LIS shard";
      } else {
        heightNote = " · seed catalog — enter a floor height for full LIS";
      }
      meta.innerHTML = ranked.length
        ? `Showing <strong>${shown}</strong> of <strong>${ranked.length}</strong> setups${heightNote}`
        : `No setups match${heightNote}`;
    }

    if (lisStatus === "loading" && heightQ != null && !ranked.length) {
      list.innerHTML = `<div class="skeleton-stack"><div class="sk"></div><div class="sk"></div><div class="sk"></div><p class="muted tiny">Loading Fancy BCheck LIS for H${mappedH}…</p></div>`;
      return;
    }

    if (!ranked.length) {
      list.innerHTML = `<p class="muted bounce-empty">No setups match. Try another height, clear filters, or adjust prefs (ranking only — filters hide).</p>`;
      return;
    }

    const slice = ranked.slice(0, showLimit);
    list.innerHTML = slice
      .map((s) => {
        const open = selectedId === s.id ? " is-open" : "";
        const heightHint =
          s.heightDelta != null && s.heightDelta > 0
            ? `<span class="bounce-height-delta">Δ${s.heightDelta}</span>`
            : "";
        return `
      <article class="setup-card${open}" data-setup-id="${escape(s.id)}">
        <button type="button" class="setup-card-main" data-toggle-setup="${escape(s.id)}" aria-expanded="${
          selectedId === s.id ? "true" : "false"
        }">
          <div class="setup-card-top">
            <div class="setup-card-title">
              <h4>${escape(s.name)}</h4>
              <div class="setup-dims">
                <span class="setup-dim is-height">H${s.height}</span>
                <span class="setup-dim" title="${
                  s.source === "lis" ? "Leave hspeed (approx)" : "Horizontal distance"
                }">${s.source === "lis" ? `${s.distance} u/s` : `↔${s.distance}`}</span>
                <span class="setup-dim">${escape(s.speed)}</span>
                ${heightHint}
              </div>
            </div>
            <span class="score" title="Preference score">${s.score}</span>
          </div>
          <div class="bounce-tag-row">${tagHtml(s)}</div>
        </button>
        ${
          selectedId === s.id
            ? `<div class="setup-card-detail">
          <p class="setup-notes">${escape(s.notes)}</p>
          ${stepsBlock(s)}
          ${bindBlock(s)}
          <p class="muted tiny bounce-tip">Tip: look straight down, match /speedo to the hspeed row, use /skeys for crouch. Prefs rank — they do not filter.${
            s.source === "lis"
              ? ` LIS via <a href="${LIS_CDN}/" target="_blank" rel="noopener noreferrer">Fancy BCheck</a>.`
              : ""
          }</p>
        </div>`
            : ""
        }
      </article>`;
      })
      .join("");

    const moreWrap = root.querySelector("#bounce-more-wrap");
    if (moreWrap) {
      if (ranked.length > showLimit) {
        moreWrap.hidden = false;
        moreWrap.innerHTML = `
          <button type="button" class="btn btn-small" data-show="more">Show more</button>
          <button type="button" class="btn btn-small" data-show="all">Show all (${ranked.length})</button>`;
      } else if (ranked.length > 20 && showLimit > 20) {
        moreWrap.hidden = false;
        moreWrap.innerHTML = `<button type="button" class="btn btn-small" data-show="less">Show fewer</button>`;
      } else {
        moreWrap.hidden = true;
        moreWrap.innerHTML = "";
      }
    }
  }

  function prefSegHtml(p) {
    const current = prefs[p.key] || p.def;
    const options = [
      ["yes", "Yes", "Favor"],
      ["neutral", "Neu", "Neutral — ignore"],
      ["no", "No", "Penalize"],
    ];
    return `
      <div class="field bounce-pref-field">
        <label id="bounce-pref-label-${escape(p.key)}">
          ${escape(p.label)}
          <span class="bounce-tip-mark" title="${escape(p.tip)}" aria-label="${escape(p.tip)}">?</span>
        </label>
        <div class="seg bounce-pref-seg" role="radiogroup" aria-labelledby="bounce-pref-label-${escape(p.key)}" data-pref-seg="${escape(p.key)}">
          ${options
            .map(
              ([value, label, title]) =>
                `<button type="button" class="seg-btn bounce-pref-opt is-${value}${
                  current === value ? " active" : ""
                }" data-pref="${escape(p.key)}" data-pref-state="${value}" role="radio" aria-checked="${
                  current === value ? "true" : "false"
                }" title="${escape(title)}">${label}</button>`
            )
            .join("")}
        </div>
      </div>`;
  }

  function prefsPanelHtml() {
    return PREF_GROUPS.map(
      (g) => `
      <div class="bounce-pref-group">
        <h4>${escape(g.name)}</h4>
        ${g.prefs.map(prefSegHtml).join("")}
      </div>`
    ).join("");
  }

  function filtersHtml() {
    const weapons = ["all", "stock", "original", "beggars", "mangler"];
    const types = [
      ["all", "All types"],
      ["bounce", "Bounce"],
      ["bhop", "Bhop"],
      ["jb", "Jumpbug"],
    ];
    const flagChips = [
      ["sync", "Sync"],
      ["ctap", "C-tap"],
      ["wall", "Wall"],
      ["simple", "Simple"],
      ["auto", "Auto"],
    ];

    return `
      <div class="bounce-filters" aria-label="Setup filters">
        <div class="seg bounce-weapon-seg" id="bounce-weapon-seg">
          ${weapons
            .map(
              (w) =>
                `<button type="button" class="seg-btn${
                  filters.weapon === w ? " active" : ""
                }" data-weapon="${w}">${w === "all" ? "All" : w}</button>`
            )
            .join("")}
        </div>
        <div class="seg bounce-type-seg" id="bounce-type-seg">
          ${types
            .map(
              ([v, label]) =>
                `<button type="button" class="seg-btn${
                  filters.type === v ? " active" : ""
                }" data-type="${v}">${label}</button>`
            )
            .join("")}
        </div>
        <div class="bounce-flag-chips" id="bounce-flag-chips">
          ${flagChips
            .map(
              ([k, label]) =>
                `<button type="button" class="filter-chip${
                  filters.flags[k] ? " active" : ""
                }" data-flag="${k}" aria-pressed="${filters.flags[k]}">${label}</button>`
            )
            .join("")}
        </div>
      </div>`;
  }

  async function loadSetups() {
    try {
      const res = await fetch("data/bounce-setups.json");
      seedSetups = await res.json();
    } catch {
      seedSetups = [];
    }
    setups = seedSetups;
  }

  async function ensureLisForQuery(query) {
    const heightQ = parseHeightQuery(query);
    const token = ++searchToken;

    if (heightQ == null) {
      lisHeight = null;
      lisStatus = "idle";
      setups = seedSetups;
      return;
    }

    const mapped = normalizeLisHeight(heightQ);
    if (mapped == null) {
      lisHeight = null;
      lisStatus = "empty";
      setups = seedSetups;
      return;
    }

    const already =
      lisHeight === mapped && (lisStatus === "ready" || lisStatus === "empty");
    if (!already) {
      lisHeight = mapped;
      lisStatus = "loading";
      setups = seedSetups.filter((s) => Math.abs(Number(s.height) - mapped) <= 2);
    }

    try {
      const raw = await loadLisHeight(mapped);
      if (token !== searchToken) return;
      const lis = raw.map((r) => lisToHubSetup(r, mapped));
      const seedNear = seedSetups.filter((s) => Math.abs(Number(s.height) - mapped) <= 2);
      setups = [...lis, ...seedNear];
      lisHeight = mapped;
      lisStatus = lis.length ? "ready" : "empty";
    } catch {
      if (token !== searchToken) return;
      lisStatus = "error";
      setups = seedSetups.filter((s) => Math.abs(Number(s.height) - mapped) <= 48);
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  async function initBounce() {
    const root = document.getElementById("tool-bounce");
    if (!root) return;

    loadPrefs();
    loadFilters();
    await loadSetups();

    root.innerHTML = `
      <div class="tool-chrome bounce-chrome">
        <div class="tool-chrome-text">
          <h3>Bounce</h3>
          <p class="muted">Enter a floor height to load SUthrey’s Fancy BCheck LIS (full simulation DB, fetched per height). Prefs rank — filters hide. Without a height, the seed catalog stays available. Max-height seed rows: Jump Encyclopedia (ShadowOfLight).</p>
          <p class="muted tiny" id="bounce-physics-tip">${escape(bouncePhysicsTip())}</p>
        </div>
        <div class="tool-chrome-actions">
          <a class="btn btn-small" href="${LIS_CDN}/" target="_blank" rel="noopener noreferrer">Fancy BCheck ↗</a>
          <a class="btn btn-small" href="https://docs.google.com/spreadsheets/d/1kL76rEPL2AtMSu5RWI2VtW5ZJ2QIQx61BNowdfN-09M/edit?gid=1992112621#gid=1992112621" target="_blank" rel="noopener noreferrer">Encyclopedia ↗</a>
          <button type="button" class="btn btn-small active" id="bounce-prefs-toggle" aria-expanded="true" aria-controls="bounce-prefs-panel">Prefs</button>
        </div>
      </div>

      <div class="tool-layout bounce-layout">
        <aside class="prefs bounce-prefs" id="bounce-prefs-panel">
          <div class="bounce-prefs-head">
            <div>
              <strong>Ranking preferences</strong>
              <p class="muted tiny" style="margin:0.2rem 0 0">Yes favors · No penalizes · Neu ignores. Does not filter.</p>
            </div>
            <button type="button" class="btn btn-small" id="bounce-reset">Reset</button>
          </div>
          ${prefsPanelHtml()}
        </aside>

        <div class="bounce-main surface-dense">
          <form class="inline-form bounce-search-form" id="bounce-search-form" role="search">
            <input type="search" id="bounce-search" inputmode="numeric" placeholder="Floor height (e.g. 128) — loads full LIS…" autocomplete="off" />
            <button class="btn btn-small btn-primary" type="submit">Search</button>
            <button class="btn btn-small" type="button" id="bounce-clear" hidden>Clear</button>
          </form>
          ${filtersHtml()}
          <div class="bounce-results-bar">
            <p class="bounce-results-meta muted tiny" id="bounce-results-meta"></p>
            <div class="seg bounce-limit-seg" id="bounce-limit-seg" aria-label="Results limit">
              <button type="button" class="seg-btn active" data-limit="20">20</button>
              <button type="button" class="seg-btn" data-limit="50">50</button>
              <button type="button" class="seg-btn" data-limit="250">250</button>
              <button type="button" class="seg-btn" data-limit="0">All</button>
            </div>
          </div>
          <div class="setup-list" id="bounce-list"></div>
          <div class="bounce-more-wrap" id="bounce-more-wrap" hidden></div>
        </div>
      </div>`;

    const searchInput = root.querySelector("#bounce-search");
    const clearBtn = root.querySelector("#bounce-clear");
    const prefsPanel = root.querySelector("#bounce-prefs-panel");
    const prefsToggle = root.querySelector("#bounce-prefs-toggle");

    const rerank = async ({ debounceMs = 0 } = {}) => {
      const q = searchInput.value;
      clearBtn.hidden = !q.trim();
      const run = async () => {
        const heightQ = parseHeightQuery(q);
        if (heightQ != null) {
          const mapped = normalizeLisHeight(heightQ);
          const needFetch = mapped != null && (lisHeight !== mapped || lisStatus === "loading" || lisStatus === "idle" || lisStatus === "error");
          if (needFetch) {
            lisStatus = "loading";
            renderList(root);
          }
          await ensureLisForQuery(q);
        } else {
          await ensureLisForQuery(q);
        }
        renderList(root);
      };
      if (debounceMs > 0 && parseHeightQuery(q) != null) {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          void run();
        }, debounceMs);
        return;
      }
      clearTimeout(searchTimer);
      await run();
    };

    const syncPrefSeg = (key, state) => {
      prefs[key] = state;
      const seg = root.querySelector(`[data-pref-seg="${key}"]`);
      if (!seg) return;
      seg.querySelectorAll("[data-pref-state]").forEach((btn) => {
        const on = btn.dataset.prefState === state;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-checked", String(on));
      });
    };

    root.querySelectorAll("[data-pref-seg]").forEach((seg) => {
      seg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-pref-state]");
        if (!btn || !seg.contains(btn)) return;
        const key = btn.dataset.pref;
        const state = btn.dataset.prefState;
        if (!PREF_STATES.includes(state) || !key) return;
        syncPrefSeg(key, state);
        savePrefs();
        void rerank();
      });
    });

    root.querySelector("#bounce-reset").addEventListener("click", () => {
      prefs = { ...DEFAULT_PREFS };
      Object.keys(DEFAULT_PREFS).forEach((key) => syncPrefSeg(key, prefs[key]));
      savePrefs();
      void rerank();
    });

    prefsToggle.addEventListener("click", () => {
      const collapsed = prefsPanel.classList.toggle("is-collapsed");
      prefsToggle.setAttribute("aria-expanded", String(!collapsed));
      prefsToggle.classList.toggle("active", !collapsed);
      root.querySelector(".bounce-layout")?.classList.toggle("prefs-collapsed", collapsed);
    });

    root.querySelector("#bounce-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      showLimit = 20;
      root.querySelectorAll("#bounce-limit-seg .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.limit === "20");
      });
      void rerank();
    });
    searchInput.addEventListener("input", () => {
      showLimit = showLimit === Infinity ? Infinity : Math.max(20, showLimit);
      void rerank({ debounceMs: 280 });
    });
    clearBtn.addEventListener("click", () => {
      searchInput.value = "";
      void rerank();
      searchInput.focus();
    });

    root.querySelector("#bounce-weapon-seg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-weapon]");
      if (!btn) return;
      filters.weapon = btn.dataset.weapon;
      root.querySelectorAll("#bounce-weapon-seg .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      saveFilters();
      void rerank();
    });

    root.querySelector("#bounce-type-seg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-type]");
      if (!btn) return;
      filters.type = btn.dataset.type;
      root.querySelectorAll("#bounce-type-seg .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      saveFilters();
      void rerank();
    });

    root.querySelector("#bounce-flag-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-flag]");
      if (!btn) return;
      const flag = btn.dataset.flag;
      filters.flags[flag] = !filters.flags[flag];
      btn.classList.toggle("active", filters.flags[flag]);
      btn.setAttribute("aria-pressed", String(filters.flags[flag]));
      saveFilters();
      void rerank();
    });

    root.querySelector("#bounce-limit-seg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-limit]");
      if (!btn) return;
      const n = Number(btn.dataset.limit);
      showLimit = n === 0 ? Infinity : n;
      root.querySelectorAll("#bounce-limit-seg .seg-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      void rerank();
    });

    root.addEventListener("click", async (e) => {
      const toggle = e.target.closest("[data-toggle-setup]");
      if (toggle) {
        const id = toggle.dataset.toggleSetup;
        selectedId = selectedId === id ? null : id;
        renderList(root);
        return;
      }

      const more = e.target.closest("[data-show]");
      if (more) {
        const mode = more.dataset.show;
        if (mode === "more") showLimit = Math.min((showLimit === Infinity ? 20 : showLimit) + 20, setups.length);
        if (mode === "all") {
          showLimit = Infinity;
          root.querySelectorAll("#bounce-limit-seg .seg-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.limit === "0");
          });
        }
        if (mode === "less") {
          showLimit = 20;
          root.querySelectorAll("#bounce-limit-seg .seg-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.limit === "20");
          });
        }
        renderList(root);
        return;
      }

      const copyBtn = e.target.closest("[data-copy-setup]");
      if (copyBtn) {
        const setup = setups.find((s) => s.id === copyBtn.dataset.copySetup);
        const text = (setup?.binds || []).filter(Boolean).join("\n");
        const ok = text ? await copyText(text) : false;
        const prev = copyBtn.textContent;
        copyBtn.textContent = ok ? "Copied" : "Failed";
        copyBtn.classList.toggle("is-ok", ok);
        setTimeout(() => {
          copyBtn.textContent = prev;
          copyBtn.classList.remove("is-ok");
        }, 1600);
      }
    });

    void rerank();
  }

  export const JumpHubBounce = { initBounce, scoreSetup };

if (typeof window !== "undefined") {
  window.JumpHubBounce = JumpHubBounce;
}