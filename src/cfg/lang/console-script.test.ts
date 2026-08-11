import { describe, it, expect } from "vitest";
import {
  consoleArityIssue,
  consoleUsage,
  formatCvarArgSnippet,
  formatFullCmdSnippet,
  getConsoleScriptBehavior,
  releasePairName,
} from "./console-script";
import { createLintEngine, LINT_RULES } from "./lint-rules.js";
import { tokenizeLine, splitCfgCommands, isCommandKnown } from "./parse";
import { stripQuotes, formatBindLine, formatAliasLine } from "./format";

describe("console-script shared rules", () => {
  it("exposes console-aligned arity for toggle / incrementvar / multvar / find", () => {
    expect(consoleArityIssue("toggle", 1)?.usage).toMatch(/toggle/);
    expect(consoleArityIssue("toggle", 2)).toBeNull();
    expect(consoleArityIssue("incrementvar", 4)?.usage).toMatch(/incrementvar/);
    expect(consoleArityIssue("incrementvar", 5)).toBeNull();
    expect(consoleArityIssue("multvar", 3)?.usage).toMatch(/multvar/);
    expect(consoleArityIssue("find", 1)?.usage).toMatch(/find/);
    expect(consoleArityIssue("find", 2)).toBeNull();
  });

  it("maps +alias to -release pair", () => {
    expect(releasePairName("+rj")).toBe("-rj");
    expect(releasePairName("rj")).toBeNull();
  });

  it("treats echo args as free console text (no command hints)", () => {
    expect(getConsoleScriptBehavior("echo")?.hintMode).toBe("echo-text");
    expect(getConsoleScriptBehavior("echo")?.usage).toMatch(/echo/);
  });

  it("formats cvar arg snippets by parent cmd kind", () => {
    const row = {
      text: "cl_interp",
      toggle: "0 0.0152",
      delta: "0 0.1 0.0152",
      factor: "0 0.1 2",
      desc: "Interp",
    };
    expect(formatCvarArgSnippet(row, "toggle-values")).toBe("cl_interp 0 0.0152");
    expect(formatCvarArgSnippet(row, "minmax-delta")).toBe("cl_interp 0 0.1 0.0152");
    expect(formatFullCmdSnippet("incrementvar", row)).toBe(
      "incrementvar cl_interp 0 0.1 0.0152"
    );
  });

  it("returns usage strings", () => {
    expect(consoleUsage("bind")).toMatch(/bind/);
    expect(getConsoleScriptBehavior("exec")?.hintMode).toBe("exec-file");
  });
});

describe("lint engine boot", () => {
  it("exposes rules and creates an engine", () => {
    expect(LINT_RULES && typeof LINT_RULES === "object").toBe(true);
    expect(Object.keys(LINT_RULES).length).toBeGreaterThan(0);
    const engine = createLintEngine({
      tokenizeLine,
      stripQuotes,
      splitCfgCommands,
      formatBindLine,
      formatAliasLine,
      isCommandKnown,
      getDict: () => null,
    });
    expect(typeof engine.lint).toBe("function");
    const anns = engine.lint('bind SPACE "+jump"\n', {});
    expect(Array.isArray(anns)).toBe(true);
  });
});
