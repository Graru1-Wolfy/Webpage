/**
 * CM6 autocomplete — dict-backed getCompletions.
 */
import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { JumpHubCfgDict } from "../data";
import { getConsoleScriptBehavior, type HintMode } from "./console-script";
import { collectLocalAliases, tokenizeLine } from "./parse";

export type CompleteOptions = {
  vfsFiles?: string[];
};

function hintModeAt(line: string, posInLine: number): { mode: HintMode; cmd: string } {
  const tok = tokenizeLine(line.slice(0, Math.max(0, posInLine)));
  if (tok.empty || !tok.parts.length) return { mode: "command", cmd: "" };
  const cmd = tok.cmd;
  const behavior = getConsoleScriptBehavior(cmd);
  if (tok.parts.length === 1 && posInLine <= (tok.parts[0]?.end ?? 0)) {
    return { mode: "command", cmd };
  }
  if (cmd === "bind" || cmd === "unbind") {
    if (tok.parts.length <= 2) return { mode: "key", cmd };
    return { mode: "bind-action", cmd };
  }
  if (cmd === "alias") {
    if (tok.parts.length <= 2) return { mode: "command", cmd };
    return { mode: "alias-body", cmd };
  }
  if (cmd === "echo") {
    if (tok.parts.length === 1 && posInLine <= (tok.parts[0]?.end ?? 0)) {
      return { mode: "command", cmd };
    }
    return { mode: "echo-text", cmd };
  }
  if (behavior?.hintMode) return { mode: behavior.hintMode, cmd };
  return { mode: "command", cmd };
}

function mapCompletion(raw: {
  text?: string;
  displayText?: string;
  description?: string;
  className?: string;
}): Completion {
  const label = String(raw.displayText || raw.text || "");
  const apply = String(raw.text || label);
  let type = "text";
  const cls = String(raw.className || "");
  if (cls.includes("console") || cls.includes("cmd")) type = "keyword";
  else if (cls.includes("cvar")) type = "variable";
  else if (cls.includes("alias")) type = "function";
  else if (cls.includes("key")) type = "keyword";
  return {
    label,
    apply,
    detail: raw.description || undefined,
    type,
  };
}

export function cfgCompletionSource(
  options: CompleteOptions = {}
): (context: CompletionContext) => CompletionResult | null {
  return (context) => {
    const word = context.matchBefore(/[^\s";]*/);
    if (!word && !context.explicit) return null;
    const from = word ? word.from : context.pos;
    const prefix = word ? word.text : "";

    const line = context.state.doc.lineAt(context.pos);
    const posInLine = context.pos - line.from;
    const { mode, cmd } = hintModeAt(line.text, posInLine);
    const aliases = collectLocalAliases(context.state.doc.toString());
    const projectAliases = Object.fromEntries([...aliases].map((a) => [a, ""]));

    const rawList =
      JumpHubCfgDict.getCompletions?.(prefix, {
        mode,
        parentCmd: cmd,
        text: context.state.doc.toString(),
        execFiles: options.vfsFiles || [],
        projectAliases,
      }) || [];

    const optionsList: Completion[] = (rawList as Array<Record<string, string>>)
      .map(mapCompletion)
      .filter((c) => c.label);

    if (!optionsList.length && !context.explicit) return null;
    return {
      from,
      options: optionsList.slice(0, 60),
      validFor: /^[^\s";]*$/,
    };
  };
}
