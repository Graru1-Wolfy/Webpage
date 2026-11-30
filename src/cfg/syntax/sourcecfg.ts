/**
 * CodeMirror 6 StreamLanguage for Source / TF2 .cfg
 * Port of jump_hub_cfg CM5 sourcecfg mode (core console keywords + cmd/arg colors).
 * Dict-driven kind lookup hooks land in cfg-lang / cfg-dict phases.
 */
import { StreamLanguage } from "@codemirror/language";
import { Tag, tags as t } from "@lezer/highlight";
import { isConsoleKeyword } from "./keywords";

export const tagsCfg = {
  console: Tag.define(),
  cmd: Tag.define(),
  instring: Tag.define(),
  /** Bind / unbind key token (e.g. SPACE, mouse1). */
  bindKey: Tag.define(),
  /** +hold / press commands (e.g. +jump). */
  plusCmd: Tag.define(),
  /** -release commands (e.g. -jump). */
  minusCmd: Tag.define(),
};

type KindLookup = ((name: string) => string | null | undefined) | null;
type ConsoleLookup = ((name: string) => boolean) | null;

let kindLookup: KindLookup = null;
let consoleLookup: ConsoleLookup = null;

export function setSourceCfgLookups(options: {
  getKind?: KindLookup;
  isConsoleCmd?: ConsoleLookup;
} = {}) {
  if (typeof options.getKind === "function") kindLookup = options.getKind;
  if (typeof options.isConsoleCmd === "function") consoleLookup = options.isConsoleCmd;
}

type TokState = {
  lastCmd: string;
  atCmdHead: boolean;
  argCount: number;
  inString: boolean;
  inStrAtCmdHead: boolean;
  inStrLastCmd: string;
  inStrArgCount: number;
  inActionString: boolean;
  inKeyString: boolean;
  inPathString: boolean;
  /** echo "…" — literal console output, not script */
  inEchoString: boolean;
};

function isNumWord(word: string) {
  return /^-?\d+(\.\d+)?$/.test(word);
}

/** Style for +press / -release command names. */
function styleForSignedCmd(word: string): "cfg-plus" | "cfg-minus" | null {
  if (word.startsWith("+") && word.length > 1) return "cfg-plus";
  if (word.startsWith("-") && word.length > 1 && !isNumWord(word)) return "cfg-minus";
  return null;
}

function isConsoleToken(low: string) {
  return isConsoleKeyword(low) || !!(consoleLookup && consoleLookup(low));
}

function isTargetNameCmd(cmd: string, argCount: number) {
  return (
    (cmd === "toggle" ||
      cmd === "incrementvar" ||
      cmd === "multvar" ||
      cmd === "setinfo" ||
      cmd === "help") &&
    argCount === 1
  );
}

function styleForDictKind(kind: string | null | undefined): string | null {
  if (kind === "cvar" || kind === "custom-cvar") return "property";
  if (kind === "alias" || kind === "file-alias" || kind === "library-alias") return "def";
  if (
    kind === "cmd" ||
    kind === "input" ||
    kind === "server" ||
    kind === "custom-command"
  ) {
    return "cfg-cmd";
  }
  return null;
}

function isActionStringContext(state: TokState) {
  const cmd = state.lastCmd;
  if (cmd === "alias" || cmd === "bind") return state.argCount >= 1;
  return false;
}

function isKeyStringContext(state: TokState) {
  const cmd = state.lastCmd;
  return (cmd === "bind" || cmd === "unbind") && state.argCount === 0 && !state.atCmdHead;
}

function isPathStringContext(state: TokState) {
  const cmd = state.lastCmd;
  return (
    (cmd === "exec" || cmd === "exec_background") &&
    state.argCount === 0 &&
    !state.atCmdHead
  );
}

type Stream = {
  peek: () => string | undefined;
  next: () => string | undefined;
  eol: () => boolean;
  sol: () => boolean;
  eat: (match: string | RegExp) => string | undefined | boolean;
  eatSpace: () => boolean;
  match: (pat: string | RegExp, consume?: boolean) => boolean | RegExpMatchArray | null;
  current: () => string;
  skipToEnd: () => void;
};

