/* Jump HUB — logic-driven CFG lint ruleset
 *
 * Structured rules (id / severity / message / optional fix) grounded in:
 * - Curated JumpHubCfgDict (mastercomfig cvarlist+strcmds mirror + Wayback Valve wiki descs)
 * - Source engine ConVar conventions (FCVAR_CHEAT → sv_cheats) from source-sdk-2013 iconvar.h
 * - TF2 / jump scripting norms (exec paths with .cfg endings, wait disabled on many servers)
 * - mastercomfig networking guidance (interp sensitivity) where explicitly documented
 *
 * Valve Developer Wiki live list is often Anubis-blocked; this module does not claim a live scrape.
 * Uploaded tf2_src tree listing was used only as structural context (engine/game layout), not as a cvar dump.
 */

import { JumpHubCfgDict } from "../data/dict.js";
import {
  consoleArityIssue,
  getConsoleScriptBehavior,
  releasePairName,
} from "./console-script";

/**
 * @typedef {"error"|"warning"|"info"} LintSeverity
 * @typedef {"comfig"|"source"|"tf2"|"jarconfig"|"jumphub"} RuleSource
 *
 * @typedef {object} LintRuleDef
 * @property {string} id
 * @property {LintSeverity} severity
 * @property {string} message
 * @property {RuleSource|RuleSource[]} source
 * @property {string} [category]
 * @property {string} [docs]
 */

