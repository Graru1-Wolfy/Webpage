import { useEffect, useMemo, useState } from "react";
import { JumpHubCfgDict, type CfgEntry } from "./data";

const FAV_KEY = "jumphub.cfg.refFavorites.v1";
const LIST_BUDGET = 900;

type Props = {
  open: boolean;
  onClose: () => void;
  definedAliases?: string[];
  onInsert: (line: string) => void;
  onBind?: (action: string) => void;
  /** Soft-select from editor cursor/hover when Reference is open. */
  softSelect?: string | null;
};

type RailModule = {
  id: string;
  label: string;
  categoryId?: string;
  prefix?: string;
  entries?: CfgEntry[];
};

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveFavorites(set: Set<string>) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

function entryInsertLine(e: CfgEntry): string {
  const fromDict = JumpHubCfgDict.formatEntryInsert?.(e);
  if (fromDict) return fromDict;
  if (e.kind === "alias") {
    return JumpHubCfgDict.formatAliasInsert?.(e.name) || `alias ${e.name} ""`;
  }
  return e.args ? `${e.name} ${e.args}` : e.name;
}

function entryDefinitionBody(e: CfgEntry | null | undefined): string {
  if (!e) return "";
  if (e.kind === "custom-command" || e.kind === "alias") {
    const body = String(e.body || "").replace(/\s+$/, "");
    if (body) return body;
    if (e.kind === "alias") {
      return String(JumpHubCfgDict.formatAliasInsert?.(e.name) || "").replace(/\s+$/, "");
    }
    const pack = JumpHubCfgDict.getCustomCommand?.(e.name);
    return String(pack?.body || "").replace(/\s+$/, "");
  }
  return "";
}

function entryDesc(e: CfgEntry): string {
  return (
    JumpHubCfgDict.entryHelpText?.(e) ||
    JumpHubCfgDict.getDescription?.(e.name) ||
    e.desc ||
    ""
  );
}

