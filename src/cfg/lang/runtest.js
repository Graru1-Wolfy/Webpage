/* Jump HUB CFG — Runtest dry-run report */
import { JumpHubCfgDict } from "../data";
import { stripQuotes } from "./format";
import {
  describeAction,
  describeToken,
  tokenizeLine,
  isCommandKnown,
} from "./parse";

const Dict = () => JumpHubCfgDict || null;

let _lintCfgText = (_text, _ctx) => [];
export function setRuntestLint(fn) {
  _lintCfgText = typeof fn === "function" ? fn : () => [];
}

function runtest(text, ctx) {
  const lines = text.split(/\r?\n/);
  const binds = {};
  const aliases = {};
  const issues = [];
  let cmds = 0;
  const lint = _lintCfgText(text, ctx);
  const localAliasSet = new Set();

  lines.forEach((raw, i) => {
    const tok = tokenizeLine(raw);
    if (tok.empty) return;
    cmds += 1;
    const parts = tok.parts.map((p) => p.text);
    const cmd = tok.cmd;

    if (cmd === "bind" && parts.length >= 3) {
      const key = stripQuotes(parts[1]);
      const action = stripQuotes(parts.slice(2).join(" "));
      if (binds[key]) issues.push(`L${i + 1}: rebind "${key}" (was ${binds[key]})`);
      binds[key] = action;
    } else if (cmd === "alias" && parts.length >= 3) {
      const name = stripQuotes(parts[1]);
      aliases[name] = stripQuotes(parts.slice(2).join(" "));
      localAliasSet.add(name.toLowerCase());
    } else if (cmd === "sv_cheats") {
      issues.push(`L${i + 1}: sv_cheats — may be blocked on servers`);
    } else if (cmd && !isCommandKnown(cmd, localAliasSet)) {
      const tip = Dict()?.suggestTypo?.(cmd);
      issues.push(tip
        ? `L${i + 1}: unknown name "${cmd}" (did you mean "${tip}"?)`
        : `L${i + 1}: unknown/unlisted name "${cmd}"`);
    }
  });

  lint.forEach((a) => {
    if (a.severity !== "error") return;
    let lineNo = 1;
    if (a.from && typeof a.from === "object" && typeof a.from.line === "number") {
      lineNo = a.from.line + 1;
    } else if (typeof a.from === "number") {
      lineNo = String(text || "").slice(0, a.from).split(/\r?\n/).length;
    }
    const msg = `L${lineNo}: ${a.message}`;
    if (!issues.includes(msg)) issues.push(msg);
  });

  const bindList = Object.entries(binds)
    .map(([k, v]) => {
      const desc = describeAction(v, aliases);
      return `  ${k} → ${v} — ${desc}`;
    })
    .join("\n");

  const aliasList = Object.entries(aliases)
    .map(([k, v]) => {
      const desc = describeToken(k, aliases);
      return `  ${k} = ${v} — ${desc}`;
    })
    .join("\n");

  const hasLintError = (lint || []).some((a) => a.severity === "error");
  const level = hasLintError || issues.length ? "warn" : "ok";
  const report = [
    `Runtest dry-run — ${cmds} commands, ${Object.keys(binds).length} binds, ${Object.keys(aliases).length} aliases`,
    "",
    "Resolved binds:",
    bindList || "  (none)",
    "",
    "Aliases:",
    aliasList || "  (none)",
    "",
    issues.length ? `Flags (${issues.length}):\n` + issues.map((x) => `  • ${x}`).join("\n") : "No flags.",
    "",
    "Note: does not execute in TF2.",
  ].join("\n");

  return { report, level, binds, aliases, issues, lint };
}

export { runtest };
