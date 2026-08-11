import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { createConsoleSimulator } from "./console.js";
import { JumpHubCfgDict } from "./data";
import {
  applyCfgFix,
  getEditorBridge,
  isApplyableFix,
  type CfgFix,
} from "./editorApi";
import { stripQuotes } from "./lang/format";
import {
  lintCfgText,
  type CfgDiagnostic,
  type LibCreateHint,
} from "./lang/lint";
import { splitCfgCommands, tokenizeLine } from "./lang/parse";
import { runtest, setRuntestLint } from "./lang/runtest.js";
import { improveCfgTips } from "./lang/suggest.js";
import type { LibCreateSeed } from "./LibCreateDialog";
import type { VfsApi } from "./useVfs";
import { listVfsFiles, normalizeVfsPath } from "./vfs";

export type AuxTab = "lint" | "tips" | "runtest" | "console";

type Tip = {
  id?: string;
  message?: string;
  severity?: string;
  line?: number;
  ch?: number;
  fix?: CfgFix;
  libCreate?: LibCreateHint;
};

type Props = {
  vfs: VfsApi;
  tab: AuxTab;
  onTab: (t: AuxTab) => void;
  onTipsCount: (n: number) => void;
  onOpenLibrary?: (tab?: "commands" | "aliases") => void;
  onImportPack?: (packId: string) => string | null;
  onLibCreate?: (seed: LibCreateSeed) => void;
};

setRuntestLint((text: string, ctx: { vfsFiles?: string[] }) =>
  lintCfgText(text, ctx)
);

function jumpTo(line?: number, ch?: number) {
  if (!line) return;
  getEditorBridge()?.goToLine(line, ch || 0);
}

function applyTipFix(
  tip: Tip,
  onOpenLibrary?: Props["onOpenLibrary"],
  onImportPack?: Props["onImportPack"]
) {
  const fix = tip.fix;
  if (!fix) return;
  if (fix.type === "open-commands") {
    onOpenLibrary?.("commands");
    return;
  }
  if (fix.type === "open-aliases") {
    onOpenLibrary?.("aliases");
    return;
  }
  if (fix.type === "import-pack") {
    const packId = fix.packId || fix.id || "nullmovement";
    const body = onImportPack?.(packId);
    if (body) {
      applyCfgFix({ type: "append", text: body, label: fix.label });
    } else {
      onOpenLibrary?.("commands");
    }
    return;
  }
  applyCfgFix(fix);
}

function toLibSeed(hint: LibCreateHint | null | undefined): LibCreateSeed | null {
  if (!hint?.name) return null;
  const type =
    hint.type === "cmds" || hint.type === "cvars" ? hint.type : "alias";
  return {
    type,
    name: hint.name,
    desc: hint.desc,
    body: hint.body,
    value: hint.value,
  };
}