export function ReferenceDialog({
  open,
  onClose,
  definedAliases = [],
  onInsert,
  onBind,
  softSelect = null,
}: Props) {
  const [query, setQuery] = useState("");
  const [moduleId, setModuleId] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [railOpen, setRailOpen] = useState(true);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setPinned(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !softSelect || pinned) return;
    setSelected(softSelect);
  }, [open, softSelect, pinned]);

  const aliasOpts = useMemo(
    () => ({
      definedAliases: definedAliases.map((a) => a.toLowerCase()),
      importedAliases: [] as string[],
    }),
    [definedAliases]
  );

  const allEntries: CfgEntry[] = useMemo(() => {
    const list = JumpHubCfgDict.listEntries?.(query, null, aliasOpts) || [];
    return list as CfgEntry[];
  }, [query, aliasOpts]);

  const modules: RailModule[] = useMemo(() => {
    const topics = JumpHubCfgDict.listHelpTopics?.(query) || [];
    const grouped =
      JumpHubCfgDict.groupByPrefixCategories?.(allEntries, topics) || {};
    const rail: RailModule[] = [
      { id: "all", label: "All" },
      { id: "custom", label: "Custom" },
      { id: "favorites", label: "Favorites" },
    ];
    for (const m of grouped.customModules || []) {
      rail.push({
        id: `mod:custom:${m.id}`,
        label: m.label || m.id,
        prefix: m.prefix || m.id,
        entries: m.entries,
      });
    }
    for (const cat of grouped.categories || []) {
      const catId = String(cat.id || "cat");
      for (const p of cat.modules || []) {
        const pid = String(p.id || p.prefix || p.label || "p");
        rail.push({
          id: `mod:${catId}:${pid}`,
          label: p.label || p.prefix || pid,
          categoryId: catId,
          prefix: p.prefix,
          entries: p.entries,
        });
      }
    }
    return rail;
  }, [allEntries, query]);

  const filtered = useMemo(() => {
    let list = allEntries;
    if (moduleId === "favorites") {
      list = list.filter((e) => favorites.has(e.name));
    } else if (moduleId === "custom") {
      list = list.filter(
        (e) =>
          e.kind === "custom-cvar" ||
          e.kind === "custom-command" ||
          definedAliases.some((a) => a.toLowerCase() === e.name.toLowerCase())
      );
      const names = new Set(list.map((e) => e.name.toLowerCase()));
      for (const a of definedAliases) {
        if (names.has(a.toLowerCase())) continue;
        list = [
          ...list,
          {
            name: a,
            kind: "alias",
            desc: "In-file alias",
            category: "custom",
          },
        ];
      }
    } else if (moduleId.startsWith("mod:")) {
      const mod = modules.find((m) => m.id === moduleId);
      if (mod?.entries?.length) {
        const q = query.trim().toLowerCase();
        list = q
          ? mod.entries.filter((e) => e.name.toLowerCase().includes(q))
          : mod.entries;
      } else if (mod?.prefix) {
        const pre = String(mod.prefix).toLowerCase();
        list = list.filter((e) => e.name.toLowerCase().startsWith(pre));
      } else if (mod?.categoryId) {
        list = list.filter((e) => e.category === mod.categoryId);
      }
    }
    return list.slice(0, LIST_BUDGET);
  }, [allEntries, moduleId, modules, favorites, definedAliases, query]);

  const detail: CfgEntry | null = useMemo(() => {
    if (!selected) return null;
    const fromList = filtered.find((e) => e.name === selected);
    if (fromList) return fromList;
    return (JumpHubCfgDict.getEntry?.(selected) as CfgEntry) || null;
  }, [selected, filtered]);

  if (!open) return null;

  const toggleFav = (name: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      saveFavorites(next);
      return next;
    });
  };

  const kindBadge = (kind: string) =>
    JumpHubCfgDict.kindBadge?.(kind) || kind;

  const detailBody = entryDefinitionBody(detail);

  return (
    <div
      className="cfg-docs"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cfg-docs-card cfg-docs-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cfg-docs-title"
      >
        <header className="cfg-docs-head">
          <span className="cfg-docs-title" id="cfg-docs-title">
            API Reference
          </span>
          <div className="cfg-docs-head-actions">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setRailOpen((v) => !v)}
            >
              {railOpen ? "Hide modules" : "Modules"}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="cfg-docs-search-row">
          <input
            className="cfg-docs-search"
            type="search"
            placeholder="Search commands, cvars, aliases…"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className={`cfg-docs-split${railOpen ? "" : " is-rail-collapsed"}`}>
          {railOpen ? (
            <nav className="cfg-docs-modules" aria-label="Reference modules">
              {modules.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`cfg-docs-mod${moduleId === m.id ? " is-active" : ""}`}
                  onClick={() => setModuleId(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </nav>
          ) : null}

          <div className="cfg-docs-main">
            <div className="cfg-docs-detail" id="cfg-docs-detail">
              {detail ? (
                <>
                  <h3 className="cfg-docs-detail-name">
                    <code>{detail.name}</code>
                    <span className="muted"> {kindBadge(detail.kind)}</span>
                  </h3>
                  {detail.args ? (
                    <p className="cfg-docs-detail-args">
                      <code>{detail.args}</code>
                    </p>
                  ) : null}
                  <p className="cfg-docs-detail-desc">
                    {entryDesc(detail) || "No description."}
                  </p>
                  {detailBody ? (
                    <pre className="cfg-lib-detail-body">{detailBody}</pre>
                  ) : null}
                  <div className="cfg-docs-actions">
                    <button
                      type="button"
                      className="cfg-insert-pill"
                      onClick={() => onInsert(entryInsertLine(detail))}
                    >
                      Insert
                    </button>
                    <button
                      type="button"
                      className="cfg-insert-pill cfg-insert-pill-ghost"
                      onClick={() => {
                        void navigator.clipboard?.writeText(entryInsertLine(detail));
                      }}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="cfg-insert-pill cfg-insert-pill-ghost"
                      onClick={() => toggleFav(detail.name)}
                    >
                      {favorites.has(detail.name) ? "Unfavorite" : "Favorite"}
                    </button>
                    {onBind && detail.kind !== "cvar" && detail.kind !== "custom-cvar" ? (
                      <button
                        type="button"
                        className="cfg-insert-pill cfg-insert-pill-ghost"
                        onClick={() => onBind(detail.name)}
                      >
                        Bind
                      </button>
                    ) : null}
                    {detail.docs ? (
                      <a
                        className="cfg-api-item-docs"
                        href={detail.docs}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        docs
                      </a>
                    ) : null}
                  </div>
                </>
              ) : (
                <p className="muted">Select a symbol to see details.</p>
              )}
            </div>

            <div className="cfg-docs-nav">
              <h2 className="cfg-docs-module-title">
                {modules.find((m) => m.id === moduleId)?.label || "Reference"}
              </h2>
              <p className="cfg-docs-module-blurb muted">
                {filtered.length} symbol{filtered.length === 1 ? "" : "s"}
                {filtered.length >= LIST_BUDGET ? " (capped)" : ""}
              </p>
              <div className="cfg-api-list" role="list" aria-label="Reference symbols">
                {filtered.map((e) => (
                  <button
                    key={`${e.kind}:${e.name}`}
                    type="button"
                    className={`cfg-api-item${selected === e.name ? " is-selected" : ""}`}
                    role="listitem"
                    onClick={() => {
                      setPinned(true);
                      setSelected(e.name);
                    }}
                    onDoubleClick={() => onInsert(entryInsertLine(e))}
                  >
                    <span className="cfg-api-item-row">
                      <span className="cfg-api-item-name">
                        <code className="cfg-api-item-code">{e.name}</code>
                        <span className="cfg-api-item-kind muted">{kindBadge(e.kind)}</span>
                      </span>
                      <span
                        className="cfg-insert-pill"
                        role="presentation"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onInsert(entryInsertLine(e));
                        }}
                      >
                        Insert
                      </span>
                    </span>
                    <span className="cfg-api-item-desc muted">
                      {entryDesc(e)}
                      {e.args && e.kind !== "custom-command" ? ` · ${e.args}` : ""}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
