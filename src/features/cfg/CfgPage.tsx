import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { App as CfgApp } from "../../cfg/shell/App";
import { bootDictLookups } from "../../cfg/data";

import "../../cfg/styles/tokens.css";
import "../../cfg/styles/base.css";
import "../../cfg/styles/components.css";
import "../../cfg/styles/layout.css";
import "../../cfg/styles/reference.css";
import "../../cfg/styles/ide.css";

export function CfgPage() {
  const navigate = useNavigate();

  useEffect(() => {
    bootDictLookups();
    document.body.classList.add("cfg-open");
    return () => document.body.classList.remove("cfg-open");
  }, []);

  return (
    <div className="cfg-route">
      <CfgApp embedded onExitToHub={() => navigate("/")} />
    </div>
  );
}
