/* Jump HUB CFG — Suggestions to improve */
import { JumpHubCfgDict } from "../data";
import {
  stripInlineComment,
  splitCfgCommands,
  tokenizeLine,
  isCommandKnown,
} from "./parse";
import { stripQuotes, formatBindLine, formatAliasLine } from "./format";

const Dict = () => JumpHubCfgDict || null;

/** TF2 class cfg basenames (root-level scout.cfg … spy.cfg). */
const TF2_CLASSES = [
  "scout",
  "soldier",
  "pyro",
  "demoman",
  "heavyweapons",
  "engineer",
  "medic",
  "sniper",
  "spy",
];

function improveCfgTips(text, ctx) {
  const d = Dict();
  const path = String(ctx?.path || "").replace(/\\/g, "/").toLowerCase();
  const base = path.split("/").pop() || "";
  const lines = String(text || "").split(/\r?\n/);
  const tips = [];
  const seen = new Set();
  const MAX = 8;
  const vfsFiles = Array.isArray(ctx?.vfsFiles) ? ctx.vfsFiles : [];
  const execTargets =
    Array.isArray(ctx?.execTargets) && ctx.execTargets.length
      ? ctx.execTargets
      : d?.listExecTargetsFromVfs
        ? d.listExecTargetsFromVfs(vfsFiles)
        : [];

  const push = (tip) => {
    if (!tip || tips.length >= MAX) return;
    const key = tip.id || `${tip.severity}|${tip.message}|${tip.line || 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    tips.push(tip);
  };

  const localAliases = d?.collectAliasesFromText ? d.collectAliasesFromText(text) : new Set();
  const bindsByKey = new Map(); // key -> [{line, action, ch}]
  const bindActions = [];
  let hasExecJump = false;
  let hasNullCancel = false;
  let incompleteBinds = 0;
  let wasdRaw = 0;
  let wasdNull = 0;
  const wasdKeys = new Set(["w", "a", "s", "d"]);
  const execedKeys = new Set(); // normalized exec args already referenced
  const missingExecRefs = []; // { line, ch, file, i }

  lines.forEach((raw, i) => {
    const tok = tokenizeLine(raw);
    if (tok.empty) return;
    const { parts, cmd } = tok;
    const line = i + 1;

    if ((cmd === "exec" || cmd === "exec_background") && parts[1]) {
      const fileRaw = stripQuotes(parts[1].text);
      const fileKey = d?.normalizeExecLookupKey
        ? d.normalizeExecLookupKey(fileRaw)
        : fileRaw.toLowerCase().replace(/\.cfg$/i, "");
      if (fileKey === "jump") hasExecJump = true;
      if (fileKey) execedKeys.add(fileKey);
      if (
        vfsFiles.length &&
        fileRaw &&
        d?.execArgExistsInVfs &&
        !d.execArgExistsInVfs(fileRaw, vfsFiles)
      ) {
        missingExecRefs.push({
          line,
          ch: parts[1].start,
          file: fileRaw,
          i,
          cmd,
        });
      }
    } else if ((cmd === "exec" || cmd === "exec_background") && parts.length < 2) {
      const pick =
        execTargets.find((t) => t.base?.toLowerCase() === "jump") ||
        execTargets.find((t) => !t.isClass && !t.isTxt) ||
        execTargets[0];
      if (pick) {
        const arg = d?.formatExecArg ? d.formatExecArg(pick.execArg) : pick.execArg;
        push({
          id: `incomplete-exec-${line}`,
          severity: "warn",
          message: `${cmd} needs a file — try ${arg}`,
          line,
          ch: parts[0]?.end || 0,
          fix: {
            label: `exec ${arg}`,
            type: "replace-line",
            line: i,
            text: `${cmd} ${arg}`,
          },
        });
      }
    }

    if (cmd === "alias" && parts[1]) {
      const an = stripQuotes(parts[1].text).toLowerCase();
      if (/^[+\-]m(fwd|back|left|right)$/.test(an) || an === "nullmovement") hasNullCancel = true;
    }

    if (cmd === "bind") {
      if (parts.length < 2) {
        incompleteBinds += 1;
        if (incompleteBinds <= 2) {
          push({
            id: `incomplete-bind-${line}`,
            severity: "warn",
            message: "Incomplete bind — missing key and action",
            line,
            ch: parts[0]?.start || 0,
          });
        }
        return;
      }
      const keyTok = parts[1];
      const key = stripQuotes(keyTok.text);
      const keyLow = key.toLowerCase();
      if (parts.length < 3 || !stripQuotes(parts.slice(2).map((p) => p.text).join(" "))) {
        incompleteBinds += 1;
        if (incompleteBinds <= 3) {
          push({
            id: `incomplete-action-${line}`,
            severity: "warn",
            message: `Incomplete bind — missing action for ${key || "KEY"}`,
            line,
            ch: keyTok.end,
            fix: key
              ? {
                  label: "Add +jump",
                  type: "replace-line",
                  line: i,
                  text: formatBindLine(key, "+jump"),
                }
              : null,
          });
        }
        return;
      }

      // Harmful: quoted bind keys (TF2 accepts them, Jump HUB convention is bare)
      if (/^".*"$/.test(keyTok.text)) {
        push({
          id: `quoted-key-${line}`,
          severity: "info",
          message: `Unquote bind key ${key} (convention: bind KEY "action")`,
          line,
          ch: keyTok.start,
          fix: {
            label: "Unquote key",
            type: "replace-line",
            line: i,
            text: formatBindLine(key, stripQuotes(parts.slice(2).map((p) => p.text).join(" "))),
          },
        });
      }

      const action = stripQuotes(parts.slice(2).map((p) => p.text).join(" "));
      const actionLow = action.toLowerCase();
      const entry = { line, ch: keyTok.start, action };
      if (!bindsByKey.has(keyLow)) bindsByKey.set(keyLow, []);
      bindsByKey.get(keyLow).push(entry);
      bindActions.push({ line, key, action, actionLow });

      if (wasdKeys.has(keyLow)) {
        if (/^[+\-]m(fwd|back|left|right)\b/.test(actionLow) || actionLow.includes("+mfwd") || actionLow.includes("+mleft")) {
          wasdNull += 1;
        } else if (
          /\+forward|\+back|\+moveleft|\+moveright/.test(actionLow)
        ) {
          wasdRaw += 1;
        }
      }

      // Unknown action head with typo tip
      const headAct = stripQuotes((action.match(/^[^\s;]+/) || [""])[0]).toLowerCase();
      if (headAct && !isCommandKnown(headAct, localAliases)) {
        const tip = d?.suggestTypo?.(headAct);
        if (tip) {
          push({
            id: `typo-${line}-${headAct}`,
            severity: "warn",
            message: `Unknown "${headAct}" — did you mean "${tip}"?`,
            line,
            ch: parts[2]?.start || 0,
            fix: {
              label: `Use ${tip}`,
              type: "replace-line",
              line: i,
              text: formatBindLine(key, action.replace(new RegExp(`^${headAct.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), tip)),
            },
          });
        }
      }
    }

    if (cmd === "alias" && parts[1] && /^".*"$/.test(parts[1].text)) {
      push({
        id: `quoted-alias-${line}`,
        severity: "info",
        message: "Don't quote alias names — quote the body only",
        line,
        ch: parts[1].start,
        fix: parts.length >= 3
          ? {
              label: "Fix quotes",
              type: "replace-line",
              line: i,
              text: formatAliasLine(stripQuotes(parts[1].text), stripQuotes(parts.slice(2).map((p) => p.text).join(" "))),
            }
          : null,
      });
    }

    // Top-level unknown with did-you-mean (soft; lint already marks)
    if (
      cmd &&
      cmd !== "bind" &&
      cmd !== "alias" &&
      cmd !== "unbind" &&
      !isCommandKnown(cmd, localAliases)
    ) {
      const tip = d?.suggestTypo?.(cmd);
      if (tip) {
        push({
          id: `typo-cmd-${line}`,
          severity: "warn",
          message: `Unknown "${cmd}" — did you mean "${tip}"?`,
          line,
          ch: parts[0]?.start || 0,
          fix: {
            label: `Use ${tip}`,
            type: "replace-line",
            line: i,
            text: raw.slice(0, parts[0]?.start || 0) + tip + raw.slice(parts[0]?.end || 0),
          },
        });
      } else {
        push({
          id: `unknown-cmd-${line}`,
          severity: "info",
          message: `Unknown "${cmd}" — create it in Library?`,
          line,
          ch: parts[0]?.start || 0,
          libCreate: { type: "alias", name: cmd },
        });
      }
    }
  });

  // Duplicate binds
  bindsByKey.forEach((list, key) => {
    if (list.length < 2) return;
    const last = list[list.length - 1];
    push({
      id: `dup-bind-${key}`,
      severity: "warn",
      message: `Duplicate bind on ${key.toUpperCase()} (${list.length}×) — last wins`,
      line: last.line,
      ch: last.ch,
    });
  });

  // TF2 starter: autoexec missing exec jump.cfg (when jump.cfg exists in the tree)
  if (base === "autoexec.cfg" && !hasExecJump && ctx?.hasJumpFile) {
    push({
      id: "missing-exec-jump",
      severity: "info",
      message: "Starter layout: add exec jump.cfg so jump.cfg aliases load",
      line: 1,
      ch: 0,
      fix: {
        label: "Insert exec jump.cfg",
        type: "insert-near-top",
        text: "exec jump.cfg",
      },
    });
  }

  // autoexec: recommend exec'ing existing class / custom root cfgs not yet referenced
  // (jump is handled above via missing-exec-jump)
  if (base === "autoexec.cfg" && execTargets.length) {
    ["soldier", "demoman"].forEach((name) => {
      if (execedKeys.has(name)) return;
      const target = execTargets.find((t) => t.base?.toLowerCase() === name);
      if (!target) return;
      const arg = d?.formatExecArg ? d.formatExecArg(target.execArg) : target.execArg;
      push({
        id: `recommend-exec-${name}`,
        severity: "info",
        message: `VFS has ${arg} — optional exec ${arg} (TF2 also auto-loads class cfgs)`,
        line: 1,
        ch: 0,
        fix: {
          label: `Insert exec ${arg}`,
          type: "insert-near-top",
          text: `exec ${arg}`,
        },
      });
    });
    // Other custom root scripts (not class / not valve defaults)
    const skipBases = new Set([
      "autoexec",
      "config",
      "listenserver",
      "jump",
      ...TF2_CLASSES,
    ]);
    execTargets
      .filter((t) => !t.nested && !t.isTxt && !t.isClass && !skipBases.has(t.base.toLowerCase()))
      .slice(0, 2)
      .forEach((t) => {
        const key = d?.normalizeExecLookupKey
          ? d.normalizeExecLookupKey(t.execArg)
          : t.base.toLowerCase();
        if (execedKeys.has(key)) return;
        const arg = d?.formatExecArg ? d.formatExecArg(t.execArg) : t.execArg;
        push({
          id: `recommend-exec-${key}`,
          severity: "info",
          message: `VFS has ${arg} — consider exec ${arg} from autoexec`,
          line: 1,
          ch: 0,
          fix: {
            label: `Insert exec ${arg}`,
            type: "insert-near-top",
            text: `exec ${arg}`,
          },
        });
      });
  }

  // exec points at a file that is not in the VFS tree
  missingExecRefs.slice(0, 3).forEach((ref) => {
    const alt =
      execTargets.find((t) => t.base?.toLowerCase() === "jump") ||
      execTargets.find((t) => !t.isClass) ||
      execTargets[0];
    const altArg = alt ? (d?.formatExecArg ? d.formatExecArg(alt.execArg) : alt.execArg) : "";
    push({
      id: `missing-exec-target-${ref.line}`,
      severity: "warn",
      message: altArg
        ? `${ref.cmd} "${ref.file}" not in VFS — did you mean ${altArg}?`
        : `${ref.cmd} "${ref.file}" not in VFS`,
      line: ref.line,
      ch: ref.ch,
      fix: altArg
        ? {
            label: `Use ${altArg}`,
            type: "replace-line",
            line: ref.i,
            text: `${ref.cmd} ${altArg}`,
          }
        : null,
    });
  });

  // Class cfg tip for soldier/demo without jump helper binds
  if (/^(soldier|demoman)\.cfg$/.test(base)) {
    const want = base.startsWith("soldier") ? "+rj" : "+cjump";
    const hasHelper = bindActions.some((b) => b.actionLow.includes(want));
    if (!hasHelper) {
      push({
        id: `class-helper-${base}`,
        severity: "info",
        message: `${base}: consider bind MOUSE2 "${want}" (from jump.cfg)`,
        line: Math.max(1, lines.length),
        ch: 0,
        fix: {
          label: `Add ${want}`,
          type: "append",
          text: formatBindLine("MOUSE2", want),
        },
      });
    }
  }

  // Nullmovement / null-cancel suggestion
  if (wasdRaw >= 2 && wasdNull === 0 && !hasNullCancel) {
    const pack =
      d?.getCustomCommand?.("nullmovement") ||
      (d?.defaultCustomCommandSeeds?.() || []).find((s) => s.id === "nullmovement");
    push({
      id: "nullmovement",
      severity: "info",
      message: "WASD uses raw +forward/+move* — consider nullmovement (null-cancel) pack",
      line: bindActions.find((b) => wasdKeys.has(b.key.toLowerCase()))?.line || 1,
      ch: 0,
      fix: {
        label: pack?.body ? "Import nullmovement" : "Open Commands",
        type: pack?.body ? "import-pack" : "open-commands",
        packId: "nullmovement",
        text: pack?.body || "",
      },
      libCreate: pack?.body
        ? undefined
        : { type: "cmds", name: "nullmovement", desc: "Null-cancel WASD", body: "" },
    });
  }

  // Soft: jump / Library aliases referenced but never defined in this file (and not exec jump.cfg)
  const jumpAliasNeed = ["+rj", "+cjump", "+jds"];
  jumpAliasNeed.forEach((name) => {
    const used = bindActions.some((b) => b.actionLow.includes(name));
    const defined = localAliases.has(name) || localAliases.has(name.slice(1));
    if (used && !defined && !hasExecJump) {
      const body = d?.formatAliasInsert?.(name) || "";
      push({
        id: `missing-alias-${name}`,
        severity: "info",
        message: `Uses ${name} but no alias / exec jump.cfg — available in Library → Aliases`,
        line: bindActions.find((b) => b.actionLow.includes(name))?.line || 1,
        ch: 0,
        fix: body
          ? {
              label: "Insert from Library",
              type: "append",
              text: body,
            }
          : { label: "Open Aliases", type: "open-aliases" },
        libCreate: body ? undefined : { type: "alias", name },
      });
    }
  });

  // Prefer warn over info when trimming
  tips.sort((a, b) => {
    const rank = (s) => (s === "warn" ? 0 : 1);
    return rank(a.severity) - rank(b.severity) || (a.line || 0) - (b.line || 0);
  });

  return tips.slice(0, MAX);
}

export { improveCfgTips };
