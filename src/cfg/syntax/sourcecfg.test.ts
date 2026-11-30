import { describe, it, expect } from "vitest";
import { syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { sourcecfgLanguage } from "./sourcecfg";

function parseDoc(text: string) {
  const state = EditorState.create({
    doc: text,
    extensions: [sourcecfgLanguage],
  });
  return { state, tree: syntaxTree(state) };
}

/** Collect (from, to, type) leaves from the stream-language tree. */
function tokenTypes(text: string) {
  const { tree } = parseDoc(text);
  const out: Array<{ from: number; to: number; name: string; text: string }> = [];
  tree.iterate({
    enter(node) {
      if (node.node.firstChild) return;
      out.push({
        from: node.from,
        to: node.to,
        name: node.name,
        text: text.slice(node.from, node.to),
      });
    },
  });
  return out;
}

describe("sourcecfg CM6 StreamLanguage", () => {
  it("parses a comment line", () => {
    const { tree } = parseDoc("// hello\n");
    expect(tree.length).toBeGreaterThan(0);
  });

  it("parses bind +jump without throwing", () => {
    const { tree } = parseDoc('bind SPACE "+jump"\n');
    expect(tree.length).toBeGreaterThan(0);
  });

  it("parses exec jump.cfg", () => {
    const { tree } = parseDoc("exec jump.cfg\n");
    expect(tree.length).toBeGreaterThan(0);
  });

  it("treats echo quoted content as plain string (not cmds)", () => {
    const text = 'echo "+jump; bind SPACE +duck"\n';
    const toks = tokenTypes(text);
    const inner = toks.filter(
      (t) => t.from > text.indexOf('"') && t.to < text.lastIndexOf('"') + 1
    );
    // No cmd / plus / console styling inside the echo quotes
    expect(inner.every((t) => t.name === "string" || t.name === "⚠")).toBe(true);
    expect(inner.some((t) => /cfg-plus|cfg-cmd|cfg-console|atom|keyword/.test(t.name))).toBe(
      false
    );
  });
});
