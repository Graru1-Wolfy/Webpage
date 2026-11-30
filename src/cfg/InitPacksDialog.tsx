import { useMemo, useState } from "react";
import { buildInitPacks } from "./init-packs.js";

type Pack = {
  id: string;
  label: string;
  desc: string;
  checked?: boolean;
  caution?: boolean;
  dirs?: string[];
  files?: Array<{ path: string; content: string }>;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onApply: (packs: Pack[], merge: boolean) => void;
};

export function InitPacksDialog({ open, onClose, onApply }: Props) {
  const packs = useMemo(() => buildInitPacks() as Pack[], []);
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(packs.map((p) => [p.id, !!p.checked]))
  );
  const [merge, setMerge] = useState(true);

  if (!open) return null;

  return (
    <div
      className="cfg-modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cfg-modal" role="dialog" aria-modal="true" aria-labelledby="init-packs-title">
        <header className="cfg-modal-head">
          <h2 id="init-packs-title">Create default structure</h2>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="cfg-modal-body">
          <p className="muted">
            Choose starter packs. Browser VFS only — does not write to your TF2 install.
          </p>
          <ul className="cfg-pack-list">
            {packs.map((p) => (
              <li key={p.id}>
                <label className="cfg-pack-item">
                  <input
                    type="checkbox"
                    checked={!!selected[p.id]}
                    onChange={(e) =>
                      setSelected((s) => ({ ...s, [p.id]: e.target.checked }))
                    }
                  />
                  <span>
                    <strong>
                      {p.label}
                      {p.caution ? " ⚠" : ""}
                    </strong>
                    <span className="muted">{p.desc}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <label className="cfg-pack-merge">
            <input
              type="checkbox"
              checked={merge}
              onChange={(e) => setMerge(e.target.checked)}
            />
            Merge into current project (unchecked replaces with a blank tree first)
          </label>
        </div>
        <footer className="cfg-modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const chosen = packs.filter((p) => selected[p.id]);
              if (!chosen.length) {
                window.alert("Select at least one pack.");
                return;
              }
              onApply(chosen, merge);
              onClose();
            }}
          >
            Apply
          </button>
        </footer>
      </div>
    </div>
  );
}