function tokenString(stream: Stream, state: TokState): string | null {
  if (stream.eol()) return null;

  if (stream.peek() === '"') {
    stream.next();
    state.inString = false;
    state.inStrAtCmdHead = false;
    state.inStrLastCmd = "";
    state.inStrArgCount = 0;
    state.inActionString = false;
    state.inKeyString = false;
    state.inPathString = false;
    state.inEchoString = false;
    return "string";
  }

  if (stream.peek() === "\\") {
    stream.next();
    if (!stream.eol()) stream.next();
    return "string";
  }

  if (stream.eatSpace()) return "string";

  // echo "…" is console print text — never tokenize as cmds / +jump / ;
  if (state.inEchoString) {
    if (stream.match(/^[^"\\]+/)) return "string";
    stream.next();
    return "string";
  }

  if (stream.eat(";")) {
    state.inStrAtCmdHead = true;
    state.inStrLastCmd = "";
    state.inStrArgCount = 0;
    return "operator";
  }

  if (stream.match(/^[^\s";\\]+/)) {
    const word = stream.current();
    const low = word.toLowerCase();
    const atHead = state.inStrAtCmdHead;
    let argCount = state.inStrArgCount;
    if (atHead) {
      state.inStrAtCmdHead = false;
      state.inStrLastCmd = low;
      state.inStrArgCount = 0;
      argCount = 0;
    } else {
      state.inStrArgCount += 1;
      argCount = state.inStrArgCount;
    }

    if (isNumWord(word)) {
      return state.inActionString ? "number" : "string";
    }

    const signed = styleForSignedCmd(word);
    if (signed) return signed;
    if (isConsoleToken(low)) return "cfg-console";
    if (state.inKeyString) return "cfg-bindkey";
    if (state.inPathString) return "cfg-instring";

    if (state.inActionString) {
      if (atHead) {
        const kind = kindLookup?.(low);
        if (kind === "cvar" || kind === "custom-cvar") return "string";
        const fromDict = styleForDictKind(kind);
        if (fromDict) return fromDict;
        return "cfg-instring";
      }
      if (isTargetNameCmd(state.inStrLastCmd, argCount)) return "cfg-instring";
    }
    return "string";
  }

  stream.next();
  return "string";
}

function tokenBase(stream: Stream, state: TokState): string | null {
  if (stream.eatSpace()) return null;

  if (stream.match("//")) {
    stream.skipToEnd();
    return "comment";
  }

  if (stream.peek() === '"') {
    if (state.lastCmd === "echo" && stream.match(/^""(?=\s|$|\/\/|;)/)) {
      return null;
    }
    const echoCtx = state.lastCmd === "echo" && !state.atCmdHead;
    const actionCtx = !echoCtx && isActionStringContext(state);
    const keyCtx = !echoCtx && isKeyStringContext(state);
    const pathCtx = !echoCtx && isPathStringContext(state);
    if (state.atCmdHead) {
      state.atCmdHead = false;
      state.argCount = 0;
    } else {
      state.argCount += 1;
    }
    stream.next();
    state.inString = true;
    state.inStrAtCmdHead = !echoCtx;
    state.inStrLastCmd = "";
    state.inStrArgCount = 0;
    state.inActionString = actionCtx;
    state.inKeyString = keyCtx;
    state.inPathString = pathCtx;
    state.inEchoString = echoCtx;
    return "string";
  }

  if (stream.eat(";")) {
    state.lastCmd = "";
    state.atCmdHead = true;
    state.argCount = 0;
    return "operator";
  }

  if (stream.match(/^[^\s";]+/)) {
    const word = stream.current();
    const low = word.toLowerCase();
    const wasAtHead = state.atCmdHead;
    if (state.atCmdHead) {
      state.lastCmd = low;
      state.atCmdHead = false;
      state.argCount = 0;
    } else {
      state.argCount += 1;
    }
    if (isConsoleToken(low)) return "cfg-console";
    if (isNumWord(word)) return "number";
    {
      const signed = styleForSignedCmd(word);
      if (signed) return signed;
    }
    if (wasAtHead) {
      const fromDict = styleForDictKind(kindLookup?.(low));
      if (fromDict) return fromDict;
      return "variable";
    }
    // Unquoted echo args are also literal console text
    if (state.lastCmd === "echo") return "string";
    if (state.lastCmd === "alias" && state.argCount === 1) return "def";
    if (
      (state.lastCmd === "bind" || state.lastCmd === "unbind") &&
      state.argCount === 1
    ) {
      return "cfg-bindkey";
    }
    if (state.lastCmd === "bind" && state.argCount === 2) {
      const signed = styleForSignedCmd(word);
      if (signed) return signed;
      return "atom";
    }
    if (state.lastCmd === "alias" && state.argCount >= 2) {
      const signed = styleForSignedCmd(word);
      if (signed) return signed;
      return "atom";
    }
    if (
      (state.lastCmd === "exec" || state.lastCmd === "exec_background") &&
      state.argCount === 1
    ) {
      return "atom";
    }
    if (isTargetNameCmd(state.lastCmd, state.argCount)) return "atom";
    return null;
  }

  stream.next();
  return null;
}

function startState(): TokState {
  return {
    lastCmd: "",
    atCmdHead: true,
    argCount: 0,
    inString: false,
    inStrAtCmdHead: false,
    inStrLastCmd: "",
    inStrArgCount: 0,
    inActionString: false,
    inKeyString: false,
    inPathString: false,
    inEchoString: false,
  };
}

export const sourcecfgLanguage = StreamLanguage.define({
  name: "sourcecfg",
  startState,
  copyState(state) {
    return { ...state };
  },
  token(stream, state) {
    const s = state as TokState;
    const st = stream as unknown as Stream;
    if (st.sol() && s.inString) {
      const peek = st.peek();
      if (peek !== '"') {
        s.inString = false;
        s.inStrAtCmdHead = false;
        s.inStrLastCmd = "";
        s.inStrArgCount = 0;
        s.inActionString = false;
        s.inKeyString = false;
        s.inPathString = false;
        s.inEchoString = false;
      }
    }
    if (st.sol() && !s.inString) {
      s.atCmdHead = true;
      s.argCount = 0;
    }
    return s.inString ? tokenString(st, s) : tokenBase(st, s);
  },
  languageData: {
    commentTokens: { line: "//" },
  },
  tokenTable: {
    comment: t.comment,
    string: t.string,
    number: t.number,
    operator: t.operator,
    atom: t.atom,
    def: t.definition(t.variableName),
    property: t.propertyName,
    variable: t.variableName,
    keyword: t.keyword,
    "cfg-console": tagsCfg.console,
    "cfg-cmd": tagsCfg.cmd,
    "cfg-instring": tagsCfg.instring,
    "cfg-bindkey": tagsCfg.bindKey,
    "cfg-plus": tagsCfg.plusCmd,
    "cfg-minus": tagsCfg.minusCmd,
  },
});
