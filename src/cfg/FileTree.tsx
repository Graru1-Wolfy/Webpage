import type { MouseEvent } from "react";
import { useContextMenu, type ContextMenuItem } from "./ContextMenu";
import type { VfsApi } from "./useVfs";
import { vfsBaseName } from "./vfs";

function canRenamePath(vfs: VfsApi, path: string | null | undefined): boolean {
  if (!path) return false;
  if (path === "/" || path === "") return false;
  return !!vfs.state.entries[path];
}

function TreeNode({
  path,
  depth,
  vfs,
  onContext,
}: {
  path: string;
  depth: number;
  vfs: VfsApi;
  onContext: (e: MouseEvent, path: string) => void;
}) {
  const node = vfs.state.entries[path];
  if (!node) return null;
  const name = path === "/" ? "cfg" : vfsBaseName(path);
  const isDir = node.type === "dir";
  const expanded = !!vfs.state.expanded[path];
  const active = vfs.state.active === path;
  const focused = vfs.state.focusPath === path;
  const kids = isDir && expanded ? vfs.childrenOf(path) : [];

  return (
    <li
      role="treeitem"
      aria-expanded={isDir ? expanded : undefined}
      aria-selected={focused}
      className={[
        "cfg-tree-item",
        isDir ? "is-dir" : "is-file",
        active ? "is-active" : "",
        focused ? "is-focused" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        type="button"
        className="cfg-tree-row"
        style={{ paddingLeft: `${0.4 + depth * 0.75}rem` }}
        onClick={() => {
          if (isDir) vfs.toggleDir(path);
          else vfs.openFile(path);
        }}
        onContextMenu={(e) => onContext(e, path)}
      >
        <span className="cfg-tree-twist" aria-hidden="true">
          {isDir ? (expanded ? "▾" : "▸") : "·"}
        </span>
        <span className="cfg-tree-name">{name}</span>
      </button>
      {isDir && expanded && kids.length > 0 ? (
        <ul role="group" className="cfg-tree-group">
          {kids.map((child) => (
            <TreeNode
              key={child}
              path={child}
              depth={depth + 1}
              vfs={vfs}
              onContext={onContext}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function FileTree({ vfs }: { vfs: VfsApi }) {
  const ctx = useContextMenu();

  const menuForPath = (path: string): ContextMenuItem[] => {
    const node = vfs.state.entries[path];
    const renameable = canRenamePath(vfs, path);
    const items: ContextMenuItem[] = [];
    if (node?.type === "file") {
      items.push({
        id: "open",
        label: "Open",
        onSelect: () => vfs.openFile(path),
      });
    }
    items.push({
      id: "rename",
      label: "Rename",
      disabled: !renameable,
      onSelect: () => {
        vfs.renameEntry(path);
      },
    });
    if (path !== "/") {
      items.push({
        id: "delete",
        label: "Delete",
        danger: true,
        onSelect: () => {
          vfs.deleteEntry(path);
        },
      });
    }
    return items;
  };

  const onRowContext = (e: MouseEvent, path: string) => {
    if (vfs.state.entries[path]?.type === "file") vfs.openFile(path);
    else vfs.selectDir(path);
    ctx.openAt(e, menuForPath(path));
  };

  const onActiveContext = (e: MouseEvent) => {
    const path = vfs.state.active;
    if (!path) {
      e.preventDefault();
      return;
    }
    ctx.openAt(e, menuForPath(path));
  };

  return (
    <aside className="cfg-side" aria-label="Files">
      <div className="cfg-side-toolbar">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => vfs.createEntry("file")}
        >
          New file
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => vfs.createEntry("dir")}
        >
          New folder
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => vfs.deleteEntry()}
          disabled={!vfs.state.focusPath || vfs.state.focusPath === "/"}
        >
          Delete
        </button>
      </div>

      <div
        className="cfg-tree-active muted"
        id="cfg-tree-active"
        title={vfs.state.active ? "Active file — right-click to rename" : "Active file"}
        onContextMenu={onActiveContext}
      >
        {vfs.state.active || "No file"}
      </div>

      {vfs.empty ? (
        <div className="cfg-tree-empty">
          <p>No files yet</p>
          <p className="muted">Blank project — create a file to start editing.</p>
          <div className="cfg-tree-empty-actions">
            <button
              type="button"
              className="btn btn-primary btn-small"
              onClick={() => vfs.createEntry("file")}
            >
              New file
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => vfs.startBlankProject()}
            >
              Reset blank
            </button>
          </div>
        </div>
      ) : (
        <ul className="cfg-tree" id="cfg-tree" role="tree" aria-label="CFG files">
          <TreeNode path="/" depth={0} vfs={vfs} onContext={onRowContext} />
        </ul>
      )}
      {ctx.node}
    </aside>
  );
}
