/** Jump HUB CFG — tokenize helpers */
import { JumpHubCfgDict } from "../data";
import { stripQuotes } from "./format";

export type CfgPart = { text: string; start: number; end: number };

export type TokenizedLine = {
  empty: boolean;
  comment: boolean;
  parts: CfgPart[];
  cmd: string;
  indent: number;
};

export function stripInlineComment(line: string): string {
  const s = String(line || "");
  let out = "";
  let inQuote = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '"' && s[i - 1] !== "\\") {
      inQuote = !inQuote;
      out += c;
      continue;
    }
    if (!inQuote && c === "/" && s[i + 1] === "/") break;
    out += c;
  }
  return out;
}

export function splitCfgCommands(raw: string): string[] {
  const s = String(raw || "");
  const parts: string[] = [];
  let buf = "";
  let inQuote = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '"' && s[i - 1] !== "\\") {
      inQuote = !inQuote;
      buf += c;
      continue;
    }
    if (c === ";" && !inQuote) {
      const t = buf.trim();
      if (t) parts.push(t);
      buf = "";
      continue;
    }
    buf += c;
  }
  const last = buf.trim();
  if (last) parts.push(last);
  return parts;
}

export function tokenizeLine(raw: string): TokenizedLine {
  const line = String(raw || "");
  const trimmed = line.trim();
  const indent = (line.match(/^\s*/) || [""])[0].length;
  if (!trimmed || trimmed.startsWith("//")) {
    return {
      empty: true,
      comment: trimmed.startsWith("//"),
      parts: [],
      cmd: "",
      indent,
    };
  }
  const code = stripInlineComment(line);
  if (!code.trim()) {
    return { empty: true, comment: true, parts: [], cmd: "", indent };
  }
  const parts: CfgPart[] = [];
  const re = /"(?:\\.|[^"\\])*"|[^\s"]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    parts.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  const cmd = stripQuotes(parts[0]?.text || "").toLowerCase();
  return { empty: false, comment: false, parts, cmd, indent };
}

export function collectLocalAliases(text: string): Set<string> {
  const set = new Set<string>();
  for (const raw of String(text || "").split(/\r?\n/)) {
    const tok = tokenizeLine(raw);
    if (tok.empty || tok.cmd !== "alias" || !tok.parts[1]) continue;
    set.add(stripQuotes(tok.parts[1].text).toLowerCase());
  }
  return set;
}

export function isCommandKnown(
  name: string,
  localAliases?: Set<string> | Record<string, unknown> | null
): boolean {
  const n = stripQuotes(name).toLowerCase();
  if (!n) return false;
  if (localAliases) {
    if (localAliases instanceof Set && localAliases.has(n)) return true;
    if (!(localAliases instanceof Set) && (localAliases[n] != null || n in localAliases)) {
      return true;
    }
  }
  if (typeof JumpHubCfgDict.classifyToken === "function") {
    return !!JumpHubCfgDict.classifyToken(n, localAliases).ok;
  }
  if (typeof JumpHubCfgDict.isKnownCommand === "function") {
    return !!JumpHubCfgDict.isKnownCommand(n);
  }
  return false;
}

function truncateDesc(text: string, max = 140): string {
  if (JumpHubCfgDict.truncateHelpText) {
    return JumpHubCfgDict.truncateHelpText(text, max);
  }
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

export function describeToken(
  token: string,
  fileAliases?: Record<string, string> | null
): string {
  const t = stripQuotes(token);
  if (!t) return "empty";
  const fileBody =
    fileAliases && (fileAliases[t] || fileAliases[String(t).toLowerCase()]);
  if (fileBody != null) {
    const entry = JumpHubCfgDict.getEntry?.(t);
    const fromDict = JumpHubCfgDict.entryHelpText
      ? JumpHubCfgDict.entryHelpText(entry)
      : "";
    if (fromDict) return truncateDesc(fromDict);
    const body = stripQuotes(fileBody);
    return truncateDesc(body ? `→ ${body}` : "Alias");
  }
  if (JumpHubCfgDict.getEntry && JumpHubCfgDict.entryHelpText) {
    const entry = JumpHubCfgDict.getEntry(t);
    const help = JumpHubCfgDict.entryHelpText(entry);
    if (help) return truncateDesc(help);
    if (entry) {
      return (
        JumpHubCfgDict.kindBadge?.(entry.kind) ||
        JumpHubCfgDict.hintKindLabel?.(entry.kind) ||
        "Command"
      );
    }
  }
  if (JumpHubCfgDict.getDescription) {
    return truncateDesc(JumpHubCfgDict.getDescription(t));
  }
  return `Command: ${t}`;
}

export function describeAction(
  action: string,
  aliases?: Record<string, string> | null
): string {
  const raw = stripQuotes(action);
  if (!raw) return "empty action";
  return splitCfgCommands(raw)
    .map((part) => {
      const tokens = part.match(/"(?:\\.|[^"\\])*"|[^\s"]+/g) || [];
      const head = stripQuotes(tokens[0] || "");
      const low = head.toLowerCase();
      if (aliases && (aliases[head] || aliases[low])) {
        return describeToken(head, aliases);
      }
      const desc = describeToken(head, aliases);
      if (tokens.length > 1) {
        return truncateDesc(`${desc} (${tokens.slice(1).join(" ")})`);
      }
      return desc;
    })
    .join("; ");
}
