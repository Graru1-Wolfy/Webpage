import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/** Map legacy hash routes (#cfg, #network, …) to path routes. */
const HASH_MAP: Record<string, string> = {
  home: "/",
  network: "/network",
  learn: "/learn",
  mechanics: "/mechanics",
  resources: "/resources",
  tools: "/tools",
  cfg: "/cfg",
  editor: "/cfg",
  maps: "/network?tab=maps",
  ranks: "/network?tab=ranks",
  servers: "/network?tab=servers",
};

export function HashRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    const apply = () => {
      const raw = window.location.hash.replace(/^#/, "").split("?")[0];
      if (!raw) return;
      const path = HASH_MAP[raw];
      if (path) {
        navigate(path, { replace: true });
      }
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, [navigate]);

  return null;
}
