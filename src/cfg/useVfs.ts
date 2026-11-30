import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearVfsStorage,
  emptyVfsState,
  isVfsEmpty,
  joinVfsPath,
  listVfsChildren,
  loadVfs,
  normalizeVfsPath,
  saveVfs,
  sanitizeVfsName,
  seedFileContent,
  vfsBaseName,
  vfsParent,
  type VfsState,
} from "./vfs";

function cloneState(state: VfsState): VfsState {
  return structuredClone(state);
}

export function useVfs() {
  const [state, setState] = useState<VfsState>(() => loadVfs());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persist = useCallback((next: VfsState) => {
    setState(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveVfs(next);
    }, 120);
  }, []);

  useEffect(() => {
    const flush = () => saveVfs(state);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveVfs(state);
    };
  }, [state]);

  const openFile = useCallback(
    (path: string) => {
      const p = normalizeVfsPath(path);
      if (state.entries[p]?.type !== "file") return;
      const next = cloneState(state);
      next.active = p;
      next.focusPath = p;
      const parent = vfsParent(p);
      if (parent) next.selectedDir = parent;
      persist(next);
    },
    [persist, state]
  );

  const selectDir = useCallback(
    (path: string) => {
      const p = normalizeVfsPath(path);
      if (state.entries[p]?.type !== "dir") return;
      const next = cloneState(state);
      next.selectedDir = p;
      next.focusPath = p;
      persist(next);
    },
    [persist, state]
  );

  const toggleDir = useCallback(
    (path: string) => {
      const p = normalizeVfsPath(path);
      if (state.entries[p]?.type !== "dir") return;
      const next = cloneState(state);
      next.expanded[p] = !next.expanded[p];
      next.selectedDir = p;
      next.focusPath = p;
      persist(next);
    },
    [persist, state]
  );

  const createEntry = useCallback(
    (kind: "file" | "dir", rawName?: string) => {
      const label = kind === "file" ? "New file name" : "New folder name";
      const input =
        rawName ??
        window.prompt(label, kind === "file" ? "untitled.cfg" : "folder");
      if (input == null) return false;
      const name = sanitizeVfsName(input, { asFile: kind === "file" });
      if (!name) {
        window.alert("Invalid name.");
        return false;
      }
      const parent = normalizeVfsPath(state.selectedDir || "/");
      const path = joinVfsPath(parent, name);
      if (state.entries[path]) {
        window.alert("Already exists.");
        return false;
      }
      const next = cloneState(state);
      next.entries[path] =
        kind === "file"
          ? { type: "file", content: seedFileContent(name) }
          : { type: "dir" };
      next.expanded[parent] = true;
      next.focusPath = path;
      if (kind === "file") {
        next.active = path;
        next.selectedDir = parent;
      } else {
        next.selectedDir = path;
        next.expanded[path] = true;
      }
      persist(next);
      return true;
    },
    [persist, state]
  );

  const deleteEntry = useCallback(
    (path?: string) => {
      const target = normalizeVfsPath(path || state.focusPath || "");
      if (!target || target === "/" || !state.entries[target]) return false;
      const label = vfsBaseName(target) || target;
      if (!window.confirm(`Delete ${label}?`)) return false;

      const next = cloneState(state);
      const toRemove = Object.keys(next.entries).filter(
        (p) => p === target || p.startsWith(`${target}/`)
      );
      for (const p of toRemove) {
        delete next.entries[p];
        delete next.expanded[p];
      }
      if (next.active === target || next.active.startsWith(`${target}/`)) {
        next.active = "";
      }
      const parent = vfsParent(target) || "/";
      next.selectedDir = parent;
      next.focusPath = parent;
      if (
        next.active &&
        (!next.entries[next.active] || next.entries[next.active].type !== "file")
      ) {
        next.active = "";
      }
      persist(next);
      return true;
    },
    [persist, state]
  );

  const setActiveContent = useCallback(
    (content: string) => {
      if (!state.active || state.entries[state.active]?.type !== "file") return;
      const next = cloneState(state);
      const node = next.entries[state.active];
      if (node?.type !== "file") return;
      node.content = content;
      persist(next);
    },
    [persist, state]
  );

  const startBlankProject = useCallback(() => {
    if (
      !isVfsEmpty(state) &&
      !window.confirm("Replace current project with a blank one?")
    ) {
      return;
    }
    const next = emptyVfsState();
    persist(next);
  }, [persist, state]);

  const clearAllData = useCallback(() => {
    if (
      !window.confirm(
        "Clear all Jump HUB CFG data stored in this browser? This cannot be undone."
      )
    ) {
      return;
    }
    clearVfsStorage();
    const next = emptyVfsState();
    setState(next);
  }, []);

  const renameEntry = useCallback(
    (path?: string) => {
      const target = normalizeVfsPath(path || state.focusPath || "");
      if (!target || target === "/" || !state.entries[target]) return false;
      const isFile = state.entries[target].type === "file";
      const current = vfsBaseName(target);
      const input = window.prompt("Rename to", current);
      if (input == null) return false;
      const name = sanitizeVfsName(input, { asFile: isFile });
      if (!name) {
        window.alert("Invalid name.");
        return false;
      }
      const parent = vfsParent(target) || "/";
      const dest = joinVfsPath(parent, name);
      if (dest === target) return false;
      if (state.entries[dest]) {
        window.alert("Already exists.");
        return false;
      }
      const next = cloneState(state);
      const moving = Object.keys(next.entries).filter(
        (p) => p === target || p.startsWith(`${target}/`)
      );
      for (const p of moving) {
        const suffix = p.slice(target.length);
        const np = `${dest}${suffix}`;
        next.entries[np] = next.entries[p];
        delete next.entries[p];
        if (next.expanded[p] != null) {
          next.expanded[np] = next.expanded[p];
          delete next.expanded[p];
        }
      }
      if (next.active === target || next.active.startsWith(`${target}/`)) {
        next.active = next.active.replace(target, dest);
      }
      next.focusPath = dest;
      if (isFile) next.selectedDir = parent;
      else next.selectedDir = dest;
      persist(next);
      return true;
    },
    [persist, state]
  );

  const downloadActive = useCallback(() => {
    const path = state.active;
    const node = path ? state.entries[path] : null;
    if (!path || node?.type !== "file") {
      window.alert("Open a file to download.");
      return;
    }
    const blob = new Blob([node.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = vfsBaseName(path) || "file.cfg";
    a.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const applyStructurePacks = useCallback(
    (
      packs: Array<{
        dirs?: string[];
        files?: Array<{ path: string; content: string }>;
      }>,
      { merge }: { merge?: boolean } = {}
    ) => {
      const next = merge ? cloneState(state) : emptyVfsState();
      for (const pack of packs) {
        for (const dir of pack.dirs || []) {
          const p = normalizeVfsPath(dir);
          if (!next.entries[p]) next.entries[p] = { type: "dir" };
          next.expanded[p] = true;
          // ensure parents
          let cur = vfsParent(p);
          while (cur) {
            if (!next.entries[cur]) next.entries[cur] = { type: "dir" };
            next.expanded[cur] = true;
            cur = vfsParent(cur);
          }
        }
        for (const file of pack.files || []) {
          const p = normalizeVfsPath(file.path);
          let cur = vfsParent(p);
          while (cur) {
            if (!next.entries[cur]) next.entries[cur] = { type: "dir" };
            next.expanded[cur] = true;
            cur = vfsParent(cur);
          }
          if (!merge || !next.entries[p] || next.entries[p].type !== "file") {
            next.entries[p] = { type: "file", content: file.content };
          }
          next.expanded["/"] = true;
          if (!next.active) next.active = p;
        }
      }
      next.focusPath = next.active || "/";
      next.selectedDir = next.active
        ? vfsParent(next.active) || "/"
        : "/";
      persist(next);
    },
    [persist, state]
  );

  const activeNode = state.active ? state.entries[state.active] : undefined;
  const activeContent =
    activeNode?.type === "file" ? activeNode.content : "";

  return {
    state,
    empty: isVfsEmpty(state),
    activeContent,
    childrenOf: (dir: string) => listVfsChildren(state, dir),
    openFile,
    selectDir,
    toggleDir,
    createEntry,
    deleteEntry,
    renameEntry,
    downloadActive,
    applyStructurePacks,
    setActiveContent,
    startBlankProject,
    clearAllData,
  };
}

export type VfsApi = ReturnType<typeof useVfs>;
