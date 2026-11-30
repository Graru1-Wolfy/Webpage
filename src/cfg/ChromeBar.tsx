import { useEffect, useRef, useState, type ReactNode } from "react";
import { useContextMenu } from "./ContextMenu";

export type ChromeBarProps = {
  activeFile: string;
  onOpenReference: () => void;
  onOpenLibrary: () => void;
  onNewFile: () => void;
  onNewFolder: () => void;
  onRename: () => void;
  onDelete: () => void;
  onDownload: () => void;
  onBlankProject: () => void;
  onInitPacks: () => void;
  onInsertBind: () => void;
  onToggleSide: () => void;
  onToggleAux: () => void;
  onToggleZen: () => void;
  sideVisible: boolean;
  auxVisible: boolean;
  zen: boolean;
};

type Props = ChromeBarProps;

function Menu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="cfg-menu" ref={ref}>
      <button
        type="button"
        className={`btn btn-ghost btn-small cfg-menu-btn${open ? " is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open ? (
        <div className="cfg-menu-pop" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

function Item({
  children,
  onClick,
  checked,
}: {
  children: ReactNode;
  onClick: () => void;
  checked?: boolean;
}) {
  return (
    <button
      type="button"
      className={`cfg-menu-item${checked ? " is-checked" : ""}`}
      role="menuitem"
      onClick={onClick}
    >
      {checked != null ? <span className="cfg-menu-check">{checked ? "✓" : ""}</span> : null}
      {children}
    </button>
  );
}

export function ChromeBar(props: Props) {
  const fileCtx = useContextMenu();
  const canRenameActive = !!props.activeFile;

  return (
    <div className="cfg-app-chrome" id="cfg-chrome-slot">
      <button type="button" className="btn btn-ghost btn-small" onClick={props.onOpenLibrary}>
        Library
      </button>
      <button type="button" className="btn btn-ghost btn-small" onClick={props.onOpenReference}>
        Reference
      </button>
      <span className="cfg-chrome-sep" aria-hidden="true" />
      <Menu label="Setup">
        <Item onClick={props.onBlankProject}>New blank project</Item>
        <Item onClick={props.onInitPacks}>Create default structure…</Item>
        <hr className="cfg-menu-hr" />
        <Item onClick={props.onNewFile}>New file</Item>
        <Item onClick={props.onNewFolder}>New folder</Item>
        <Item onClick={props.onRename}>Rename</Item>
        <Item onClick={props.onDelete}>Delete</Item>
        <hr className="cfg-menu-hr" />
        <Item onClick={props.onDownload}>Download active .cfg</Item>
      </Menu>
      <Menu label="Insert">
        <Item onClick={props.onInsertBind}>Bind helper…</Item>
        <Item onClick={props.onOpenLibrary}>From Library…</Item>
        <Item onClick={props.onOpenReference}>From Reference…</Item>
      </Menu>
      <Menu label="View">
        <Item checked={props.sideVisible} onClick={props.onToggleSide}>
          Files side
        </Item>
        <Item checked={props.auxVisible} onClick={props.onToggleAux}>
          Bottom panel
        </Item>
        <Item checked={props.zen} onClick={props.onToggleZen}>
          Zen mode
        </Item>
      </Menu>
      <span
        className="cfg-menubar-file muted"
        title={
          props.activeFile
            ? "Active file — right-click to rename"
            : "Active file"
        }
        onContextMenu={(e) => {
          if (!props.activeFile) {
            e.preventDefault();
            return;
          }
          fileCtx.openAt(e, [
            {
              id: "rename",
              label: "Rename",
              disabled: !canRenameActive,
              onSelect: () => props.onRename(),
            },
          ]);
        }}
      >
        {props.activeFile || "No file"}
      </span>
      {fileCtx.node}
    </div>
  );
}
