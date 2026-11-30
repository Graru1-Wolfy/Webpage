import { JumpHubCfgDict, type CfgEntry } from "./data";
import { stripQuotes } from "./lang/format";
import { tokenizeLine } from "./lang/parse";

export type TokenContext = {
  token: string;
  lineText: string;
  entry: CfgEntry | null;
  kind: string;
  desc: string;
  args: string;
  known: boolean;
};

export function tokenAt(lineText: string, ch: number): string {
  const tok = tokenizeLine(lineText);
  for (const p of tok.parts || []) {
    if (ch >= p.start && ch < p.end) return stripQuotes(p.text || "");
  }
  // Allow cursor at end of token
  for (const p of tok.parts || []) {
    if (ch === p.end) return stripQuotes(p.text || "");
  }
  return "";
}

export function resolveTokenContext(
  lineText: string,
  ch: number,
  localAliases: Iterable<string> = []
): TokenContext {
  const token = tokenAt(lineText, ch);
  const locals = new Set(
    [...localAliases].map((a) => String(a).toLowerCase())
  );
  if (!token) {
    return {
      token: "",
      lineText,
      entry: null,
      kind: "",
      desc: "Select a symbol for docs",
      args: "",
      known: false,
    };
  }

  // Everything after echo (quoted or not) is console print text
  const lineTok = tokenizeLine(lineText);
  if (lineTok.cmd === "echo" && (lineTok.parts?.length || 0) >= 2) {
    const onCmd = lineTok.parts[0] && ch >= lineTok.parts[0].start && ch <= lineTok.parts[0].end;
    if (!onCmd) {
      return {
        token,
        lineText,
        entry: null,
        kind: "echo-text",
        desc: "Text printed to the console",
        args: "",
        known: true,
      };
    }
  }

  const entry = (JumpHubCfgDict.getEntry?.(token) || null) as CfgEntry | null;
  const classified = JumpHubCfgDict.classifyToken?.(token, locals) || null;
  const low = token.toLowerCase();
  const isLocal = locals.has(low);
  const isSourceMod =
    low.startsWith("sm_") || entry?.kind === "server" || classified?.badge === "SourceMod";
  let kind = isSourceMod
    ? "sourcemod"
    : entry?.kind || classified?.source || (isLocal ? "alias" : "meta");
  let desc =
    entry?.desc ||
    (isLocal
      ? "Alias defined in this project (custom — not a Valve command)"
      : JumpHubCfgDict.describeToken?.(token) || "Unknown / unlisted name");
  if (isSourceMod && !entry?.desc) {
    desc =
      JumpHubCfgDict.getDescription?.(token) ||
      `SourceMod plugin command (${token}) — requires the plugin on the server`;
  }
  const args = entry?.args ? String(entry.args) : "";
  const known = !!(entry || classified?.entry || isLocal || isSourceMod);
  return {
    token,
    lineText,
    entry: entry || classified?.entry || null,
    kind: String(kind || "meta"),
    desc: String(desc || ""),
    args,
    known,
  };
}

export function formatContextStatus(ctx: TokenContext): string {
  if (!ctx.token) return "";
  const badge = ctx.kind || "meta";
  const short = (ctx.desc || "").replace(/\s+/g, " ").trim().slice(0, 72);
  return short ? `${ctx.token} · ${badge} · ${short}` : `${ctx.token} · ${badge}`;
}
