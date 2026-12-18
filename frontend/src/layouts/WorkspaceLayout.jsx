import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import Brand from "../components/Brand";
import GlobalSearch from "../components/GlobalSearch";
import NotificationBell from "../components/NotificationBell";
import { getSession, logout } from "../services/authService";

export default function WorkspaceLayout({ role, title, sections, shortcuts }) {
  const user = getSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [openedAt, setOpenedAt] = useState(null);
  const drawerOpen = openedAt === location.key;
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const navigation = sections.flatMap(({ links }) => links);
  const current = navigation.find(({ to }) => to === location.pathname);

  function closeDrawer() {
    setOpenedAt(null);
    menuButton.current?.focus();
  }

  useEffect(() => {
    if (!drawerOpen) return;
    closeButton.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDrawer();
    };
    const mobile = window.matchMedia("(max-width: 767px)");
    const onResize = (event) => {
      if (!event.matches) setOpenedAt(null);
    };
    mobile.addEventListener("change", onResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      mobile.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="workspace">
      {drawerOpen && <div className="workspace-overlay" onClick={closeDrawer} />}
      <aside id="workspace-navigation" className={`workspace-sidebar ${drawerOpen ? "is-open" : ""}`}>
        <div className="workspace-brand">
          <Link to={navigation[0].to}><Brand /></Link>
          <button ref={closeButton} type="button" className="workspace-menu icon-button" aria-label="Close menu" onClick={closeDrawer}><X size={21} /></button>
        </div>
        <nav className="workspace-links" aria-label={`${title} navigation`}>
          {sections.map(({ name, links }) => (
            <div key={name}>
              <p>{name}</p>
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className="workspace-link" onClick={() => setOpenedAt(null)}>
                  <Icon size={18} aria-hidden="true" /><span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="workspace-account">
          <span className="workspace-avatar">{user?.name?.charAt(0).toUpperCase() || "S"}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{user?.name || title}</p>
            <p className="truncate text-xs text-slate-500">{role === "owner" ? user?.businessName || title : title}</p>
          </div>
          <button type="button" className="icon-button" onClick={handleLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
      </aside>
      <div className="workspace-main" inert={drawerOpen || undefined}>
        <header className="workspace-topbar">
          <button ref={menuButton} type="button" className="workspace-menu icon-button" onClick={() => setOpenedAt(location.key)} aria-expanded={drawerOpen} aria-controls="workspace-navigation" aria-label="Open menu"><Menu size={22} /></button>
          <span className={`workspace-title ${role === "owner" ? "hidden sm:block" : ""}`}>{current?.label || title}</span>
          {role === "owner" && <div className="min-w-0 flex-1 max-w-sm"><GlobalSearch /></div>}
          {role !== "admin" && <div className="ml-auto"><NotificationBell dark={false} /></div>}
        </header>
        <main className="workspace-content"><Outlet /></main>
      </div>
      {shortcuts && (
        <nav className="workspace-bottom" aria-label="Quick navigation" inert={drawerOpen || undefined}>
          {shortcuts.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>
          ))}
          <button type="button" onClick={() => setOpenedAt(location.key)} aria-expanded={drawerOpen} aria-controls="workspace-navigation"><Menu size={20} aria-hidden="true" />More</button>
        </nav>
      )}
    </div>
  );
}
