import { useEffect, useMemo, useState } from "react";
import { JumpHubCfgDict } from "./data";
import {
  getBindReplaceLine,
  getEditorBridge,
  setBindReplaceLine,
} from "./editorApi";
import { formatBindLine, keyboardEventToTf2Key } from "./lang/format";

export type BindDialogSeed = {
  key?: string;
  action?: string;
  replaceLine?: number | null;
  capture?: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onInsert: (line: string) => void;
  seed?: BindDialogSeed | null;
  localAliases?: string[];
};

const QUICK_BIND_KEYS = [
  "MOUSE1",
  "MOUSE2",
  "MOUSE3",
  "MOUSE4",
  "MOUSE5",
  "MWHEELUP",
  "MWHEELDOWN",
  "SPACE",
  "SHIFT",
  "CTRL",
  "ALT",
];

type SuggestItem = {
  name: string;
  kind: string;
  desc: string;
  isAlias?: boolean;
};

function bindActionSuggestions(
  query: string,
  localAliases: string[]
): SuggestItem[] {
  const q = String(query || "").toLowerCase();
  const out: SuggestItem[] = [];
  const seen = new Set<string>();
  const add = (name: string, kind: string, desc: string) => {
    const n = String(name || "").trim();
    if (!n) return;
    const low = n.toLowerCase();
    if (seen.has(low)) return;
    if (q && !low.includes(q) && !(desc || "").toLowerCase().includes(q)) return;
    seen.add(low);
    out.push({
      name: n,
      kind,
      desc: desc || "",
      isAlias: kind === "Alias" || kind === "Library",
    });
  };

  for (const a of localAliases) add(a, "Alias", a);
  for (const e of JumpHubCfgDict.ENTRIES || []) {
    if (e?.kind === "alias") {
      add(
        e.name,
        "Library",
        JumpHubCfgDict.entryHelpText?.(e) || e.desc || e.name
      );
    }
  }
  for (const e of JumpHubCfgDict.listCustomCommandEntries?.() || []) {
    const names = JumpHubCfgDict.listAliasNamesFromBody?.(e.body) || [];
    const help = JumpHubCfgDict.entryHelpText?.(e) || e.desc || e.name;
    add(e.name, "Pack", help);
    for (const n of names) add(n, "Alias", `${n} · ${e.name}`);
  }
  for (const e of JumpHubCfgDict.ENTRIES || []) {
    if (!e || e.kind === "cvar" || e.kind === "meta" || e.kind === "alias") continue;
    add(e.name, e.kind || "cmd", e.desc || e.name);
  }
  out.sort((a, b) => {
    const al = a.name.toLowerCase();
    const bl = b.name.toLowerCase();
    const ap = q && al.startsWith(q) ? 0 : 1;
    const bp = q && bl.startsWith(q) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    const aRank = a.kind === "Alias" ? 0 : a.kind === "Library" ? 1 : 2;
    const bRank = b.kind === "Alias" ? 0 : b.kind === "Library" ? 1 : 2;
    if (aRank !== bRank) return aRank - bRank;
    return al.localeCompare(bl);
  });
  return out.slice(0, 36);
}

