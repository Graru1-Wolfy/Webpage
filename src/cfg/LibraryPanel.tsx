import { useEffect, useMemo, useState } from "react";
import { JumpHubCfgDict } from "./data";
import type { LibCreateSeed } from "./LibCreateDialog";
import {
  buildCommandsSharePayload,
  loadCustomCommandsState,
  loadCustomCvarsState,
  parseCommandsSharePayload,
  persistCustomCommandsState,
  persistCustomCvarsState,
  syncCustomCommandsToDict,
  syncCustomCvarsToDict,
} from "./library-state.js";

const FAV_KEY = "jumphub.cfg.libFavorites.v1";
const LIST_BUDGET = 400;

export type LibraryModuleId =
  | "aliases"
  | "commands"
  | "cvars"
  | "favorites"
  | "project";

type ModuleId = LibraryModuleId;

type Props = {
  open: boolean;
  onClose: () => void;
  onInsert: (line: string) => void;
  onBind?: (action: string) => void;
  onLibCreate?: (seed: LibCreateSeed) => void;
  softSelect?: string | null;
  definedAliases?: string[];
  refreshKey?: number;
  /** Open on a specific module (e.g. from Aux tip). */
  initialModule?: ModuleId | null;
};

type LibItem = {
  key: string;
  name: string;
  kind: "alias" | "command" | "cvar" | "project-alias";
  desc: string;
  body?: string;
  value?: string;
  args?: string;
  id?: string;
};

type Cmd = {
  id: string;
  name?: string;
  body: string;
  desc?: string;
  tags?: string[];
};

type Cvar = { name: string; value?: string; desc?: string };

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

function downloadText(text: string, name: string) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function itemInsertLine(item: LibItem): string {
  if (item.kind === "cvar") {
    return (
      JumpHubCfgDict.formatSetinfoLine?.(item.name, item.value || "") ||
      `setinfo ${item.name} "${item.value || ""}"`
    );
  }
  if (item.kind === "command") {
    const fromDict = JumpHubCfgDict.formatEntryInsert?.({
      name: item.name,
      kind: "custom-command",
      body: item.body,
      id: item.id,
    });
    if (fromDict) return fromDict;
    return String(item.body || "").replace(/\s+$/, "");
  }
  const fromDict = JumpHubCfgDict.formatEntryInsert?.({
    name: item.name,
    kind: "alias",
    body: item.body,
  });
  if (fromDict) return fromDict;
  return (
    JumpHubCfgDict.formatAliasInsert?.(item.name) ||
    `alias ${item.name} "${item.body || ""}"`
  );
}

function kindBadge(kind: LibItem["kind"]): string {
  if (kind === "project-alias") return "project";
  if (kind === "command") return "pack";
  if (kind === "cvar") return "setinfo";
  return "alias";
}

