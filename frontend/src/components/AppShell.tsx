import { KeyRound, Grid2X2, LayoutDashboard, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, RefreshCw, Sun, Workflow } from "lucide-react";
import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import type { Profile } from "../types";
import { googleAuthUrl } from "../services/api";
import { useWorkspace } from "../state/WorkspaceContext";
import { CommandPalette } from "./CommandPalette";

const PIN_KEY = "journey-analytics-sidebar-pinned";

function timeAgo(date: Date | null, now: number) {
  if (!date) return "";
  const minutes = Math.floor((now - date.getTime()) / 60000);
  return minutes < 1 ? "Refreshed just now" : minutes < 60 ? `Refreshed ${minutes} min ago` : `Refreshed ${Math.floor(minutes / 60)} h ago`;
}

type Props = PropsWithChildren<{
  profile: Profile | null;
  googleConnected?: boolean;
  playStoreUrl?: string;
  onLogout: () => void;
  headerCenter?: ReactNode;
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

function initials(profile: Profile) {
  return (profile.name || profile.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");
}

export function AppShell({ profile, googleConnected = false, playStoreUrl, onLogout, children, headerCenter }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [pinned, setPinned] = useState(() => { try { return localStorage.getItem(PIN_KEY) === "1"; } catch { return false; } });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const menuRef = useRef<HTMLDivElement>(null);
  const sidebarExpanded = mobileOpen || pinned || sidebarHovered;
  useEffect(() => { try { localStorage.setItem(PIN_KEY, pinned ? "1" : "0"); } catch { /* ignore */ } }, [pinned]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen((open) => !open); } };
    window.addEventListener("keydown", onKey);
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => { window.removeEventListener("keydown", onKey); window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [menuOpen]);
  const location = useLocation();
  const { theme, setTheme, refresh, refreshing, toastMessage, lastSynced, reauthRequired } = useWorkspace();
  const title = pageTitles[location.pathname] ?? "GA4 Journey Analytics";

  if (!profile) return <div className="min-h-screen bg-app px-4 py-10 text-primary">{children}</div>;
  const themeLabel = theme === "system" ? "System" : theme === "dark" ? "Dark" : "Light";
  const nextTheme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";

  return (
    <div className="min-h-screen bg-app text-primary">
      {mobileOpen && <button className="fixed inset-0 z-[46] bg-slate-950/45 md:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside onMouseEnter={() => setSidebarHovered(true)} onMouseLeave={() => setSidebarHovered(false)} className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden bg-nav px-3 py-5 text-slate-300 transition-[width] duration-200 ease-out md:translate-x-0 ${sidebarExpanded ? "w-[250px]" : "w-[72px]"} ${mobileOpen ? "translate-x-0 w-[250px]" : "-translate-x-full md:translate-x-0"}`}>
        <div className="px-2">
          <NavLink to="/overview" onClick={() => setMobileOpen(false)} aria-label="Journey Analytics Overview" className={`flex items-center ${sidebarExpanded ? "gap-3" : "justify-center"}`}>
            {sidebarExpanded ? <span className="min-w-0"><span className="block whitespace-nowrap text-sm font-bold tracking-tight text-white">Journey Analytics</span><span className="mt-0.5 block whitespace-nowrap text-[11px] text-slate-400">GA4 Product Analytics</span></span> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-500/20 text-sm font-bold text-indigo-200">J</span>}
          </NavLink>
        </div>
        <p className={`mt-9 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500 ${sidebarExpanded ? "" : "sr-only"}`}>Workspace</p>
        <nav className="mt-3 flex-1 space-y-1" aria-label="Primary navigation">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMobileOpen(false)} aria-label={label} className={({ isActive }) => `group relative flex items-center rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${sidebarExpanded ? "gap-3" : "justify-center"} ${isActive ? "bg-gradient-to-r from-indigo-500/25 to-indigo-500/5 text-white ring-1 ring-inset ring-indigo-400/20" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>
              <Icon size={17} strokeWidth={1.8} />{sidebarExpanded && <span className="nav-label">{label}</span>}{!sidebarExpanded && <span className="nav-tip absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow-lg">{label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 pt-4">
          <div className={`flex items-center rounded-lg px-2 py-2 ${sidebarExpanded ? "gap-3" : "justify-center"}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-200">{initials(profile)}</span>
            {sidebarExpanded && <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-white">{profile.name || "Account"}</p><p className="truncate text-[11px] text-slate-500">{profile.email}</p></div>}
          </div>
          <button type="button" onClick={() => setPinned((value) => !value)} aria-pressed={pinned} aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"} className={`mt-2 hidden w-full items-center rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/5 hover:text-white md:flex ${sidebarExpanded ? "gap-3" : "justify-center"}`}>
            {pinned ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}{sidebarExpanded && <span>{pinned ? "Unpin sidebar" : "Pin sidebar"}</span>}
          </button>
        </div>
      </aside>

      <div className={`transition-[padding] duration-200 ease-out ${pinned ? "md:pl-[250px]" : "md:pl-[72px]"}`}>
        <header className={`sticky top-0 z-[45] flex min-h-[64px] items-center justify-between gap-x-3 border-b border-line bg-surface/80 px-4 backdrop-blur-md sm:px-7 ${headerCenter ? "flex-wrap gap-y-2 py-2.5 [container-type:inline-size] max-sm:gap-x-1" : ""}`}>
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-secondary hover:bg-surface-soft md:hidden" aria-label="Open navigation"><Menu size={19} /></button>
            
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-primary">{title}</p></div>
          </div>
          {headerCenter && <div className="flex flex-1 items-center justify-center [@container(max-width:48rem)]:order-last [@container(max-width:48rem)]:basis-full">{headerCenter}</div>}
          <div className="flex max-w-full shrink-0 items-center gap-1.5 sm:gap-2">
            {lastSynced && <span className="hidden text-[11px] text-muted lg:inline" aria-live="polite">{timeAgo(lastSynced, now)}</span>}
            {reauthRequired
              ? <a href={googleAuthUrl} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 sm:px-3.5"><KeyRound size={14} />Re-authenticate</a>
              : googleConnected
              ? <span className="hidden items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 sm:inline-flex"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />GA4 Connected</span>
              : <a href="/api/v1/auth/google" className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:px-3.5">Connect Google Analytics</a>}
            <button onClick={() => void refresh()} disabled={refreshing} className="button-secondary !px-2.5 !py-2 text-xs sm:!px-3.5" aria-label="Refresh data">
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /><span className="hidden sm:inline">{refreshing ? "Refreshing…" : "Refresh Data"}</span>
            </button>
            <button onClick={() => setTheme(nextTheme)} className="button-secondary !p-2" title={`Theme: ${themeLabel}. Click to switch.`} aria-label={`Theme: ${themeLabel}`}>
              {theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            {playStoreUrl ? <a href={playStoreUrl} target="_blank" rel="noreferrer" aria-label="Open app in Google Play" title="Open in Google Play" className="ml-1 grid h-9 w-9 place-items-center rounded-lg transition hover:bg-surface-soft">
              <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden="true">
                <path fill="#00D6A0" d="M7.2 4.9c-.8.8-1.2 2-1.2 3.6v31c0 1.6.4 2.8 1.2 3.6L25 24 7.2 4.9Z"/>
                <path fill="#4285F4" d="m25 24 6.2-6.6L11.7 6.2C9.8 5 8.1 4.5 7.2 4.9L25 24Z"/>
                <path fill="#EA4335" d="m25 24 6.2 6.6 8.1-4.7c2.4-1.4 2.4-3.7 0-5.1l-8.1-4.7L25 24Z"/>
                <path fill="#FBBC04" d="M7.2 43.1c.9.4 2.6-.1 4.5-1.3l19.5-11.2L25 24 7.2 43.1Z"/>
              </svg>
            </a> : null}
            <div ref={menuRef} className="relative ml-1">
              <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Account menu" className="grid h-8 w-8 place-items-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">{initials(profile)}</button>
              {menuOpen && <div role="menu" className="anim-pop absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
                <div className="px-3 py-2"><p className="truncate text-sm font-semibold text-primary">{profile.name || "Account"}</p><p className="truncate text-xs text-muted">{profile.email}</p></div>
                <div className="my-1 border-t border-line" />
                <a role="menuitem" href={googleAuthUrl} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-secondary hover:bg-surface-soft hover:text-primary"><KeyRound size={15} />Re-authenticate Google</a>
                <button role="menuitem" onClick={() => { setTheme(nextTheme); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-secondary hover:bg-surface-soft hover:text-primary">{theme === "dark" ? <Moon size={15} /> : <Sun size={15} />}Theme: {themeLabel}</button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); onLogout(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-surface-soft"><LogOut size={15} />Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        <main key={location.pathname} className="app-main mx-auto max-w-[1680px] px-4 pb-6 pt-3 sm:px-8 sm:pb-9 sm:pt-4">{reauthRequired && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-[var(--warning-bg)] px-4 py-3 text-sm text-[var(--warning-fg)]"><span className="flex items-center gap-2"><KeyRound size={16} />Your Google Analytics connection has expired. Re-authenticate to load fresh data.</span><a href={googleAuthUrl} className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600">Re-authenticate Google</a></div>}{children}</main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onLogout={onLogout} />
      {toastMessage && <div role={toastMessage.kind === "error" ? "alert" : "status"} className={`fixed right-4 top-[82px] z-[70] max-w-[min(90vw,440px)] rounded-lg border px-4 py-3 text-sm shadow-lg ${toastMessage.kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{toastMessage.message}</div>}
    </div>
  );
}
