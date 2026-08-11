import { stripOuterQuotes } from "./format";
import { tokenizeLine } from "./parse";

export type BindLineInfo = {
  key: string;
  action: string;
  incompleteKey: boolean;
  incompleteAction: boolean;
  needsKeyPrompt: boolean;
  needsActionPrompt: boolean;
  isIncomplete: boolean;
};

export function analyzeBindLine(line: string): BindLineInfo | null {
  const raw = String(line || "");
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;
  const tok = tokenizeLine(raw);
  if (tok.cmd !== "bind") return null;
  const parts = tok.parts || [];
  let key = "";
  let action = "";
  if (parts.length >= 2) key = stripOuterQuotes(parts[1].text);
  if (parts.length >= 3) {
    action = stripOuterQuotes(parts.slice(2).map((p) => p.text).join(" "));
  }
  return {
    key,
    action,
    incompleteKey: !key,
    incompleteAction: !action,
    needsKeyPrompt: !key,
    needsActionPrompt: !!key && !action,
    isIncomplete: !key || !action,
  };
}
