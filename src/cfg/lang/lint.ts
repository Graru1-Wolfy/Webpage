/**
 * CFG lint — wraps the full rule engine for CM6 diagnostics.
 */
import type { Diagnostic } from "@codemirror/lint";
import { JumpHubCfgDict } from "../data";
import type { CfgFix } from "../editorApi";
import {
  formatAliasLine,
  formatBindLine,
  stripQuotes,
} from "./format";
import { createLintEngine } from "./lint-rules.js";
import { isCommandKnown, splitCfgCommands, tokenizeLine } from "./parse";

export type LibCreateHint = {
  type?: "alias" | "cmds" | "cvars" | string;
  name?: string;
  desc?: string;
  body?: string;
  value?: string;
};

export type CfgDiagnostic = Diagnostic & {
  fix?: CfgFix | null;
  libCreate?: LibCreateHint | null;
  ruleId?: string;
  line?: number;
  ch?: number;
};

export type LintCtx = {
  vfsFiles?: string[];
};

const engine = createLintEngine({
  tokenizeLine,
  stripQuotes,
  splitCfgCommands,
  formatBindLine,
  formatAliasLine,
  isCommandKnown,
  getDict: () => JumpHubCfgDict,
});

function lineStartOffsets(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function toPos(starts: number[], lineNo: number, ch: number, docLen: number): number {
  const base = starts[lineNo] ?? 0;
  return Math.min(docLen, Math.max(0, base + ch));
}

export function lintCfgText(text: string, ctx: LintCtx = {}): CfgDiagnostic[] {
  const rawAnns = (engine.lint(text, ctx) || []) as Array<{
    from: { line: number; ch: number };
    to: { line: number; ch: number };
    message: string;
    severity?: Diagnostic["severity"];
    ruleId?: string;
    fix?: CfgFix | null;
    libCreate?: LibCreateHint | null;
  }>;
  const starts = lineStartOffsets(text);
  const docLen = text.length;
  const out: CfgDiagnostic[] = [];

  for (const a of rawAnns) {
    const lineNo = a.from?.line ?? 0;
    const fromCh = a.from?.ch ?? 0;
    const toCh = a.to?.ch ?? fromCh + 1;
    const from = toPos(starts, lineNo, fromCh, docLen);
    const to = toPos(starts, lineNo, Math.max(fromCh + 1, toCh), docLen);
    const fix = a.fix && a.fix.type ? a.fix : undefined;
    const libCreate = a.libCreate?.name ? a.libCreate : undefined;
    const diag: CfgDiagnostic = {
      from,
      to,
      severity: a.severity || "warning",
      message: a.message,
      ruleId: a.ruleId,
      line: lineNo + 1,
      ch: fromCh,
      fix: fix || undefined,
      libCreate: libCreate || undefined,
    };
    if (fix) {
      diag.actions = [
        {
          name: fix.label || "Apply",
          apply(view) {
            if (fix.type === "replace-line" && Number.isInteger(fix.line)) {
              const ln = fix.line as number;
              const line = view.state.doc.line(ln + 1);
              view.dispatch({
                changes: {
                  from: line.from,
                  to: line.to,
                  insert: String(fix.text ?? ""),
                },
                selection: { anchor: line.from },
              });
              view.focus();
              return;
            }
            if (fix.type === "append" || fix.type === "import-pack") {
              const body = String(fix.text || "").replace(/\s+$/, "");
              if (!body) return;
              const doc = view.state.doc;
              const last = doc.line(doc.lines);
              const prefix = last.text.trim() ? "\n" : "";
              const insert = `${prefix}${body}\n`;
              view.dispatch({
                changes: { from: last.to, insert },
                selection: { anchor: last.to + insert.length },
              });
              view.focus();
              return;
            }
            if (fix.type === "insert-near-top") {
              const body = String(fix.text || "").trim();
              if (!body) return;
              const doc = view.state.doc;
              let insertLine = 1;
              for (let i = 1; i <= Math.min(doc.lines, 40); i += 1) {
                const t = doc.line(i).text.trim();
                if (!t || t.startsWith("//")) {
                  insertLine = i + 1;
                  continue;
                }
                break;
              }
              const at = Math.min(insertLine, doc.lines + 1);
              const pos =
                at > doc.lines ? doc.length : doc.line(at).from;
              const pad =
                at > 1 && doc.line(at - 1).text.trim() ? "\n" : "";
              view.dispatch({
                changes: { from: pos, insert: `${pad}${body}\n` },
                selection: { anchor: pos },
              });
              view.focus();
            }
          },
        },
      ];
    }
    out.push(diag);
  }

  return out;
}