export function BindDialog({
  open,
  onClose,
  onInsert,
  seed,
  localAliases = [],
}: Props) {
  const [key, setKey] = useState("SPACE");
  const [action, setAction] = useState("+jump");
  const [listening, setListening] = useState(false);

  const keys = useMemo(
    () =>
      (JumpHubCfgDict.COMMON_KEYS as string[] | undefined) || QUICK_BIND_KEYS,
    []
  );

  const suggestions = useMemo(
    () => (action.trim() ? bindActionSuggestions(action, localAliases) : []),
    [action, localAliases]
  );

  useEffect(() => {
    if (!open) return;
    if (seed) {
      setKey(seed.key || "");
      setAction(seed.action || "+jump");
      setListening(!!seed.capture || !seed.key);
      if (typeof seed.replaceLine === "number") {
        setBindReplaceLine(seed.replaceLine);
      }
    } else {
      setKey("SPACE");
      setAction("+jump");
      setListening(false);
      setBindReplaceLine(null);
    }
  }, [open, seed]);

  useEffect(() => {
    if (!open || !listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      const tf2 = keyboardEventToTf2Key(e);
      if (tf2) {
        setKey(tf2);
        setListening(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, listening]);

  if (!open) return null;

  const preview = formatBindLine(key, action);
  const replacing = typeof getBindReplaceLine() === "number";

  const commit = () => {
    if (!preview) return;
    const replace = getBindReplaceLine();
    const bridge = getEditorBridge();
    if (typeof replace === "number" && bridge) {
      bridge.replaceLine(replace, preview);
      setBindReplaceLine(null);
    } else {
      onInsert(preview);
    }
    onClose();
  };

  return (
    <div
      className="cfg-modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cfg-modal" role="dialog" aria-modal="true">
        <header className="cfg-modal-head">
          <h2>Bind helper</h2>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="cfg-modal-body">
          <label className="cfg-field">
            <span>Key</span>
            <div className="cfg-field-row">
              <input
                list="cfg-keybind-key-list"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <datalist id="cfg-keybind-key-list">
                {keys.map((k) => (
                  <option
                    key={k}
                    value={k}
                    label={
                      JumpHubCfgDict.formatBindKeyDescription?.(k) || k
                    }
                  />
                ))}
              </datalist>
              <button
                type="button"
                className={`btn btn-ghost btn-small${listening ? " is-listening" : ""}`}
                onClick={() => setListening(true)}
              >
                {listening ? "Press a key…" : "Capture"}
              </button>
            </div>
          </label>
          <div className="cfg-bind-chips">
            {QUICK_BIND_KEYS.map((k) => {
              const tag = JumpHubCfgDict.classifyBindKeyTag?.(k) || "keyboard";
              return (
                <button
                  key={k}
                  type="button"
                  className="cfg-insert-pill"
                  title={JumpHubCfgDict.formatBindKeyDescription?.(k) || k}
                  onClick={() => setKey(k)}
                >
                  {k}
                  <span className="muted" style={{ marginLeft: "0.35em", fontSize: "0.85em" }}>
                    {tag}
                  </span>
                </button>
              );
            })}
          </div>
          <label className="cfg-field">
            <span>Action</span>
            <div className="cfg-field-row">
              <input value={action} onChange={(e) => setAction(e.target.value)} />
              <button
                type="button"
                className={`btn btn-ghost btn-small${action.startsWith("+") ? " is-active-tab" : ""}`}
                onClick={() =>
                  setAction((a) => {
                    const bare = a.replace(/^[+-]/, "");
                    return bare ? `+${bare}` : "+";
                  })
                }
                title="+hold prefix"
              >
                +
              </button>
              <button
                type="button"
                className={`btn btn-ghost btn-small${action.startsWith("-") ? " is-active-tab" : ""}`}
                onClick={() =>
                  setAction((a) => {
                    const bare = a.replace(/^[+-]/, "");
                    return bare ? `-${bare}` : "-";
                  })
                }
                title="-release prefix"
              >
                −
              </button>
            </div>
          </label>
          <div className="cfg-bind-chips">
            {["+jump", "+duck", "+attack", "+rj", "+cjump"].map((a) => (
              <button
                key={a}
                type="button"
                className="cfg-insert-pill"
                onClick={() => setAction(a)}
              >
                {a}
              </button>
            ))}
          </div>
          {suggestions.length ? (
            <ul className="cfg-keybind-suggest" role="listbox">
              {suggestions.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    className={`cfg-keybind-suggest-item${item.isAlias ? " is-alias" : ""}`}
                    onClick={() => setAction(item.name)}
                  >
                    <code>{item.name}</code>
                    <span className="muted">{item.kind}</span>
                    <span className="muted cfg-keybind-suggest-desc">{item.desc}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="cfg-bind-preview">
            Preview: <code>{preview || "(incomplete)"}</code>
            {replacing ? (
              <span className="muted"> · replaces current bind line</span>
            ) : null}
          </p>
        </div>
        <footer className="cfg-modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!preview}
            onClick={commit}
          >
            {replacing ? "Replace" : "Insert"}
          </button>
        </footer>
      </div>
    </div>
  );
}