export function AuxPanel({
  vfs,
  tab,
  onTab,
  onTipsCount,
  onOpenLibrary,
  onImportPack,
  onLibCreate,
}: Props) {
  const text = vfs.activeContent;
  const path = vfs.state.active;
  const vfsFiles = useMemo(() => listVfsFiles(vfs.state), [vfs.state]);

  const lint = useMemo(
    () => (path ? lintCfgText(text, { vfsFiles }) : []),
    [path, text, vfsFiles]
  );

  const tips = useMemo(() => {
    if (!path) return [] as Tip[];
    return (
      (improveCfgTips(text, {
        path,
        vfsFiles,
        execTargets: JumpHubCfgDict.listExecTargetsFromVfs?.(vfsFiles) || [],
      }) || []) as Tip[]
    );
  }, [path, text, vfsFiles]);

  useEffect(() => {
    onTipsCount(tips.length);
  }, [tips, onTipsCount]);

  const run = useMemo(() => {
    if (!path) return null;
    return runtest(text, { vfsFiles });
  }, [path, text, vfsFiles]);

  const [consoleTick, setConsoleTick] = useState(0);
  const sim = useMemo(() => {
    const resolveExec = (execArg: string) => {
      const key = JumpHubCfgDict.normalizeExecLookupKey
        ? JumpHubCfgDict.normalizeExecLookupKey(execArg)
        : String(execArg || "")
            .toLowerCase()
            .replace(/\.cfg$/i, "");
      for (const p of listVfsFiles(vfs.state)) {
        const base = p.split("/").pop()?.replace(/\.cfg$/i, "").toLowerCase();
        if (base === key) {
          const node = vfs.state.entries[normalizeVfsPath(p)];
          if (node?.type === "file") return { path: p, content: node.content };
        }
      }
      return null;
    };
    return createConsoleSimulator({
      getDict: () => JumpHubCfgDict,
      stripQuotes,
      tokenizeLine,
      splitCfgCommands,
      resolveExec,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vfs.state.entries]);

  useEffect(() => {
    const off = sim.onChange(() => setConsoleTick((n) => n + 1));
    return () => {
      if (typeof off === "function") void off();
    };
  }, [sim]);

  const [cmd, setCmd] = useState("");
  const log = sim.getLog();
  void consoleTick;

  const onPromptKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = sim.historyUp?.(cmd);
      if (typeof prev === "string") setCmd(prev);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = sim.historyDown?.();
      if (typeof next === "string") setCmd(next);
    }
  };

  return (
    <section className="cfg-aux" aria-label="Auxiliary panel">
      <div className="cfg-aux-tabs" role="tablist">
        {(
          [
            ["lint", `Lint ${lint.length}`],
            ["tips", `Suggestions ${tips.length}`],
            ["runtest", "Runtest"],
            ["console", "Console"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`cfg-aux-tab${tab === id ? " is-active" : ""}`}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="cfg-aux-body">
        {tab === "lint" ? (
          <ul className="cfg-aux-list">
            {lint.length === 0 ? (
              <li className="muted">No lint issues.</li>
            ) : (
              lint.map((d: CfgDiagnostic, i: number) => (
                <li
                  key={i}
                  className={`cfg-aux-issue is-${d.severity}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => jumpTo(d.line, d.ch)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      jumpTo(d.line, d.ch);
                    }
                  }}
                >
                  <span className="cfg-aux-issue-meta">
                    <strong>{d.severity}</strong>
                    {d.line ? <span className="muted"> L{d.line}</span> : null}
                    {d.ruleId ? (
                      <span className="cfg-aux-rule muted">{d.ruleId}</span>
                    ) : null}
                  </span>
                  <span className="cfg-aux-issue-msg">{d.message}</span>
                  {isApplyableFix(d.fix) ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small cfg-issue-fix"
                      onClick={(e) => {
                        e.stopPropagation();
                        applyCfgFix(d.fix);
                      }}
                    >
                      {d.fix?.label || "Apply"}
                    </button>
                  ) : null}
                  {!isApplyableFix(d.fix) && d.libCreate?.name && onLibCreate ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small cfg-issue-fix"
                      onClick={(e) => {
                        e.stopPropagation();
                        const seed = toLibSeed(d.libCreate);
                        if (seed) onLibCreate(seed);
                      }}
                    >
                      Create in Library
                    </button>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        ) : null}

        {tab === "tips" ? (
          <ul className="cfg-aux-list">
            {tips.length === 0 ? (
              <li className="muted">No suggestions.</li>
            ) : (
              tips.map((t, i) => (
                <li
                  key={t.id || i}
                  className={`cfg-aux-issue is-${t.severity || "info"}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (
                      !isApplyableFix(t.fix) &&
                      t.libCreate?.name &&
                      onLibCreate &&
                      !t.fix
                    ) {
                      const seed = toLibSeed(t.libCreate);
                      if (seed) onLibCreate(seed);
                      return;
                    }
                    jumpTo(t.line, t.ch);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      jumpTo(t.line, t.ch);
                    }
                  }}
                >
                  <span className="cfg-aux-issue-msg">{t.message}</span>
                  {isApplyableFix(t.fix) ||
                  t.fix?.type === "open-commands" ||
                  t.fix?.type === "open-aliases" ||
                  t.fix?.type === "import-pack" ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small cfg-issue-fix"
                      onClick={(e) => {
                        e.stopPropagation();
                        applyTipFix(t, onOpenLibrary, onImportPack);
                      }}
                    >
                      {t.fix?.label || "Apply"}
                    </button>
                  ) : t.libCreate?.name && onLibCreate ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small cfg-issue-fix"
                      onClick={(e) => {
                        e.stopPropagation();
                        const seed = toLibSeed(t.libCreate);
                        if (seed) onLibCreate(seed);
                      }}
                    >
                      Create in Library
                    </button>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        ) : null}

        {tab === "runtest" ? (
          <pre className="cfg-aux-report">{run?.report || "Open a file to runtest."}</pre>
        ) : null}

        {tab === "console" ? (
          <div className="cfg-console">
            <div className="cfg-console-toolbar">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  if (!path) return;
                  sim.runText(text, { label: path });
                }}
              >
                Run file
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => sim.clearLog()}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => sim.resetState({ clearLog: true })}
              >
                Reset
              </button>
            </div>
            <div className="cfg-console-log" aria-live="polite">
              {(Array.isArray(log) ? log : []).map(
                (line: { kind?: string; text?: string }, i: number) => (
                  <div key={i} className={`cfg-console-line is-${line.kind || "out"}`}>
                    {line.text}
                  </div>
                )
              )}
            </div>
            <form
              className="cfg-console-prompt"
              onSubmit={(e) => {
                e.preventDefault();
                if (!cmd.trim()) return;
                sim.submit(cmd);
                setCmd("");
              }}
            >
              <span className="cfg-console-gt" aria-hidden="true">
                ]
              </span>
              <input
                value={cmd}
                onChange={(e) => setCmd(e.target.value)}
                onKeyDown={onPromptKey}
                placeholder="Dry-run console command… (↑↓ history)"
                aria-label="Console command"
              />
              <button type="submit" className="btn btn-ghost btn-small">
                Enter
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </section>
  );
}
