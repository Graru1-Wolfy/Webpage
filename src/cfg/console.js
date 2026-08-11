/**
 * Jump HUB CFG — console simulator (dry-run Source/TF2-style interaction).
 * Does not launch TF2; tracks binds/aliases/cvars/userinfo and execs VFS files.
 *
 * Behavior aligned with Valve Developer Wiki (Developer console / alias / bind /
 * Core Console Commands) via Wayback — dry-run approximations where the engine
 * would wait frames or touch the real console UI.
 *
 * Usage / arity strings shared with editor lint+hints via ../lang/console-script.js.
 */

import { consoleUsage, releasePairName } from "./lang/console-script";

/**
 * @typedef {"cmd"|"out"|"ok"|"warn"|"err"|"info"|"echo"|"sys"} ConsoleLineKind
 * @typedef {{ kind: ConsoleLineKind, text: string, t?: number }} ConsoleLine
 * @typedef {{
 *   binds: Record<string, string>,
 *   aliases: Record<string, string>,
 *   cvars: Record<string, string>,
 *   userinfo: Record<string, string>,
 * }} ConsoleSimState
 */

/**
 * @param {object} api
 * @param {() => object|null} api.getDict
 * @param {(s: string) => string} api.stripQuotes
 * @param {(raw: string) => { empty: boolean, comment?: boolean, parts: Array<{text:string}>, cmd: string }} api.tokenizeLine
 * @param {(raw: string) => string[]} api.splitCfgCommands
 * @param {(execArg: string) => { path: string, content: string }|null} api.resolveExec
 * @param {number} [api.maxLog=800]
 * @param {number} [api.maxExecDepth=32]
 */
