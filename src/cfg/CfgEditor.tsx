import {
  autocompletion,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { lintGutter, linter, type Diagnostic } from "@codemirror/lint";
import { Annotation, Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  hoverTooltip,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { useEffect, useRef } from "react";
import { JumpHubCfgDict } from "./data";
import { setEditorBridge, type EditorBridge } from "./editorApi";
import {
  resolveTokenContext,
  tokenAt,
  type TokenContext,
} from "./editorContext";
import {
  captureEditorView,
  getEditorView,
} from "./editorViewStore";
import { cfgCompletionSource } from "./lang/complete";
import { stripQuotes } from "./lang/format";
import { lintCfgText } from "./lang/lint";
import { tokenizeLine } from "./lang/parse";
import { sourcecfgLanguage } from "./syntax/sourcecfg";
import { sourcecfgTheme } from "./syntax/theme";

const syncAnnotation = Annotation.define<boolean>();

type Props = {
  path: string;
  value: string;
  onChange: (value: string) => void;
  vfsFiles?: string[];
  localAliases?: string[];
  onLintCount?: (count: number) => void;
  onCursorActivity?: () => void;
  onTokenContext?: (ctx: TokenContext) => void;
};

function buildBridge(view: EditorView): EditorBridge {
  return {
    view: () => view,
    focus: () => view.focus(),
    getCursorLine: () => {
      const pos = view.state.selection.main.head;
      const line = view.state.doc.lineAt(pos);
      return {
        line: line.number - 1,
        text: line.text,
        from: line.from,
        to: line.to,
      };
    },
    goToLine: (line1Based, ch = 0) => {
      const doc = view.state.doc;
      const ln = Math.max(1, Math.min(doc.lines, line1Based));
      const line = doc.line(ln);
      const anchor = Math.min(line.from + Math.max(0, ch), line.to);
      view.dispatch({
        selection: { anchor },
        scrollIntoView: true,
      });
      view.focus();
    },
    insertAtCursor: (text) => {
      if (!text) return false;
      const pos = view.state.selection.main.head;
      const line = view.state.doc.lineAt(pos);
      if (!line.text.trim()) {
        view.dispatch({
          changes: { from: line.from, to: line.to, insert: text },
          selection: { anchor: line.from + text.length },
        });
      } else {
        const insert = `\n${text}`;
        view.dispatch({
          changes: { from: line.to, insert },
          selection: { anchor: line.to + insert.length },
        });
      }
      view.focus();
      return true;
    },
    replaceLine: (lineIndex, text) => {
      const doc = view.state.doc;
      const ln = lineIndex + 1;
      if (ln < 1 || ln > doc.lines) return false;
      const line = doc.line(ln);
      view.dispatch({
        changes: { from: line.from, to: line.to, insert: text },
        selection: { anchor: line.from + text.length },
      });
      view.focus();
      return true;
    },
    appendText: (text) => {
      const body = String(text || "").replace(/\s+$/, "");
      if (!body) return false;
      const doc = view.state.doc;
      const last = doc.line(doc.lines);
      const prefix = last.text.trim() ? "\n" : "";
      const insert = `${prefix}${body}\n`;
      view.dispatch({
        changes: { from: last.to, insert },
        selection: { anchor: last.to + insert.length },
      });
      view.focus();
      return true;
    },
    insertNearTop: (text) => {
      const body = String(text || "").trim();
      if (!body) return false;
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
      const pos = at > doc.lines ? doc.length : doc.line(at).from;
      const pad = at > 1 && doc.line(at - 1).text.trim() ? "\n" : "";
      view.dispatch({
        changes: { from: pos, insert: `${pad}${body}\n` },
        selection: { anchor: pos },
      });
      view.focus();
      return true;
    },
  };
}

function snapFromView(view: EditorView) {
  const pos = view.state.selection.main.head;
  const line = view.state.doc.lineAt(pos);
  const scroller = view.scrollDOM;
  return {
    line: line.number - 1,
    ch: pos - line.from,
    scroll: { x: scroller.scrollLeft, y: scroller.scrollTop },
  };
}

function restoreSnap(view: EditorView, path: string) {
  const saved = getEditorView(path);
  if (!saved) return;
  const doc = view.state.doc;
  const ln = Math.max(1, Math.min(doc.lines, (saved.line || 0) + 1));
  const line = doc.line(ln);
  const ch = Math.max(0, Math.min(saved.ch || 0, line.length));
  view.dispatch({
    selection: { anchor: line.from + ch },
    annotations: syncAnnotation.of(true),
  });
  if (saved.scroll) {
    requestAnimationFrame(() => {
      view.scrollDOM.scrollLeft = saved.scroll?.x || 0;
      view.scrollDOM.scrollTop = saved.scroll?.y || 0;
    });
  } else {
    view.dispatch({ effects: EditorView.scrollIntoView(line.from + ch) });
  }
}

export function CfgEditor({
  path,
  value,
  onChange,
  vfsFiles = [],
  localAliases = [],
  onLintCount,
  onCursorActivity,
  onTokenContext,
}: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const pathRef = useRef(path);
  const onChangeRef = useRef(onChange);
  const onLintCountRef = useRef(onLintCount);
  const onCursorRef = useRef(onCursorActivity);
  const onTokenRef = useRef(onTokenContext);
  const vfsRef = useRef(vfsFiles);
  const aliasesRef = useRef(localAliases);
  const dynamicComp = useRef(new Compartment());
  const captureTimer = useRef(0);
  onChangeRef.current = onChange;
  onLintCountRef.current = onLintCount;
  onCursorRef.current = onCursorActivity;
  onTokenRef.current = onTokenContext;
  vfsRef.current = vfsFiles;
  aliasesRef.current = localAliases;

  useEffect(() => {
    if (!parentRef.current) return;

    const emitToken = (view: EditorView) => {
      const pos = view.state.selection.main.head;
      const line = view.state.doc.lineAt(pos);
      const ctx = resolveTokenContext(
        line.text,
        pos - line.from,
        aliasesRef.current
      );
      onTokenRef.current?.(ctx);
    };

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.selectionSet || update.docChanged) {
        onCursorRef.current?.();
        emitToken(update.view);
        window.clearTimeout(captureTimer.current);
        captureTimer.current = window.setTimeout(() => {
          const p = pathRef.current;
          if (p) captureEditorView(p, snapFromView(update.view));
        }, 200);
      }
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(syncAnnotation))) return;
      onChangeRef.current(update.state.doc.toString());
    });

    const cfgLinter = linter(
      (view) => {
        const text = view.state.doc.toString();
        const diags = lintCfgText(text, { vfsFiles: vfsRef.current });
        onLintCountRef.current?.(diags.length);
        return diags as Diagnostic[];
      },
      { delay: 250 }
    );

    const tipHover = hoverTooltip(
      (view, pos) => {
        const line = view.state.doc.lineAt(pos);
        const ch = pos - line.from;
        const name = tokenAt(line.text, ch);
        if (!name) return null;
        const tok = tokenizeLine(line.text);
        let from = pos;
        let to = pos;
        for (const p of tok.parts || []) {
          if (ch >= p.start && ch <= p.end) {
            from = line.from + p.start;
            to = line.from + p.end;
            break;
          }
        }
        const ctx = resolveTokenContext(line.text, ch, aliasesRef.current);
        const entry = JumpHubCfgDict.getEntry?.(name);
        const args = entry?.args || ctx.args || "";
        return {
          pos: from,
          end: to,
          above: true,
          create() {
            const dom = document.createElement("div");
            dom.className = "cm-cfg-hover-tip";
            const badge = document.createElement("span");
            badge.className = `cfg-context-badge is-${ctx.kind || "meta"}`;
            badge.textContent = ctx.kind || "meta";
            const strong = document.createElement("strong");
            strong.textContent = stripQuotes(name);
            const argSpan = document.createElement("span");
            argSpan.className = "muted";
            argSpan.textContent = args ? ` ${args}` : "";
            const desc = document.createElement("div");
            desc.className = "cm-cfg-hover-desc";
            desc.textContent = ctx.desc;
            dom.append(badge, strong, argSpan, desc);
            return { dom };
          },
        };
      },
      { hoverTime: 180 }
    );

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        history(),
        lintGutter(),
        cfgLinter,
        tipHover,
        dynamicComp.current.of([
          autocompletion({
            override: [cfgCompletionSource({ vfsFiles })],
            activateOnTyping: true,
            defaultKeymap: true,
          }),
        ]),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        sourcecfgLanguage,
        ...sourcecfgTheme,
        EditorView.lineWrapping,
        updateListener,
      ],
    });

    const view = new EditorView({
      state,
      parent: parentRef.current,
    });
    viewRef.current = view;
    pathRef.current = path;
    setEditorBridge(buildBridge(view));
    restoreSnap(view, path);
    emitToken(view);

    return () => {
      window.clearTimeout(captureTimer.current);
      if (pathRef.current) captureEditorView(pathRef.current, snapFromView(view));
      setEditorBridge(null);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: dynamicComp.current.reconfigure([
        autocompletion({
          override: [cfgCompletionSource({ vfsFiles })],
          activateOnTyping: true,
          defaultKeymap: true,
        }),
      ]),
    });
  }, [vfsFiles]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const prevPath = pathRef.current;
    const pathChanged = prevPath !== path;
    if (pathChanged && prevPath) {
      captureEditorView(prevPath, snapFromView(view));
    }
    pathRef.current = path;
    const current = view.state.doc.toString();
    if (pathChanged || current !== value) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: syncAnnotation.of(true),
      });
      if (pathChanged) restoreSnap(view, path);
    }
    setEditorBridge(buildBridge(view));
  }, [path, value]);

  return (
    <div
      className="cfg-editor-main"
      ref={parentRef}
      data-path={path}
      aria-label={`Editing ${path}`}
    />
  );
}
