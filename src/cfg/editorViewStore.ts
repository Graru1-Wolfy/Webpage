const EDITOR_VIEW_KEY = "jumphub.cfg.editorView.v1";

export type EditorViewSnap = {
  line: number;
  ch: number;
  scroll?: { x: number; y: number };
};

const map = new Map<string, EditorViewSnap>();
let loaded = false;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = sessionStorage.getItem(EDITOR_VIEW_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return;
    for (const [path, v] of Object.entries(obj as Record<string, EditorViewSnap>)) {
      if (!v || typeof v !== "object") continue;
      map.set(path, {
        line: Number(v.line) || 0,
        ch: Number(v.ch) || 0,
        scroll:
          v.scroll && typeof v.scroll === "object"
            ? { x: Number(v.scroll.x) || 0, y: Number(v.scroll.y) || 0 }
            : undefined,
      });
    }
  } catch {
    /* ignore */
  }
}

function persist() {
  try {
    const obj: Record<string, EditorViewSnap> = {};
    map.forEach((v, path) => {
      obj[path] = v;
    });
    sessionStorage.setItem(EDITOR_VIEW_KEY, JSON.stringify(obj));
  } catch {
    /* ignore */
  }
}

export function captureEditorView(
  path: string,
  snap: EditorViewSnap
): void {
  if (!path) return;
  ensureLoaded();
  map.set(path, snap);
  persist();
}

export function getEditorView(path: string): EditorViewSnap | null {
  if (!path) return null;
  ensureLoaded();
  return map.get(path) || null;
}
