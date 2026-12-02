import { ChevronDown, ChevronLeft, Grid2X2, LayoutDashboard, Menu, Moon, RefreshCw, Sun, Workflow } from "lucide-react";
import { useEffect, useState, type PropsWithChildren } from "react";
import { NavLink, useLocation } from "react-router-dom";
import type { Profile } from "../types";
import { useWorkspace } from "../state/WorkspaceContext";

type Props = PropsWithChildren<{
  profile: Profile | null;
  googleConnected?: boolean;
  onLogout: () => void;
}>;

const nav = [
  { to: "/overview", label: "Overview", icon: LayoutDashboard },
  { to: "/funnels", label: "Funnels", icon: Workflow },
  { to: "/apps", label: "Manage Apps", icon: Grid2X2 },
];

const pageTitles: Record<string, string> = {
  "/overview": "Overview",
  "/funnels": "Funnels",
  "/apps": "Manage Apps",
};

const SIDEBAR_KEY = "sidebar-collapsed";

function initials(profile: Profile) {
  return (profile.name || profile.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");
}

function readCollapsed() {
  try { return localStorage.getItem(SIDEBAR_KEY) === "1"; } catch { return false; }
}

export function AppShell({ profile, googleConnected = false, children }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const location = useLocation();
  const { theme, setTheme, refresh, refreshing, toastMessage } = useWorkspace();
  const title = pageTitles[location.pathname] ?? "GA4 Journey Analytics";

  // Remember the choice between visits
  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0"); } catch { /* storage unavailable */ }
  }, [collapsed]);

  // Keyboard shortcut: Ctrl/Cmd + B toggles the sidebar
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "b") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      setCollapsed((current) => !current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!profile) return <div className="min-h-screen bg-app px-4 py-10 text-primary">{children}</div>;
  const themeLabel = theme === "system" ? "System" : theme === "dark" ? "Dark" : "Light";
  const nextTheme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  // Labels fade/slide away on desktop when collapsed (the mobile drawer is always full width)
  const labelClass = `overflow-hidden whitespace-nowrap transition-all duration-200 ${collapsed ? "ml-3 max-w-[180px] opacity-100 md:ml-0 md:max-w-0 md:opacity-0" : "ml-3 max-w-[180px] opacity-100"}`;
  const tip = "pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100";

  return (
    <div className="min-h-screen bg-app text-primary">
      {mobileOpen && <button className="fixed inset-0 z-40 bg-slate-950/45 md:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[250px] ${collapsed ? "md:w-[76px]" : "md:w-[250px]"} flex-col bg-nav px-4 py-5 text-slate-300 transition-[width,transform] duration-300 ease-out md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        {/* Edge rail: click anywhere on the sidebar edge to toggle */}
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setCollapsed((current) => !current)} className={`sidebar-rail absolute inset-y-0 -right-1 hidden w-2 md:block ${collapsed ? "cursor-e-resize" : "cursor-w-resize"}`} />

        {/* The one collapse / expand control */}
        <button
          type="button"
          onClick={() => setCollapsed((current) => !current)}
          className="group absolute -right-3.5 top-[26px] hidden h-7 w-7 place-items-center rounded-full border border-white/20 bg-indigo-500 text-white shadow-lg ring-0 ring-indigo-400/40 transition duration-200 hover:scale-110 hover:bg-indigo-400 hover:ring-4 active:scale-95 md:grid"
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={`${toggleLabel} (Ctrl+B)`}
        >
          <ChevronLeft size={15} className={`transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`} />
        </button>

        <div className="px-2">
          <NavLink to="/overview" onClick={() => setMobileOpen(false)} aria-label="Journey Analytics Overview" className={`flex items-center ${collapsed ? "md:justify-center" : ""}`}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-500 text-white"><Workflow size={21} /></span>
            <span className={labelClass}><span className="block text-sm font-bold tracking-tight text-white">Journey Analytics</span><span className="mt-0.5 block text-[11px] text-slate-400">GA4 Product Analytics</span></span>
          </NavLink>
        </div>
        <p className={`mt-9 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500 ${collapsed ? "md:sr-only" : ""}`}>Workspace</p>
        <nav className="mt-3 flex-1 space-y-1" aria-label="Primary navigation">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMobileOpen(false)} aria-label={label} className={({ isActive }) => `group relative flex items-center rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${collapsed ? "md:justify-center" : ""} ${isActive ? "bg-gradient-to-r from-indigo-500/25 to-indigo-500/5 text-white ring-1 ring-inset ring-indigo-400/20" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>
              <Icon size={17} strokeWidth={1.8} className="shrink-0 transition-transform duration-200 group-hover:scale-110" />
              <span className={labelClass}>{label}</span>
              {collapsed && <span className={`${tip} md:block`} role="tooltip">{label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 pt-4">
          <div className={`flex items-center rounded-lg px-2 py-2 ${collapsed ? "md:justify-center" : ""}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-200">{initials(profile)}</span>
            <div className={`min-w-0 flex-1 ${labelClass}`}><p className="truncate text-xs font-semibold text-white">{profile.name || "Account"}</p><p className="truncate text-[11px] text-slate-500">{profile.email}</p></div>
            <span className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300 transition-all duration-200 ${collapsed ? "md:hidden" : ""}`}>Shared</span>
          </div>
        </div>
      </aside>

      <div className={`transition-[padding] duration-300 ease-out ${collapsed ? "md:pl-[76px]" : "md:pl-[250px]"}`}>
        <header className="sticky top-0 z-30 flex min-h-[64px] items-center justify-between gap-3 border-b border-line bg-surface/80 px-4 backdrop-blur-md sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-secondary hover:bg-surface-soft md:hidden" aria-label="Open navigation"><Menu size={19} /></button>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-primary">{title}</p><p className="hidden text-[11px] text-muted sm:block">Home <span className="px-1.5">/</span> {title}</p></div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {googleConnected
              ? <span className="hidden items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 sm:inline-flex"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />GA4 Connected</span>
              : <a href="/api/v1/auth/google" className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:px-3.5">Connect Google Analytics</a>}
            <button onClick={() => void refresh()} disabled={refreshing} className="button-secondary !px-2.5 !py-2 text-xs sm:!px-3.5" aria-label="Refresh data">
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /><span className="hidden sm:inline">{refreshing ? "Refreshing…" : "Refresh Data"}</span>
            </button>
            <button onClick={() => setTheme(nextTheme)} className="button-secondary !p-2" title={`Theme: ${themeLabel}. Click to switch.`} aria-label={`Theme: ${themeLabel}`}>
              {theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <span className="ml-1 grid h-8 w-8 place-items-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">{initials(profile)}</span>
            <ChevronDown size={14} className="hidden text-muted sm:block" />
          </div>
        </header>
        <main key={location.pathname} className="app-main anim-rise mx-auto max-w-[1680px] px-4 py-6 sm:px-8 sm:py-9">{children}</main>
      </div>
      {toastMessage && <div role={toastMessage.kind === "error" ? "alert" : "status"} className={`fixed right-4 top-[82px] z-[70] max-w-[min(90vw,440px)] rounded-lg border px-4 py-3 text-sm shadow-lg ${toastMessage.kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{toastMessage.message}</div>}
    </div>
  );
}
