import { useEffect, useState } from "react";
import { JumpHubCfgDict } from "./data";
import { formatAliasLine } from "./lang/format";
import {
  loadCustomCommandsState,
  loadCustomCvarsState,
  persistCustomCommandsState,
  persistCustomCvarsState,
} from "./library-state.js";

export type LibCreateSeed = {
  type?: "alias" | "cmds" | "cvars";
  name?: string;
  desc?: string;
  body?: string;
  value?: string;
};

type Props = {
  open: boolean;
  seed?: LibCreateSeed | null;
  onClose: () => void;
  onSaved: (opts: { insertText?: string }) => void;
};

type CreateType = "alias" | "cmds" | "cvars";

export function LibCreateDialog({ open, seed, onClose, onSaved }: Props) {
  const [type, setType] = useState<CreateType>("alias");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [body, setBody] = useState("");
  const [value, setValue] = useState("1");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const t =
      seed?.type === "cmds" || seed?.type === "cvars" ? seed.type : "alias";
    const n = String(seed?.name || "").trim();
    setType(t);
    setName(n);
    setDesc(String(seed?.desc || ""));
    setValue(seed?.value != null ? String(seed.value) : "1");
    let b = String(seed?.body || "");
    if (!b && t === "alias" && n) b = formatAliasLine(n, "");
    setBody(b);
    setError("");
  }, [open, seed]);

  if (!open) return null;

  const save = (insertAfter: boolean) => {
    const n = name.trim();
    if (type === "cvars") {
      if (JumpHubCfgDict.isValidCustomCvarName && !JumpHubCfgDict.isValidCustomCvarName(n)) {
        setError("Name required: letters/digits/underscore; no +/-.");
        return;
      }
      if (!n) {
        setError("Name required.");
        return;
      }
      const low = n.toLowerCase();
      let list = (loadCustomCvarsState() || []).slice();
      list = list.filter((c: { name: string }) => String(c.name).toLowerCase() !== low);
      list.push({ name: n, value, desc });
      persistCustomCvarsState(list);
      const line =
        JumpHubCfgDict.formatSetinfoLine?.(n, value) || `setinfo ${n} "${value}"`;
      onSaved({ insertText: insertAfter ? line : undefined });
      onClose();
      return;
    }

    if (!n) {
      setError("Name / id required.");
      return;
    }
    const id =
      JumpHubCfgDict.slugifyCommandId?.(n) || n.toLowerCase().replace(/\s+/g, "_");
    let b = body.trim();
    if (type === "alias" && !b) b = formatAliasLine(n, "");
    if (!b) {
      setError("Body required.");
      return;
    }
    let list = (loadCustomCommandsState() || []).slice();
    list = list.filter(
      (c: { id?: string; name?: string }) =>
        String(c.id || c.name || "").toLowerCase() !== id
    );
    list.push({
      id,
      name: n,
      desc,
      body: b,
      tags: type === "alias" ? ["alias"] : [],
    });
    persistCustomCommandsState(list);
    onSaved({ insertText: insertAfter ? b : undefined });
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
          <h2>Create in Library</h2>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="cfg-modal-body">
          <div className="cfg-lib-actions">
            {(
              [
                ["alias", "Alias"],
                ["cmds", "Commands"],
                ["cvars", "setinfo"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`btn btn-ghost btn-small${type === id ? " is-active-tab" : ""}`}
                onClick={() => setType(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="muted cfg-lib-blurb">
            {type === "cvars"
              ? "Add a custom setinfo cvar to Library → setinfo."
              : type === "cmds"
                ? "Add a command pack to Library → Commands."
                : "Add an alias pack to Library."}
          </p>
          <label className="cfg-field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label className="cfg-field">
            <span>Description</span>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} />
          </label>
          {type === "cvars" ? (
            <label className="cfg-field">
              <span>Value</span>
              <input value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
          ) : (
            <label className="cfg-field">
              <span>Body</span>
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                spellCheck={false}
              />
            </label>
          )}
          {error ? <p className="cfg-form-error">{error}</p> : null}
        </div>
        <footer className="cfg-modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => save(false)}>
            Save
          </button>
          <button type="button" className="btn btn-primary" onClick={() => save(true)}>
            Save & Insert
          </button>
        </footer>
      </div>
    </div>
  );
}
