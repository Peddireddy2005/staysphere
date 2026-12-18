import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import Brand from "./Brand";
import { getSession, logout } from "../services/authService";

export default function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = getSession();

  // Workspaces have their own sidebar; auth pages use the split-screen shell.
  if (/^\/(owner|resident|admin)(\/|$)/.test(pathname) || /^\/(login|signup)(\/|$)/.test(pathname)) return null;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <header className="public-header">
      <nav className="public-nav" aria-label="Main navigation">
        <Link to="/"><Brand /></Link>
        <div className="flex items-center gap-3 sm:gap-6">
          <Link to="/pgs" className="public-nav-link hidden sm:inline">Find a PG</Link>
          {user ? (
            <>
              <button onClick={handleLogout} className="public-nav-link">Sign out</button>
              <Link to={`/${user.role === "owner" || user.role === "admin" ? user.role : "resident"}/dashboard`} className="btn-primary">Dashboard</Link>
            </>
          ) : (
            <>
              <Link to="/login" className="public-nav-link whitespace-nowrap">Sign in</Link>
              <Link to="/signup" className="btn-primary whitespace-nowrap">Get started <ArrowUpRight size={16} className="hidden sm:block" /></Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
