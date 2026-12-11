import { CornerDownLeft, LayoutDashboard, Megaphone, Moon, Search, Sun, Workflow, Grid2X2, LogOut, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { services } from "../services/api";
import { useWorkspace } from "../state/WorkspaceContext";
import type { Application } from "../types";

type Item = { id: string; label: string; hint: string; icon: LucideIcon; run: () => void };

export function CommandPalette({ open, onClose, onLogout }: { open: boolean; onClose: () => void; onLogout: () => void }) {
  const navigate = useNavigate();
  const { theme, setTheme } = useWorkspace();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [apps, setApps] = useState<Application[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery(""); setActive(0);
    services.apps().then(setApps).catch(() => undefined);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => () => { navigate(to); onClose(); };
    return [
      { id: "overview", label: "Go to Overview", hint: "Page", icon: LayoutDashboard, run: go("/overview") },
      { id: "campaigns", label: "Go to Campaigns", hint: "Page", icon: Megaphone, run: go("/campaigns") },
      { id: "funnels", label: "Go to Funnels", hint: "Page", icon: Workflow, run: go("/funnels") },
      { id: "apps", label: "Go to Manage Apps", hint: "Page", icon: Grid2X2, run: go("/apps") },
      ...apps.map((app) => ({ id: `app-${app.id}`, label: `Open ${app.name}`, hint: "App", icon: LayoutDashboard, run: go(`/overview?app=${encodeURIComponent(app.id)}`) })),
      { id: "theme", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", hint: "Action", icon: theme === "dark" ? Sun : Moon, run: () => { setTheme(theme === "dark" ? "light" : "dark"); onClose(); } },
      { id: "logout", label: "Sign out", hint: "Action", icon: LogOut, run: () => { onClose(); onLogout(); } },
    ];
  }, [apps, navigate, onClose, onLogout, setTheme, theme]);

  const results = items.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => setActive(0), [query]);
  if (!open) return null;

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (event.key === "Enter") { event.preventDefault(); results[active]?.run(); }
  }

  return (
    <div className="fixed inset-0 z-[95] grid place-items-start justify-items-center bg-slate-950/50 p-4 pt-[14vh]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKeyDown} className="anim-pop w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search size={16} className="text-muted" />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages, apps and actions…" aria-label="Search commands" className="h-12 w-full bg-transparent text-sm text-primary outline-none placeholder:text-muted" />
          <span className="kbd">Esc</span>
        </div>
        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {results.map((item, index) => {
            const Icon = item.icon;
            return <li key={item.id} role="option" aria-selected={index === active}>
              <button type="button" onMouseEnter={() => setActive(index)} onClick={item.run} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${index === active ? "bg-surface-soft text-primary" : "text-secondary"}`}>
                <Icon size={16} /><span className="flex-1 truncate">{item.label}</span><span className="text-[11px] text-muted">{item.hint}</span>{index === active && <CornerDownLeft size={13} className="text-muted" />}
              </button>
            </li>;
          })}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-muted">No results for “{query}”.</li>}
        </ul>
      </div>
    </div>
  );
}