/** @type {Record<string, LintRuleDef>} */
export const LINT_RULES = {
  "typo-command": {
    id: "typo-command",
    severity: "error",
    message: 'Did you mean "{tip}"?',
    source: ["tf2", "comfig"],
    category: "unknown",
    docs: "https://docs.comfig.app/latest/tf2/",
  },
  "unknown-command": {
    id: "unknown-command",
    severity: "warning",
    message:
      'Unknown / unlisted name "{name}" (not a known command, cvar, alias, or setinfo cvar)',
    source: ["tf2", "comfig"],
    category: "unknown",
    docs: "https://docs.comfig.app/latest/tf2/cvarlist_win/",
  },
  "library-alias": {
    id: "library-alias",
    severity: "info",
    message:
      'Library alias "{name}" — available in Library → Aliases (not defined in this file)',
    source: "jumphub",
    category: "library",
  },
  "incomplete-bind": {
    id: "incomplete-bind",
    severity: "error",
    message: "bind needs a key",
    source: "source",
    category: "bind",
  },
  "empty-bind-key": {
    id: "empty-bind-key",
    severity: "error",
    message: "Empty bind key",
    source: "source",
    category: "bind",
  },
  "suspicious-bind-key": {
    id: "suspicious-bind-key",
    severity: "warning",
    message: 'Suspicious key token "{key}"',
    source: "tf2",
    category: "bind",
  },
  "incomplete-bind-action": {
    id: "incomplete-bind-action",
    severity: "error",
    message: "Empty bind — missing command",
    source: "source",
    category: "bind",
  },
  "empty-bind-action": {
    id: "empty-bind-action",
    severity: "error",
    message: "Empty bind action",
    source: "source",
    category: "bind",
  },
  "quoted-bind-key": {
    id: "quoted-bind-key",
    severity: "info",
    message: 'Unquote bind key {key} (convention: bind KEY "action")',
    source: ["jumphub", "jarconfig"],
    category: "quotes",
    docs: "https://github.com/JarateKing/jarconfig/blob/master/docs/conventions.md",
  },
  "unknown-bind-action": {
    id: "unknown-bind-action",
    severity: "warning",
    message:
      'Unlisted name in bind: "{name}" (not a known command, cvar, or alias)',
    source: ["tf2", "comfig"],
    category: "bind",
  },
  "bind-action-typo": {
    id: "bind-action-typo",
    severity: "warning",
    message: 'In bind: did you mean "{tip}"?',
    source: ["tf2", "comfig"],
    category: "bind",
  },
  "bind-library-alias": {
    id: "bind-library-alias",
    severity: "info",
    message:
      'Library alias "{name}" — not defined in this file; insert from Library → Aliases',
    source: "jumphub",
    category: "library",
  },
  "duplicate-bind": {
    id: "duplicate-bind",
    severity: "info",
    message: 'Rebinds "{key}" (earlier bind on this file)',
    source: "source",
    category: "bind",
  },
  "incomplete-unbind": {
    id: "incomplete-unbind",
    severity: "error",
    message: "unbind needs a key",
    source: "source",
    category: "bind",
  },
  "incomplete-alias": {
    id: "incomplete-alias",
    severity: "error",
    message: "alias needs a name",
    source: "source",
    category: "alias",
  },
  "incomplete-alias-body": {
    id: "incomplete-alias-body",
    severity: "info",
    message:
      'alias "{name}" with no body clears the alias (console: same as alias {name} "")',
    source: ["source", "jarconfig"],
    category: "alias",
  },
  "alias-plus-pair": {
    id: "alias-plus-pair",
    severity: "info",
    message:
      'Tip: define alias {release} for key-release (bind +name / -name pair)',
    source: "source",
    category: "alias",
  },
  "incomplete-toggle": {
    id: "incomplete-toggle",
    severity: "error",
    message: "Usage: {usage}",
    source: "source",
    category: "scripting",
  },
  "incomplete-incrementvar": {
    id: "incomplete-incrementvar",
    severity: "error",
    message: "Usage: {usage}",
    source: "source",
    category: "scripting",
  },
  "incomplete-multvar": {
    id: "incomplete-multvar",
    severity: "error",
    message: "Usage: {usage}",
    source: "source",
    category: "scripting",
  },
  "incomplete-find": {
    id: "incomplete-find",
    severity: "error",
    message: "Usage: {usage}",
    source: "source",
    category: "scripting",
  },
  "incomplete-console-cmd": {
    id: "incomplete-console-cmd",
    severity: "error",
    message: "Usage: {usage}",
    source: "source",
    category: "scripting",
  },
  "quoted-alias-name": {
    id: "quoted-alias-name",
    severity: "info",
    message: "Convention: don't quote alias names (quote the body)",
    source: "jarconfig",
    category: "quotes",
    docs: "https://github.com/JarateKing/jarconfig/blob/master/docs/conventions.md",
  },
  "unquoted-alias-body": {
    id: "unquoted-alias-body",
    severity: "info",
    message: "Convention: quote alias bodies (esp. with spaces or ;)",
    source: "jarconfig",
    category: "quotes",
  },
  "empty-alias-body": {
    id: "empty-alias-body",
    severity: "info",
    message: "Empty alias body — locking / null stub",
    source: "jarconfig",
    category: "alias",
  },
  "incomplete-exec": {
    id: "incomplete-exec",
    severity: "error",
    message: "{cmd} needs a filename",
    source: "source",
    category: "exec",
  },
  "exec-cfg-prefix": {
    id: "exec-cfg-prefix",
    severity: "info",
    message: "Paths are relative to cfg/ — omit leading cfg/",
    source: "source",
    category: "exec",
  },
  "exec-missing-vfs": {
    id: "exec-missing-vfs",
    severity: "warning",
    message: 'exec target "{file}" not found in VFS',
    source: "jumphub",
    category: "exec",
  },
  "exec-prefer-ending": {
    id: "exec-prefer-ending",
    severity: "info",
    message: 'Prefer file ending in exec: "{suggested}" (TF2 accepts bare names; Jump HUB VFS uses .cfg/.txt)',
    source: ["tf2", "jumphub"],
    category: "exec",
  },
  "exec-odd-extension": {
    id: "exec-odd-extension",
    severity: "warning",
    message: 'Unusual exec extension "{ext}" — TF2 cfg scripts normally use .cfg (or .txt for text configs)',
    source: "tf2",
    category: "exec",
  },
  "setinfo-incomplete": {
    id: "setinfo-incomplete",
    severity: "error",
    message: "setinfo needs a name (custom userinfo cvar)",
    source: "source",
    category: "setinfo",
  },
  "setinfo-addcond": {
    id: "setinfo-addcond",
    severity: "error",
    message: "setinfo addcond breaks addcond — don't do this",
    source: "tf2",
    category: "setinfo",
  },
  "setinfo-plusminus": {
    id: "setinfo-plusminus",
    severity: "warning",
    message: "setinfo names can't use +/- (document in description instead)",
    source: "source",
    category: "setinfo",
  },
  "setinfo-suspicious-name": {
    id: "setinfo-suspicious-name",
    severity: "warning",
    message: "Suspicious setinfo name (use letters/digits/underscore)",
    source: "source",
    category: "setinfo",
  },
  "setinfo-custom": {
    id: "setinfo-custom",
    severity: "info",
    message: "Custom setinfo cvar (tracked in Jump HUB library)",
    source: "jumphub",
    category: "setinfo",
  },
  "setinfo-missing-value": {
    id: "setinfo-missing-value",
    severity: "info",
    message: 'setinfo usually needs a value (e.g. setinfo name "1")',
    source: "source",
    category: "setinfo",
  },
  "sv-cheats-blocked": {
    id: "sv-cheats-blocked",
    severity: "warning",
    message: "sv_cheats — may be blocked on servers",
    source: ["source", "tf2"],
    category: "cheats",
    docs: "https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/public/tier1/iconvar.h",
  },
  "cheat-requires-sv-cheats": {
    id: "cheat-requires-sv-cheats",
    severity: "warning",
    message:
      '"{name}" is cheat-flagged (FCVAR_CHEAT / dict) — needs sv_cheats 1 (often blocked on multiplayer)',
    source: ["source", "comfig"],
    category: "cheats",
    docs: "https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/public/tier1/iconvar.h",
  },
  "wait-multiplayer": {
    id: "wait-multiplayer",
    severity: "info",
    message:
      "wait is often disabled on multiplayer / jump servers (sv_allow_wait_command)",
    source: ["source", "tf2"],
    category: "scripting",
  },
  "interp-zero": {
    id: "interp-zero",
    severity: "warning",
    message:
      "cl_interp 0 is dangerously low — mastercomfig warns against undervaluing interp (hitreg / networking errors)",
    source: "comfig",
    category: "network",
    docs: "https://docs.comfig.app/latest/next_steps/quick_fixes/",
  },
  "interp-very-low": {
    id: "interp-very-low",
    severity: "info",
    message:
      "Very low cl_interp — sensitive networking setting; prefer mastercomfig snapshot_buffer modules unless you know the trade-offs",
    source: "comfig",
    category: "network",
    docs: "https://docs.comfig.app/latest/customization/modules/",
  },
  "escaped-quotes": {
    id: "escaped-quotes",
    severity: "warning",
    message:
      "Unbalanced quotes on this line — Source strings use \"…\" with \\\" for inner quotes",
    source: "source",
    category: "quotes",
  },
  "double-wrapped-quotes": {
    id: "double-wrapped-quotes",
    severity: "info",
    message:
      "Double-wrapped quotes detected — prefer a single pair of quotes around the action/body",
    source: ["source", "jumphub"],
    category: "quotes",
  },
};

