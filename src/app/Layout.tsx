import { NavLink, Outlet, useLocation } from "react-router-dom";
import { VERSION } from "../lib/util.js";

const NAV = [
  { to: "/", label: "Home", end: true },
  { to: "/maps", label: "Maps" },
  { to: "/servers", label: "Servers" },
  { to: "/learn", label: "Learn" },
  { to: "/tools", label: "Tools" },
  { to: "/cfg", label: "CFG" },
] as const;

function navActive(to: string, pathname: string, end?: boolean) {
  if (end) return pathname === "/" || pathname === "";
  if (to === "/servers") return pathname === "/servers" || pathname.startsWith("/servers/");
  if (to === "/maps") return pathname === "/maps" || pathname.startsWith("/maps/");
  if (to === "/learn") {
    return pathname === "/learn" || pathname === "/mechanics" || pathname === "/resources";
  }
  if (to === "/tools") return pathname === "/tools" || pathname.startsWith("/tools/");
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function Layout() {
  const { pathname } = useLocation();

  return (
    <div className="app-shell">
      <div className="bg-atmosphere" aria-hidden />
      <header className="app-header">
        <NavLink to="/" className="brand-link">
          Jump HUB
        </NavLink>
        <nav className="nav-primary" aria-label="Primary">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={"end" in item ? item.end : false}
              className={() => (navActive(item.to, pathname, "end" in item && item.end) ? "active" : undefined)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        Jump HUB v{VERSION} — unofficial community toolkit. Not affiliated with Valve, Tempus, Jump
        Academy, or Jump Fortress.{" "}
        <NavLink to="/privacy">Privacy</NavLink>
        {" · "}
        <NavLink to="/network">Academy &amp; Jump Fortress</NavLink>
      </footer>
    </div>
  );
}
