import type { EditorView } from "@codemirror/view";

export type CfgFix = {
  label?: string;
  type: "replace-line" | "append" | "insert-near-top" | "import-pack" | string;
  line?: number;
  text?: string;
  packId?: string;
  id?: string;
};

export type EditorBridge = {
  view: () => EditorView | null;
  insertAtCursor: (text: string) => boolean;
  replaceLine: (lineIndex: number, text: string) => boolean;
  appendText: (text: string) => boolean;
  insertNearTop: (text: string) => boolean;
  goToLine: (line1Based: number, ch?: number) => void;
  getCursorLine: () => { line: number; text: string; from: number; to: number } | null;
  focus: () => void;
};

let bridge: EditorBridge | null = null;
let replaceLineOverride: number | null = null;

export function setEditorBridge(next: EditorBridge | null) {
  bridge = next;
}

export function getEditorBridge() {
  return bridge;
}

export function setBindReplaceLine(lineIndex: number | null) {
  replaceLineOverride = lineIndex;
}

export function getBindReplaceLine() {
  return replaceLineOverride;
}

export function applyCfgFix(fix: CfgFix | null | undefined): boolean {
  if (!fix || !bridge) return false;
  const view = bridge.view();
  if (!view) return false;

  if (fix.type === "replace-line" && Number.isInteger(fix.line)) {
    return bridge.replaceLine(fix.line as number, String(fix.text ?? ""));
  }
  if (fix.type === "append" || fix.type === "import-pack") {
    const body = String(fix.text || "").replace(/\s+$/, "");
    if (!body) return false;
    return bridge.appendText(body);
  }
  if (fix.type === "insert-near-top") {
    const body = String(fix.text || "").trim();
    if (!body) return false;
    return bridge.insertNearTop(body);
  }
  return false;
}

export function isApplyableFix(fix: CfgFix | null | undefined): boolean {
  return !!fix && ["replace-line", "append", "insert-near-top", "import-pack"].includes(fix.type);
}