const MAX_ANNOTATIONS = 250;

/**
 * @param {string} template
 * @param {Record<string, string|number>} vars
 */
function formatMsg(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] == null ? "" : String(vars[k])
  );
}

/**
 * @param {LintRuleDef|undefined} rule
 * @param {Record<string, string|number>} [vars]
 */
function ruleMessage(rule, vars) {
  if (!rule) return "";
  return formatMsg(rule.message, vars || {});
}

/**
 * Create a lint engine bound to host helpers (tokenize / format / known-check).
 * Keeps tokenization in cfg.js to avoid drift; rules stay declarative here.
 *
 * @param {{
 *   tokenizeLine: (raw: string) => { empty: boolean, parts: Array<{text:string,start:number,end:number}>, cmd: string },
 *   stripQuotes: (s: string) => string,
 *   splitCfgCommands: (raw: string) => string[],
 *   formatBindLine: (key: string, action: string) => string,
 *   formatAliasLine: (name: string, body: string) => string,
 *   isCommandKnown: (name: string, localAliases: Set<string>) => boolean,
 *   getDict?: () => typeof JumpHubCfgDict | null,
 * }} api
 */
export function createLintEngine(api) {
  const Dict = () =>
    (typeof api.getDict === "function" ? api.getDict() : null) || JumpHubCfgDict || null;

  /**
   * @param {string} text
   * @param {{ vfsFiles?: string[] }} [ctx]
   */
  function lint(text, ctx) {
    const d = Dict();
    const lines = String(text || "").split(/\r?\n/);
    /** @type {Array<object>} */
    const annotations = [];
    const localAliases = new Set();
    const localSetinfo = d?.collectSetinfoFromText
      ? d.collectSetinfoFromText(text)
      : new Set();
    const binds = Object.create(null);
    const vfsFiles = Array.isArray(ctx?.vfsFiles) ? ctx.vfsFiles : null;

    const mark = (lineNo, fromCh, toCh, ruleId, vars, extra = null) => {
      if (annotations.length >= MAX_ANNOTATIONS) return;
      const rule = LINT_RULES[ruleId];
      if (!rule) return;
      const message = ruleMessage(rule, vars);
      const source = Array.isArray(rule.source) ? rule.source.join("+") : rule.source;
      annotations.push({
        from: { line: lineNo, ch: fromCh },
        to: { line: lineNo, ch: Math.max(fromCh + 1, toCh) },
        message,
        severity: rule.severity || "warning",
        ruleId: rule.id,
        source,
        category: rule.category || "",
        ...(extra && typeof extra === "object" ? extra : {}),
      });
    };

    // Pass 1: aliases + whether sv_cheats is enabled in-file
    let cheatsEnabled = false;
    lines.forEach((raw) => {
      const tok = api.tokenizeLine(raw);
      if (tok.empty) return;
      if (tok.cmd === "alias" && tok.parts[1]) {
        localAliases.add(api.stripQuotes(tok.parts[1].text).toLowerCase());
      }
      if (tok.cmd === "sv_cheats" && tok.parts[1]) {
        const v = api.stripQuotes(tok.parts[1].text).toLowerCase();
        if (v === "1" || v === "true" || v === "on") cheatsEnabled = true;
        if (v === "0" || v === "false" || v === "off") cheatsEnabled = false;
      }
    });

    // Pass 2: per-line rules
    for (let i = 0; i < lines.length; i += 1) {
      if (annotations.length >= MAX_ANNOTATIONS) break;
      const raw = lines[i];
      const tok = api.tokenizeLine(raw);
      if (tok.empty) continue;
      const { parts, cmd } = tok;
      const lineNo = i;
      const head = parts[0];
      if (!head) continue;

      // Unbalanced quotes on the code portion (outside // comments already stripped by tokenizer)
      {
        let q = 0;
        let escaped = false;
        for (let ci = 0; ci < raw.length; ci += 1) {
          const c = raw[ci];
          if (escaped) {
            escaped = false;
            continue;
          }
          if (c === "\\") {
            escaped = true;
            continue;
          }
          if (c === "/" && raw[ci + 1] === "/" && q % 2 === 0) break;
          if (c === '"') q += 1;
        }
        if (q % 2 !== 0) {
          mark(lineNo, head.start, head.end, "escaped-quotes", {});
        }
      }

      // Double-wrapped quotes: ""foo"" or bind KEY ""+rj""
      if (/""[^"]+""/.test(raw) && !raw.trimStart().startsWith("//")) {
        const m = raw.match(/""[^"]+""/);
        if (m && m.index != null) {
          mark(lineNo, m.index, m.index + m[0].length, "double-wrapped-quotes", {});
        }
      }

      // Typo on head command
      if (d?.suggestTypo && !api.isCommandKnown(cmd, localAliases)) {
        const tip = d.suggestTypo(cmd);
        if (tip) {
          mark(lineNo, head.start, head.end, "typo-command", { tip }, {
            fix: {
              label: `Use ${tip}`,
              type: "replace-line",
              line: lineNo,
              text: raw.slice(0, head.start) + tip + raw.slice(head.end),
            },
          });
        }
      }

      if (cmd === "bind") {
        if (parts.length < 2) {
          mark(lineNo, head.start, head.end, "incomplete-bind", {});
          continue;
        }
        const keyTok = parts[1];
        const key = api.stripQuotes(keyTok.text);
        if (!key) {
          mark(lineNo, keyTok.start, keyTok.end, "empty-bind-key", {});
        } else if (d?.isPlausibleKey && !d.isPlausibleKey(key)) {
          mark(lineNo, keyTok.start, keyTok.end, "suspicious-bind-key", { key });
        }
        if (/^".*"$/.test(keyTok.text) && key) {
          const actionRaw = parts.length >= 3
            ? parts.slice(2).map((p) => p.text).join(" ")
            : "";
          mark(lineNo, keyTok.start, keyTok.end, "quoted-bind-key", { key }, {
            fix: actionRaw
              ? {
                  label: "Unquote key",
                  type: "replace-line",
                  line: lineNo,
                  text: api.formatBindLine(key, api.stripQuotes(actionRaw)),
                }
              : null,
          });
        }
        if (parts.length < 3) {
          const at = parts[1] ? parts[1].end : head.end;
          mark(lineNo, at, Math.max(at + 1, raw.length), "incomplete-bind-action", {});
        } else {
          const actionRaw = parts.slice(2).map((p) => p.text).join(" ");
          const action = api.stripQuotes(actionRaw);
          if (!action) {
            mark(
              lineNo,
              parts[2].start,
              parts[parts.length - 1].end,
              "empty-bind-action",
              {}
            );
          } else {
            api.splitCfgCommands(action).forEach((chunk) => {
              const c = chunk.trim();
              if (!c) return;
              const cParts = c.match(/"(?:\\.|[^"\\])*"|[^\s"]+/g) || [];
              const cHead = api.stripQuotes(cParts[0] || "");
              if (!cHead) return;
              const clow = cHead.toLowerCase();
              if (!api.isCommandKnown(clow, localAliases)) {
                const classified = d?.classifyToken?.(clow, localAliases);
                const tip = d?.suggestTypo?.(clow) || null;
                if (classified?.source === "library") {
                  const body = d?.formatAliasInsert?.(cHead) || "";
                  mark(
                    lineNo,
                    parts[2].start,
                    parts[parts.length - 1].end,
                    "bind-library-alias",
                    { name: cHead },
                    body
                      ? { fix: { label: "Insert from Library", type: "append", text: body } }
                      : { libCreate: { type: "alias", name: cHead } }
                  );
                } else if (tip) {
                  mark(
                    lineNo,
                    parts[2].start,
                    parts[parts.length - 1].end,
                    "bind-action-typo",
                    { tip },
                    {
                      fix: {
                        label: `Use ${tip}`,
                        type: "replace-line",
                        line: lineNo,
                        text: api.formatBindLine(
                          key,
                          action.replace(
                            new RegExp(
                              `^${cHead.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
                              "i"
                            ),
                            tip
                          )
                        ),
                      },
                    }
                  );
                } else {
                  mark(
                    lineNo,
                    parts[2].start,
                    parts[parts.length - 1].end,
                    "unknown-bind-action",
                    { name: cHead },
                    { libCreate: { type: "alias", name: cHead } }
                  );
                }
              } else {
                // Cheat inside bind action
                maybeMarkCheat(d, clow, lineNo, parts[2].start, parts[parts.length - 1].end, cheatsEnabled, mark);
              }
            });
          }
          const keyLow = key.toLowerCase();
          if (key && binds[keyLow]) {
            mark(lineNo, keyTok.start, keyTok.end, "duplicate-bind", { key });
          }
          if (key) binds[keyLow] = action;
        }
        continue;
      }

      if (cmd === "unbind") {
        if (parts.length < 2) {
          mark(lineNo, head.start, head.end, "incomplete-unbind", {});
        } else if (d?.isPlausibleKey && !d.isPlausibleKey(api.stripQuotes(parts[1].text))) {
          mark(
            lineNo,
            parts[1].start,
            parts[1].end,
            "suspicious-bind-key",
            { key: api.stripQuotes(parts[1].text) }
          );
        }
        continue;
      }

      if (cmd === "alias") {
        if (parts.length < 2) {
          mark(lineNo, head.start, head.end, "incomplete-alias", {});
          continue;
        }
        const nameTok = parts[1];
        const aliasName = api.stripQuotes(nameTok.text);
        if (/^".*"$/.test(nameTok.text)) {
          const bodyRaw = parts.slice(2).map((p) => p.text).join(" ");
          mark(lineNo, nameTok.start, nameTok.end, "quoted-alias-name", {}, {
            fix:
              parts.length >= 3
                ? {
                    label: "Fix quotes",
                    type: "replace-line",
                    line: lineNo,
                    text: api.formatAliasLine(
                      aliasName,
                      api.stripQuotes(bodyRaw)
                    ),
                  }
                : null,
          });
        }
        const bodyRaw = parts.slice(2).map((p) => p.text).join(" ");
        // Console/wiki: name-only clears — valid (not an error).
        if (parts.length < 3) {
          mark(lineNo, nameTok.start, nameTok.end, "incomplete-alias-body", {
            name: aliasName,
          });
        } else if (!api.stripQuotes(bodyRaw)) {
          mark(
            lineNo,
            parts[2].start,
            parts[parts.length - 1].end,
            "empty-alias-body",
            {}
          );
        } else if (
          !/^".*"$/.test(bodyRaw.trim()) &&
          /[\s;]/.test(api.stripQuotes(bodyRaw))
        ) {
          mark(
            lineNo,
            parts[2].start,
            parts[parts.length - 1].end,
            "unquoted-alias-body",
            {},
            {
              fix: {
                label: "Quote body",
                type: "replace-line",
                line: lineNo,
                text: api.formatAliasLine(
                  aliasName,
                  api.stripQuotes(bodyRaw)
                ),
              },
            }
          );
        }
        // +/- pair tip (console sim + wiki bind syntax)
        const release = releasePairName(aliasName);
        if (
          release &&
          getConsoleScriptBehavior("alias")?.plusPairTip &&
          !localAliases.has(release.toLowerCase())
        ) {
          mark(lineNo, nameTok.start, nameTok.end, "alias-plus-pair", {
            release,
          });
        }
        continue;
      }

      if (cmd === "exec" || cmd === "exec_background") {
        if (parts.length < 2) {
          mark(lineNo, head.start, head.end, "incomplete-exec", { cmd });
          continue;
        }
        const fileTok = parts[1];
        const file = api.stripQuotes(fileTok.text);
        if (/^\/?cfg\//i.test(file)) {
          mark(lineNo, fileTok.start, fileTok.end, "exec-cfg-prefix", {});
        }
        // Odd extensions (not .cfg / .txt / no extension)
        const extMatch = file.match(/\.([A-Za-z0-9]+)$/);
        if (extMatch) {
          const ext = extMatch[1].toLowerCase();
          if (ext !== "cfg" && ext !== "txt") {
            mark(lineNo, fileTok.start, fileTok.end, "exec-odd-extension", { ext: `.${ext}` });
          }
        } else if (file && !file.includes(".")) {
          // Bare name — prefer explicit .cfg when a matching VFS target exists
          const suggested = `${file}.cfg`;
          if (
            vfsFiles &&
            d?.execArgExistsInVfs &&
            d.execArgExistsInVfs(suggested, vfsFiles)
          ) {
            mark(
              lineNo,
              fileTok.start,
              fileTok.end,
              "exec-prefer-ending",
              { suggested },
              {
                fix: {
                  label: `Use ${suggested}`,
                  type: "replace-line",
                  line: lineNo,
                  text: `${cmd} ${d.formatExecArg ? d.formatExecArg(suggested) : suggested}`,
                },
              }
            );
          }
        }
        if (vfsFiles && file && d?.execArgExistsInVfs && !d.execArgExistsInVfs(file, vfsFiles)) {
          mark(lineNo, fileTok.start, fileTok.end, "exec-missing-vfs", { file });
        }
        continue;
      }

      if (cmd === "setinfo") {
        if (parts.length < 2) {
          mark(lineNo, head.start, head.end, "setinfo-incomplete", {});
        } else {
          const infoName = api.stripQuotes(parts[1].text);
          const infoLow = infoName.toLowerCase();
          if (infoLow === "addcond") {
            mark(lineNo, parts[1].start, parts[1].end, "setinfo-addcond", {});
          } else if (infoName.startsWith("+") || infoName.startsWith("-")) {
            mark(lineNo, parts[1].start, parts[1].end, "setinfo-plusminus", {});
          } else if (d?.isValidCustomCvarName && !d.isValidCustomCvarName(infoName)) {
            mark(lineNo, parts[1].start, parts[1].end, "setinfo-suspicious-name", {});
          } else if (d?.isCustomCvar?.(infoLow)) {
            mark(lineNo, parts[1].start, parts[1].end, "setinfo-custom", {});
          }
          if (parts.length < 3) {
            mark(
              lineNo,
              parts[1].end,
              Math.max(parts[1].end + 1, raw.length),
              "setinfo-missing-value",
              {}
            );
          }
        }
      }

      if (cmd === "sv_cheats") {
        mark(lineNo, head.start, head.end, "sv-cheats-blocked", {});
      }

      if (cmd === "wait") {
        mark(lineNo, head.start, head.end, "wait-multiplayer", {});
      }

      // Console-aligned arity (toggle / incrementvar / multvar / find / unbind…)
      // Skip cmds that already have dedicated incomplete-* handlers above.
      if (
        cmd === "toggle" ||
        cmd === "incrementvar" ||
        cmd === "multvar" ||
        cmd === "find"
      ) {
        const arity = consoleArityIssue(cmd, parts.length);
        if (arity) {
          const ruleId =
            cmd === "toggle"
              ? "incomplete-toggle"
              : cmd === "incrementvar"
                ? "incomplete-incrementvar"
                : cmd === "multvar"
                  ? "incomplete-multvar"
                  : cmd === "find"
                    ? "incomplete-find"
                    : "incomplete-console-cmd";
          mark(lineNo, head.start, head.end, ruleId, { usage: arity.usage });
        }
      }

      // Interp guidance (comfig) — only when clearly setting low values
      if (cmd === "cl_interp" && parts[1]) {
        const num = parseFloat(api.stripQuotes(parts[1].text));
        if (!Number.isNaN(num)) {
          if (num === 0) {
            mark(lineNo, head.start, parts[1].end, "interp-zero", {});
          } else if (num > 0 && num < 0.015) {
            mark(lineNo, head.start, parts[1].end, "interp-very-low", {});
          }
        }
      }

      // Cheat-flagged top-level command/cvar without sv_cheats noted on
      maybeMarkCheat(d, cmd, lineNo, head.start, head.end, cheatsEnabled, mark);

      // Unknown top-level token
      if (
        !api.isCommandKnown(cmd, localAliases) &&
        !localSetinfo.has(cmd) &&
        !cmd.startsWith("//")
      ) {
        const classified = d?.classifyToken?.(cmd, localAliases);
        const tip = d?.suggestTypo?.(cmd) || null;
        if (classified?.source === "library") {
          const body = d?.formatAliasInsert?.(cmd) || "";
          mark(lineNo, head.start, head.end, "library-alias", { name: cmd }, body
            ? { fix: { label: "Insert from Library", type: "append", text: body } }
            : { libCreate: { type: "alias", name: cmd } });
        } else if (!tip) {
          const libType =
            classified?.source === "custom" || classified?.badge === "Custom"
              ? "cvars"
              : classified?.source === "pack" || classified?.badge === "Pack"
                ? "cmds"
                : "alias";
          mark(lineNo, head.start, head.end, "unknown-command", { name: cmd }, {
            libCreate: { type: libType, name: cmd },
          });
        }
      }
    }

    return annotations;
  }

  return { lint, rules: LINT_RULES };
}

/**
 * @param {typeof JumpHubCfgDict | null} d
 * @param {string} nameLow
 * @param {number} lineNo
 * @param {number} from
 * @param {number} to
 * @param {boolean} cheatsEnabled
 * @param {Function} mark
 */
function maybeMarkCheat(d, nameLow, lineNo, from, to, cheatsEnabled, mark) {
  if (!d || cheatsEnabled) return;
  if (!nameLow || nameLow === "sv_cheats") return;
  const entry = d.getEntry?.(nameLow);
  if (!entry) return;
  if (typeof d.isCheatEntry === "function" ? d.isCheatEntry(entry) : false) {
    mark(lineNo, from, to, "cheat-requires-sv-cheats", { name: entry.name || nameLow });
  }
}

/** Flat list for docs / UI. */
export function listLintRules() {
  return Object.values(LINT_RULES);
}

if (typeof window !== "undefined") {
  window.JumpHubCfgLintRules = { LINT_RULES, createLintEngine, listLintRules };
}
