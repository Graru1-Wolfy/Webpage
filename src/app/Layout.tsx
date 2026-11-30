import { NavLink, Outlet, useLocation } from "react-router-dom";
import { VERSION } from "../lib/util.js";

const NAV = [
  { to: "/maps", label: "Maps" },
  { to: "/servers", label: "Servers" },
  { to: "/learn", label: "Learn" },
  { to: "/tools", label: "Tools" },
] as const;

function navActive(to: string, pathname: string) {
  if (to === "/servers") return pathname === "/servers" || pathname.startsWith("/servers/");
  if (to === "/maps") return pathname === "/maps" || pathname.startsWith("/maps/");
  if (to === "/learn") {
    return (
      pathname === "/learn" ||
      pathname === "/mechanics" ||
      pathname === "/resources" ||
      pathname === "/network"
    );
  }
  if (to === "/tools") {
    return pathname === "/tools" || pathname.startsWith("/tools/") || pathname === "/cfg";
  }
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
              className={() => (navActive(item.to, pathname) ? "active" : undefined)}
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
      </footer>
    </div>
  );
}