/** Library popup — same overlay pattern as Reference. */
export function LibraryDialog({
  open,
  onClose,
  onInsert,
  onBind,
  onLibCreate,
  softSelect = null,
  definedAliases = [],
  refreshKey = 0,
  initialModule = null,
}: Props) {
  const [moduleId, setModuleId] = useState<ModuleId>("aliases");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBox, setShareBox] = useState("");
  const [cvars, setCvars] = useState<Cvar[]>(() => {
    syncCustomCvarsToDict();
    return (loadCustomCvarsState() || []) as Cvar[];
  });
  const [commands, setCommands] = useState<Cmd[]>(() => {
    syncCustomCommandsToDict();
    return (loadCustomCommandsState() || []) as Cmd[];
  });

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
    if (initialModule) setModuleId(initialModule);
  }, [open, initialModule]);

  useEffect(() => {
    persistCustomCvarsState(cvars);
  }, [cvars]);

  useEffect(() => {
    persistCustomCommandsState(commands);
  }, [commands]);

  useEffect(() => {
    if (!refreshKey) return;
    syncCustomCvarsToDict();
    syncCustomCommandsToDict();
    setCvars((loadCustomCvarsState() || []) as Cvar[]);
    setCommands((loadCustomCommandsState() || []) as Cmd[]);
  }, [refreshKey]);

  useEffect(() => {
    if (!open || !softSelect || pinned) return;
    setSelected(softSelect);
    const low = softSelect.toLowerCase();
    if (commands.some((c) => String(c.id || c.name).toLowerCase() === low)) {
      setModuleId("commands");
    } else if (cvars.some((c) => c.name.toLowerCase() === low)) {
      setModuleId("cvars");
    } else if (definedAliases.some((a) => a.toLowerCase() === low)) {
      setModuleId("project");
    }
  }, [open, softSelect, pinned, commands, cvars, definedAliases]);

  const dictAliases = useMemo(() => {
    return (JumpHubCfgDict.listDictAliases?.() || []) as Array<{
      name: string;
      body?: string;
      desc?: string;
    }>;
  }, []);

  const allItems: LibItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (name: string, desc = "", body = "") => {
      if (!q) return true;
      return (
        name.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q) ||
        body.toLowerCase().includes(q)
      );
    };
    const out: LibItem[] = [];

    for (const a of dictAliases) {
      const help =
        JumpHubCfgDict.entryHelpText?.(a) ||
        a.desc ||
        a.body ||
        "Library alias template";
      if (!match(a.name, help, a.body || "")) continue;
      out.push({
        key: `alias:${a.name}`,
        name: a.name,
        kind: "alias",
        desc: help,
        body: a.body || "",
      });
    }
    for (const a of definedAliases) {
      if (!match(a, "project alias")) continue;
      if (out.some((i) => i.name.toLowerCase() === a.toLowerCase())) continue;
      out.push({
        key: `project:${a}`,
        name: a,
        kind: "project-alias",
        desc: "Alias defined in this project",
      });
    }
    for (const c of commands) {
      const name = c.name || c.id;
      const entry = {
        name,
        id: c.id,
        kind: "custom-command",
        desc: c.desc,
        body: c.body,
      };
      const help =
        JumpHubCfgDict.entryHelpText?.(entry) ||
        c.desc ||
        String(c.body || "").slice(0, 120);
      if (!match(name, help, c.body || "")) continue;
      out.push({
        key: `cmd:${c.id}`,
        name,
        id: c.id,
        kind: "command",
        desc: help,
        body: c.body,
        args: "pack",
      });
    }
    for (const c of cvars) {
      if (!match(c.name, c.desc || "", c.value || "")) continue;
      out.push({
        key: `cvar:${c.name}`,
        name: c.name,
        kind: "cvar",
        desc: c.desc || `setinfo ${c.name}`,
        value: c.value || "",
        args: c.value ? `"${c.value}"` : '""',
      });
    }
    return out;
  }, [dictAliases, definedAliases, commands, cvars, query]);

  const modules: { id: ModuleId; label: string }[] = [
    { id: "aliases", label: "Aliases" },
    { id: "commands", label: "Commands" },
    { id: "cvars", label: "setinfo" },
    { id: "project", label: "Project" },
    { id: "favorites", label: "Favorites" },
  ];

  const filtered = useMemo(() => {
    let list = allItems;
    if (moduleId === "aliases") list = list.filter((i) => i.kind === "alias");
    else if (moduleId === "commands") list = list.filter((i) => i.kind === "command");
    else if (moduleId === "cvars") list = list.filter((i) => i.kind === "cvar");
    else if (moduleId === "project") {
      list = list.filter((i) => i.kind === "project-alias");
    } else if (moduleId === "favorites") {
      list = list.filter((i) => favorites.has(i.name) || favorites.has(i.key));
    }
    return list.slice(0, LIST_BUDGET);
  }, [allItems, moduleId, favorites]);

  const detail = useMemo(() => {
    if (!selected) return null;
    return (
      filtered.find((i) => i.name === selected || i.key === selected) ||
      allItems.find((i) => i.name === selected || i.key === selected) ||
      null
    );
  }, [selected, filtered, allItems]);

  const toggleFav = (item: LibItem) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(item.name)) next.delete(item.name);
      else next.add(item.name);
      saveFavorites(next);
      return next;
    });
  };

  const deleteSelected = () => {
    if (!detail) return;
    if (detail.kind === "command" && detail.id) {
      if (!window.confirm(`Delete pack “${detail.id}”?`)) return;
      setCommands((prev) => prev.filter((c) => c.id !== detail.id));
      setSelected(null);
      return;
    }
    if (detail.kind === "cvar") {
      if (!window.confirm(`Delete setinfo “${detail.name}”?`)) return;
      setCvars((prev) => prev.filter((c) => c.name !== detail.name));
      setSelected(null);
    }
  };

  const exportShare = (mode: "json" | "token") => {
    const payload = buildCommandsSharePayload(commands);
    const json = JSON.stringify(payload, null, 2);
    if (mode === "json") {
      setShareBox(json);
      downloadText(
        json,
        commands.length === 1
          ? `${commands[0].id || "command"}.json`
          : "jumphub-custom-commands.json"
      );
      return;
    }
    try {
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      const token = `jumphub-cmd:${b64}`;
      setShareBox(token);
      void navigator.clipboard?.writeText(token);
    } catch {
      setShareBox(json);
    }
  };

  const importShare = () => {
    const incoming = parseCommandsSharePayload(shareBox);
    if (!incoming?.length) {
      window.alert(
        "Could not parse share payload. Paste Jump HUB custom-commands JSON or jumphub-cmd:…"
      );
      return;
    }
    const byId = new Map(
      commands.map((c) => [String(c.id).toLowerCase(), c] as const)
    );
    let overwrites = 0;
    let accepted = 0;
    for (const c of incoming) {
      const id =
        JumpHubCfgDict.slugifyCommandId?.(c.id || c.name) ||
        String(c.id || c.name || "").toLowerCase();
      const body = String(c.body || "").trim();
      if (!id || !body) continue;
      if (byId.has(id)) overwrites += 1;
      byId.set(id, {
        id,
        name: c.name || id,
        desc: c.desc || "",
        body: c.body || "",
        tags: Array.isArray(c.tags) ? c.tags : [],
      });
      accepted += 1;
    }
    if (!accepted) {
      window.alert("No valid packs imported.");
      return;
    }
    if (
      overwrites > 0 &&
      !window.confirm(
        `Import ${accepted} pack(s)? ${overwrites} existing name(s) will be overwritten.`
      )
    ) {
      return;
    }
    const next = Array.from(byId.values()).sort((a, b) =>
      String(a.name || a.id).localeCompare(String(b.name || b.id))
    );
    setCommands(next);
    setShareBox(`Imported ${accepted}`);
    setModuleId("commands");
  };

  const openCreate = () => {
    const type =
      moduleId === "cvars" ? "cvars" : moduleId === "commands" ? "cmds" : "alias";
    onLibCreate?.({ type, name: query.trim() || "" });
  };

  const canBind =
    !!onBind &&
    !!detail &&
    detail.kind !== "cvar" &&
    detail.kind !== "command";

  if (!open) return null;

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
        aria-labelledby="cfg-lib-title"
      >
        <header className="cfg-docs-head">
          <span className="cfg-docs-title" id="cfg-lib-title">
            Library
          </span>
          <div className="cfg-docs-head-actions">
            {onLibCreate ? (
              <button type="button" className="btn btn-primary btn-small" onClick={openCreate}>
                New
              </button>
            ) : null}
            {moduleId === "commands" ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => setShareOpen((v) => !v)}
              >
                {shareOpen ? "Hide share" : "Share"}
              </button>
            ) : null}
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
            placeholder="Search aliases, packs, setinfo…"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {shareOpen && moduleId === "commands" ? (
          <div className="cfg-lib-share-bar">
            <div className="cfg-lib-actions">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => exportShare("token")}
                disabled={!commands.length}
              >
                Copy share
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => exportShare("json")}
                disabled={!commands.length}
              >
                Export JSON
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={importShare}
              >
                Import
              </button>
            </div>
            <textarea
              className="cfg-cmd-share-box"
              rows={2}
              spellCheck={false}
              placeholder="Paste shared JSON or jumphub-cmd:… then Import"
              value={shareBox}
              onChange={(e) => setShareBox(e.target.value)}
            />
          </div>
        ) : null}

        <div className={`cfg-docs-split${railOpen ? "" : " is-rail-collapsed"}`}>
          {railOpen ? (
            <nav className="cfg-docs-modules" aria-label="Library modules">
              {modules.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`cfg-docs-mod${moduleId === m.id ? " is-active" : ""}`}
                  onClick={() => {
                    setModuleId(m.id);
                    setPinned(false);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </nav>
          ) : null}

          <div className="cfg-docs-main">
            <div className="cfg-docs-detail" id="cfg-lib-detail">
              {detail ? (
                <>
                  <h3 className="cfg-docs-detail-name">
                    <code>{detail.name}</code>
                    <span className="muted"> {kindBadge(detail.kind)}</span>
                  </h3>
                  {detail.args && detail.kind === "cvar" ? (
                    <p className="cfg-docs-detail-args">
                      <code>{detail.args}</code>
                    </p>
                  ) : null}
                  <p className="cfg-docs-detail-desc">
                    {detail.desc || "No description."}
                  </p>
                  {(detail.kind === "command" ||
                    detail.kind === "alias" ||
                    detail.kind === "project-alias") &&
                  detail.body ? (
                    <pre className="cfg-lib-detail-body">{detail.body}</pre>
                  ) : null}
                  <div className="cfg-docs-actions">
                    <button
                      type="button"
                      className="cfg-insert-pill"
                      onClick={() => {
                        onInsert(itemInsertLine(detail));
                        onClose();
                      }}
                    >
                      Insert
                    </button>
                    <button
                      type="button"
                      className="cfg-insert-pill cfg-insert-pill-ghost"
                      onClick={() => {
                        void navigator.clipboard?.writeText(itemInsertLine(detail));
                      }}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="cfg-insert-pill cfg-insert-pill-ghost"
                      onClick={() => toggleFav(detail)}
                    >
                      {favorites.has(detail.name) ? "Unfavorite" : "Favorite"}
                    </button>
                    {canBind ? (
                      <button
                        type="button"
                        className="cfg-insert-pill cfg-insert-pill-ghost"
                        onClick={() => onBind?.(detail.name)}
                      >
                        Bind
                      </button>
                    ) : null}
                    {detail.kind === "command" || detail.kind === "cvar" ? (
                      <button
                        type="button"
                        className="cfg-insert-pill cfg-insert-pill-ghost"
                        onClick={deleteSelected}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                <p className="muted">Select a library item for details and insert.</p>
              )}
            </div>

            <div className="cfg-docs-nav">
              <h2 className="cfg-docs-module-title">
                {modules.find((m) => m.id === moduleId)?.label || "Library"}
              </h2>
              <p className="cfg-docs-module-blurb muted">
                {filtered.length} item{filtered.length === 1 ? "" : "s"}
                {filtered.length >= LIST_BUDGET ? " (capped)" : ""}
              </p>
              <div className="cfg-api-list" role="list" aria-label="Library items">
                {filtered.length === 0 ? (
                  <p className="muted">No items in this module.</p>
                ) : (
                  filtered.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`cfg-api-item${
                        selected === item.name || selected === item.key
                          ? " is-selected"
                          : ""
                      }`}
                      role="listitem"
                      onClick={() => {
                        setPinned(true);
                        setSelected(item.name);
                      }}
                      onDoubleClick={() => {
                        onInsert(itemInsertLine(item));
                        onClose();
                      }}
                    >
                      <span className="cfg-api-item-row">
                        <span className="cfg-api-item-name">
                          <code className="cfg-api-item-code">{item.name}</code>
                          <span className="cfg-api-item-kind muted">
                            {kindBadge(item.kind)}
                          </span>
                        </span>
                        <span
                          className="cfg-insert-pill"
                          role="presentation"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onInsert(itemInsertLine(item));
                            onClose();
                          }}
                        >
                          Insert
                        </span>
                      </span>
                      <span className="cfg-api-item-desc muted">{item.desc || ""}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** @deprecated Use LibraryDialog */
export const LibraryPanel = LibraryDialog;

/** Resolve a seeded/custom pack body by id (for tip import-pack fixes). */
export function resolveLibraryPackBody(packId: string): string | null {
  syncCustomCommandsToDict();
  const list = (loadCustomCommandsState() || []) as Cmd[];
  const found = list.find(
    (c) =>
      String(c.id || c.name || "").toLowerCase() === String(packId).toLowerCase()
  );
  if (found?.body) return String(found.body);
  const seeds = (JumpHubCfgDict.defaultCustomCommandSeeds?.() || []) as Cmd[];
  const seed = seeds.find(
    (c) =>
      String(c.id || c.name || "").toLowerCase() === String(packId).toLowerCase()
  );
  if (seed?.body) {
    const next = list.some(
      (c) => String(c.id).toLowerCase() === String(seed.id).toLowerCase()
    )
      ? list
      : [...list, seed];
    persistCustomCommandsState(next);
    return String(seed.body);
  }
  return null;
}
