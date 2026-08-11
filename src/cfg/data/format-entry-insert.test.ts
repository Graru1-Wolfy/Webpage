import { beforeAll, describe, expect, it } from "vitest";
import { JumpHubCfgDict } from "./dict.js";

type PackEntry = {
  name: string;
  kind?: string;
  body?: string;
  id?: string;
};

describe("formatEntryInsert", () => {
  beforeAll(() => {
    JumpHubCfgDict.setCustomCommands(JumpHubCfgDict.defaultCustomCommandSeeds());
  });

  it("inserts ency_ctap alias definitions", () => {
    const e = JumpHubCfgDict.getCustomCommand("ency_ctap") as PackEntry | null;
    expect(e?.kind).toBe("custom-command");
    expect(e?.body).toMatch(/alias "\+ctap"/);
    const insert = JumpHubCfgDict.formatEntryInsert(e!);
    expect(insert).toContain('alias "+ctap"');
    expect(insert).toContain('alias "-ctap"');
    expect(insert).not.toBe("ency_ctap");
  });

  it("inserts ency_jds alias definitions", () => {
    const e = JumpHubCfgDict.getCustomCommand("ency_jds") as PackEntry | null;
    const insert = JumpHubCfgDict.formatEntryInsert(e!);
    expect(insert).toContain("+jds");
    expect(insert).toMatch(/alias/);
  });

  it("inserts dict alias bodies when present", () => {
    const withBody = JumpHubCfgDict.listDictAliases().find(
      (a: PackEntry) => a.body
    ) as PackEntry | undefined;
    expect(withBody).toBeTruthy();
    const insert = JumpHubCfgDict.formatEntryInsert(withBody!);
    expect(insert.length).toBeGreaterThan(0);
    expect(insert).toBe(String(withBody!.body).replace(/\s+$/, ""));
  });

  it("uses bind/alias names in pack descriptions", () => {
    const e = JumpHubCfgDict.getCustomCommand("ency_ctap") as PackEntry | null;
    const names = JumpHubCfgDict.listAliasNamesFromBody(e!.body) as string[];
    expect(names).toEqual(expect.arrayContaining(["+ctap", "-ctap"]));
    const help = JumpHubCfgDict.entryHelpText(e!) as string;
    expect(help).toContain("+ctap");
    expect(help).toContain("-ctap");
  });

  it("does not suggest commands inside echo text", () => {
    const comps = JumpHubCfgDict.getCompletions("bin", {
      mode: "echo-text",
      parentCmd: "echo",
      text: 'echo "bin',
    });
    expect(comps).toEqual([]);
  });

  it("tags bind keys as keyboard or mouse", () => {
    expect(JumpHubCfgDict.classifyBindKeyTag("SPACE")).toBe("keyboard");
    expect(JumpHubCfgDict.classifyBindKeyTag("A")).toBe("keyboard");
    expect(JumpHubCfgDict.classifyBindKeyTag("KP_5")).toBe("keyboard");
    expect(JumpHubCfgDict.classifyBindKeyTag("MOUSE2")).toBe("mouse");
    expect(JumpHubCfgDict.classifyBindKeyTag("MWHEELDOWN")).toBe("mouse");
    expect(JumpHubCfgDict.formatBindKeyDescription("MOUSE1")).toBe(
      "MOUSE1 · mouse"
    );
    expect(JumpHubCfgDict.formatBindKeyDescription("SPACE")).toBe(
      "SPACE · keyboard"
    );
    const comps = JumpHubCfgDict.getCompletions("MO", {
      mode: "key",
      text: "bind ",
    });
    const mouse1 = comps.find((c: { text: string }) => c.text === "MOUSE1");
    expect(mouse1?.description).toBe("MOUSE1 · mouse");
  });
});