export function createConsoleSimulator(api) {
  const maxLog = api.maxLog ?? 800;
  const maxExecDepth = api.maxExecDepth ?? 32;

  /** @type {ConsoleSimState} */
  let state = emptyState();
  /** Alias names newest-first (Valve inserts new aliases at the front of the list). */
  /** @type {string[]} */
  let aliasOrder = [];
  /** Active +alias / +cmd presses awaiting a matching - release (bind § Syntax). */
  /** @type {Set<string>} */
  let pressed = new Set();
  /** @type {ConsoleLine[]} */
  let log = [];
  /** @type {string[]} */
  let history = [];
  let historyIndex = -1;
  let historyDraft = "";

  const listeners = new Set();

  function emptyState() {
    return { binds: {}, aliases: {}, cvars: {}, userinfo: {} };
  }

  function rememberAliasName(name) {
    const n = String(name || "");
    if (!n) return;
    const low = n.toLowerCase();
    aliasOrder = aliasOrder.filter((k) => k.toLowerCase() !== low);
    aliasOrder.unshift(n);
  }

  function forgetAliasName(name) {
    const low = String(name || "").toLowerCase();
    aliasOrder = aliasOrder.filter((k) => k.toLowerCase() !== low);
  }

  function parseNumber(raw, fallback = 0) {
    const n = Number(api.stripQuotes(raw));
    return Number.isFinite(n) ? n : fallback;
  }

  function getCvarNumber(name, fallback = 0) {
    const cur = state.cvars[name];
    if (cur == null || cur === "") return fallback;
    const n = Number(cur);
    return Number.isFinite(n) ? n : fallback;
  }

  function clampNum(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function notify() {
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        /* ignore */
      }
    });
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getState() {
    return {
      binds: { ...state.binds },
      aliases: { ...state.aliases },
      cvars: { ...state.cvars },
      userinfo: { ...state.userinfo },
    };
  }

  function getLog() {
    return log.slice();
  }

  function getHistory() {
    return history.slice();
  }

  /**
   * @param {ConsoleLineKind} kind
   * @param {string} text
   */
  function append(kind, text) {
    const line = { kind, text: String(text ?? ""), t: Date.now() };
    log.push(line);
    if (log.length > maxLog) log = log.slice(-maxLog);
    notify();
    return line;
  }

  function clearLog() {
    log = [];
    notify();
  }

  function resetState({ clearLog: wipeLog = false } = {}) {
    state = emptyState();
    aliasOrder = [];
    pressed = new Set();
    if (wipeLog) log = [];
    append("sys", "Simulator state reset (binds, aliases, cvars, userinfo).");
    notify();
  }

  function pushHistory(line) {
    const t = String(line || "").trim();
    if (!t) return;
    if (history[history.length - 1] !== t) history.push(t);
    if (history.length > 200) history = history.slice(-200);
    historyIndex = -1;
    historyDraft = "";
  }

  /** @returns {string|null} */
  function historyUp(current) {
    if (!history.length) return null;
    if (historyIndex < 0) {
      historyDraft = String(current ?? "");
      historyIndex = history.length - 1;
    } else if (historyIndex > 0) {
      historyIndex -= 1;
    }
    return history[historyIndex] ?? null;
  }

  /** @returns {string|null} */
  function historyDown() {
    if (historyIndex < 0) return null;
    if (historyIndex < history.length - 1) {
      historyIndex += 1;
      return history[historyIndex] ?? null;
    }
    historyIndex = -1;
    const draft = historyDraft;
    historyDraft = "";
    return draft;
  }

  function aliasSet() {
    return new Set(Object.keys(state.aliases).map((k) => k.toLowerCase()));
  }

  function findAlias(name) {
    const n = api.stripQuotes(name);
    if (!n) return null;
    if (state.aliases[n] != null) return { name: n, body: state.aliases[n] };
    const low = n.toLowerCase();
    const key = Object.keys(state.aliases).find((k) => k.toLowerCase() === low);
    return key != null ? { name: key, body: state.aliases[key] } : null;
  }

  function listBinds() {
    const keys = Object.keys(state.binds).sort((a, b) => a.localeCompare(b));
    if (!keys.length) {
      append("out", "(no binds)");
      return;
    }
    keys.forEach((k) => append("out", `  "${k}" = "${state.binds[k]}"`));
  }

  function listAliases() {
    // Wiki: "Current alias commands:" then newest-defined first.
    const seen = new Set();
    const keys = [];
    for (const k of aliasOrder) {
      if (state.aliases[k] == null) continue;
      const low = k.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      keys.push(k);
    }
    Object.keys(state.aliases).forEach((k) => {
      const low = k.toLowerCase();
      if (seen.has(low)) return;
      seen.add(low);
      keys.push(k);
    });
    append("out", "Current alias commands:");
    if (!keys.length) {
      append("out", "  (none)");
      return;
    }
    keys.forEach((k) => append("out", `  ${k} : ${state.aliases[k]}`));
  }

  function resolveExecTarget(execArg) {
    if (typeof api.resolveExec === "function") {
      return api.resolveExec(execArg);
    }
    return null;
  }

  /**
   * @param {string} raw
   * @param {{ echoInput?: boolean, fromExec?: string, depth?: number, stack?: string[], expandAlias?: boolean }} [opts]
   */
  function runLine(raw, opts = {}) {
    const echoInput = opts.echoInput !== false;
    const depth = opts.depth || 0;
    const stack = opts.stack || [];
    const expandAlias = opts.expandAlias !== false;
    const line = String(raw ?? "");
    const trimmed = line.trim();

    if (!trimmed) return { ok: true, skipped: true };

    if (echoInput) {
      const prefix = opts.fromExec ? `] ${opts.fromExec}: ` : "] ";
      append("cmd", `${prefix}${trimmed}`);
    }

    // Full-line comment
    if (trimmed.startsWith("//")) {
      append("info", trimmed);
      return { ok: true, comment: true };
    }

    const segments = api.splitCfgCommands(trimmed);
    if (!segments.length) return { ok: true, skipped: true };

    let last = { ok: true };
    for (const seg of segments) {
      last = runSegment(seg, { depth, stack, expandAlias, fromExec: opts.fromExec });
    }
    return last;
  }

  /**
   * @param {string} segment
   * @param {{ depth: number, stack: string[], expandAlias: boolean, fromExec?: string }} ctx
   */
  function runSegment(segment, ctx) {
    const tok = api.tokenizeLine(segment);
    if (tok.empty) {
      if (tok.comment) append("info", segment.trim());
      return { ok: true, skipped: true };
    }

    const parts = tok.parts.map((p) => p.text);
    const cmdRaw = api.stripQuotes(parts[0] || "");
    const cmd = tok.cmd;
    const d = api.getDict?.() || null;

    // —— echo ——
    if (cmd === "echo") {
      const msg = parts
        .slice(1)
        .map((p) => api.stripQuotes(p))
        .join(" ");
      append("echo", msg || "");
      return { ok: true };
    }

    // —— bind ——
    if (cmd === "bind") {
      if (parts.length < 2) {
        listBinds();
        return { ok: true };
      }
      const key = api.stripQuotes(parts[1]);
      if (parts.length === 2) {
        const cur = state.binds[key];
        if (cur == null) {
          // case-insensitive key lookup
          const hit = Object.keys(state.binds).find((k) => k.toLowerCase() === key.toLowerCase());
          if (hit != null) append("out", `"${hit}" = "${state.binds[hit]}"`);
          else append("warn", `"${key}" isn't bound`);
        } else {
          append("out", `"${key}" = "${cur}"`);
        }
        return { ok: true };
      }
      const action = api.stripQuotes(parts.slice(2).join(" "));
      const prev = state.binds[key];
      state.binds[key] = action;
      if (prev && prev !== action) {
        append("ok", `Bound "${key}" "${action}" (was "${prev}")`);
      } else {
        append("ok", `Bound "${key}" "${action}"`);
      }
      notify();
      return { ok: true };
    }

    // —— unbind / unbindall ——
    if (cmd === "unbind") {
      const key = api.stripQuotes(parts[1] || "");
      if (!key) {
        append("err", `Usage: ${consoleUsage("unbind")}`);
        return { ok: false };
      }
      const hit =
        state.binds[key] != null
          ? key
          : Object.keys(state.binds).find((k) => k.toLowerCase() === key.toLowerCase());
      if (hit == null) {
        append("warn", `"${key}" isn't bound`);
      } else {
        delete state.binds[hit];
        append("ok", `Unbound "${hit}"`);
        notify();
      }
      return { ok: true };
    }

    if (cmd === "unbindall") {
      const n = Object.keys(state.binds).length;
      state.binds = {};
      append("ok", `Unbound all (${n} keys)`);
      notify();
      return { ok: true };
    }

    // —— alias (wiki: no args = list; name only = empty body; name+body = define) ——
    if (cmd === "alias") {
      if (parts.length < 2) {
        listAliases();
        return { ok: true };
      }
      const name = api.stripQuotes(parts[1]);
      if (!name) {
        append("err", `Usage: ${consoleUsage("alias", d?.getEntry?.("alias"))}`);
        return { ok: false };
      }
      if (name.length > 31) {
        append("warn", `Alias name truncated in Source (max 31); sim keeps full "${name}".`);
      }
      // Name-only → clear (empty command), not a query.
      if (parts.length === 2) {
        const existing = findAlias(name);
        const key = existing?.name || name;
        state.aliases[key] = "";
        rememberAliasName(key);
        append("ok", `alias ${key} ""`);
        notify();
        return { ok: true };
      }
      const body = api.stripQuotes(parts.slice(2).join(" "));
      if (body.length > 1023) {
        append("warn", "Alias body exceeds Source max (1023 chars); sim keeps full body.");
      }
      const existing = findAlias(name);
      const key = existing?.name || name;
      // New alias must not collide with engine commands/cvars (wiki).
      // Dict kinds: cmd | cvar | input | server | alias (alias templates are OK to redefine).
      if (!existing && d?.isKnownCommand?.(name)) {
        const entry = d?.getEntry?.(name);
        const kind = entry?.kind && entry.kind !== "alias" ? entry.kind : "command";
        append(
          "warn",
          `Alias name "${name}" collides with known ${kind} — Source may reject; sim still stores it.`
        );
      }
      state.aliases[key] = body;
      rememberAliasName(key);
      // +/- pair hint (bind § Syntax / alias wiki)
      const release = releasePairName(key);
      if (release && !findAlias(release)) {
        append("info", `Tip: define alias ${release} for key-release (bind +name / -name pair).`);
      }
      append("ok", `alias ${key} "${body}"`);
      notify();
      return { ok: true };
    }

    // —— wait [n] — wiki: pause N frames/ticks (dry-run: acknowledge only) ——
    if (cmd === "wait") {
      const n = parts[1] != null ? Math.max(0, Math.floor(parseNumber(parts[1], 1))) : 1;
      append("info", `wait ${n} — simulated (0 frames in dry-run; does not delay).`);
      return { ok: true };
    }

    // —— toggle <cvar> [v1 v2 …] — cycle values (wiki Core Console Commands) ——
    if (cmd === "toggle") {
      const cvar = api.stripQuotes(parts[1] || "");
      if (!cvar) {
        append("err", `Usage: ${consoleUsage("toggle", d?.getEntry?.("toggle"))}`);
        return { ok: false };
      }
      const values =
        parts.length >= 3
          ? parts.slice(2).map((p) => api.stripQuotes(p))
          : ["0", "1"];
      const cur = state.cvars[cvar] ?? "0";
      let idx = values.findIndex((v) => v === cur);
      if (idx < 0) idx = -1;
      const next = values[(idx + 1) % values.length];
      state.cvars[cvar] = next;
      append("ok", `${cvar} = "${next}" (toggle)`);
      notify();
      return { ok: true };
    }

    // —— incrementvar <name> <min> <max> <delta> ——
    if (cmd === "incrementvar") {
      const cvar = api.stripQuotes(parts[1] || "");
      if (!cvar || parts.length < 5) {
        append("err", `Usage: ${consoleUsage("incrementvar", d?.getEntry?.("incrementvar"))}`);
        return { ok: false };
      }
      const min = parseNumber(parts[2], 0);
      const max = parseNumber(parts[3], 0);
      const delta = parseNumber(parts[4], 0);
      const next = clampNum(getCvarNumber(cvar, min) + delta, Math.min(min, max), Math.max(min, max));
      state.cvars[cvar] = String(next);
      append("ok", `${cvar} = "${next}" (incrementvar)`);
      notify();
      return { ok: true };
    }

    // —— multvar <name> <min> <max> <factor> ——
    if (cmd === "multvar") {
      const cvar = api.stripQuotes(parts[1] || "");
      if (!cvar || parts.length < 5) {
        append("err", `Usage: ${consoleUsage("multvar", d?.getEntry?.("multvar"))}`);
        return { ok: false };
      }
      const min = parseNumber(parts[2], 0);
      const max = parseNumber(parts[3], 0);
      const factor = parseNumber(parts[4], 1);
      const next = clampNum(getCvarNumber(cvar, min) * factor, Math.min(min, max), Math.max(min, max));
      state.cvars[cvar] = String(next);
      append("ok", `${cvar} = "${next}" (multvar)`);
      notify();
      return { ok: true };
    }

    // —— exec ——
    if (cmd === "exec" || cmd === "exec_background") {
      const fileArg = api.stripQuotes(parts.slice(1).join(" "));
      if (!fileArg) {
        append("err", `Usage: ${consoleUsage(cmd, d?.getEntry?.(cmd))}`);
        return { ok: false };
      }
      return runExec(fileArg, ctx);
    }

    // —— setinfo ——
    if (cmd === "setinfo") {
      const key = api.stripQuotes(parts[1] || "");
      if (!key) {
        const keys = Object.keys(state.userinfo).sort((a, b) => a.localeCompare(b));
        if (!keys.length) append("out", "(no userinfo)");
        else keys.forEach((k) => append("out", `  ${k} = "${state.userinfo[k]}"`));
        return { ok: true };
      }
      if (parts.length === 2) {
        const cur = state.userinfo[key];
        if (cur == null) append("out", `${key} = (unset)`);
        else append("out", `${key} = "${cur}"`);
        return { ok: true };
      }
      const value = api.stripQuotes(parts.slice(2).join(" "));
      state.userinfo[key] = value;
      append("ok", `setinfo ${key} "${value}"`);
      notify();
      return { ok: true };
    }

    // —— clear (console log only; Source clear) ——
    if (cmd === "clear") {
      clearLog();
      append("sys", "Console cleared.");
      return { ok: true };
    }

    // —— find / help ——
    if (cmd === "find") {
      const q = api.stripQuotes(parts.slice(1).join(" ")).toLowerCase();
      if (!q) {
        append("err", `Usage: ${consoleUsage("find", d?.getEntry?.("find"))}`);
        return { ok: false };
      }
      const hits = [];
      if (typeof d?.listEntries === "function") {
        for (const e of d.listEntries(q, "all") || []) {
          const name = String(e.name || e.id || "");
          const desc = String(e.desc || e.help || "");
          hits.push(`${name}${desc ? ` — ${desc}` : ""}`);
          if (hits.length >= 24) break;
        }
      } else if (typeof d?.getEntry === "function") {
        const e = d.getEntry(q);
        if (e) hits.push(`${e.name || q}${e.desc ? ` — ${e.desc}` : ""}`);
      }
      // Also search sim aliases / binds / cvars
      if (hits.length < 24) {
        for (const k of Object.keys(state.aliases)) {
          if (k.toLowerCase().includes(q) || String(state.aliases[k]).toLowerCase().includes(q)) {
            hits.push(`alias ${k}`);
            if (hits.length >= 24) break;
          }
        }
      }
      if (!hits.length) append("out", `find: no matches for "${q}"`);
      else {
        append("out", `find "${q}" (${hits.length}${hits.length >= 24 ? "+" : ""}):`);
        hits.forEach((h) => append("out", `  ${h}`));
      }
      return { ok: true };
    }

    if (cmd === "help") {
      const topic = api.stripQuotes(parts[1] || "");
      if (topic) {
        const e = d?.getEntry?.(topic.toLowerCase());
        if (e) {
          append("out", `${e.name || topic}${e.kind ? ` (${e.kind})` : ""}`);
          if (e.desc) append("info", e.desc);
          if (e.args) append("info", `Args: ${e.args}`);
          return { ok: true };
        }
        const a = findAlias(topic);
        if (a) {
          append("out", `alias ${a.name} : ${a.body}`);
          return { ok: true };
        }
        append("warn", `help: no entry for "${topic}"`);
        return { ok: true };
      }
      append("info", "Simulated console (Valve-style dry-run) — does not launch TF2.");
      append(
        "info",
        "Scripting: bind, unbind, alias, exec, echo, wait, toggle, incrementvar, multvar, setinfo, clear."
      );
      append("info", "+name / -name: press/release pair (aliases). Bare alias lists newest-first.");
      append("info", "find <text> · help [cmd] · Run file to exec the open cfg.");
      return { ok: true };
    }

    // —— +name / -name press–release (bind § Syntax) ——
    // Track press state, then fall through to alias expansion / known +/- inputs.
    if (cmd.startsWith("+") || cmd.startsWith("-")) {
      const isPress = cmd.startsWith("+");
      const base = cmd.slice(1);
      if (!base) {
        append("err", `Invalid ${isPress ? "press" : "release"} command`);
        return { ok: false };
      }
      if (isPress) {
        pressed.add(base.toLowerCase());
        // Tip only for user +aliases missing a -pair (not official +forward etc.).
        const pressAlias = findAlias(cmdRaw);
        const release = releasePairName(cmdRaw) || `-${base}`;
        if (pressAlias && !findAlias(release)) {
          append("info", `// press +${base} — no alias ${release} for release (wiki bind pair).`);
        }
      } else {
        if (!pressed.has(base.toLowerCase())) {
          append("info", `// release -${base} with no prior +${base} in this session.`);
        }
        pressed.delete(base.toLowerCase());
      }
      // Fall through — do not return.
    }

    // —— expand aliases (including +/− names) ——
    if (ctx.expandAlias) {
      const a = findAlias(cmdRaw);
      if (a) {
        if (!a.body) {
          append("info", `// alias ${a.name} (empty)`);
          return { ok: true };
        }
        append("info", `// alias ${a.name} → ${a.body}`);
        const nested = api.splitCfgCommands(a.body);
        let last = { ok: true };
        for (const nest of nested) {
          last = runSegment(nest, {
            depth: ctx.depth + 1,
            stack: ctx.stack,
            expandAlias: ctx.depth + 1 < 16,
            fromExec: ctx.fromExec,
          });
        }
        return last;
      }
    }

    // —— sm_* SourceMod plugin commands ——
    if (cmd.startsWith("sm_")) {
      const args = parts
        .slice(1)
        .map((p) => api.stripQuotes(p))
        .join(" ");
      append(
        "info",
        `[sourcemod] ${cmd}${args ? ` ${args}` : ""} — SourceMod plugin command (simulated; not sent to a game server)`
      );
      return { ok: true };
    }

    // —— cvar-like: name [value…] (not general commands like say / bind actions) ——
    const entry = d?.getEntry?.(cmd) || null;
    const isCvarEntry =
      entry?.kind === "cvar" ||
      !!(d?.isCustomCvar?.(cmd)) ||
      state.cvars[cmd] != null;
    const prefixCvar =
      parts.length >= 2 &&
      looksLikeCvarAssign(cmd, d) &&
      (!entry || entry.kind === "cvar");

    if (isCvarEntry || prefixCvar) {
      return runCvarAssign(cmd, cmdRaw, parts, entry, d);
    }

    // Known command with no special handler — acknowledge
    const classified = d?.classifyToken?.(cmd, aliasSet());
    if (classified?.ok) {
      const rest = parts
        .slice(1)
        .map((p) => api.stripQuotes(p))
        .join(" ");
      const note = entry?.desc ? ` — ${entry.desc}` : classified.badge ? ` (${classified.badge})` : "";
      append("ok", `${cmdRaw}${rest ? ` ${rest}` : ""}${note}`);
      if (entry && d?.isCheatEntry?.(entry)) {
        append("warn", "Note: cheat / sv_cheats-gated (simulated).");
      }
      return { ok: true };
    }

    // Bare assign for unknown-but-cvar-shaped tokens (cl_*, sv_*, …)
    if (parts.length >= 2 && looksLikeCvarAssign(cmd, d)) {
      return runCvarAssign(cmd, cmdRaw, parts, entry, d);
    }

    // Unknown
    const tip = d?.suggestTypo?.(cmd);
    if (tip) {
      append("warn", `Unknown command "${cmdRaw}" (did you mean "${tip}"?)`);
    } else {
      append("warn", `Unknown command "${cmdRaw}"`);
    }
    return { ok: false, unknown: true };
  }

  function looksLikeCvarAssign(cmd, d) {
    if (!cmd || cmd.length < 2) return false;
    if (d?.isKnownCommand?.(cmd)) return true;
    if (d?.getEntry?.(cmd)) return true;
    // Common Source prefixes
    return /^(cl_|sv_|mp_|tf_|r_|mat_|host_|fps_|net_|voice_|snd_|dsp_|hud_|fov_)/i.test(cmd);
  }

  function runCvarAssign(cmd, cmdRaw, parts, entry, d) {
    if (parts.length === 1) {
      const cur = state.cvars[cmd] ?? entry?.args ?? "(default / unset in sim)";
      append("out", `"${cmdRaw}" = "${cur}"`);
      if (entry?.desc) append("info", entry.desc);
      if (entry && d?.isCheatEntry?.(entry)) {
        append("warn", "Cheat-flagged cvar (may require sv_cheats 1).");
      }
      return { ok: true };
    }
    const value = api.stripQuotes(parts.slice(1).join(" "));
    state.cvars[cmd] = value;
    const known = entry ? "known" : "tracked";
    let msg = `${cmdRaw} = "${value}" (${known})`;
    if (entry && d?.isCheatEntry?.(entry)) msg += " [cheat]";
    append("ok", msg);
    if (entry?.desc && entry.kind === "cvar") {
      /* keep quiet after assign — denser console */
    }
    notify();
    return { ok: true };
  }

  /**
   * @param {string} fileArg
   * @param {{ depth: number, stack: string[], expandAlias: boolean, fromExec?: string }} ctx
   */
  function runExec(fileArg, ctx) {
    const d = api.getDict?.() || null;
    const key = d?.normalizeExecLookupKey
      ? d.normalizeExecLookupKey(fileArg)
      : String(fileArg || "")
          .replace(/\\/g, "/")
          .replace(/^\/+/, "")
          .replace(/\.cfg$/i, "")
          .toLowerCase();

    if (!key) {
      append("err", "Usage: exec <file.cfg>");
      return { ok: false };
    }

    if (ctx.depth >= maxExecDepth) {
      append("err", `exec aborted: max depth (${maxExecDepth})`);
      return { ok: false };
    }

    if (ctx.stack.includes(key)) {
      append("err", `exec cycle detected: ${[...ctx.stack, key].join(" → ")}`);
      return { ok: false };
    }

    const resolved = resolveExecTarget(fileArg);
    if (!resolved) {
      append("err", `Can't exec ${fileArg} — file not found in VFS`);
      return { ok: false };
    }

    const label = resolved.path || fileArg;
    append("sys", `exec ${fileArg} → ${label}`);
    const nextStack = [...ctx.stack, key];
    const text = String(resolved.content ?? "");
    const lines = text.split(/\r?\n/);
    for (const raw of lines) {
      const t = raw.trim();
      if (!t) continue;
      runLine(raw, {
        echoInput: false,
        fromExec: label.replace(/^\//, ""),
        depth: ctx.depth + 1,
        stack: nextStack,
        expandAlias: true,
      });
    }
    append("sys", `// finished exec ${label}`);
    return { ok: true };
  }

  /**
   * Run a whole cfg text (Run file / batch).
   * @param {string} text
   * @param {{ label?: string, reset?: boolean }} [opts]
   */
  function runText(text, opts = {}) {
    const label = opts.label || "file";
    if (opts.reset) {
      state = emptyState();
      aliasOrder = [];
      pressed = new Set();
    }
    append("sys", `—— Run ${label} ——`);
    const lines = String(text ?? "").split(/\r?\n/);
    let cmds = 0;
    for (const raw of lines) {
      const t = raw.trim();
      if (!t) continue;
      if (t.startsWith("//")) {
        runLine(raw, { echoInput: false, fromExec: label, depth: 0, stack: [] });
        continue;
      }
      cmds += 1;
      runLine(raw, { echoInput: true, fromExec: label, depth: 0, stack: [label.toLowerCase()] });
    }
    append(
      "sys",
      `—— Done (${cmds} lines) · binds ${Object.keys(state.binds).length} · aliases ${Object.keys(state.aliases).length} · cvars ${Object.keys(state.cvars).length} ——`
    );
    notify();
    return getState();
  }

  /** Interactive Enter: record history + run. */
  function submit(raw) {
    const line = String(raw ?? "");
    pushHistory(line);
    return runLine(line, { echoInput: true, depth: 0, stack: [], expandAlias: true });
  }

  // Welcome line
  append("sys", "Jump HUB console simulator — dry-run only (does not launch TF2).");
  append(
    "info",
    "bind · unbind · alias · exec · echo · wait · toggle · incrementvar · multvar · setinfo · clear · find · help · +/− pairs · ↑↓ history · Run file"
  );

  return {
    submit,
    runLine,
    runText,
    runExec: (fileArg) => runExec(fileArg, { depth: 0, stack: [], expandAlias: true }),
    clearLog,
    resetState,
    getState,
    getLog,
    getHistory,
    historyUp,
    historyDown,
    onChange,
    append,
  };
}
