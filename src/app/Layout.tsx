import { NavLink, Outlet } from "react-router-dom";
import { VERSION } from "../lib/util.js";

const NAV = [
  { to: "/", label: "Home", end: true },
  { to: "/network", label: "Network" },
  { to: "/learn", label: "Learn" },
  { to: "/tools", label: "Tools" },
  { to: "/cfg", label: "CFG" },
];

export function Layout() {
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
              end={item.end}
              className={({ isActive }) => (isActive ? "active" : undefined)}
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
