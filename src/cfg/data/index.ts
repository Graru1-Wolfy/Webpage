/**
 * Jump HUB CFG dictionary — full corpus + API (copied from hub src/cfg/data).
 */
import { JumpHubCfgDict as Dict } from "./dict.js";
import { setSourceCfgLookups } from "../syntax/sourcecfg";

export type CfgKind =
  | "cmd"
  | "cvar"
  | "alias"
  | "input"
  | "server" // SourceMod / plugin (sm_*)
  | "meta"
  | "custom-cvar"
  | "custom-command"
  | "topic";

export type CfgEntry = {
  name: string;
  kind: CfgKind;
  args?: string;
  desc?: string;
  docs?: string;
  body?: string;
  category?: string;
  subcategory?: string;
  cheat?: boolean;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const JumpHubCfgDict: any = Dict;

/** Wire syntax coloring to the full dictionary. Call once at boot. */
export function bootDictLookups(): void {
  setSourceCfgLookups({
    getKind: (name) => JumpHubCfgDict.getKind?.(name) ?? null,
    isConsoleCmd: (name) => !!JumpHubCfgDict.isConsoleCmd?.(name),
  });
}
