import { useCallback, useEffect, useState } from "react";

const LAYOUT_KEY = "jumphub.cfg.layout.v1";
const BEFORE_ZEN_KEY = "jumphub.cfg.layout.v1.beforeZen";

export type IdeLayout = {
  side: boolean;
  aux: boolean;
  zen: boolean;
};

const DEFAULT: IdeLayout = { side: true, aux: true, zen: false };

function loadLayout(): IdeLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return { ...DEFAULT };
    const parsed = JSON.parse(raw);
    return {
      side: typeof parsed.side === "boolean" ? parsed.side : true,
      aux: typeof parsed.aux === "boolean" ? parsed.aux : true,
      zen: typeof parsed.zen === "boolean" ? parsed.zen : false,
    };
  } catch {
    return { ...DEFAULT };
  }
}

export function useLayout() {
  const [layout, setLayout] = useState<IdeLayout>(() => loadLayout());

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    } catch {
      /* ignore */
    }
    document.body.classList.toggle("cfg-zen", layout.zen);
  }, [layout]);

  const toggle = useCallback((key: keyof IdeLayout) => {
    setLayout((prev) => {
      if (key === "zen") {
        if (!prev.zen) {
          try {
            localStorage.setItem(
              BEFORE_ZEN_KEY,
              JSON.stringify({ side: prev.side, aux: prev.aux })
            );
          } catch {
            /* ignore */
          }
          return { side: false, aux: false, zen: true };
        }
        let restore = { side: true, aux: true };
        try {
          const raw = localStorage.getItem(BEFORE_ZEN_KEY);
          if (raw) {
            const snap = JSON.parse(raw);
            if (typeof snap.side === "boolean") restore.side = snap.side;
            if (typeof snap.aux === "boolean") restore.aux = snap.aux;
          }
        } catch {
          /* ignore */
        }
        return { ...restore, zen: false };
      }
      return { ...prev, [key]: !prev[key], zen: false };
    });
  }, []);

  return { layout, toggle };
}
