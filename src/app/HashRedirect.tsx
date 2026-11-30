import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const HASH_MAP: Record<string, string> = {
  home: "/",
  maps: "/maps",
  servers: "/servers",
  ranks: "/servers?tab=ranks",
  network: "/servers?net=academy",
  learn: "/",
  mechanics: "/",
  resources: "/",
  tools: "/",
  cfg: "/",
  editor: "/",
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
