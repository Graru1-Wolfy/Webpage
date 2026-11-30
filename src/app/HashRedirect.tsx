import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/** Map legacy hash routes (#cfg, #network, …) to path routes. */
const HASH_MAP: Record<string, string> = {
  home: "/",
  network: "/learn#communities",
  learn: "/learn",
  mechanics: "/learn#mechanics",
  resources: "/learn#resources",
  tools: "/tools",
  cfg: "/cfg",
  editor: "/cfg",
  maps: "/maps",
  ranks: "/servers?tab=ranks",
  servers: "/servers",
};

export function HashRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    const apply = () => {
      const raw = window.location.hash.replace(/^#/, "").split("?")[0];
      if (!raw) return;
      const path = HASH_MAP[raw];
      if (path) navigate(path, { replace: true });
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, [navigate]);

  return null;
}
