/** Valve/Source core console + scripting cmds — token style `cfg-console` (teal). */
export const CONSOLE_KEYWORDS = new Set([
  "alias",
  "bind",
  "bind_mac",
  "clear",
  "condump",
  "cvarlist",
  "diff",
  "echo",
  "exec",
  "exec_background",
  "find",
  "help",
  "incrementvar",
  "key_findbinding",
  "key_listboundkeys",
  "multvar",
  "quit",
  "setinfo",
  "stuffcmds",
  "toggle",
  "unbind",
  "unbindall",
  "version",
  "wait",
]);

export function isConsoleKeyword(name: string): boolean {
  return CONSOLE_KEYWORDS.has(name.toLowerCase());
}
