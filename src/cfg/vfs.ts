/** Jump HUB CFG — virtual filesystem (localStorage), parity with jump_hub_cfg */

export const VFS_KEY = "jumphub.cfg.vfs.v1";
export const VFS_DEFAULT_FILE = "/autoexec.cfg";

export type VfsDirNode = { type: "dir" };
export type VfsFileNode = { type: "file"; content: string };
export type VfsNode = VfsDirNode | VfsFileNode;

export type VfsState = {
  v: 1;
  active: string;
  selectedDir: string;
  focusPath: string;
  expanded: Record<string, boolean>;
  entries: Record<string, VfsNode>;
};

export function normalizeVfsPath(path: string): string {
  let p = String(path || "/").replace(/\\/g, "/");
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/\/+/g, "/");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p || "/";
}

export function vfsParent(path: string): string | null {
  const p = normalizeVfsPath(path);
  if (p === "/") return null;
  const i = p.lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}

export function vfsBaseName(path: string): string {
  const p = normalizeVfsPath(path);
  if (p === "/") return "";
  return p.slice(p.lastIndexOf("/") + 1);
}

export function sanitizeVfsName(
  raw: string,
  { asFile }: { asFile?: boolean } = {}
): string | null {
  let name = String(raw || "")
    .trim()
    .replace(/[\\/<>:"|?*\u0000-\u001f]/g, "");
  if (!name || name === "." || name === ".." || name.includes("..")) return null;
  if (name.length > 64) name = name.slice(0, 64);
  if (asFile && !/\.[a-z0-9]+$/i.test(name)) name = `${name}.cfg`;
  return name;
}

export function emptyVfsState(): VfsState {
  return {
    v: 1,
    active: "",
    selectedDir: "/",
    focusPath: "/",
    expanded: { "/": true },
    entries: {
      "/": { type: "dir" },
    },
  };
}

export function listVfsFiles(state: VfsState): string[] {
  return Object.keys(state.entries || {}).filter(
    (p) => state.entries[p]?.type === "file"
  );
}

export function isVfsEmpty(state: VfsState): boolean {
  return listVfsFiles(state).length === 0;
}

export function loadVfs(): VfsState {
  try {
    const raw = localStorage.getItem(VFS_KEY);
    if (!raw) return emptyVfsState();
    const data = JSON.parse(raw) as VfsState;
    if (!data || data.v !== 1 || !data.entries || !data.entries["/"]) {
      return emptyVfsState();
    }
    if (!data.expanded) data.expanded = { "/": true };
    if (
      !data.selectedDir ||
      !data.entries[data.selectedDir] ||
      data.entries[data.selectedDir].type !== "dir"
    ) {
      data.selectedDir = "/";
    }
    if (!data.focusPath || !data.entries[data.focusPath]) {
      data.focusPath = data.selectedDir || "/";
    }
    if (
      !data.active ||
      !data.entries[data.active] ||
      data.entries[data.active].type !== "file"
    ) {
      data.active = listVfsFiles(data)[0] || "";
    }
    return data;
  } catch {
    return emptyVfsState();
  }
}

export function saveVfs(state: VfsState): boolean {
  try {
    localStorage.setItem(VFS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearVfsStorage(): void {
  try {
    localStorage.removeItem(VFS_KEY);
  } catch {
    /* ignore */
  }
}

export function listVfsChildren(state: VfsState, dirPath: string): string[] {
  const prefix = dirPath === "/" ? "/" : `${dirPath}/`;
  const depth =
    dirPath === "/" ? 1 : dirPath.split("/").filter(Boolean).length + 1;
  return Object.keys(state.entries)
    .filter((p) => {
      if (p === dirPath) return false;
      if (!p.startsWith(prefix)) return false;
      const parts = p.split("/").filter(Boolean);
      return parts.length === depth;
    })
    .sort((a, b) => {
      const ea = state.entries[a];
      const eb = state.entries[b];
      if (ea.type !== eb.type) return ea.type === "dir" ? -1 : 1;
      return vfsBaseName(a).localeCompare(vfsBaseName(b));
    });
}

export function seedFileContent(name: string): string {
  return `// ${name}\n// Jump HUB CFG editor\n`;
}

export function joinVfsPath(dir: string, name: string): string {
  const parent = normalizeVfsPath(dir);
  return parent === "/" ? `/${name}` : `${parent}/${name}`;
}
