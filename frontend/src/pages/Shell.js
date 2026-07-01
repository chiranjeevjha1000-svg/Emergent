import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Activity, LayoutDashboard, Users, Building, Wrench, BookOpen, LogOut, Calendar } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tid: "nav-dashboard" },
  { to: "/units", label: "Units", icon: Building, tid: "nav-units" },
  { to: "/vendors", label: "Vendors", icon: Wrench, tid: "nav-vendors" },
  { to: "/schedules", label: "Schedules", icon: Calendar, tid: "nav-schedules" },
  { to: "/ledger", label: "Ledger", icon: BookOpen, tid: "nav-ledger" },
];

export default function Shell({ children, title, subtitle, right }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  const doLogout = async () => { await logout(); nav("/"); };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="md:w-64 border-b md:border-b-0 md:border-r border-[var(--pp-border)] bg-white md:min-h-screen">
        <div className="p-5 md:p-6 flex items-center gap-2.5 border-b border-[var(--pp-border)]">
          <div className="w-9 h-9 bg-[var(--pp-primary)] rounded-md flex items-center justify-center">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <Link to="/" className="text-xl font-extrabold tracking-tight pp-heading">PropPulse</Link>
        </div>
        <nav className="p-3 md:p-4 flex md:flex-col gap-1 overflow-x-auto">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = loc.pathname === item.to || loc.pathname.startsWith(item.to + "/");
            return (
              <Link
                key={item.to}
                to={item.to}
                data-testid={item.tid}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  active ? "bg-[var(--pp-primary)] text-white" : "text-[var(--pp-text)] hover:bg-neutral-100"
                }`}
              >
                <Icon className="w-4 h-4" /> {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden md:block mt-auto p-4 border-t border-[var(--pp-border)] absolute bottom-0 w-64">
          <div className="text-xs pp-label">Signed in</div>
          <div className="text-sm font-semibold mt-1 truncate">{user?.name || user?.email}</div>
          <button data-testid="sidebar-logout-btn" onClick={doLogout} className="mt-3 pp-btn-ghost w-full inline-flex items-center justify-center gap-2 text-sm">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0">
        <header className="border-b border-[var(--pp-border)] bg-white">
          <div className="px-5 md:px-8 py-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              {subtitle && <span className="pp-label">{subtitle}</span>}
              <h1 className="text-xl md:text-2xl font-bold tracking-tight pp-heading truncate">{title}</h1>
            </div>
            <div className="flex items-center gap-2">
              {right}
              <button onClick={doLogout} data-testid="header-logout-btn" className="md:hidden pp-btn-ghost text-sm inline-flex items-center gap-2">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
        <div className="p-5 md:p-8">{children}</div>
      </main>
    </div>
  );
}
