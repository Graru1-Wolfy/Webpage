/** Jump HUB CFG — bind/alias string formatting */

export function stripQuotes(s: string): string {
  return String(s || "")
    .trim()
    .replace(/^"|"$/g, "");
}

export function stripOuterQuotes(raw: string): string {
  let t = String(raw ?? "").trim();
  while (t.length >= 2 && t.charAt(0) === '"' && t.charAt(t.length - 1) === '"') {
    t = t.slice(1, -1).trim();
  }
  return t;
}

export function unescapeCfgQuoted(raw: string): string {
  return String(raw ?? "").replace(/\\(["\\])/g, "$1");
}

export function escapeCfgQuoted(raw: string): string {
  return String(raw ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function normalizeBindKey(raw: string): string {
  return stripOuterQuotes(raw);
}

export function normalizeBindAction(raw: string): string {
  return stripOuterQuotes(raw);
}

export function quoteCfgString(raw: string): string {
  const inner = unescapeCfgQuoted(stripOuterQuotes(raw));
  return `"${escapeCfgQuoted(inner)}"`;
}

export function formatBindLine(key: string, action: string): string {
  const k = normalizeBindKey(key);
  const a = normalizeBindAction(action);
  if (!k || !a) return "";
  return `bind ${k} ${quoteCfgString(a)}`;
}

export function formatAliasLine(name: string, body: string): string {
  const n = stripOuterQuotes(name);
  if (!n) return "";
  return `alias ${n} ${quoteCfgString(body)}`;
}

/** Map a KeyboardEvent to a TF2 bind key token, or null if unknown. */
export function keyboardEventToTf2Key(e: KeyboardEvent): string | null {
  const code = e.code || "";
  const key = e.key || "";
  const byCode: Record<string, string> = {
    Space: "SPACE",
    ControlLeft: "CTRL",
    ControlRight: "CTRL",
    ShiftLeft: "SHIFT",
    ShiftRight: "SHIFT",
    AltLeft: "ALT",
    AltRight: "ALT",
    MetaLeft: "ALT",
    MetaRight: "ALT",
    Tab: "TAB",
    CapsLock: "CAPSLOCK",
    Enter: "ENTER",
    NumpadEnter: "KP_ENTER",
    Escape: "ESCAPE",
    Backspace: "BACKSPACE",
    Delete: "DEL",
    Insert: "INS",
    Home: "HOME",
    End: "END",
    PageUp: "PGUP",
    PageDown: "PGDN",
    ArrowUp: "UPARROW",
    ArrowDown: "DOWNARROW",
    ArrowLeft: "LEFTARROW",
    ArrowRight: "RIGHTARROW",
    Semicolon: "SEMICOLON",
    Pause: "PAUSE",
    NumpadDivide: "KP_SLASH",
    NumpadMultiply: "KP_MULTIPLY",
    NumpadSubtract: "KP_MINUS",
    NumpadAdd: "KP_PLUS",
    NumpadDecimal: "KP_DEL",
    Numpad0: "KP_INS",
    Numpad1: "KP_END",
    Numpad2: "KP_DOWNARROW",
    Numpad3: "KP_PGDN",
    Numpad4: "KP_LEFTARROW",
    Numpad5: "KP_5",
    Numpad6: "KP_RIGHTARROW",
    Numpad7: "KP_HOME",
    Numpad8: "KP_UPARROW",
    Numpad9: "KP_PGUP",
  };
  if (byCode[code]) return byCode[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  if (key.length === 1 && /[a-zA-Z0-9]/.test(key)) return key.toUpperCase();
  return null;
}
