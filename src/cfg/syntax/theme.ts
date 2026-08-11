import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { tagsCfg } from "./sourcecfg";

/** Jump HUB CFG token colors — parity with jump_hub_cfg syntax.css */
const sourcecfgHighlight = HighlightStyle.define([
  { tag: tagsCfg.console, color: "#45c4b0" },
  { tag: tagsCfg.cmd, color: "#ffb347" },
  { tag: tagsCfg.instring, color: "#ffb347" },
  /** Bind key — orchid, distinct from cmds / strings / cvars */
  { tag: tagsCfg.bindKey, color: "#d4a5ff" },
  /** +hold / press */
  { tag: tagsCfg.plusCmd, color: "#7ee787" },
  /** -release */
  { tag: tagsCfg.minusCmd, color: "#ff8b8b" },
  { tag: t.keyword, color: "#ffb347" },
  { tag: t.variableName, color: "#ffb347" },
  { tag: t.definition(t.variableName), color: "#ffb347" },
  { tag: t.atom, color: "#ffb347" },
  { tag: t.propertyName, color: "#82aaff" },
  { tag: t.string, color: "#c3e88d" },
  { tag: t.comment, color: "#8b97a8", fontStyle: "italic" },
  { tag: t.operator, color: "#89ddff" },
  { tag: t.number, color: "#f78c6c" },
]);

export const sourcecfgTheme = [
  syntaxHighlighting(sourcecfgHighlight),
  EditorView.theme(
    {
      "&": {
        height: "100%",
        fontSize: "0.85rem",
        backgroundColor: "transparent",
        color: "#e8eef4",
      },
      ".cm-scroller": {
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
        lineHeight: "1.45",
        overflow: "auto",
      },
      ".cm-content": {
        caretColor: "#e85d04",
        padding: "0.85rem 0",
      },
      ".cm-gutters": {
        backgroundColor: "transparent",
        color: "#8b97a8",
        border: "none",
        borderRight: "1px solid #2a323d",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "rgba(232, 93, 4, 0.08)",
        color: "#e8edf4",
      },
      ".cm-activeLine": {
        backgroundColor: "rgba(232, 93, 4, 0.06)",
      },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
        backgroundColor: "rgba(232, 93, 4, 0.22)",
      },
      ".cm-cursor": {
        borderLeftColor: "#e85d04",
      },
      ".cm-line": {
        padding: "0 1rem",
      },
    },
    { dark: true }
  ),
];
