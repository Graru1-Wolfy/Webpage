/* Jump HUB — curated TF2 / jump CFG command dictionary
 * Reference API from mastercomfig cvarlist+strcmds (GitHub docs mirror) + Valve wiki Wayback descs
 * + community jump/Tempus/jarconfig. Live Valve wiki Anubis-blocked; docs.comfig.app may 403 bots.
 */

import {
  DOCS,
  CATEGORIES,
  ENTRIES,
  HELP_TOPICS,
  TYPOS,
  COMMON_KEYS,
  SEARCH_SYNONYMS,
  POPULAR_ENTRIES,
  KNOWN_PREFIXES,
  PREFIX_CATEGORY_MAP,
  RAIL_CATEGORIES
} from "./corpus.js";
import {
  CONSOLE_CVAR_ARG_SNIPPETS,
  WAIT_ARG_SNIPPETS,
  formatCvarArgSnippet,
  formatFullCmdSnippet,
  getConsoleScriptBehavior,
} from "../lang/console-script";


  /** @typedef {"cmd"|"cvar"|"alias"|"input"|"server"|"meta"|"custom-cvar"|"custom-command"} CfgKind */
  /** @typedef {"Command"|"Cvar"|"Alias"|"Input"|"Topic"|"Custom"|"Pack"|"Library"|"Server"|"SourceMod"} CfgBadge */

  /**
   * Browse groups + subcategories for the API reference panel.
   * @type {Array<{ id: string, label: string, subs?: Array<{ id: string, label: string }> }>}
   */

  /**
   * @type {Array<{
   *   name: string,
   *   kind: CfgKind,
   *   args?: string,
   *   desc: string,
   *   tags?: string[],
   *   category?: string,
   *   subcategory?: string,
   *   docs?: string
   * }>}
   */

  /**
   * Help topics (API panel / search) — curated from jarconfig docs, not executable commands.
   * @type {Array<{ id: string, title: string, desc: string, tags?: string[], category?: string, docs: string }>}
   */

  /** Common typos / near-misses → suggested fix */

  /** Infer browse category from kind/tags when not set explicitly. */
  function inferCategory(e) {
    if (e.category) return e.category;
    const tags = e.tags || [];
    const name = e.name;
    // Community / Jump HUB / jarconfig aliases — never Valve commands
    if (e.kind === "custom-cvar" || tags.includes("custom-cvar")) return "custom-cvars";
    if (e.kind === "custom-command" || tags.includes("custom-command")) return "custom-commands";
    if (e.kind === "alias") return "custom";
    // Cheat flag wins category placement (red cheat tag also shown in UI)
    if (tags.includes("cheat")) return "cheat";
    if (e.kind === "server" || tags.includes("tempus")) return "server";
    if (tags.includes("audio")) return "audio";
    if (tags.includes("net") || tags.includes("gfx")) return "network";
    if (tags.includes("hud") || tags.includes("view") || tags.includes("mouse")) return "view-hud";
    if (tags.includes("combat")) return "combat";
    if (tags.includes("debug")) return "debug";
    // Binds + movement inputs before generic "core/script" tags
    if (
      e.kind === "input" ||
      tags.includes("movement") ||
      tags.includes("bind") ||
      ["bind", "unbind", "unbindall"].includes(name)
    ) {
      return "movement";
    }
    if (tags.includes("jump") && !tags.includes("script")) return "movement";
    if (
      tags.includes("script") ||
      tags.includes("math") ||
      tags.includes("core") ||
      [
        "alias",
        "exec",
        "exec_background",
        "echo",
        "toggle",
        "incrementvar",
        "multvar",
        "wait",
        "setinfo",
        "clear",
        "find",
        "help",
        "condump",
        "cvarlist",
        "version",
        "stuffcmds",
        "diff",
      ].includes(name)
    ) {
      return "scripting";
    }
    if (tags.includes("chat") || tags.includes("game") || tags.includes("cmd")) return "combat";
    return "scripting";
  }

  /** Infer subcategory id within a category. */
  function inferSubcategory(e) {
    if (e.subcategory || e.sub) return e.subcategory || e.sub;
    const tags = e.tags || [];
    const cat = e.category || inferCategory(e);
    const name = String(e.name || "");
    if (cat === "custom") {
      if (tags.includes("imported") || tags.includes("library-import")) return "imported";
      return "in-file";
    }
    if (cat === "movement") {
      if (
        ["bind", "unbind", "unbindall", "bind_mac", "key_listboundkeys", "key_findbinding"].includes(name) ||
        tags.includes("bind")
      ) {
        return "binds";
      }
      if (e.kind === "input") return "inputs";
      if (tags.includes("movement") || /sv_(airaccelerate|accelerate|friction|maxspeed|stopspeed)/.test(name))
        return "physics";
      return "inputs";
    }
    if (cat === "view-hud") {
      if (tags.includes("mouse")) return "mouse";
      if (tags.includes("hud")) return "hud";
      return "view";
    }
    if (cat === "network") {
      if (tags.includes("gfx")) return "gfx";
      return "interp";
    }
    if (cat === "scripting") {
      if (tags.includes("math") || ["incrementvar", "multvar", "toggle"].includes(name)) return "math";
      return "core";
    }
    if (cat === "server") {
      if (tags.includes("chat")) return "chat";
      return "tempus";
    }
    if (cat === "combat") {
      if (e.kind === "input" || /^[+\-]attack/.test(name)) return "attack";
      return "weapons";
    }
    if (cat === "cheat") {
      if (tags.includes("gfx") || tags.includes("hud") || tags.includes("debug") || /^(mat_|r_|fog_|cl_draw)/.test(name))
        return "render";
      if (tags.includes("movement") || /^(sv_|host_)/.test(name)) return "world";
      return "player";
    }
    return "";
  }

  function isCheatEntry(e) {
    if (!e) return false;
    if (e.category === "cheat") return true;
    return Array.isArray(e.tags) && e.tags.includes("cheat");
  }

  // Normalize categories + mark community aliases as custom (never "official commands")
  ENTRIES.forEach((e) => {
    e.category = inferCategory(e);
    e.subcategory = inferSubcategory(e);
    if (e.kind === "alias") {
      const tags = new Set(e.tags || []);
      tags.add("alias");
      tags.add("custom");
      e.tags = Array.from(tags);
    }
  });

  // Deduplicate by name (last wins) so expanded lists stay clean
  {
    const seen = new Map();
    for (let i = ENTRIES.length - 1; i >= 0; i--) {
      const key = String(ENTRIES[i].name || "").toLowerCase();
      if (!key || seen.has(key)) {
        if (seen.has(key)) ENTRIES.splice(i, 1);
        continue;
      }
      seen.set(key, true);
    }
  }
  HELP_TOPICS.forEach((t) => {
    t.category = "topics";
  });

  const byName = new Map();
  ENTRIES.forEach((e) => byName.set(e.name.toLowerCase(), e));

  /**
   * Valve/Source Core Console + scripting cmds — ensure kind/category/desc/tags.
   * Upserts into ENTRIES/byName without regenerating the full corpus dump.
   */
  const CORE_CONSOLE_PATCHES = [
    {
      name: "alias",
      kind: "cmd",
      args: '<name> ["<commands>"]',
      desc: "Define or list aliases. No args lists aliases (newest first); name alone clears; name + body defines.",
      tags: ["core", "alias", "script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "bind",
      kind: "cmd",
      args: '<key> ["<command>"]',
      desc: "Bind a key to a command or alias. +name runs on press; matching -name on release.",
      tags: ["core", "bind"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "unbind",
      kind: "cmd",
      args: "<key>",
      desc: "Remove the binding for a key.",
      tags: ["core", "bind"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "unbindall",
      kind: "cmd",
      desc: "Clear all key bindings (dangerous — leaves you without movement binds).",
      tags: ["core", "bind"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "bind_mac",
      kind: "cmd",
      args: '<key> ["<command>"]',
      desc: "macOS-specific bind (rarely needed on Windows).",
      tags: ["bind"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "exec",
      kind: "cmd",
      args: "<file>",
      desc: "Execute a cfg/txt file from tf/cfg (include the ending, e.g. jump.cfg).",
      tags: ["core", "script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "exec_background",
      kind: "cmd",
      args: "<file>",
      desc: "Execute a cfg file in the background without blocking the console.",
      tags: ["script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "echo",
      kind: "cmd",
      args: '"<text>"',
      desc: 'Print text to the developer console. Everything inside echo "…" is literal output — not commands or binds.',
      tags: ["core", "script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "wait",
      kind: "cmd",
      args: "[n]",
      desc: "Wait N frames/ticks before the next command (often blocked on jump servers).",
      tags: ["core", "script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "toggle",
      kind: "cmd",
      args: "<cvar> [v1 v2 …]",
      desc: "Cycle a cvar through listed values (default 0/1 when values omitted).",
      tags: ["core", "math", "script"],
      category: "scripting",
      subcategory: "math",
    },
    {
      name: "incrementvar",
      kind: "cmd",
      args: "<cvar> <min> <max> <delta>",
      desc: "Add delta to a cvar, then clamp between min and max.",
      tags: ["core", "math", "script"],
      category: "scripting",
      subcategory: "math",
    },
    {
      name: "multvar",
      kind: "cmd",
      args: "<cvar> <min> <max> <factor>",
      desc: "Multiply a cvar by factor, then clamp between min and max.",
      tags: ["core", "math", "script"],
      category: "scripting",
      subcategory: "math",
    },
    {
      name: "setinfo",
      kind: "cmd",
      args: '<key> ["<value>"]',
      desc: "Set or query a userinfo key (custom client cvar sent to the server).",
      tags: ["core", "script", "setinfo", "custom-cvar"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "clear",
      kind: "cmd",
      desc: "Clear all text from the developer console.",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "find",
      kind: "cmd",
      args: "<text>",
      desc: "Search console commands and variables whose names/help contain text.",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "help",
      kind: "cmd",
      args: "[command|cvar]",
      desc: "Print help for a command or cvar (no arg lists common scripting cmds in the sim).",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "key_listboundkeys",
      kind: "cmd",
      desc: "List all keys that currently have bindings.",
      tags: ["core", "bind", "debug"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "key_findbinding",
      kind: "cmd",
      args: "<command>",
      desc: "Find which key(s) are bound to a command.",
      tags: ["core", "bind", "debug"],
      category: "input",
      subcategory: "binds",
    },
    {
      name: "condump",
      kind: "cmd",
      desc: "Dump the console log to condump###.txt in the game directory.",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "logging",
    },
    {
      name: "cvarlist",
      kind: "cmd",
      args: "[filter]",
      desc: "List console variables (optionally filtered by name).",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "version",
      kind: "cmd",
      desc: "Print engine and game build/version information.",
      tags: ["core", "debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "stuffcmds",
      kind: "cmd",
      desc: "Execute +commands passed on the game command line.",
      tags: ["core", "script"],
      category: "scripting",
      subcategory: "core",
    },
    {
      name: "diff",
      kind: "cmd",
      args: "<file1> <file2>",
      desc: "Compare two files and print differences (engine utility).",
      tags: ["debug", "script"],
      category: "scripting",
      subcategory: "console",
    },
    {
      name: "quit",
      kind: "cmd",
      desc: "Exit the game immediately.",
      tags: ["core"],
      category: "server",
      subcategory: "connect",
    },
    {
      name: "status",
      kind: "cmd",
      desc: "Display map name and connection/status information.",
      tags: ["core"],
      category: "server",
      subcategory: "connect",
    },
    {
      name: "disconnect",
      kind: "cmd",
      desc: "Disconnect from the current server.",
      tags: ["core"],
      category: "server",
      subcategory: "connect",
    },
    {
      name: "map",
      kind: "cmd",
      args: "<mapname>",
      desc: "Start the specified map (local / listen server).",
      tags: ["core"],
      category: "server",
      subcategory: "sv",
    },
  ];

  function upsertCoreConsoleEntry(patch) {
    const key = String(patch.name || "").toLowerCase();
    if (!key) return;
    const existing = byName.get(key);
    if (existing) {
      const tags = new Set([...(existing.tags || []), ...(patch.tags || [])]);
      Object.assign(existing, {
        kind: patch.kind || existing.kind,
        args: patch.args != null ? patch.args : existing.args,
        desc: patch.desc || existing.desc,
        category: patch.category || existing.category,
        subcategory: patch.subcategory || existing.subcategory,
        tags: Array.from(tags),
        docs: existing.docs || patch.docs,
      });
      // Keep explicit patch taxonomy (do not re-infer over curated categories).
      if (patch.category) existing.category = patch.category;
      if (patch.subcategory) existing.subcategory = patch.subcategory;
    } else {
      const e = {
        name: patch.name,
        kind: patch.kind || "cmd",
        args: patch.args,
        desc: patch.desc || "",
        tags: [...(patch.tags || [])],
        category: patch.category || "scripting",
        subcategory: patch.subcategory || "console",
        docs: patch.docs,
      };
      ENTRIES.push(e);
      byName.set(key, e);
    }
  }

  CORE_CONSOLE_PATCHES.forEach(upsertCoreConsoleEntry);

  const knownNames = new Set(byName.keys());
  const keySet = new Set(COMMON_KEYS.map((k) => k.toUpperCase()));
  const categoryOrder = new Map(CATEGORIES.map((c, i) => [c.id, i]));

  /** @type {Array<{ name: string, value: string, desc: string }>} */
  let customCvars = [];
  /** @type {Map<string, { name: string, value: string, desc: string, kind: string, args?: string, tags: string[], category: string }>} */
  let customByName = new Map();

  /**
   * User-defined reusable command packs (nullmovement, etc.).
   * @type {Array<{ id: string, name: string, desc: string, body: string, tags: string[] }>}
   */
  let customCommands = [];
  /** @type {Map<string, object>} */
  let customCommandById = new Map();

  // Also accept lowercase letter/digit keys as TF2 does
  for (let i = 0; i < 26; i++) keySet.add(String.fromCharCode(97 + i));
  for (let i = 0; i <= 9; i++) keySet.add(String(i));

  function stripQuotes(s) {
    return String(s || "").trim().replace(/^"|"$/g, "");
  }

  function sanitizeCustomCvarName(raw) {
    return String(raw || "").trim().replace(/^"|"$/g, "");
  }

  function isValidCustomCvarName(name) {
    const n = sanitizeCustomCvarName(name);
    if (!n) return false;
    if (n.toLowerCase() === "addcond") return false;
    if (n.startsWith("+") || n.startsWith("-")) return false;
    // TF2-ish identifier: letters, digits, underscore
    return /^[A-Za-z_][\w]*$/.test(n);
  }

  function formatSetinfoLine(name, value) {
    const n = sanitizeCustomCvarName(name);
    if (!n) return "";
    const v = value == null ? "" : String(value);
    if (v === "") return `setinfo ${n} ""`;
    // Unquoted only for simple tokens (no spaces / quotes / backslashes)
    if (/^[\w.\-]+$/.test(v)) return `setinfo ${n} ${v}`;
    const escaped = v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return `setinfo ${n} "${escaped}"`;
  }

  /** SourceMod plugin cmds (sm_*) may also live as setinfo dropdown helpers. */
  function allowsCustomCvarDictShadow(kind) {
    return kind === "custom-cvar" || kind === "server";
  }

  /**
   * Whether a name can be stored in Library → setinfo (vs reserved Valve tokens).
   * @returns {{ ok: boolean, reason?: string, kind?: string }}
   */
  function allowsCustomCvarName(name) {
    if (!isValidCustomCvarName(name)) {
      return { ok: false, reason: "invalid" };
    }
    const low = sanitizeCustomCvarName(name).toLowerCase();
    const e = byName.get(low);
    if (!e || allowsCustomCvarDictShadow(e.kind)) return { ok: true };
    return { ok: false, reason: "shadow", kind: e.kind };
  }

  function customCvarToEntry(c) {
    const value = c.value == null ? "" : String(c.value);
    const name = String(c.name || "");
    const low = name.toLowerCase();
    const desc =
      c.desc ||
      (value
        ? `Custom setinfo cvar (user-defined) — default ${value}`
        : "Custom setinfo cvar (user-defined) — not an official Valve cvar");
    const tags = new Set(["custom", "setinfo", "custom-cvar", "userinfo"]);
    if (low.startsWith("sm_")) {
      ["sourcemod", "tempus", "jump", "sm"].forEach((t) => tags.add(t));
    }
    if (low === "_password") {
      ["sourcemod", "admin"].forEach((t) => tags.add(t));
    }
    return {
      name,
      value,
      desc,
      kind: "custom-cvar",
      args: value === "" ? '""' : /^[\w.\-]+$/.test(value) ? value : `"${value}"`,
      tags: Array.from(tags),
      category: "custom-cvars",
    };
  }

  function rebuildCustomIndex() {
    customByName = new Map();
    customCvars.forEach((c) => {
      if (!c || !c.name) return;
      customByName.set(String(c.name).toLowerCase(), customCvarToEntry(c));
    });
  }

  /**
   * Replace the runtime custom-cvar registry (persisted by the editor host).
   * @param {Array<{ name: string, value?: string, desc?: string }>} list
   */
  function setCustomCvars(list) {
    const next = [];
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((item) => {
      const name = sanitizeCustomCvarName(item && item.name);
      if (!isValidCustomCvarName(name)) return;
      const low = name.toLowerCase();
      if (seen.has(low)) return;
      // Don't shadow Valve cmd/cvar/input — community server (sm_*) setinfo helpers are OK
      const official = byName.get(low);
      if (official && !allowsCustomCvarDictShadow(official.kind)) return;
      seen.add(low);
      next.push({
        name,
        value: item.value == null ? "" : String(item.value),
        desc: item.desc == null ? "" : String(item.desc),
      });
    });
    customCvars = next;
    rebuildCustomIndex();
    return getCustomCvars();
  }

  function getCustomCvars() {
    return customCvars.map((c) => ({ name: c.name, value: c.value, desc: c.desc }));
  }

  function listCustomCvarEntries() {
    return Array.from(customByName.values());
  }

  function slugifyCommandId(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_\-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48);
  }

  function isValidCustomCommandId(id) {
    const s = slugifyCommandId(id);
    return !!s && /^[a-z][a-z0-9_\-]*$/.test(s);
  }

  function customCommandToEntry(cmd) {
    const id = slugifyCommandId(cmd.id || cmd.name);
    const name = String(cmd.name || id).trim() || id;
    const tags = Array.isArray(cmd.tags) ? cmd.tags.map(String) : [];
    const tagSet = new Set([...tags, "custom", "custom-command", "pack"]);
    return {
      id,
      name,
      desc: cmd.desc || `Custom command pack — insert from library (not a Valve command)`,
      body: String(cmd.body || ""),
      tags: Array.from(tagSet),
      kind: "custom-command",
      category: "custom-commands",
      args: "(pack)",
    };
  }

  function rebuildCustomCommandIndex() {
    customCommandById = new Map();
    customCommands.forEach((c) => {
      const entry = customCommandToEntry(c);
      if (!entry.id) return;
      customCommandById.set(entry.id, entry);
      // Also index by display name if different
      const nameLow = entry.name.toLowerCase();
      if (nameLow && nameLow !== entry.id && !customCommandById.has(nameLow)) {
        customCommandById.set(nameLow, entry);
      }
    });
  }

  /**
   * @param {Array<{ id?: string, name?: string, desc?: string, body?: string, tags?: string[] }>} list
   */
  function setCustomCommands(list) {
    const next = [];
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((item) => {
      if (!item) return;
      const id = slugifyCommandId(item.id || item.name);
      if (!isValidCustomCommandId(id)) return;
      if (seen.has(id)) return;
      // Don't shadow official Valve tokens
      if (byName.has(id) && byName.get(id).kind !== "custom-command") return;
      seen.add(id);
      const name = String(item.name || id).trim() || id;
      next.push({
        id,
        name,
        desc: item.desc == null ? "" : String(item.desc),
        body: item.body == null ? "" : String(item.body),
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      });
    });
    customCommands = next;
    rebuildCustomCommandIndex();
    return getCustomCommands();
  }

  function getCustomCommands() {
    return customCommands.map((c) => ({
      id: c.id,
      name: c.name,
      desc: c.desc,
      body: c.body,
      tags: (c.tags || []).slice(),
    }));
  }

  function listCustomCommandEntries() {
    const seen = new Set();
    const out = [];
    customCommands.forEach((c) => {
      const e = customCommandToEntry(c);
      if (seen.has(e.id)) return;
      seen.add(e.id);
      out.push(e);
    });
    return out;
  }

  function getCustomCommand(idOrName) {
    const key = slugifyCommandId(idOrName) || String(idOrName || "").toLowerCase();
    return customCommandById.get(key) || null;
  }

  /**
   * Prefill Library → setinfo with well-known SM / jump userinfo keys and
   * jarconfig-style dropdown helpers for curated sm_* Reference commands.
   * Insert always emits `setinfo name "value"` (not a fake cvar assign).
   */
  function defaultCustomCvarSeeds() {
    const seeds = [
      {
        name: "_password",
        value: "",
        desc: "SourceMod admin PassInfoVar (core.cfg default). Use setinfo _password \"yourpass\" before connect for name-based admin auth. Servers should change PassInfoVar — do not invent private plugin keys.",
      },
    ];
    ENTRIES.forEach((e) => {
      if (!e || e.kind !== "server") return;
      const n = String(e.name || "");
      if (!n.toLowerCase().startsWith("sm_")) return;
      // jarconfig: setinfo value appears as the console dropdown description
      const tip = String(e.desc || n).replace(/\s+/g, " ").trim();
      seeds.push({
        name: n,
        value: tip ? `   ${tip}` : "",
        desc: `setinfo dropdown helper for ${n} (jump/SM server command). Library Insert → setinfo; Reference Insert/bind → run ${n}.`,
      });
    });
    return seeds;
  }

  /** Seed community template packs when the library is empty. */
  function defaultCustomCommandSeeds() {
    const ency = "Jump Encyclopedia (ShadowOfLight)";
    const encyUrl =
      "https://docs.google.com/spreadsheets/d/1kL76rEPL2AtMSu5RWI2VtW5ZJ2QIQx61BNowdfN-09M/edit";
    return [
      {
        id: "nullmovement",
        name: "nullmovement",
        desc: "Community template — null-cancel forward/back + left/right (jarconfig-style). Not a Valve dump.",
        tags: ["movement", "nullcancel", "template"],
        body: [
          "// nullmovement — community template (Jump HUB)",
          'alias checkfwd ""',
          'alias checkback ""',
          'alias checkleft ""',
          'alias checkright ""',
          'alias +mfwd "-back; +forward; alias checkfwd +forward"',
          'alias +mback "-forward; +back; alias checkback +back"',
          'alias +mleft "-moveright; +moveleft; alias checkleft +moveleft"',
          'alias +mright "-moveleft; +moveright; alias checkright +moveright"',
          'alias -mfwd "-forward; checkback; alias checkfwd "',
          'alias -mback "-back; checkfwd; alias checkback "',
          'alias -mleft "-moveleft; checkright; alias checkleft "',
          'alias -mright "-moveright; checkleft; alias checkright "',
          '// bind "W" "+mfwd"',
          '// bind "S" "+mback"',
          '// bind "A" "+mleft"',
          '// bind "D" "+mright"',
        ].join("\n"),
      },
      {
        id: "nullcancel_simple",
        name: "nullcancel_simple",
        desc: "Community template — minimal forward/back null-cancel stubs only.",
        tags: ["movement", "nullcancel", "template"],
        body: [
          "// nullcancel_simple — community template (Jump HUB)",
          'alias +mfwd "-back; +forward"',
          'alias -mfwd "-forward"',
          'alias +mback "-forward; +back"',
          'alias -mback "-back"',
          '// bind "W" "+mfwd"',
          '// bind "S" "+mback"',
        ].join("\n"),
      },
      // —— Jump Encyclopedia · Binds (gid 982896412) ——
      {
        id: "ency_ctap",
        name: "ency_ctap",
        desc: `${ency} — C-tap (glides on water if bound to space). Tab: Binds.`,
        tags: ["jump", "ctap", "encyclopedia", "template"],
        body: [
          `// ${ency} — Ctap · ${encyUrl}`,
          'alias "+ctap" "+duck 1; -duck 1; +jump 1"',
          'alias "-ctap" "-jump 1"',
          '// bind KEY "+ctap"',
        ].join("\n"),
      },
      {
        id: "ency_teb",
        name: "ency_teb",
        desc: `${ency} — TEB / automatic turnbind (tune sens for your DPI). Tab: Binds.`,
        tags: ["movement", "turnbind", "encyclopedia", "template"],
        body: [
          `// ${ency} — Teb · ${encyUrl}`,
          'alias "+teb" "sensitivity 0.07; +strafe" // tune for DPI',
          'alias "-teb" "sensitivity 3.5; -strafe" // your normal sens',
          '// bind KEY "+teb"',
        ].join("\n"),
      },
      {
        id: "ency_useful_binds",
        name: "ency_useful_binds",
        desc: `${ency} — practice/debug binds (fullbright, sprays, Tempus helpers). Tab: Binds.`,
        tags: ["practice", "tempus", "encyclopedia", "template"],
        body: [
          `// ${ency} — Useful binds · ${encyUrl}`,
          '// bind KEY "incrementvar mat_fullbright 0 1 1"',
          '// bind KEY "incrementvar mat_luxels 0 1 1"',
          '// bind KEY "incrementvar mat_drawwater 0 1 1"',
          '// bind KEY "incrementvar r_drawclipbrushes 0 2 2"',
          '// bind KEY "sm_spray dev"',
          '// bind KEY "sm_spray wood"',
          '// bind KEY "sm_bcheck"',
          '// bind KEY "sm_hide"',
          '// bind KEY "sm_speedo 1; sm_speedogreen"',
          '// bind KEY "sm_setstart"',
          '// bind KEY "sm_r"',
          '// bind KEY "sm_s"',
          '// bind KEY "sm_t"',
          '// bind KEY "sm_noclip"',
          '// bind KEY "toggle m_yaw 0 0.022"',
          'bind mwheeldown "+jump"',
        ].join("\n"),
      },
      {
        id: "ency_ctap_jds",
        name: "ency_ctap_jds",
        desc: `${ency} — one-shot C-tap jump-duck-shoot bind. Tab: Binds.`,
        tags: ["jump", "ctap", "jds", "encyclopedia", "template"],
        body: [
          `// ${ency} — Ctap jds · ${encyUrl}`,
          '// bind KEY "+duck 1; -duck 1; +jump 1; -jump 1; +attack 1; -attack 1"',
        ].join("\n"),
      },
      {
        id: "ency_fp_tp_toggle",
        name: "ency_fp_tp_toggle",
        desc: `${ency} — firstperson / thirdperson toggle (+ thirdperson.cfg notes). Tab: Binds.`,
        tags: ["camera", "encyclopedia", "template"],
        body: [
          `// ${ency} — FP/TP toggle · ${encyUrl}`,
          "// thirdperson.cfg suggested:",
          "// cam_ideallag 0",
          "// cam_idealdist 165",
          "// cam_collision 0",
          "alias fp_tp_state fp",
          'alias tp "exec thirdperson; thirdperson; alias fp_tp_state fp"',
          'alias fp "firstperson; alias fp_tp_state tp"',
          "// bind KEY fp_tp_state",
          "fp_tp_state",
        ].join("\n"),
      },
      {
        id: "ency_water_tech",
        name: "ency_water_tech",
        desc: `${ency} — water jump (+wj) with attack on release. Tab: Binds.`,
        tags: ["jump", "water", "encyclopedia", "template"],
        body: [
          `// ${ency} — Water tech · ${encyUrl}`,
          'alias "+wj" "+jump; +duck"',
          'alias "-wj" "-jump; -duck; +attack 1; -attack 1"',
          '// bind KEY "+wj"',
        ].join("\n"),
      },
      {
        id: "ency_jumpbug",
        name: "ency_jumpbug",
        desc: `${ency} — jumpbug activator (rebinds space). Tab: Binds.`,
        tags: ["jump", "jumpbug", "encyclopedia", "template"],
        body: [
          `// ${ency} — Jumpbug · ${encyUrl}`,
          'alias "jumpbug" "+duck; bind space +jumpbugjump"',
          '// bind KEY "jumpbug"',
          'alias "+jumpbugjump" "-duck; +jump;"',
          'alias "-jumpbugjump" "-jump; bind space +jump"',
        ].join("\n"),
      },
      {
        id: "ency_turnbind",
        name: "ency_turnbind",
        desc: `${ency} — left/right turnbinds (pair with cl_yawspeed 5000). Tab: Binds.`,
        tags: ["movement", "turnbind", "encyclopedia", "template"],
        body: [
          `// ${ency} — Turnbind · ${encyUrl}`,
          "// cl_yawspeed 5000",
          'alias "+turnbindleft" "+moveleft; +left"',
          'alias "-turnbindleft" "-moveleft; -left"',
          'alias "+turnbindright" "+moveright; +right"',
          'alias "-turnbindright" "-moveright; -right"',
          '// bind KEY "+turnbindleft"',
          '// bind KEY "+turnbindright"',
        ].join("\n"),
      },
      {
        id: "ency_jds",
        name: "ency_jds",
        desc: `${ency} — jump-duck-shoot (+jds). Tab: Binds.`,
        tags: ["jump", "jds", "encyclopedia", "template"],
        body: [
          `// ${ency} — Jump duck shoot · ${encyUrl}`,
          'alias "+jds" "+attack 1; -attack 1; +jump; +duck"',
          'alias "-jds" "-jump; -duck"',
          '// bind KEY "+jds"',
        ].join("\n"),
      },
      {
        id: "ency_moveshoot",
        name: "ency_moveshoot",
        desc: `${ency} — hold-forward shoot. Tab: Binds.`,
        tags: ["movement", "encyclopedia", "template"],
        body: [
          `// ${ency} — Moveshoot · ${encyUrl}`,
          'alias +moveshoot "+attack; +forward"',
          'alias -moveshoot "-attack; -forward"',
          '// bind KEY "+moveshoot"',
        ].join("\n"),
      },
      {
        id: "ency_moveup_toggle",
        name: "ency_moveup_toggle",
        desc: `${ency} — +moveup toggle. Tab: Binds.`,
        tags: ["movement", "encyclopedia", "template"],
        body: [
          `// ${ency} — Moveup toggle · ${encyUrl}`,
          "alias moveup_state moveup_off",
          'alias moveup_on "+moveup; alias moveup_state moveup_off"',
          'alias moveup_off "-moveup; alias moveup_state moveup_on"',
          "// bind KEY moveup_state",
        ].join("\n"),
      },
      {
        id: "ency_null_movement",
        name: "ency_null_movement",
        desc: `${ency} — null-movement WASD pack (nmov_*). Tab: Binds. Complements Jump HUB nullmovement.`,
        tags: ["movement", "nullcancel", "encyclopedia", "template"],
        body: [
          `// ${ency} — Null movement · ${encyUrl}`,
          'alias null ""',
          'alias +nmov_forward "-back   ; +forward; alias nmov_reforward +forward"',
          'alias +nmov_back    "-forward; +back   ; alias nmov_reback    +back"',
          'alias -nmov_forward "-forward; nmov_reback   ; alias nmov_reforward null"',
          'alias -nmov_back    "-back   ; nmov_reforward; alias nmov_reback    null"',
          'alias +nmov_moveleft  "-moveright; +moveleft ; alias nmov_removeleft  +moveleft"',
          'alias +nmov_moveright "-moveleft ; +moveright; alias nmov_removeright +moveright"',
          'alias -nmov_moveleft  "-moveleft ; nmov_removeright; alias nmov_removeleft  null"',
          'alias -nmov_moveright "-moveright; nmov_removeleft ; alias nmov_removeright null"',
          "alias nmov_reforward null",
          "alias nmov_reback    null",
          "alias nmov_removeleft  null",
          "alias nmov_removeright null",
          "bind w +nmov_forward",
          "bind s +nmov_back",
          "bind a +nmov_moveleft",
          "bind d +nmov_moveright",
        ].join("\n"),
      },
      {
        id: "ency_cjump",
        name: "ency_cjump",
        desc: `${ency} — crouch jump (+cjump). Tab: Binds.`,
        tags: ["jump", "encyclopedia", "template"],
        body: [
          `// ${ency} — Crouch jump · ${encyUrl}`,
          'alias "+cjump" "+jump; +duck"',
          'alias "-cjump" "-jump; -duck"',
          '// bind KEY "+cjump"',
        ].join("\n"),
      },
      {
        id: "ency_pencil",
        name: "ency_pencil",
        desc: `${ency} — stock pencil with C-tap on space. Tab: Binds.`,
        tags: ["jump", "soldier", "encyclopedia", "template"],
        body: [
          `// ${ency} — Stock pencil (with ctap) · ${encyUrl}`,
          'alias +pencil "+attack 1; +moveright 1; bind space penciljump"',
          'alias -pencil "-attack 1; -moveright 1; bind mouse1 +attack; bind space +jump"',
          'alias enablepencil "bind mouse1 +pencil"',
          'alias penciljump "+duck 1; -duck 1; +jump 1; -jump 1; -moveright 1"',
          '// bind KEY "enablepencil"',
        ].join("\n"),
      },
      {
        id: "ency_spacer_combo",
        name: "ency_spacer_combo",
        desc: `${ency} — C-tap / jumpbug / crouch-jump on space+shift. Tab: Binds.`,
        tags: ["jump", "jumpbug", "ctap", "encyclopedia", "template"],
        body: [
          `// ${ency} — Ctap/jumpbug/crouch jump combined · ${encyUrl}`,
          'alias +spacer "+jump;+duck;spec_mode"',
          'alias -spacer "-jump;-duck -1"',
          'alias +jb "+jump;-duck -1;spec_mode"',
          'alias -jb "-jump;+duck"',
          'alias +ducker "+duck; bind space +jb;"',
          'alias -ducker "-duck -1; bind space +spacer"',
          'bind shift "+ducker"',
        ].join("\n"),
      },
      {
        id: "ency_wigglebind",
        name: "ency_wigglebind",
        desc: `${ency} — wiggle / microstrafe binds. Tab: Binds.`,
        tags: ["movement", "encyclopedia", "template"],
        body: [
          `// ${ency} — Wigglebind · ${encyUrl}`,
          'alias +tbleft "+moveleft; +left"',
          'alias -tbleft "-moveleft; -left"',
          'alias +tbright "+moveright; +right"',
          'alias -tbright "-moveright; -right"',
          'alias +msleft "-forward; -moveright; -right; +moveleft; +left; alias checksleft +tbleft"',
          'alias +msright "-forward; -moveleft; -left; +moveright; +right; alias checksright +tbright"',
          'alias -msleft "-moveleft; -left; checksright; alias checksleft none"',
          'alias -msright "-moveright; -right; checksleft; alias checksright none"',
          "alias checksleft none",
          "alias checksright none",
          "// bind KEY +msleft",
          "// bind KEY +msright",
        ].join("\n"),
      },
      {
        id: "ency_loadout_swap",
        name: "ency_loadout_swap",
        desc: `${ency} — toggle load_itempreset 0/1. Tab: Binds.`,
        tags: ["utility", "encyclopedia", "template"],
        body: [
          `// ${ency} — Loadout swap · ${encyUrl}`,
          'alias loadout1 "load_itempreset 0; bind KEY loadout2"',
          'alias loadout2 "load_itempreset 1; bind KEY loadout1"',
          "// bind KEY loadout1",
        ].join("\n"),
      },
      // —— Jump Encyclopedia · Commands (gid 2030585531) ——
      {
        id: "ency_mapcfg",
        name: "ency_mapcfg",
        desc: `${ency} — offline map.cfg helpers + regen loop. Tab: Commands.`,
        tags: ["practice", "listen", "encyclopedia", "template"],
        body: [
          `// ${ency} — Map.cfg (offline jumping) · ${encyUrl}`,
          "sv_cheats 1",
          "// sv_password xdd",
          "mp_waitingforplayers_cancel 1",
          "tf_player_movement_restart_freeze 0",
          "mp_disable_respawn_times 1",
          "mp_respawnwavetime 0",
          "mp_disable_autokick 1",
          "mp_idledealmethod 0",
          "mp_teams_unbalance_limit 0",
          "net_maxfilesize 200",
          "tf_avoidteammates_pushaway 1",
          "tf_weapon_criticals 0",
          'alias regen "impulse 101; wait 1; regen"',
          "regen",
          '// bind KEY "exec mapcfg"',
        ].join("\n"),
      },
      {
        id: "ency_performance",
        name: "ency_performance",
        desc: `${ency} — declutter / performance toggles. Tab: Commands.`,
        tags: ["performance", "encyclopedia", "template"],
        body: [
          `// ${ency} — Performance/clutter · ${encyUrl}`,
          "r_drawstaticprops 0",
          "r_renderoverlayfragment 1 // removes overlays",
          "r_drawtranslucentrenderables 0",
          "r_cleardecals permanent // removes sprays",
          "cl_yawspeed 5000 // turnbind speed",
          "// Collision box helpers:",
          "// cl_view",
          "// cl_ent_bbox 2",
          "r_drawothermodels 1",
          "cl_first_person_uses_world_model 1",
          "con_filter_enable 1",
          'con_filter_text_out "null.mp3"',
        ].join("\n"),
      },
      {
        id: "ency_on_screen_text",
        name: "ency_on_screen_text",
        desc: `${ency} — on-screen console text overlay (Guides tab). Needs spaces.cfg + message.cfg.`,
        tags: ["utility", "encyclopedia", "template"],
        body: [
          `// ${ency} — Printing text on screen · Guides · ${encyUrl}`,
          "alias TextOn developer 1",
          "alias TextOff developer 0",
          "alias CF_ON con_filter_enable 2",
          "alias CF_OFF con_filter_enable 0",
          "alias NewLine exec spaces; volume",
          "developer 1",
          'con_filter_text_out ">"',
          'con_filter_text "- Sound volume"',
          "con_filter_enable 2",
          "con_notifytime 5",
          "con_nprint_bgalpha 50",
          "con_nprint_bgborder 5",
          "contimes 8",
          '// Put this file as on_screen.cfg and exec from autoexec',
          '// bind KEY "exec message"',
        ].join("\n"),
      },
    ];
  }

  function collectSetinfoFromText(text) {
    const names = new Set();
    String(text || "")
      .split(/\r?\n/)
      .forEach((raw) => {
        const line = raw.trim();
        if (!line || line.startsWith("//")) return;
        const parts = line.match(/"[^"]+"|\S+/g) || [];
        const cmd = (parts[0] || "").toLowerCase();
        if (cmd === "setinfo" && parts[1]) {
          names.add(stripQuotes(parts[1]).toLowerCase());
        }
      });
    return names;
  }

  /** UI badge for dict kinds / help topics. */
  function kindBadge(kind) {
    switch (kind) {
      case "cvar":
        return "Cvar";
      case "custom-cvar":
        return "Custom";
      case "custom-command":
        return "Pack";
      case "alias":
      case "file-alias":
        return "Alias";
      case "project-alias":
        return "Custom";
      case "library-alias":
        return "Library";
      case "input":
        return "Input";
      case "server":
        return "SourceMod";
      case "meta":
      case "topic":
        return "Topic";
      case "cmd":
      default:
        return "Command";
    }
  }

  function subcategoryLabel(categoryId, subId) {
    const cat = CATEGORIES.find((c) => c.id === categoryId);
    const sub = (cat?.subs || cat?.subcategories || []).find((s) => s.id === subId);
    return sub ? sub.label : subId || "";
  }

  /** Hint-list kind labels (Command / Cvar / Alias / Library / Custom / setinfo). */
  function hintKindLabel(kind) {
    switch (kind) {
      case "cvar":
        return "Cvar";
      case "custom-cvar":
      case "setinfo":
        return "setinfo";
      case "custom-command":
      case "project-alias":
        return "Custom";
      case "library-alias":
        return "Library";
      case "alias":
      case "file-alias":
        return "Alias";
      case "key":
        return "Key";
      case "snippet":
        return "Alias";
      case "exec-file":
        return "File";
      case "cmd":
      case "input":
      case "server":
      default:
        return "Command";
    }
  }

  /** Class cfg basenames TF2 auto-loads (root of cfg/). */
  const TF2_CLASS_CFG_BASES = new Set([
    "scout", "soldier", "pyro", "demoman", "heavyweapons",
    "engineer", "medic", "sniper", "spy",
  ]);

  /** Normalize a VFS path; strip accidental leading cfg/ (VFS is already cfg-rooted). */
  function normalizeCfgVfsPath(vfsPath) {
    let s = String(vfsPath || "").replace(/\\/g, "/").trim();
    if (!s) return "";
    if (!s.startsWith("/")) s = `/${s}`;
    s = s.replace(/^\/cfg\//i, "/");
    return s;
  }

  /**
   * Normalize a user `exec` argument for lookup (strip quotes, cfg/ prefix).
   * Strips optional `.cfg` so bare `jump` and `jump.cfg` match the same VFS file.
   * Keeps `.txt` so text configs stay distinct.
   */
  function normalizeExecLookupKey(arg) {
    let s = String(arg || "").replace(/\\/g, "/").trim();
    s = s.replace(/^["']+|["']+$/g, "");
    s = s.replace(/^\/+/, "");
    s = s.replace(/^cfg\//i, "");
    if (/\.cfg$/i.test(s)) s = s.replace(/\.cfg$/i, "");
    return s.toLowerCase();
  }

  /**
   * Quote only when the exec path needs it (spaces / ; / quotes).
   * Preserves the file ending (.cfg / .txt).
   * @param {string} execArg
   */
  function formatExecArg(execArg) {
    const a = String(execArg || "");
    if (!a) return a;
    if (/[\s;"]/.test(a)) {
      return `"${a.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    }
    return a;
  }

  /**
   * Convert a VFS file path to a Jump HUB `exec` argument (relative to cfg/).
   * Always includes the file ending: `/jump.cfg` → `jump.cfg`; `/binds/foo.cfg` → `binds/foo.cfg`; `.txt` kept.
   * @returns {string|null}
   */
  function vfsPathToExecArg(vfsPath) {
    const norm = normalizeCfgVfsPath(vfsPath);
    if (!norm || norm === "/") return null;
    const rel = norm.slice(1);
    if (!rel || rel.endsWith("/")) return null;
    if (/\.cfg$/i.test(rel) || /\.txt$/i.test(rel)) return rel;
    return null;
  }

  /**
   * List sensible `exec` targets from VFS file paths (args include .cfg / .txt endings).
   * @param {string[]} vfsPaths
   * @param {{ excludePath?: string, includeTxt?: boolean }} [opts]
   * @returns {Array<{ execArg: string, vfsPath: string, base: string, nested: boolean, isTxt: boolean, isClass: boolean }>}
   */
  function listExecTargetsFromVfs(vfsPaths, opts = {}) {
    const includeTxt = opts.includeTxt !== false;
    const exclude = normalizeCfgVfsPath(opts.excludePath || "").toLowerCase();
    const out = [];
    const seen = new Set();
    (vfsPaths || []).forEach((p) => {
      const norm = normalizeCfgVfsPath(p);
      if (!norm) return;
      if (exclude && norm.toLowerCase() === exclude) return;
      const low = norm.toLowerCase();
      const isCfg = low.endsWith(".cfg");
      const isTxt = low.endsWith(".txt");
      if (!isCfg && !(includeTxt && isTxt)) return;
      const execArg = vfsPathToExecArg(norm);
      if (!execArg) return;
      const key = execArg.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const fileName = execArg.split("/").pop() || execArg;
      const base = fileName.replace(/\.(cfg|txt)$/i, "");
      out.push({
        execArg,
        vfsPath: norm,
        base,
        nested: execArg.includes("/"),
        isTxt: !!isTxt,
        isClass: TF2_CLASS_CFG_BASES.has(base.toLowerCase()),
      });
    });
    out.sort((a, b) => {
      const rank = (t) => {
        if (t.base.toLowerCase() === "jump") return 0;
        if (!t.nested && !t.isTxt && !t.isClass) return 1;
        if (!t.nested && !t.isTxt && t.isClass) return 2;
        if (!t.isTxt) return 3;
        return 4;
      };
      return rank(a) - rank(b) || a.execArg.localeCompare(b.execArg);
    });
    return out;
  }

  /** Whether an `exec` argument resolves to a VFS file (cfg-rooted paths). */
  function execArgExistsInVfs(execArg, vfsPaths) {
    const want = normalizeExecLookupKey(execArg);
    if (!want) return false;
    return listExecTargetsFromVfs(vfsPaths, { includeTxt: true }).some((t) => {
      return normalizeExecLookupKey(t.execArg) === want;
    });
  }

  function getEntry(name) {
    const n = stripQuotes(name).toLowerCase();
    if (!n) return null;
    // Official dict wins over custom registries
    return byName.get(n) || customByName.get(n) || customCommandById.get(n) || null;
  }

  /** Dict kind for syntax coloring (`cmd` | `cvar` | `alias` | …). */
  function getKind(name) {
    return getEntry(name)?.kind ?? null;
  }

  /**
   * True when dict taxonomy marks a name as console (subcategory `console`).
   * Core scripting KEYWORDS in the syntax mode are also console-styled independently.
   */
  function isConsoleCmd(name) {
    const e = getEntry(name);
    if (!e) return false;
    const sub = e.subcategory || e.sub;
    return sub === "console";
  }

  function isKnownAlias(name) {
    const e = getEntry(name);
    return !!(e && e.kind === "alias");
  }

  /** Curated dict alias template (Library), not necessarily defined in the user's cfg. */
  function isDictAlias(name) {
    const n = stripQuotes(name).toLowerCase();
    const e = byName.get(n);
    return !!(e && e.kind === "alias");
  }

  /** Alias definition lines for Insert from Library (prefer stored body). */
  function formatAliasInsert(name) {
    const e = byName.get(stripQuotes(name).toLowerCase());
    if (!e || e.kind !== "alias") return "";
    if (e.body) return String(e.body).replace(/\s+$/, "");
    return `alias ${e.name} ""`;
  }

  /**
   * Insert text for Reference / Library: pack body, alias definition, or name + args.
   * @param {string|{ name?: string, kind?: string, args?: string, body?: string }} nameOrEntry
   */
  function formatEntryInsert(nameOrEntry) {
    const entry =
      nameOrEntry && typeof nameOrEntry === "object"
        ? nameOrEntry
        : getEntry(nameOrEntry);
    if (!entry || !entry.name) {
      const raw = typeof nameOrEntry === "string" ? stripQuotes(nameOrEntry) : "";
      return raw || "";
    }
    if (entry.kind === "custom-command") {
      const body = String(entry.body || "").replace(/\s+$/, "");
      if (body) return body;
      const pack = getCustomCommand(entry.name) || getCustomCommand(entry.id);
      return String(pack?.body || "").replace(/\s+$/, "") || entry.name;
    }
    if (entry.kind === "alias" || entry.kind === "file-alias" || entry.kind === "library-alias") {
      const fromDict = formatAliasInsert(entry.name);
      if (fromDict) return fromDict;
      const body = String(entry.body || "").replace(/\s+$/, "");
      if (body) return body;
      return `alias ${entry.name} ""`;
    }
    if (entry.kind === "cvar" || entry.kind === "custom-cvar") {
      return entry.args ? `${entry.name} ${entry.args}` : entry.name;
    }
    return entry.args ? `${entry.name} ${entry.args}` : entry.name;
  }

  /** All curated alias templates for the Library → Aliases tab. */
  function listDictAliases() {
    return ENTRIES.filter((e) => e.kind === "alias").map((e) => ({ ...e }));
  }

  function isCustomCvar(name) {
    const n = stripQuotes(name).toLowerCase();
    return customByName.has(n);
  }

  function isCustomCommand(name) {
    const n = stripQuotes(name).toLowerCase();
    return customCommandById.has(n) || customCommandById.has(slugifyCommandId(n));
  }

  /** Official Valve-style tokens (commands, cvars, +/- inputs) — not SourceMod plugins, aliases, or setinfo customs. */
  function isOfficialToken(name) {
    const n = stripQuotes(name).toLowerCase();
    if (!n) return false;
    // sm_* = SourceMod plugin commands (server-side), not Valve engine tokens
    if (n.startsWith("sm_")) return false;
    const e = byName.get(n);
    if (!e) return false;
    return e.kind === "cmd" || e.kind === "cvar" || e.kind === "input";
  }

  /**
   * True if lint/autocomplete should accept this token (Valve cmd/cvar/input,
   * custom setinfo cvar, or SourceMod sm_* plugin command prefix).
   * Dict aliases are Library templates — not "already defined" unless present in localAliases (caller).
   */
  function isKnownCommand(name) {
    const n = stripQuotes(name).toLowerCase();
    if (!n) return false;
    if (customByName.has(n) || customCommandById.has(n) || customCommandById.has(slugifyCommandId(n))) {
      return true;
    }
    const e = byName.get(n);
    if (e) {
      // Curated aliases live in Library until defined in edited files
      if (e.kind === "alias") return false;
      return true;
    }
    // Dynamic aliases defined in-file are handled by caller
    if (n.startsWith("sm_")) return true;
    if (n.startsWith("+") || n.startsWith("-")) {
      const base = n.slice(1);
      const plus = byName.get(`+${base}`);
      const minus = byName.get(`-${base}`);
      // Accept official +/- inputs only (not Library alias templates)
      if (plus && plus.kind !== "alias") return true;
      if (minus && minus.kind !== "alias") return true;
      return false;
    }
    return false;
  }

  /**
   * Classify a token for lint / hover / API.
   * @param {string} name
   * @param {Set<string>|Record<string, unknown>|null} [localAliases]
   * @returns {{ ok: boolean, badge: CfgBadge|null, source: "official"|"alias"|"file"|"server"|"custom"|"library"|"unknown", entry: object|null }}
   */
  function classifyToken(name, localAliases) {
    const n = stripQuotes(name).toLowerCase();
    if (!n) return { ok: false, badge: null, source: "unknown", entry: null };
    if (localAliases && (localAliases.has?.(n) || localAliases[n])) {
      return { ok: true, badge: "Alias", source: "file", entry: getEntry(n) };
    }
    const official = byName.get(n);
    if (official) {
      if (official.kind === "alias") {
        // Template only — available in Library, not defined in this config
        return { ok: false, badge: "Library", source: "library", entry: official };
      }
      const badge = kindBadge(official.kind);
      const source = official.kind === "server" ? "server" : "official";
      return { ok: true, badge, source, entry: official };
    }
    const custom = customByName.get(n);
    if (custom) {
      return { ok: true, badge: "Custom", source: "custom", entry: custom };
    }
    const pack = customCommandById.get(n) || customCommandById.get(slugifyCommandId(n));
    if (pack) {
      return { ok: true, badge: "Pack", source: "custom", entry: pack };
    }
    if (n.startsWith("sm_")) {
      // SourceMod plugin command — available only when that plugin is loaded on the server
      return { ok: true, badge: "SourceMod", source: "server", entry: null };
    }
    return { ok: false, badge: null, source: "unknown", entry: null };
  }

  function suggestTypo(name) {
    const n = stripQuotes(name).toLowerCase();
    if (!n) return null;
    if (TYPOS[n]) return TYPOS[n];
    // light edit-distance against known names for short tokens
    if (n.length < 3 || n.length > 28) return null;
    let best = null;
    let bestDist = 2;
    for (const known of knownNames) {
      if (Math.abs(known.length - n.length) > 2) continue;
      const d = editDistance(n, known);
      if (d > 0 && d <= bestDist) {
        bestDist = d;
        best = known;
        if (d === 1) break;
      }
    }
    return best;
  }

  function editDistance(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 2) return 99;
    const prev = new Array(n + 1);
    const cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  function isPlausibleKey(key) {
    const k = stripQuotes(key);
    if (!k) return false;
    const up = k.toUpperCase();
    if (keySet.has(up) || keySet.has(k)) return true;
    // Allow common patterns: KP_*, MOUSE*, F##, single chars
    if (/^F([1-9]|1[0-2])$/i.test(k)) return true;
    if (/^MOUSE[1-5]$/i.test(k)) return true;
    if (/^MWHEEL(UP|DOWN)$/i.test(k)) return true;
    if (/^KP_/i.test(k)) return true;
    if (/^[A-Z0-9]$/i.test(k)) return true;
    return false;
  }

  /** Device tag for TF2 bind keys: "mouse" | "keyboard". */
  function classifyBindKeyTag(key) {
    const k = stripQuotes(key).toUpperCase();
    if (!k) return "keyboard";
    if (/^MOUSE[1-5]$/.test(k) || /^MWHEEL(UP|DOWN)$/.test(k)) return "mouse";
    return "keyboard";
  }

  /** Description for bind &lt;key&gt; completions — name + keyboard/mouse tag. */
  function formatBindKeyDescription(key) {
    const name = stripQuotes(key);
    if (!name) return "";
    return `${name} · ${classifyBindKeyTag(name)}`;
  }

  /** Generic scrape/placeholder blurbs — treat as missing for UI/runtest. */
  function isPlaceholderDesc(text) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return true;
    if (/^TF2\s*\/\s*Source\s+console command$/i.test(t)) return true;
    if (/^TF2\s*\/\s*Source\s+cvar(\s*\(default\b.*\))?$/i.test(t)) return true;
    return false;
  }

  function truncateHelpText(text, maxLen = 140) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return "";
    if (t.length <= maxLen) return t;
    return `${t.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
  }

  /**
   * Alias / bind target names defined in a pack or alias body (preserves casing).
   * e.g. ency_ctap → ["+ctap", "-ctap"]
   */
  function listAliasNamesFromBody(body) {
    const names = [];
    const seen = new Set();
    String(body || "")
      .split(/\r?\n/)
      .forEach((raw) => {
        const line = raw.trim();
        if (!line || line.startsWith("//")) return;
        const m = line.match(/^alias\s+("[^"]+"|\S+)/i);
        if (!m) return;
        const name = stripQuotes(m[1]);
        if (!name) return;
        const low = name.toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        names.push(name);
      });
    return names;
  }

  /** Summarize alias/pack body — prefer bind/alias names, then quoted bodies. */
  function summarizeAliasBody(body, maxLen = 140) {
    const names = listAliasNamesFromBody(body);
    if (names.length) {
      return truncateHelpText(names.join(", "), maxLen);
    }
    const raw = String(body || "").replace(/\r?\n/g, "; ").replace(/\s+/g, " ").trim();
    if (!raw) return "";
    const quoted = [];
    const re = /alias\s+\S+\s+"((?:\\.|[^"\\])*)"/gi;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (m[1]) quoted.push(m[1].replace(/\\"/g, '"'));
    }
    return truncateHelpText(quoted.length ? quoted.join(" / ") : raw, maxLen);
  }

  /**
   * Prefer real help/description/desc; skip generic placeholders.
   * Appends bind/alias names from body when present.
   * Falls back to alias/pack body summary. Empty string ⇒ caller uses kind label.
   */
  function entryHelpText(entry, opts = {}) {
    if (!entry) return "";
    const maxLen = opts.maxLen == null ? 0 : opts.maxLen;
    const limit = maxLen > 0 ? maxLen : 0;
    const names =
      entry.body &&
      (entry.kind === "alias" ||
        entry.kind === "custom-command" ||
        entry.kind === "file-alias" ||
        entry.kind === "library-alias")
        ? listAliasNamesFromBody(entry.body)
        : [];
    const namePart = names.length ? names.join(", ") : "";

    for (const c of [entry.help, entry.description, entry.desc]) {
      const t = String(c || "").replace(/\s+/g, " ").trim();
      if (t && !isPlaceholderDesc(t)) {
        const combined = namePart && !names.every((n) => t.includes(n))
          ? `${t} · ${namePart}`
          : t;
        return limit > 0 ? truncateHelpText(combined, limit) : combined;
      }
    }
    if (namePart) {
      return limit > 0 ? truncateHelpText(namePart, limit) : namePart;
    }
    if (entry.body && (entry.kind === "alias" || entry.kind === "custom-command" || entry.kind === "file-alias")) {
      return summarizeAliasBody(entry.body, limit > 0 ? limit : 140);
    }
    return "";
  }

  function getDescription(name) {
    const e = getEntry(name);
    if (e) {
      const useful = entryHelpText(e);
      if (useful) return useful;
      if (e.kind === "custom-cvar") {
        return `Custom setinfo cvar (${e.name}) — not an official Valve cvar`;
      }
      if (e.kind === "custom-command") {
        return `Custom command pack (${e.name}) — insert from library; not a Valve command`;
      }
      if (e.kind === "alias") {
        return `Library alias (${e.name}) — insert definition from Library → Aliases`;
      }
      return kindBadge(e.kind) || "Command";
    }
    const n = stripQuotes(name);
    if (!n) return "empty";
    const low = n.toLowerCase();
    if (low.startsWith("sm_")) {
      return `SourceMod plugin command (${n}) — requires the plugin on the server`;
    }
    if (low.startsWith("+") || low.startsWith("-")) {
      return `Custom alias candidate (${n}) — not an official Valve command`;
    }
    return `Unlisted name: ${n}`;
  }

  function matchesQuery(haystacks, q) {
    if (!q) return true;
    return haystacks.some((h) => String(h || "").toLowerCase().includes(q));
  }

  /** Cheap synonym / nickname → entry names (search expansion). */

  /** Reverse TYPOS → correct name gets typo spellings as aliases for search. */
  const typoAliasesByName = (() => {
    const map = new Map();
    Object.keys(TYPOS).forEach((typo) => {
      const correct = String(TYPOS[typo] || "").toLowerCase();
      if (!correct) return;
      if (!map.has(correct)) map.set(correct, []);
      map.get(correct).push(typo);
    });
    return map;
  })();

  function isSubsequence(q, text) {
    if (!q) return true;
    if (!text) return false;
    let i = 0;
    for (let j = 0; j < text.length && i < q.length; j++) {
      if (text[j] === q[i]) i += 1;
    }
    return i === q.length;
  }

  /**
   * Score how well `text` matches query `q` (both expected lowercased for compare;
   * `text` may be mixed case — normalized inside).
   * @returns {number} -1 = no match; higher = better
   */
  function scoreTextMatch(text, q) {
    if (!q) return 0;
    const t = String(text || "").toLowerCase();
    if (!t) return -1;
    if (t === q) return 1000;
    if (t.startsWith(q)) return 800;
    const parts = t.split(/[_\-+.\s/]+/).filter(Boolean);
    if (parts.some((p) => p === q)) return 750;
    if (parts.some((p) => p.startsWith(q))) return 700;
    if (t.includes(q)) return 600;
    if (q.length >= 2 && isSubsequence(q, t)) return 140;
    return -1;
  }

  function expandSearchTerms(q) {
    const terms = [q];
    const syn = SEARCH_SYNONYMS[q];
    if (syn) syn.forEach((s) => terms.push(String(s).toLowerCase()));
    Object.keys(SEARCH_SYNONYMS).forEach((key) => {
      if (key !== q && (key.startsWith(q) || q.startsWith(key)) && q.length >= 2) {
        SEARCH_SYNONYMS[key].forEach((s) => terms.push(String(s).toLowerCase()));
      }
    });
    return [...new Set(terms)];
  }

  /**
   * Ranked match for a dict entry. Attaches `_score` and `_match` (matched field hint).
   * @returns {number} score or -1
   */
  function scoreEntryMatch(e, q) {
    if (!q) return 0;
    const terms = expandSearchTerms(q);
    let best = -1;
    let matchField = "";

    const consider = (raw, weight, field) => {
      const base = scoreTextMatch(raw, q);
      let s = base;
      if (s < 0) {
        for (let i = 1; i < terms.length; i++) {
          const alt = scoreTextMatch(raw, terms[i]);
          if (alt > s) s = alt;
        }
      }
      if (s < 0) return;
      const adjusted = Math.round(s * weight);
      if (adjusted > best) {
        best = adjusted;
        matchField = field;
      }
    };

    consider(e.name, 1, "name");
    (e.aliases || []).forEach((a) => consider(a, 0.85, "alias"));
    (typoAliasesByName.get(String(e.name || "").toLowerCase()) || []).forEach((a) =>
      consider(a, 0.8, "alias")
    );
    // Synonym targets that equal this entry name
    terms.forEach((t) => {
      if (t !== q && t === String(e.name || "").toLowerCase()) {
        const s = 820;
        if (s > best) {
          best = s;
          matchField = "alias";
        }
      }
    });
    (e.tags || []).forEach((tag) => consider(tag, 0.55, "tag"));
    consider(e.category, 0.4, "category");
    consider(kindBadge(e.kind), 0.4, "kind");
    consider(e.kind, 0.4, "kind");
    consider(e.args, 0.35, "args");
    consider(e.desc, 0.3, "desc");

    if (best >= 0) {
      e._score = best;
      e._match = matchField;
    }
    return best;
  }

  function scoreTopicMatch(t, q) {
    if (!q) return 0;
    let best = -1;
    let matchField = "";
    const consider = (raw, weight, field) => {
      const s = scoreTextMatch(raw, q);
      if (s < 0) return;
      const adjusted = Math.round(s * weight);
      if (adjusted > best) {
        best = adjusted;
        matchField = field;
      }
    };
    consider(t.title, 1, "name");
    consider(t.id, 0.9, "name");
    (t.tags || []).forEach((tag) => consider(tag, 0.55, "tag"));
    consider(t.category, 0.4, "category");
    consider("topic", 0.35, "kind");
    consider(t.desc, 0.3, "desc");
    if (best >= 0) {
      t._score = best;
      t._match = matchField;
    }
    return best;
  }

  /** Locate first case-insensitive substring span for highlight UI. */
  function findMatchSpan(text, query) {
    const t = String(text || "");
    const q = String(query || "").trim();
    if (!t || !q) return null;
    const idx = t.toLowerCase().indexOf(q.toLowerCase());
    if (idx >= 0) return { start: idx, end: idx + q.length };
    // Try synonym target equal to full name
    const terms = expandSearchTerms(q.toLowerCase());
    for (const term of terms) {
      if (term === t.toLowerCase()) return { start: 0, end: t.length };
      const i = t.toLowerCase().indexOf(term);
      if (i >= 0) return { start: i, end: i + term.length };
    }
    // Token prefix
    const low = t.toLowerCase();
    const parts = low.split(/[_\-+.\s/]+/);
    let offset = 0;
    for (const p of parts) {
      const at = low.indexOf(p, offset);
      if (at < 0) continue;
      if (p.startsWith(q.toLowerCase())) return { start: at, end: at + q.length };
      offset = at + p.length;
    }
    return null;
  }

  /**
   * @param {string} [filter] search query
   * @param {string} [categoryId] category id, or "all"/empty for every entry category
   */
  /** Normalize an optional string-set option to a lowercase Set (or null). */
  function toLowerSet(raw) {
    if (!raw) return null;
    if (raw instanceof Set) {
      return new Set(Array.from(raw).map((a) => String(a).toLowerCase()));
    }
    return new Set(Array.from(raw).map((a) => String(a).toLowerCase()));
  }

  /**
   * Alias names defined inside user Library / imported command packs.
   * These are "project" aliases (not bare dict templates).
   */
  function collectAliasesFromCustomPacks() {
    const aliases = new Set();
    customCommands.forEach((c) => {
      collectAliasesFromText(c && c.body).forEach((a) => aliases.add(a));
    });
    return aliases;
  }

  /**
   * @param {string} [filter]
   * @param {string} [categoryId]
   * @param {{ definedAliases?: Set<string>|string[]|null, importedAliases?: Set<string>|string[]|null }} [opts]
   *   Dict `kind:"alias"` entries appear in Reference when defined in edited VFS/files
   *   (`definedAliases`) and/or present in Library import / pack bodies (`importedAliases`).
   *   Bare curated templates with neither stay Library-only.
   */
  function listEntries(filter, categoryId, opts) {
    const q = String(filter || "").trim().toLowerCase();
    const cat = String(categoryId || "").trim().toLowerCase();
    const definedAliases = toLowerSet(opts && opts.definedAliases);
    const importedAliases = toLowerSet(opts && opts.importedAliases);
    const pooled = ENTRIES.concat(listCustomCvarEntries(), listCustomCommandEntries());
    const out = pooled.filter((e) => {
      // Dict aliases are Library templates — Reference only when part of the project
      if (e.kind === "alias") {
        const low = String(e.name || "").toLowerCase();
        const inFile = definedAliases && definedAliases.has(low);
        const imported = importedAliases && importedAliases.has(low);
        if (!inFile && !imported) return false;
      }
      if (cat && cat !== "all" && cat !== "topics" && e.category !== cat) return false;
      if (!q) {
        delete e._score;
        delete e._match;
        return true;
      }
      return scoreEntryMatch(e, q) >= 0;
    }).map((e) => {
      if (e.kind !== "alias") return e;
      const low = String(e.name || "").toLowerCase();
      const inFile = definedAliases && definedAliases.has(low);
      const sub = inFile ? "in-file" : "imported";
      if (e.category === "custom" && e.subcategory === sub) return e;
      return {
        ...e,
        category: "custom",
        subcategory: sub,
        tags: Array.from(new Set([...(e.tags || []), "alias", "custom", inFile ? "in-file" : "imported"])),
      };
    });
    if (q) {
      out.sort((a, b) => (b._score || 0) - (a._score || 0) || a.name.localeCompare(b.name));
    }
    return out;
  }

  /**
   * @param {string} [filter]
   * @param {string} [categoryId] when set to a non-topics category, returns []
   */
  function listHelpTopics(filter, categoryId) {
    const q = String(filter || "").trim().toLowerCase();
    const cat = String(categoryId || "").trim().toLowerCase();
    if (cat && cat !== "all" && cat !== "topics") return [];
    const out = HELP_TOPICS.filter((t) => {
      if (!q) {
        delete t._score;
        delete t._match;
        return true;
      }
      return scoreTopicMatch(t, q) >= 0;
    });
    if (q) {
      out.sort((a, b) => (b._score || 0) - (a._score || 0) || String(a.title).localeCompare(String(b.title)));
    }
    return out;
  }

  /**
   * Curated Favorites list — TF2 jump / cfg scripting staples (not a dump of the dict).
   * Order is display order under Reference → Favorites.
   */

  function listPopularEntries(categoryId, limit, opts) {
    const cat = String(categoryId || "").trim().toLowerCase();
    const max = Math.max(1, limit || 48);
    const definedAliases = toLowerSet(opts && opts.definedAliases);
    const importedAliases = toLowerSet(opts && opts.importedAliases);
    const out = [];
    for (const name of POPULAR_ENTRIES) {
      const e = getEntry(name);
      if (!e) continue;
      if (e.kind === "alias") {
        const low = String(e.name || "").toLowerCase();
        const inFile = definedAliases && definedAliases.has(low);
        const imported = importedAliases && importedAliases.has(low);
        if (!inFile && !imported) continue;
      }
      if (cat && cat !== "all" && cat !== "topics" && e.category !== cat) continue;
      out.push(e);
      if (out.length >= max) break;
    }
    return out;
  }

  function listCategories() {
    return CATEGORIES.slice();
  }

  function categoryLabel(id) {
    const found = CATEGORIES.find((c) => c.id === id);
    return found ? found.label : id;
  }

  /** Group entries (and optional topics) by category for browse UI. */
  function groupByCategory(entries, topics) {
    const groups = new Map();
    CATEGORIES.forEach((c) => {
      groups.set(c.id, { id: c.id, label: c.label, entries: [], topics: [] });
    });
    (entries || []).forEach((e) => {
      const id = e.category || inferCategory(e);
      if (!groups.has(id)) {
        groups.set(id, { id, label: categoryLabel(id), entries: [], topics: [] });
      }
      groups.get(id).entries.push(e);
    });
    (topics || []).forEach((t) => {
      const id = t.category || "topics";
      if (!groups.has(id)) {
        groups.set(id, { id, label: categoryLabel(id), entries: [], topics: [] });
      }
      groups.get(id).topics.push(t);
    });
    return Array.from(groups.values())
      .filter((g) => g.entries.length || g.topics.length)
      .sort((a, b) => (categoryOrder.get(a.id) ?? 99) - (categoryOrder.get(b.id) ?? 99));
  }

  /**
   * Curated Source/TF2 console prefixes (browse order).
   * Prefix modules are only created when the shipped ENTRIES corpus has ≥1 match —
   * never from empty placeholders or one-off underscore names outside this list.
   */

  /** Longest-first for matching (e.g. overview_ before o_ if added later). */
  const PREFIX_MATCH = KNOWN_PREFIXES.slice().sort((a, b) => b.length - a.length);
  const PREFIX_ORDER = new Map(KNOWN_PREFIXES.map((p, i) => [p, i]));

  const CUSTOM_TREE_CATS = new Set(["custom", "custom-cvars", "custom-commands"]);

  /** Prefixes that actually appear on shipped base ENTRIES (not empty placeholders). */
  const BASE_PREFIXES = (() => {
    const present = new Set();
    ENTRIES.forEach((e) => {
      if (CUSTOM_TREE_CATS.has(e.category)) return;
      const low = String(e.name || "").toLowerCase();
      if (!low || /^[+-]/.test(low)) return;
      for (const p of PREFIX_MATCH) {
        if (low.startsWith(p)) {
          present.add(p);
          break;
        }
      }
    });
    return present;
  })();

  /**
   * Resolve a command/cvar name to a prefix browse bucket.
   * Only curated prefixes that exist in the base ENTRIES corpus become prefix modules.
   * One-off `foo_bar` names fall through to Commands / Other — no invented buckets.
   * @returns {{ id: string, label: string, kind: "custom"|"prefix"|"commands"|"inputs"|"other", prefix?: string }}
   */
  function entryNamePrefix(name, entry) {
    const cat = entry?.category || "";
    if (CUSTOM_TREE_CATS.has(cat)) {
      return { id: cat, label: categoryLabel(cat), kind: "custom" };
    }
    const n = String(name || entry?.name || "").trim();
    if (!n) return { id: "other", label: "Other", kind: "other" };
    if (/^[+-]/.test(n) || entry?.kind === "input") {
      return { id: "inputs", label: "Inputs (+/-)", kind: "inputs" };
    }
    const low = n.toLowerCase();
    for (const p of PREFIX_MATCH) {
      if (low.startsWith(p) && BASE_PREFIXES.has(p)) {
        return { id: `pfx:${p}`, label: p, kind: "prefix", prefix: p };
      }
    }
    if (
      entry?.kind === "cmd" ||
      entry?.kind === "server" ||
      entry?.kind === "meta" ||
      (!entry?.kind && !low.includes("_"))
    ) {
      return { id: "commands", label: "Commands", kind: "commands" };
    }
    if (entry?.kind === "cvar" || entry?.kind === "custom-cvar") {
      return { id: "other", label: "Other", kind: "other" };
    }
    return { id: "commands", label: "Commands", kind: "commands" };
  }

  /**
   * Prefix → Reference rail parent category.
   * Every prefix that can appear in BASE_PREFIXES must be listed (no orphans).
   */

  /** Short rail labels (category → prefixes). Order = display order. */

  const RAIL_CAT_ORDER = new Map(RAIL_CATEGORIES.map((c, i) => [c.id, i]));
  const RAIL_CAT_LABEL = new Map(RAIL_CATEGORIES.map((c) => [c.id, c.label]));

  // Guard: every shipped base prefix must nest under a rail category
  BASE_PREFIXES.forEach((p) => {
    if (!PREFIX_CATEGORY_MAP[p]) {
      PREFIX_CATEGORY_MAP[p] = "misc";
    }
  });

  function prefixRailCategory(prefix) {
    const p = String(prefix || "");
    return PREFIX_CATEGORY_MAP[p] || "misc";
  }

  function railCategoryLabel(id) {
    return RAIL_CAT_LABEL.get(id) || categoryLabel(id) || id;
  }

  function prefixModuleRank(g) {
    if (g.cheatAll || g.kind === "cheat-all") return -1;
    if (g.kind === "prefix") {
      const p = g.prefix || g.label;
      return 100 + (PREFIX_ORDER.has(p) ? PREFIX_ORDER.get(p) : 200 + String(p).charCodeAt(0));
    }
    if (g.id === "commands") return 8000;
    if (g.id === "inputs") return 8100;
    if (g.id === "topics") return 8200;
    if (g.id === "other") return 8300;
    return 9000;
  }

  /**
   * Default Reference modules: Custom* (when populated) → Popular prefixes from
   * base sources → Commands / Inputs / Topics / Other (only when non-empty).
   * @returns {Array<{ id: string, label: string, entries: object[], topics: object[], prefix?: string }>}
   */
  function groupByPrefix(entries, topics) {
    const groups = new Map();
    const ensure = (id, label, extra = {}) => {
      if (!groups.has(id)) {
        groups.set(id, { id, label, entries: [], topics: [], ...extra });
      }
      return groups.get(id);
    };

    (entries || []).forEach((e) => {
      const bucket = entryNamePrefix(e.name, e);
      const g = ensure(bucket.id, bucket.label, {
        kind: bucket.kind,
        prefix: bucket.prefix,
      });
      g.entries.push(e);
    });
    (topics || []).forEach((t) => {
      ensure("topics", "Topics", { kind: "topics" }).topics.push(t);
    });

    const rank = (g) => {
      if (g.id === "custom") return 0;
      if (g.id === "custom-cvars") return 1;
      if (g.id === "custom-commands") return 2;
      return prefixModuleRank(g);
    };

    return Array.from(groups.values())
      .filter((g) => g.entries.length || g.topics.length)
      .sort((a, b) => {
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        return String(a.label).localeCompare(String(b.label));
      });
  }

  /**
   * Hierarchical Reference rail: categories containing prefix modules (`*_`).
   * Custom* modules are returned separately as top-level (caller prepends).
   * Cheat includes an aggregate of all cheat-tagged entries plus cheat prefixes.
   * @returns {{
   *   customModules: Array<object>,
   *   categories: Array<{ id: string, label: string, modules: object[] }>,
   *   modules: Array<object>,
   *   modulesById: Map<string, object>
   * }}
   */
  function groupByPrefixCategories(entries, topics) {
    const flat = groupByPrefix(entries, topics);
    const modulesById = new Map();
    /** @type {Map<string, object[]>} */
    const catMods = new Map();
    const customModules = [];

    const pushCat = (catId, mod) => {
      const m = { ...mod, categoryId: catId };
      modulesById.set(m.id, m);
      if (!catMods.has(catId)) catMods.set(catId, []);
      catMods.get(catId).push(m);
    };

    // Cheat aggregate — all cheat-tagged entries, even when their prefix lives elsewhere
    const cheatEntries = (entries || []).filter((e) => isCheatEntry(e));
    if (cheatEntries.length) {
      pushCat("cheat", {
        id: "cheat",
        label: "cheats",
        entries: cheatEntries,
        topics: [],
        kind: "cheat-all",
        cheatAll: true,
      });
    }

    flat.forEach((g) => {
      if (CUSTOM_TREE_CATS.has(g.id)) {
        const m = { ...g, categoryId: null, topLevel: true };
        modulesById.set(m.id, m);
        customModules.push(m);
        return;
      }
      let catId = "misc";
      if (g.kind === "prefix" && g.prefix) {
        catId = prefixRailCategory(g.prefix);
      } else if (
        g.id === "commands" ||
        g.id === "inputs" ||
        g.id === "topics" ||
        g.id === "other"
      ) {
        catId = "misc";
      }
      pushCat(catId, g);
    });

    catMods.forEach((mods, catId) => {
      mods.sort((a, b) => {
        const ra = prefixModuleRank(a);
        const rb = prefixModuleRank(b);
        if (ra !== rb) return ra - rb;
        return String(a.label).localeCompare(String(b.label));
      });
      catMods.set(catId, mods);
    });

    const categories = RAIL_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      modules: catMods.get(c.id) || [],
    })).filter((c) => c.modules.length > 0);

    // Stable flat module list (Custom* excluded — caller adds Favorites/Custom)
    const modules = categories.flatMap((c) => c.modules);

    return { customModules, categories, modules, modulesById };
  }

  /** Path metadata for breadcrumb / module resolve. */
  function entryRailPath(name, entry) {
    const bucket = entryNamePrefix(name, entry);
    if (!bucket) {
      return { moduleId: null, categoryId: null, categoryLabel: null, moduleLabel: null };
    }
    if (bucket.kind === "custom" || CUSTOM_TREE_CATS.has(bucket.id)) {
      return {
        moduleId: bucket.id,
        categoryId: null,
        categoryLabel: null,
        moduleLabel: bucket.label,
      };
    }
    if (bucket.kind === "prefix" && bucket.prefix) {
      const catId = prefixRailCategory(bucket.prefix);
      return {
        moduleId: bucket.id,
        categoryId: catId,
        categoryLabel: railCategoryLabel(catId),
        moduleLabel: bucket.label,
        prefix: bucket.prefix,
      };
    }
    const catId = "misc";
    return {
      moduleId: bucket.id,
      categoryId: catId,
      categoryLabel: railCategoryLabel(catId),
      moduleLabel: bucket.label,
    };
  }

  function collectAliasesFromText(text) {
    const aliases = new Set();
    String(text || "").split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (!line || line.startsWith("//")) return;
      const parts = line.match(/"[^"]+"|\S+/g) || [];
      const cmd = (parts[0] || "").toLowerCase();
      if (cmd === "alias" && parts[1]) {
        aliases.add(stripQuotes(parts[1]).toLowerCase());
      }
    });
    return aliases;
  }

  /** Useful alias-body tokens / short snippets (never wrap the alias name in quotes). */
  const ALIAS_BODY_SNIPPETS = [
    { text: "+jump; +duck", desc: "Crouch-jump combo body" },
    { text: "+jump; +duck; +attack", desc: "Rocket-jump style combo body" },
    { text: '""', desc: "Empty body — clear / lock stub (console: alias name \"\")" },
    { text: "+jump", desc: "Hold jump" },
    { text: "+duck", desc: "Hold duck" },
    { text: "+attack", desc: "Primary fire" },
    { text: "+forward", desc: "Move forward" },
    { text: "+back", desc: "Move back" },
    { text: "+moveleft", desc: "Strafe left" },
    { text: "+moveright", desc: "Strafe right" },
  ];

  /** Bind-action favorites when prefix is empty / short. */
  const BIND_ACTION_POPULAR = [
    "+jump", "+duck", "+attack", "+attack2", "+rj", "+cjump", "+jds",
    "+mfwd", "+mback", "+mleft", "+mright", "+forward", "+back",
    "+moveleft", "+moveright", "exec", "say", "sm_r", "sm_top",
  ];

  function matchesPrefix(name, plow) {
    if (!plow) return true;
    const n = String(name || "").toLowerCase();
    return n.startsWith(plow) || n.includes(plow);
  }

  function kindRankForMode(kind, mode) {
    const k = kind || "cmd";
    if (mode === "bind-action") {
      // Prefer custom/used: file + project aliases and +/- inputs; Library templates secondary
      if (k === "file-alias" || k === "project-alias" || k === "input") return 0;
      if (k === "custom-command") return 1;
      if (k === "library-alias" || k === "alias") return 2;
      if (k === "cmd" || k === "server") return 3;
      if (k === "cvar") return 6;
      if (k === "custom-cvar" || k === "setinfo") return 7;
      return 5;
    }
    if (mode === "alias-body") {
      if (k === "snippet") return 0;
      if (k === "input") return 1;
      if (k === "file-alias" || k === "project-alias") return 2;
      if (k === "library-alias" || k === "alias") return 3;
      if (k === "cmd") return 3;
      if (k === "cvar") return 5;
      return 4;
    }
    if (mode === "setinfo-name") {
      if (k === "custom-cvar" || k === "setinfo") return 0;
      return 9;
    }
    if (mode === "key") {
      if (k === "key") return 0;
      return 9;
    }
    if (mode === "exec-file") {
      if (k === "exec-file") return 0;
      return 9;
    }
    if (mode === "cvar-arg" || mode === "wait-arg") {
      if (k === "snippet") return 0;
      if (k === "cvar") return 1;
      if (k === "custom-cvar" || k === "setinfo") return 2;
      return 8;
    }
    if (mode === "find-arg" || mode === "help-arg") {
      if (k === "file-alias" || k === "project-alias") return 0;
      if (k === "cmd" || k === "cvar" || k === "input") return 1;
      if (k === "custom-cvar" || k === "custom-command") return 2;
      return 4;
    }
    // command / any — Custom / used first, then logical kind groups
    if (k === "file-alias" || k === "project-alias") return 0;
    if (k === "custom-command" || k === "custom-cvar" || k === "setinfo") return 1;
    if (k === "exec-file") return 2;
    if (k === "library-alias" || k === "alias") return 3;
    if (k === "input") return 3;
    if (k === "cmd") return 4;
    if (k === "cvar") return 5;
    if (k === "server") return 5;
    return 6;
  }

  function scoreCompletionItem(item, plow, mode, usedNames) {
    const name = String(item.text || "");
    const nlow = name.toLowerCase();
    let score = scoreTextMatch(nlow, plow);
    if (score < 0 && plow) {
      // `exec jump.cfg` items: also match on the file arg after "exec "
      if (item.kind === "exec-file" && mode !== "exec-file") {
        const bare = nlow.replace(/^exec(?:_background)?\s+/i, "");
        const bareScore = scoreTextMatch(bare, plow);
        if (bareScore < 0 && !matchesPrefix(bare, plow) && !matchesPrefix(nlow, plow)) return -1;
        if (bareScore >= 0) score = bareScore;
        else score = 50;
      } else if (item.kind === "snippet" && mode === "cvar-arg") {
        const bare = nlow.split(/\s+/)[0] || "";
        const bareScore = scoreTextMatch(bare, plow);
        if (bareScore < 0 && !matchesPrefix(bare, plow)) return -1;
        score = bareScore >= 0 ? bareScore : 50;
      } else {
        return -1;
      }
    }
    if (!plow) score = 200;
    // Exact typed token beats longer names that merely contain the stem (e.g. toggle vs ency_*_toggle)
    if (plow && nlow === plow) score += 480;
    // Popular bind / command targets (stronger with empty prefix, still helps for short stems like "+")
    if (mode === "bind-action" || mode === "command" || mode === "any" || mode === "alias-body") {
      const pop = BIND_ACTION_POPULAR.indexOf(nlow);
      if (pop >= 0) {
        const weight = !plow ? 420 : plow.length <= 2 ? 280 : 120;
        score += weight - pop * 6;
      }
    }
    if (mode === "cvar-arg" && item.kind === "snippet") score += 360;
    // Ready-made `toggle cvar vals` inserts when the typed token is exactly toggle
    if (
      item.kind === "snippet" &&
      (mode === "command" || mode === "any") &&
      plow &&
      nlow.startsWith(`${plow} `)
    ) {
      score += 520;
    }
    // Custom + used (in-file / project / recently referenced) float to the top
    if (item.kind === "file-alias") score += mode === "bind-action" ? 420 : 280;
    if (item.kind === "project-alias") score += mode === "bind-action" ? 360 : 240;
    if (item.kind === "custom-command" || item.kind === "custom-cvar" || item.kind === "setinfo") {
      score += 220;
    }
    if (usedNames && usedNames.has(nlow)) score += 160;
    // Library templates: useful but clearly secondary to defined / project aliases
    if (item.kind === "library-alias") score += mode === "command" || mode === "any" ? 40 : 10;
    // Prefer jump.cfg / root scripts when suggesting exec targets
    if (item.kind === "exec-file") {
      const bare = nlow.replace(/^exec(?:_background)?\s+/i, "");
      const bareKey = bare.replace(/\.cfg$/i, "");
      if (bareKey === "jump") score += 220;
      else if (!bare.includes("/")) score += 80;
      if (mode === "exec-file") score += 160;
    }
    score += (8 - kindRankForMode(item.kind, mode)) * 40;
    // Prefer shorter tokens among equals
    score -= Math.min(40, name.length);
    return score;
  }

  /**
   * @param {string} prefix
   * @param {{
   *   mode?: "command"|"key"|"setinfo-name"|"bind-action"|"alias-body"|"echo-text"|"exec-file"|"cvar-arg"|"wait-arg"|"find-arg"|"help-arg"|"any",
   *   parentCmd?: string,
   *   text?: string,
   *   execFiles?: Array<{ execArg: string, vfsPath?: string, isTxt?: boolean, isClass?: boolean, nested?: boolean }>|string[],
   *   projectAliases?: Set<string>|string[],
   *   usedNames?: Set<string>|string[],
   *   filter?: string,
   * }} ctx
   */
  function getCompletions(prefix, ctx) {
    const mode = (ctx && ctx.mode) || "any";
    // echo "…" — free text printed to console; no command/key suggestions
    if (mode === "echo-text") return [];
    const parentCmd = String((ctx && ctx.parentCmd) || "").toLowerCase();
    const parentBehavior = parentCmd ? getConsoleScriptBehavior(parentCmd) : null;
    const snippetKind = parentBehavior?.snippetKind || "toggle-values";
    const p = String(prefix || "").replace(/^"|"$/g, "");
    const plow = p.toLowerCase();
    const filterQ = String((ctx && ctx.filter) || "").trim().toLowerCase();
    const out = [];
    const localAliases = collectAliasesFromText(ctx && ctx.text);
    const projectAliases = toLowerSet(ctx && ctx.projectAliases) || new Set();
    const usedNames = toLowerSet(ctx && ctx.usedNames) || new Set();
    localAliases.forEach((a) => usedNames.add(a));
    projectAliases.forEach((a) => usedNames.add(a));

    const matchesFilter = (item) => {
      if (!filterQ) return true;
      const blob = [
        item.text,
        item.displayText,
        item.description,
        item.kindLabel,
        item.kind,
        item.categoryLabel,
        item.category,
      ]
        .map((x) => String(x || "").toLowerCase())
        .join(" ");
      return blob.includes(filterQ);
    };

    const pushItem = (item) => {
      const kind = item.kind || "cmd";
      const label = item.kindLabel || hintKindLabel(kind);
      out.push({
        ...item,
        kind,
        kindLabel: label,
        displayText: item.displayText || item.text,
        className: item.className || `cfg-hint-${kind}`,
      });
    };

    const pushCustomCvars = () => {
      listCustomCvarEntries().forEach((e) => {
        if (!matchesPrefix(e.name, plow) && !(plow && e.name.toLowerCase().includes(plow))) return;
        pushItem({
          text: e.name,
          displayText: e.name,
          className: "cfg-hint-custom-cvar",
          description: `Custom setinfo cvar — ${e.desc}`,
          kind: "custom-cvar",
          kindLabel: "setinfo",
        });
      });
      collectSetinfoFromText(ctx && ctx.text).forEach((a) => {
        if (customByName.has(a) || byName.has(a)) return;
        if (!matchesPrefix(a, plow)) return;
        pushItem({
          text: a,
          displayText: a,
          className: "cfg-hint-custom-cvar",
          description: "setinfo name used in this file (custom userinfo — not a Valve cvar)",
          kind: "custom-cvar",
          kindLabel: "setinfo",
        });
      });
    };

    const pushLocalAliases = () => {
      localAliases.forEach((a) => {
        if (customByName.has(a)) return;
        if (!matchesPrefix(a, plow)) return;
        const dict = byName.get(a);
        pushItem({
          text: a,
          displayText: a,
          className: "cfg-hint-file-alias",
          description: dict?.kind === "alias"
            ? `Alias defined in this file — ${dict.desc}`
            : "Alias defined in this file (custom — not a Valve command)",
          kind: "file-alias",
          kindLabel: "Alias",
        });
      });
    };

    /** Project aliases from other VFS files / Library packs (not in the current file). */
    const pushProjectAliases = () => {
      projectAliases.forEach((a) => {
        if (localAliases.has(a) || customByName.has(a)) return;
        if (!matchesPrefix(a, plow)) return;
        const dict = byName.get(a);
        pushItem({
          text: a,
          displayText: a,
          className: "cfg-hint-file-alias",
          description: dict?.kind === "alias"
            ? `Project alias (Custom) — ${dict.desc}`
            : "Project alias from edited files / Library import (Custom)",
          kind: "project-alias",
          kindLabel: "Custom",
        });
      });
    };

    /** Curated dict aliases — Library templates (not pretended as already in config). */
    const pushLibraryAliases = (asInsert) => {
      ENTRIES.forEach((e) => {
        if (e.kind !== "alias") return;
        const low = e.name.toLowerCase();
        if (localAliases.has(low) || projectAliases.has(low)) return; // covered as file/project
        if (!matchesPrefix(e.name, plow)) return;
        const help = entryHelpText(e) || e.desc || e.name;
        pushItem({
          text: e.name,
          displayText: e.name,
          className: "cfg-hint-library-alias",
          description: asInsert
            ? `Library alias — insert definition (${help})`
            : `Library alias — ${help}`,
          kind: "library-alias",
          kindLabel: "Library",
          // At command position, insert full alias definition; in bind, just the name
          insertBody: asInsert ? formatAliasInsert(e.name) : "",
        });
      });
    };

    const pushCustomCommands = (asPack) => {
      listCustomCommandEntries().forEach((e) => {
        if (
          plow &&
          !e.name.toLowerCase().startsWith(plow) &&
          !e.id.toLowerCase().startsWith(plow) &&
          !e.name.toLowerCase().includes(plow)
        ) {
          return;
        }
        const help = entryHelpText(e) || e.desc || e.name;
        pushItem({
          text: e.name,
          displayText: e.name,
          className: "cfg-hint-custom-command",
          description: `Custom command pack — ${help}`,
          kind: "custom-command",
          kindLabel: "Custom",
          // Only insert full pack body at command position — never inside bind/alias args
          insertBody: asPack ? e.body : "",
        });
      });
    };

    const pushEntries = (kindsAllowed) => {
      ENTRIES.forEach((e) => {
        // Dict aliases always go through pushLibraryAliases / file-alias
        if (e.kind === "alias") return;
        if (kindsAllowed && !kindsAllowed.has(e.kind)) return;
        if (!matchesPrefix(e.name, plow)) return;
        const label = hintKindLabel(e.kind);
        const catId = e.category || inferCategory(e);
        const cat = categoryLabel(catId);
        const subId = e.subcategory || e.sub || "";
        const sub = subId ? subcategoryLabel(catId, subId) || subId : "";
        const metaBits = [label, cat, sub].filter(Boolean).join(" · ");
        pushItem({
          text: e.name,
          displayText: e.args && mode !== "bind-action" && mode !== "alias-body"
            ? `${e.name} ${e.args}`
            : e.name,
          className: `cfg-hint-${e.kind}${subId === "console" ? " cfg-hint-has-console" : ""}`,
          description: metaBits ? `${metaBits} — ${e.desc}` : `${label} — ${e.desc}`,
          kind: e.kind,
          kindLabel: label,
          category: catId,
          categoryLabel: cat,
          subcategory: subId,
          subcategoryLabel: sub,
        });
      });
    };

    /** VFS .cfg/.txt targets as exec paths (full filename with ending). */
    const pushExecFiles = (asFullCommand) => {
      const files = Array.isArray(ctx?.execFiles) ? ctx.execFiles : [];
      files.forEach((f) => {
        const execArg = typeof f === "string" ? f : f.execArg;
        if (!execArg) return;
        const formatted = formatExecArg(execArg);
        const insert = asFullCommand ? `exec ${formatted}` : formatted;
        const insertLow = insert.toLowerCase();
        const argLow = String(execArg).toLowerCase();
        if (
          plow &&
          !insertLow.startsWith(plow) &&
          !argLow.startsWith(plow) &&
          !argLow.includes(plow) &&
          !matchesPrefix(insert, plow)
        ) {
          return;
        }
        const isTxt = typeof f === "object" && f.isTxt;
        pushItem({
          text: insert,
          displayText: insert,
          className: "cfg-hint-exec-file",
          description: isTxt
            ? `VFS text — exec ${formatted}`
            : `VFS cfg — exec ${formatted} (cfg/${execArg})`,
          kind: "exec-file",
          kindLabel: "File",
        });
      });
    };

    if (mode === "exec-file") {
      pushExecFiles(false);
    } else if (mode === "setinfo-name") {
      pushCustomCvars();
    } else if (mode === "wait-arg") {
      WAIT_ARG_SNIPPETS.forEach((s) => {
        if (plow && !matchesPrefix(s.text, plow)) return;
        pushItem({
          text: s.text,
          displayText: s.text,
          className: "cfg-hint-alias",
          description: s.desc,
          kind: "snippet",
          kindLabel: "Frames",
        });
      });
    } else if (mode === "find-arg" || mode === "help-arg") {
      // After find/help — suggest dict names (same corpus the console searches)
      pushLocalAliases();
      pushProjectAliases();
      pushCustomCvars();
      pushEntries(null);
      pushLibraryAliases(false);
    } else if (mode === "cvar-arg") {
      // After toggle / incrementvar / multvar — console-aligned arg patterns
      const kindLabel =
        snippetKind === "minmax-delta"
          ? "Δ clamp"
          : snippetKind === "minmax-factor"
            ? "× clamp"
            : "Toggle";
      CONSOLE_CVAR_ARG_SNIPPETS.forEach((s) => {
        if (plow && !matchesPrefix(s.text, plow)) return;
        const insert = formatCvarArgSnippet(s, snippetKind);
        pushItem({
          text: insert,
          displayText: insert,
          className: "cfg-hint-alias",
          description: s.desc,
          kind: "snippet",
          kindLabel,
        });
      });
      pushCustomCvars();
      pushEntries(new Set(["cvar"]));
    } else if (mode === "key") {
      // Bare key tokens only — never suggest wrapping keys in quotes
      COMMON_KEYS.forEach((k) => {
        if (!matchesPrefix(k, plow)) return;
        pushItem({
          text: k,
          displayText: k,
          className: "cfg-hint-key",
          description: formatBindKeyDescription(k),
          kind: "key",
          kindLabel: "Key",
          category: classifyBindKeyTag(k),
          categoryLabel: classifyBindKeyTag(k),
        });
      });
    } else if (mode === "bind-action") {
      pushLocalAliases();
      pushProjectAliases();
      pushCustomCommands(false);
      pushLibraryAliases(false);
      pushEntries(new Set(["input", "cmd", "server"]));
      // Light cvar presence only when user typed a clear prefix
      if (plow.length >= 2) pushEntries(new Set(["cvar"]));
    } else if (mode === "alias-body") {
      ALIAS_BODY_SNIPPETS.forEach((s) => {
        if (plow && !s.text.toLowerCase().includes(plow) && !stripQuotes(s.text).toLowerCase().startsWith(plow)) return;
        pushItem({
          text: s.text,
          displayText: s.text,
          className: "cfg-hint-alias",
          description: s.desc,
          kind: "snippet",
          kindLabel: "Alias",
          keepQuotes: s.text === '""',
        });
      });
      pushLocalAliases();
      pushProjectAliases();
      pushLibraryAliases(false);
      pushEntries(new Set(["input", "cmd"]));
      if (plow.length >= 2) pushEntries(new Set(["cvar"]));
    } else {
      // command / any — Library aliases insert their definition body
      if (mode === "any") {
        COMMON_KEYS.forEach((k) => {
          if (!matchesPrefix(k, plow)) return;
          pushItem({
            text: k,
            displayText: k,
            className: "cfg-hint-key",
            description: formatBindKeyDescription(k),
            kind: "key",
            kindLabel: "Key",
            category: classifyBindKeyTag(k),
            categoryLabel: classifyBindKeyTag(k),
          });
        });
      }
      // Typing exec… — also offer full `exec <vfs-file>` inserts from the tree
      if (plow && ("exec".startsWith(plow) || plow.startsWith("exec"))) {
        pushExecFiles(true);
      }
      // Bare console scripting cmds — offer ready-made full-line inserts (shared with sim)
      if (plow === "toggle" || plow === "incrementvar" || plow === "multvar") {
        const label =
          plow === "incrementvar" ? "Δ clamp" : plow === "multvar" ? "× clamp" : "Toggle";
        CONSOLE_CVAR_ARG_SNIPPETS.forEach((s) => {
          const insert = formatFullCmdSnippet(plow, s);
          pushItem({
            text: insert,
            displayText: insert,
            className: "cfg-hint-alias",
            description: s.desc,
            kind: "snippet",
            kindLabel: label,
          });
        });
      }
      if (plow === "wait") {
        WAIT_ARG_SNIPPETS.forEach((s) => {
          const insert = `wait ${s.text}`;
          pushItem({
            text: insert,
            displayText: insert,
            className: "cfg-hint-alias",
            description: s.desc,
            kind: "snippet",
            kindLabel: "Wait",
          });
        });
      }
      pushLocalAliases();
      pushProjectAliases();
      pushCustomCvars();
      pushCustomCommands(true);
      pushLibraryAliases(true);
      pushEntries(null);
    }

    out.sort((a, b) => {
      const sa = scoreCompletionItem(a, plow, mode, usedNames);
      const sb = scoreCompletionItem(b, plow, mode, usedNames);
      if (sa !== sb) return sb - sa;
      const ka = kindRankForMode(a.kind, mode);
      const kb = kindRankForMode(b.kind, mode);
      if (ka !== kb) return ka - kb;
      return a.text.localeCompare(b.text) || a.text.length - b.text.length;
    });

    // Deduplicate by insert text (keep highest-ranked). Drop non-matches / search-filter misses.
    const seen = new Set();
    return out.filter((item) => {
      if (plow && scoreCompletionItem(item, plow, mode, usedNames) < 0 && !matchesPrefix(item.text, plow)) {
        return false;
      }
      if (!matchesFilter(item)) return false;
      const textKey = String(item.text).toLowerCase();
      if (seen.has(textKey)) return false;
      seen.add(textKey);
      return true;
    }).slice(0, 60);
  }

  const SOURCES = [
    { label: "mastercomfig TF2 docs hub", url: DOCS.tf2Docs },
    { label: "mastercomfig Windows cvarlist", url: DOCS.comfig },
    { label: "mastercomfig string commands", url: DOCS.strcmds },
    { label: "mastercomfig GitHub docs mirror (cvarlist / strcmds)", url: "https://github.com/mastercomfig/mastercomfig/tree/develop/docs/tf2" },
    { label: "Valve Wiki — TF2 console commands (live often Anubis-blocked)", url: DOCS.valveCvarList },
    { label: "Valve Wiki Wayback snapshot (used for description enrichment)", url: "https://web.archive.org/web/20241228153933/https://developer.valvesoftware.com/wiki/List_of_Team_Fortress_2_console_commands_and_variables" },
    { label: "TF2 Wiki — Scripting", url: DOCS.wikiScript },
    { label: "TF2 Wiki — Console commands", url: DOCS.wikiConsole },
    { label: "jarconfig docs (JarateKing)", url: DOCS.jarconfigDocs },
    { label: "jarconfig repo", url: DOCS.jarconfig },
    { label: "Jump HUB generator aliases (+rj / +cjump)", url: null },
    { label: "Tempus / jump server commands (community curated — not Valve)", url: null },
  ];

  export const JumpHubCfgDict = {
    DOCS,
    SOURCES,
    ENTRIES,
    HELP_TOPICS,
    CATEGORIES,
    POPULAR_ENTRIES,
    TYPOS,
    COMMON_KEYS,
    SEARCH_SYNONYMS,
    getEntry,
    getKind,
    isConsoleCmd,
    kindBadge,
    hintKindLabel,
    classifyToken,
    isKnownAlias,
    isDictAlias,
    isCheatEntry,
    formatAliasInsert,
    formatEntryInsert,
    listDictAliases,
    isCustomCvar,
    isOfficialToken,
    isKnownCommand,
    suggestTypo,
    isPlausibleKey,
    classifyBindKeyTag,
    formatBindKeyDescription,
    getDescription,
    isPlaceholderDesc,
    entryHelpText,
    truncateHelpText,
    summarizeAliasBody,
    listAliasNamesFromBody,
    listEntries,
    listHelpTopics,
    listPopularEntries,
    listCategories,
    categoryLabel,
    subcategoryLabel,
    inferCategory,
    inferSubcategory,
    groupByCategory,
    KNOWN_PREFIXES,
    BASE_PREFIXES,
    PREFIX_CATEGORY_MAP,
    RAIL_CATEGORIES,
    prefixRailCategory,
    railCategoryLabel,
    entryNamePrefix,
    entryRailPath,
    groupByPrefix,
    groupByPrefixCategories,
    getCompletions,
    normalizeCfgVfsPath,
    normalizeExecLookupKey,
    formatExecArg,
    vfsPathToExecArg,
    listExecTargetsFromVfs,
    execArgExistsInVfs,
    collectAliasesFromText,
    collectAliasesFromCustomPacks,
    collectSetinfoFromText,
    stripQuotes,
    findMatchSpan,
    scoreEntryMatch,
    scoreTopicMatch,
    setCustomCvars,
    getCustomCvars,
    listCustomCvarEntries,
    formatSetinfoLine,
    isValidCustomCvarName,
    sanitizeCustomCvarName,
    allowsCustomCvarName,
    allowsCustomCvarDictShadow,
    defaultCustomCvarSeeds,
    setCustomCommands,
    getCustomCommands,
    listCustomCommandEntries,
    getCustomCommand,
    defaultCustomCommandSeeds,
    isCustomCommand,
    isValidCustomCommandId,
    slugifyCommandId,
  };

if (typeof window !== "undefined") {
  window.JumpHubCfgDict = JumpHubCfgDict;
}