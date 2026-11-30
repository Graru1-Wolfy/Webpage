/**
 * Console-aligned scripting semantics (lint + hints).
 * Port of src/cfg/lang/console-script.js — no second command catalog.
 */

export type HintMode =
  | "cvar-arg"
  | "wait-arg"
  | "find-arg"
  | "help-arg"
  | "key"
  | "exec-file"
  | "setinfo-name"
  | "alias-body"
  | "bind-action"
  | "echo-text"
  | "command";

export type ConsoleScriptBehavior = {
  minParts?: number;
  usage?: string;
  hintMode?: HintMode;
  snippetKind?: "toggle-values" | "minmax-delta" | "minmax-factor";
  nameOnlyClears?: boolean;
  plusPairTip?: boolean;
};

export const CONSOLE_SCRIPT_BEHAVIOR: Record<string, ConsoleScriptBehavior> = {
  alias: {
    nameOnlyClears: true,
    plusPairTip: true,
    usage: 'alias <name> ["<commands>"]',
  },
  bind: {
    usage: 'bind <key> ["<command>"]',
    hintMode: "key",
  },
  unbind: {
    minParts: 2,
    usage: "unbind <key>",
    hintMode: "key",
  },
  unbindall: {},
  exec: {
    minParts: 2,
    usage: "exec <file.cfg>",
    hintMode: "exec-file",
  },
  exec_background: {
    minParts: 2,
    usage: "exec_background <file.cfg>",
    hintMode: "exec-file",
  },
  echo: {
    usage: 'echo "<text>"',
    hintMode: "echo-text",
  },
  wait: { usage: "wait [n]", hintMode: "wait-arg" },
  toggle: {
    minParts: 2,
    usage: "toggle <cvar> [value1 value2 …]",
    hintMode: "cvar-arg",
    snippetKind: "toggle-values",
  },
  incrementvar: {
    minParts: 5,
    usage: "incrementvar <cvar> <min> <max> <delta>",
    hintMode: "cvar-arg",
    snippetKind: "minmax-delta",
  },
  multvar: {
    minParts: 5,
    usage: "multvar <cvar> <min> <max> <factor>",
    hintMode: "cvar-arg",
    snippetKind: "minmax-factor",
  },
  setinfo: {
    usage: 'setinfo <key> ["<value>"]',
    hintMode: "setinfo-name",
  },
  clear: {},
  find: { minParts: 2, usage: "find <text>", hintMode: "find-arg" },
  help: { usage: "help [command|cvar]", hintMode: "help-arg" },
};

export function getConsoleScriptBehavior(cmd: string): ConsoleScriptBehavior | null {
  const key = String(cmd || "").toLowerCase();
  return CONSOLE_SCRIPT_BEHAVIOR[key] || null;
}

export function consoleArityIssue(
  cmd: string,
  partsLen: number
): { usage: string } | null {
  const b = getConsoleScriptBehavior(cmd);
  if (!b || b.minParts == null) return null;
  if (partsLen < b.minParts) {
    return { usage: b.usage || String(cmd || "") };
  }
  return null;
}

export function consoleUsage(
  cmd: string,
  entry?: { args?: string } | null
): string {
  const name = String(cmd || "").toLowerCase();
  if (entry?.args) return `${name} ${entry.args}`;
  const b = getConsoleScriptBehavior(name);
  return b?.usage || name;
}

export function releasePairName(aliasName: string): string | null {
  const n = String(aliasName || "");
  if (n.startsWith("+") && n.length > 1) return `-${n.slice(1)}`;
  return null;
}

export const WAIT_ARG_SNIPPETS = [
  { text: "1", desc: "Wait 1 frame/tick (default when omitted)" },
  { text: "5", desc: "Wait 5 frames" },
  { text: "10", desc: "Wait 10 frames" },
  { text: "66", desc: "~1 second at 66 tick" },
];

export const CONSOLE_CVAR_ARG_SNIPPETS = [
  { text: "cl_showpos", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "Position HUD" },
  { text: "cl_showfps", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "FPS meter" },
  { text: "net_graph", toggle: "0 1", delta: "0 4 1", factor: "0 4 2", desc: "Net graph" },
  { text: "r_drawviewmodel", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "Viewmodel" },
  { text: "cl_drawhud", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "HUD" },
  { text: "mat_wireframe", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "Wireframe (sv_cheats)" },
  { text: "mat_fullbright", toggle: "0 1", delta: "0 1 1", factor: "0 1 2", desc: "Fullbright (sv_cheats)" },
  { text: "m_yaw", toggle: "0 0.022", delta: "0 0.022 0.022", factor: "0 0.022 2", desc: "Yaw null / normal" },
  { text: "cl_interp", toggle: "0 0.0152", delta: "0 0.1 0.0152", factor: "0 0.1 2", desc: "Interp extremes" },
  { text: "host_timescale", toggle: "1 0.1", delta: "0.1 1 0.1", factor: "0.1 1 0.5", desc: "Normal / slow-mo" },
];

export function formatCvarArgSnippet(
  row: (typeof CONSOLE_CVAR_ARG_SNIPPETS)[0],
  kind?: ConsoleScriptBehavior["snippetKind"]
): string {
  if (!row) return "";
  if (kind === "minmax-delta") return `${row.text} ${row.delta}`;
  if (kind === "minmax-factor") return `${row.text} ${row.factor}`;
  return `${row.text} ${row.toggle}`;
}

/** Full-line command snippets when typing the command name at head. */
export function formatFullCmdSnippet(
  cmd: string,
  row: (typeof CONSOLE_CVAR_ARG_SNIPPETS)[0]
): string {
  const c = String(cmd || "").toLowerCase();
  const b = getConsoleScriptBehavior(c);
  const args = formatCvarArgSnippet(row, b?.snippetKind);
  return args ? `${c} ${args}` : c;
}
