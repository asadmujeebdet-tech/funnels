import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Activity,
  Bug,
  Check,
  Copy,
  Clock3,
  ChevronDown,
  ChevronRight,
  Rocket, Ticket, ShieldCheck, House, Map as MapIcon, CalendarDays, UserRound, Settings, Bell, MapPin, Mail, LockKeyhole, CircleHelp,
  CircleAlert,
  ExternalLink,
  ImagePlus,
  LayoutGrid,
  Rows3,
  RotateCcw,
  Tag,
  ArrowUpDown,
  Wifi,
  WifiOff,
  Repeat2,
  ChevronsDownUp,
  ChevronsUpDown,
  TrendingDown,
  TrendingUp,
  Minus,
  Layers,
  GripVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Timer,
  Trash2,
  UserPlus,
  Users,
  Workflow,
  X,
} from "lucide-react";
import type React from "react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useIllustration } from "../components/ActionIllustration";
import { AppShell } from "../components/AppShell";
import { DateRangePicker } from "../components/DateRangePicker";
import { services, type ApplicationInput, type EventMode } from "../services/api";
import { addDays, messageFrom, todayIn } from "../utils/dates";
import { withAdjacentDrop } from "../utils/funnel";
import { useRegisterRefresh, useWorkspace } from "../state/WorkspaceContext";
import type { Application, Feature, OverviewData, OverviewMetrics, Profile } from "../types";

type Props = { profile: Profile; googleConnected: boolean; onLogout: () => void };

const SELECTED_APP_KEY = "journey-analytics-selected-app";

function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="page-title">{title}</h1>{subtitle && <p className="mt-1.5 max-w-2xl text-sm text-secondary">{subtitle}</p>}</div>{action}</div>;
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface shadow-card ${className}`}>{children}</section>;
}

function Alert({ children, kind = "error" }: { children: ReactNode; kind?: "error" | "info" | "success" }) {
  const classes = kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-indigo-100 bg-indigo-50 text-indigo-800";
  return <div role={kind === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-lg border px-3.5 py-3 text-sm ${classes}`}>{children}</div>;
}

function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"><Workflow size={19} /></span><h2 className="mt-4 text-sm font-semibold text-primary">{title}</h2><p className="mt-1 max-w-md text-sm leading-6 text-secondary">{description}</p>{action && <div className="mt-4">{action}</div>}</div>;
}

function Skeleton({ rows = 4 }: { rows?: number }) {
  return <div className="space-y-3 p-5">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-10" />)}</div>;
}

function IconTile({ app, size = "md" }: { app?: Pick<Application, "name" | "appIconData" | "appIconUrl"> | null; size?: "sm" | "md" | "lg" }) {
  const [failedSrc, setFailedSrc] = useState("");
  const dimensions = size === "lg" ? "h-16 w-16 rounded-2xl text-xl" : size === "sm" ? "h-9 w-9 rounded-lg text-xs" : "h-11 w-11 rounded-xl text-sm";
  const iconSrc = app?.appIconData || app?.appIconUrl || "";
  useEffect(() => setFailedSrc(""), [iconSrc]);
  if (iconSrc && failedSrc !== iconSrc) return <img src={iconSrc} alt={`${app?.name ?? "App"} icon`} className={`${dimensions} shrink-0 border border-line object-cover`} onError={() => setFailedSrc(iconSrc)} />;
  const initials = app?.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "A";
  return <span aria-label={`${app?.name ?? "App"} icon`} className={`${dimensions} grid shrink-0 place-items-center bg-indigo-100 font-semibold text-indigo-700`}>{initials}</span>;
}

function Status({ connected }: { connected: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}><span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`} />{connected ? "GA4 Connected" : "Setup required"}</span>;
}

function useApplications() {
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadApps = useCallback(async () => {
    try { setApps(await services.apps()); setError(""); }
    catch (loadError) { setError(messageFrom(loadError)); throw loadError; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadApps().catch(() => undefined); }, [loadApps]);
  return { apps, setApps, loading, error, setError, loadApps };
}

function ApplicationPicker({ apps, value, onChange, id, disabled = false }: { apps: Application[]; value: string; onChange: (value: string) => void; id: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = apps.find((app) => app.id === value);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  return <div ref={rootRef} className="relative">
    <button id={id} type="button" className="field flex h-[42px] items-center justify-between gap-2 !py-0 text-left disabled:opacity-60" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-controls={`${id}-options`} disabled={disabled} onClick={() => setOpen((current) => !current)} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); } }}>
      {selected ? <span className="flex min-w-0 items-center gap-2"><span className="[&>*]:!h-7 [&>*]:!w-7 [&>*]:!rounded-md"><IconTile app={selected} size="sm" /></span><span className="truncate text-primary">{selected.name}</span></span> : <span className="text-muted">Select an application</span>}
      <ChevronDown size={15} className={`shrink-0 text-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div id={`${id}-options`} role="listbox" aria-label="Applications" className="anim-pop absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-xl">
      {apps.map((app) => <button key={app.id} type="button" role="option" aria-selected={app.id === value} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-surface-soft focus:bg-surface-soft focus:outline-none" onClick={() => { onChange(app.id); setOpen(false); }}>
        <IconTile app={app} size="sm" /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-primary">{app.name}</span></span>
      </button>)}
      {!apps.length && <p className="px-3 py-2 text-xs text-muted">No applications available.</p>}
    </div>}
  </div>;
}

function formatEngagementTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(remainder).padStart(2, "0")}s`;
  return `${remainder}s`;
}

function heat(value: number, max: number, rgb: string): React.CSSProperties {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // Ease the ratio so mid-range values stay distinguishable instead of all looking pale next to one large value.
  return { "--rgb": rgb, "--h": Math.pow(ratio, 0.75).toFixed(3) } as React.CSSProperties;
}

function EventNames({ event }: { event: OverviewData["funnels"][number]["events"][number] }) {
  if (!event.alternateEventName) return <EventName name={event.eventName} />;
  return <span className="inline-flex max-w-full flex-col" role="group" aria-label="Combined offline events">
    <EventName name={event.eventName} />
    <EventName name={event.alternateEventName} />
  </span>;
}

function EventName({ name }: { name: string }) {
  const { toast } = useWorkspace();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(name); }
    catch { const t = document.createElement("textarea"); t.value = name; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    setCopied(true); toast(`Copied “${name}”`); window.setTimeout(() => setCopied(false), 1400);
  }
  return <button type="button" onClick={copy} title="Click to copy" className="group inline-flex max-w-full items-center gap-2 py-0.5 text-left font-mono text-[13px] font-medium text-primary outline-none focus-visible:ring-0"><span className="truncate">{name}</span>{copied ? <Check size={13} className="shrink-0 text-emerald-500" /> : <Copy size={13} className="shrink-0 text-muted opacity-0 transition group-hover:opacity-100" />}</button>;
}

function MetricCard({ label, raw, previous = null, lowerIsBetter = false, format, icon: Icon, tone, index = 0 }: {
  previous?: number | null;
  lowerIsBetter?: boolean;
  label: string;
  raw: number | null;
  format: (value: number) => string;
  index?: number;
  icon: typeof Users;
  tone: "blue" | "violet" | "rose" | "indigo" | "amber" | "cyan";
}) {
  const change = raw !== null && previous !== null && Number.isFinite(raw) && Number.isFinite(previous) ? (previous === 0 ? (raw === 0 ? 0 : null) : ((raw - previous) / Math.abs(previous)) * 100) : null;
  const good = change === null || change === 0 ? null : (change > 0) !== lowerIsBetter;
  const deltaTone = good === null ? "neutral" : good ? "positive" : "negative";
  const comparison = previous === null ? "No previous period data" : `Previous period: ${format(previous)}`;
  const value = raw === null ? "—" : format(raw);
  return (
    <section style={{ "--d": `${index * 35}ms` } as React.CSSProperties}
      className="metric-card anim-rise"
      aria-label={label} data-tone={tone}>
      <div className="metric-content">
        <div className="metric-top">
          <span className="metric-icon"><Icon aria-hidden="true" size={18} /></span>
          {change !== null && (
            <span className="metric-delta" data-trend={deltaTone} title={comparison}>
              {change > 0 ? <TrendingUp size={13} /> : change < 0 ? <TrendingDown size={13} /> : <Minus size={13} />}
              <span>{change > 0 ? "+" : ""}{change.toFixed(1)}%</span>
              <span className="sr-only"> vs previous period</span>
            </span>
          )}
        </div>
        <div>
          <strong className="metric-value text-primary" data-length={value.length > 10 ? "long" : value.length > 7 ? "medium" : "short"}
            title={`${value} · ${comparison}`}>{value}</strong>
          <p className="metric-label">{label}</p>
        </div>
      </div>
    </section>
  );
}

const EMPTY_METRICS: OverviewMetrics = {
  activeUsers: null,
  newUsers: null,
  crashAffectedUsers: null,
  engagementRate: null,
  userEngagementDuration: null,
  sessionsPerActiveUser: null,
  engagedSessionsPerActiveUser: null,
  averageEngagementTimePerSession: null,
};

function metricNumber(value: number | null, digits = 0): string {
  return value === null || !Number.isFinite(value) ? "—" : new Intl.NumberFormat(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

/** Schedule ordinary overview reads. Manual cache invalidation stays user-initiated. */
function scheduleOverviewRefresh(
  reload: () => Promise<void>,
  intervalMs = 60_000,
) {
  let disposed = false;
  let busy = false;
  let lastAttempt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    clearTimeout(timer);
    if (disposed || busy || document.hidden || !navigator.onLine) return;
    timer = setTimeout(tick, Math.max(0, intervalMs - (Date.now() - lastAttempt)));
  }

  async function tick() {
    if (disposed || busy || document.hidden || !navigator.onLine) return;
    busy = true;
    try {
      await reload();
    } catch (error) {
      console.warn("Overview refresh failed", error);
    } finally {
      busy = false;
      lastAttempt = Date.now();
      schedule();
    }
  }

  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("focus", schedule);
  window.addEventListener("online", schedule);
  window.addEventListener("offline", schedule);
  schedule();
  return () => {
    disposed = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
    window.removeEventListener("focus", schedule);
    window.removeEventListener("online", schedule);
    window.removeEventListener("offline", schedule);
  };
}

const eventModes = [
  { value: "offline", label: "Offline", icon: WifiOff },
  { value: "online", label: "Online", icon: Wifi },
  { value: "second", label: "Second Sessions", icon: Repeat2 },
] as const;

type OverviewSnapshot = OverviewData & {
  freshness?: Record<string, { fetchedAt: string; cacheHit: boolean }>;
};

export function OverviewPage(props: Props) {
  const { apps, loading: appsLoading, error: appsError } = useApplications();
  const [searchParams, setSearchParams] = useSearchParams();
  const [appId, setAppId] = useState(() => {
    const fromUrl = searchParams.get("app");
    if (fromUrl) return fromUrl;
    try { return localStorage.getItem(SELECTED_APP_KEY) ?? ""; } catch { return ""; }
  });
  const [version, setVersion] = useState("");
  const [versionPickerOpen, setVersionPickerOpen] = useState(false);
  const [versionSearch, setVersionSearch] = useState("");
  const [eventMode, setEventMode] = useState<EventMode>("online");
  const [country, setCountry] = useState("");
  const [journeySearch, setJourneySearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const query = journeySearch.trim().toLowerCase();
  // Searching opens matches temporarily without changing the saved layout.
  const [searchExpanded, setSearchExpanded] = useState<Record<string, boolean>>({});
  const changeSearch = (value: string) => {
    setJourneySearch(value);
    if (!value.trim()) setSearchExpanded({});
  };
  // null means "default range"; it follows the GA4 property's calendar rather than a stored date.
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [timeZoneState, setTimeZoneState] = useState<{ key: string; timeZone: string | null }>({ key: "", timeZone: null });
  const [data, setData] = useState<OverviewSnapshot | null>(null);
  const inFlight = useRef(false);
  const { begin, overlay } = useIllustration();
  const filterTask = useRef<ReturnType<typeof begin> | null>(null);
  const deletedIds = useRef(new Set<string>());
  const deletion = useFunnelDeletion(id => {
    // A background refresh started before the delete can still contain this ID.
    deletedIds.current.add(id);
    setData(current => current && { ...current, funnels: current.funnels.filter(row => row.id !== id) });
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [gridView, setGridView] = useState(() => { try { return localStorage.getItem("journey-analytics-grid") === "1"; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem("journey-analytics-grid", gridView ? "1" : "0"); } catch { /* ignore */ } }, [gridView]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem("journey-analytics-expanded") || "{}"); } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem("journey-analytics-expanded", JSON.stringify(expanded)); } catch { /* ignore */ } }, [expanded]);
  const [sortMode, setSortMode] = useState<"default" | "asc" | "desc">("default");
  const versionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!versionPickerOpen) return;
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !versionRef.current?.contains(event.target)) setVersionPickerOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setVersionPickerOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [versionPickerOpen]);
  const requestSequence = useRef(0);
  const navigate = useNavigate();
  const app = apps.find((item) => item.id === appId);
  // GA4 resolves dates (and "yesterday") in the property's reporting time zone, not the browser's. Look it up
  // first so the default range and the date picker's "today" match GA4 exactly instead of drifting by a day.
  const timeZoneKey = appId && props.googleConnected && app?.ga4PropertyId ? `${appId}:${app.ga4PropertyId}` : "";
  const timeZoneReady = !timeZoneKey || timeZoneState.key === timeZoneKey;
  const propertyTimeZone = timeZoneState.key === timeZoneKey ? timeZoneState.timeZone : null;
  useEffect(() => {
    if (!timeZoneKey) return;
    let active = true;
    services.ga4TimeZone(appId)
      .then(({ timeZone }) => { if (active) setTimeZoneState({ key: timeZoneKey, timeZone }); })
      // Not fatal: fall back to the browser's calendar so the dashboard still loads.
      .catch(() => { if (active) setTimeZoneState({ key: timeZoneKey, timeZone: null }); });
    return () => { active = false; };
  }, [appId, timeZoneKey]);
  const anchorToday = todayIn(propertyTimeZone);
  const defaultStart = addDays(anchorToday, -7);
  const defaultEnd = addDays(anchorToday, -1);
  const startDate = range?.start ?? defaultStart;
  const endDate = range?.end ?? defaultEnd;
  const [playMetadata, setPlayMetadata] = useState<{ latestVersion: string | null; lastUpdated: string | null }>({ latestVersion: null, lastUpdated: null });
  useEffect(() => {
    let active = true;
    setPlayMetadata({ latestVersion: null, lastUpdated: null });
    if (!appId || !app?.packageName && !app?.appUrl) return () => { active = false; };
    services.googlePlayMetadata(appId).then((metadata) => {
      if (active) setPlayMetadata(metadata);
    }).catch(() => {
      if (active) setPlayMetadata({ latestVersion: null, lastUpdated: null });
    });
    return () => { active = false; };
  }, [appId, app?.packageName, app?.appUrl]);
  const formattedLastUpdate = playMetadata.lastUpdated
    ? (() => {
        const updated = new Date(playMetadata.lastUpdated!);
        const day = String(updated.getDate()).padStart(2, "0");
        const month = updated.toLocaleDateString("en-GB", { month: "short" });
        return `${day} ${month}, ${updated.getFullYear()}`;
      })()
    : "—";

  // A deleted app may still be selected in local storage or a bookmarked URL.
  useEffect(() => {
    if (!appsLoading && !appsError && !app) setAppId(apps[0]?.id ?? "");
  }, [app, apps, appsLoading, appsError]);
  useEffect(() => {
    try {
      if (appId) localStorage.setItem(SELECTED_APP_KEY, appId);
      else localStorage.removeItem(SELECTED_APP_KEY);
    } catch { /* ignore unavailable storage */ }
    if ((searchParams.get("app") ?? "") === appId) return;
    const params = new URLSearchParams(searchParams);
    if (appId) params.set("app", appId);
    else params.delete("app");
    setSearchParams(params, { replace: true });
  }, [appId, searchParams, setSearchParams]);

  const loadAnalytics = useCallback(async (notifyErrors = false, background = false) => {
    if (background && inFlight.current) return;
    const requestId = ++requestSequence.current;
    if (!appId || !props.googleConnected || !app?.ga4PropertyId) {
      setData(null);
      setError("");
      setLoading(false);
      return;
    }
    if (!background) setLoading(true);
    // Hold the request until the GA4 time zone is known; this callback re-runs once it is.
    if (!timeZoneReady) {
      if (notifyErrors) throw new Error("Waiting for the GA4 time zone.");
      return;
    }
    inFlight.current = true;
    try {
      const response = await services.overview(appId, startDate, endDate, version, country, notifyErrors, eventMode);
      if ((response.eventMode ?? "online") !== eventMode) {
        throw new Error("The server did not confirm the selected event mode. Check the backend deployment.");
      }
      if (requestId !== requestSequence.current) return;
      setData({ ...response, funnels: response.funnels.filter(row => !deletedIds.current.has(row.id)) });
      if (!background) {
        filterTask.current?.success();
        filterTask.current = null;
      }
      setError("");
    } catch (loadError) {
      if (requestId !== requestSequence.current) return;
      if (!background) {
        filterTask.current?.fail();
        filterTask.current = null;
      }
      const message = messageFrom(loadError);
      setError(message);
      if (notifyErrors) throw loadError;
    } finally {
      if (requestId === requestSequence.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, [appId, app?.ga4PropertyId, props.googleConnected, timeZoneReady, startDate, endDate, version, country, eventMode]);
  useRegisterRefresh(() => loadAnalytics(true), [loadAnalytics]);
  // Initial load, timezone resolution and polling don't count as user changes.
  const lastFilters = useRef<string | null>(null);
  const filtersKey = JSON.stringify([appId, version, country, eventMode, range?.start, range?.end]);
  useEffect(() => {
    if (!app) return;
    const changed = lastFilters.current !== null && lastFilters.current !== filtersKey;
    lastFilters.current = filtersKey;
    if (changed && props.googleConnected && app.ga4PropertyId) {
      filterTask.current = begin("filter", [app.name, version || "All versions"].join(" · "));
    } else if (!props.googleConnected || !app.ga4PropertyId) {
      filterTask.current?.fail();
      filterTask.current = null;
    }
  }, [app, begin, filtersKey, props.googleConnected, version]);
  useEffect(() => {
    setData(null);
    setError("");
    void loadAnalytics();
    return () => { requestSequence.current++; inFlight.current = false; };
  }, [loadAnalytics]);
  useEffect(() => {
    if (!timeZoneReady || !app?.ga4PropertyId || !props.googleConnected || endDate < addDays(anchorToday, -3)) return;
    return scheduleOverviewRefresh(() => loadAnalytics(false, true));
  }, [loadAnalytics, timeZoneReady, app?.ga4PropertyId, props.googleConnected, endDate, anchorToday]);

  const metrics = data?.metrics ?? EMPTY_METRICS;
  const filteredVersions = (data?.appVersions ?? []).filter((item) => item.toLocaleLowerCase().includes(versionSearch.trim().toLocaleLowerCase()));
  const defaultRange = startDate === defaultStart && endDate === defaultEnd;
  const activeFilterCount = (eventMode !== "online" ? 1 : 0) + (version ? 1 : 0) + (defaultRange ? 0 : 1);
  const filtersChanged = activeFilterCount > 0;
  const resetFilters = () => { changeEventMode("online"); setVersion(""); setRange(null); };
  const orderedFunnels = useMemo(() => {
    const visible: FunnelSummary[] = [];
    for (const funnel of data?.funnels ?? []) {
      if (!query || funnel.name.toLowerCase().includes(query)) {
        visible.push(funnel);
        continue;
      }
      const events = funnel.events.filter((event) =>
        event.eventName.toLowerCase().includes(query) || event.alternateEventName?.toLowerCase().includes(query)
      );
      if (events.length) visible.push({ ...funnel, events });
    }
    const topUsers = (funnel: FunnelSummary) => Math.max(0, ...funnel.events.map((event) => event.activeUsers));
    if (sortMode !== "default") visible.sort((a, b) => sortMode === "asc" ? topUsers(a) - topUsers(b) : topUsers(b) - topUsers(a));
    return visible;
  }, [data?.funnels, query, sortMode]);
  const isExpanded = (id: string) => query ? (searchExpanded[id] ?? true) : (expanded[id] ?? false);
  const updateExpanded = query ? setSearchExpanded : setExpanded;
  const allExpanded = orderedFunnels.length > 0 && orderedFunnels.every((funnel) => isExpanded(funnel.id));
  const toggleAll = () => updateExpanded((current) => ({
    ...current,
    ...Object.fromEntries(orderedFunnels.map(({ id }) => [id, !allExpanded])),
  }));
  const prevMetrics = data?.previousMetrics ?? null;
  const prevPerActive = prevMetrics && prevMetrics.userEngagementDuration !== null && prevMetrics.activeUsers ? prevMetrics.userEngagementDuration / prevMetrics.activeUsers : null;
  const perActive = metrics.userEngagementDuration !== null && metrics.activeUsers ? metrics.userEngagementDuration / metrics.activeUsers : null;
  const int = (n: number) => metricNumber(Math.round(n));
  const cards = [
    { label: "Active users", raw: metrics.activeUsers, previous: prevMetrics?.activeUsers ?? null, format: int, icon: Users, tone: "blue" as const },
    { label: "New users", raw: metrics.newUsers, previous: prevMetrics?.newUsers ?? null, format: int, icon: UserPlus, tone: "violet" as const },
    { label: "Crash-affected users", raw: metrics.crashAffectedUsers, previous: prevMetrics?.crashAffectedUsers ?? null, lowerIsBetter: true, format: int, icon: Bug, tone: "rose" as const },
    { label: "Avg. engagement per active user", raw: perActive, previous: prevPerActive, format: formatEngagementTime, icon: Clock3, tone: "amber" as const },
    { label: "Engaged sessions per active user", raw: metrics.engagedSessionsPerActiveUser, previous: prevMetrics?.engagedSessionsPerActiveUser ?? null, format: (n: number) => metricNumber(n, 2), icon: Activity, tone: "cyan" as const },
    { label: "Avg. engagement per session", raw: metrics.averageEngagementTimePerSession, previous: prevMetrics?.averageEngagementTimePerSession ?? null, format: formatEngagementTime, icon: Timer, tone: "indigo" as const },
  ];

  if (appsLoading && !apps.length) return <AppShell profile={props.profile} googleConnected={props.googleConnected} onLogout={props.onLogout}><div className="skeleton h-10 w-64" /><div className="mt-5 grid gap-3 md:grid-cols-3">{[1, 2, 3].map((x) => <div key={x} className="skeleton h-28" />)}</div></AppShell>;
  function changeEventMode(mode: EventMode) {
    if (mode === eventMode) return;
    requestSequence.current++;
    setData(null);
    setLoading(true);
    setEventMode(mode);
  }

  const eventModeToggle = (
    <div className="event-mode-switch" role="radiogroup" aria-label="User Journey event mode">
      {eventModes.map(({ value, label, icon: ModeIcon }) => (
        <label key={value}>
          <input className="sr-only" type="radio" name="event-mode" value={value}
            checked={eventMode === value} onChange={() => changeEventMode(value)} />
          <span><ModeIcon size={15} aria-hidden="true" />{label}</span>
        </label>
      ))}
    </div>
  );

  const filterBar = apps.length > 0 && (
    <section aria-label="Filters" className="overview-filters relative z-30">
      <div className="overview-fields">
        <div><label className="label" htmlFor="overview-app">Application</label><ApplicationPicker id="overview-app" apps={apps} value={appId} onChange={(value) => { if (value === appId) return; setAppId(value); setVersion(""); setCountry(""); changeSearch(""); setData(null); }} /></div>
        {app && <div className="overview-release">
          <span>Latest version <strong>{playMetadata.latestVersion || "—"}</strong></span>
          <span>Updated <strong>{formattedLastUpdate}</strong></span>
          {filtersChanged && <button type="button" className="overview-reset" onClick={resetFilters}><RotateCcw size={13} />Reset filters</button>}
        </div>}
        <div className="relative" ref={versionRef}>
          <label className="label" htmlFor="overview-version">App version</label>
          <button id="overview-version" type="button" className="field filter-btn flex h-[42px] items-center justify-between gap-2 !py-0 text-left" aria-expanded={versionPickerOpen} aria-haspopup="listbox" onClick={() => { setVersionPickerOpen((open) => !open); setVersionSearch(""); }}>
            <span className="flex min-w-0 items-center gap-2"><Tag size={15} className="shrink-0 text-indigo-500" /><span className={`truncate text-sm ${version ? "font-semibold text-primary" : "text-secondary"}`}>{version || "All versions"}</span></span>
            <ChevronDown size={15} className={`shrink-0 text-muted transition-transform duration-150 ${versionPickerOpen ? "rotate-180" : ""}`} />
          </button>
          {versionPickerOpen && <div className="anim-pop absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
            {(data?.appVersions.length ?? 0) > 6 && <div className="border-b border-line p-2.5">
              <div className="relative"><Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input autoFocus type="search" className="w-full rounded-lg border border-line bg-surface px-3 py-2 pl-9 text-sm text-primary outline-none placeholder:text-muted focus:border-indigo-400" value={versionSearch} onChange={(event) => setVersionSearch(event.target.value)} placeholder="Search versions…" aria-label="Search app versions" /></div>
            </div>}
            <div className="max-h-60 overflow-y-auto p-1" role="listbox" aria-label="App versions">
              <button type="button" role="option" aria-selected={!version} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-soft ${!version ? "font-semibold text-indigo-600 dark:text-indigo-300" : "text-primary"}`} onClick={() => { setVersion(""); setVersionPickerOpen(false); }}>All versions{!version && <Check size={14} />}</button>
              {filteredVersions.map((item) => <button key={item} type="button" role="option" aria-selected={version === item} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-soft ${version === item ? "font-semibold text-indigo-600 dark:text-indigo-300" : "text-primary"}`} onClick={() => { setVersion(item); setVersionPickerOpen(false); }}>{item}{version === item && <Check size={14} />}</button>)}
              {!filteredVersions.length && <p className="px-3 py-3 text-xs text-muted">No matching app versions.</p>}
            </div>
          </div>}
        </div>
        <div className="overview-date">
          <label className="label" htmlFor="overview-dates">Date range</label>
          <DateRangePicker start={startDate} end={endDate} max={anchorToday} onChange={(from, to) => { if (from !== startDate || to !== endDate) setRange({ start: from, end: to }); }} />
        </div>
      </div>
      {loading && <div className="filter-progress" aria-hidden="true"><span /></div>}
    </section>
  );

  return (
    <AppShell profile={props.profile} googleConnected={props.googleConnected} playStoreUrl={app ? (app.packageName ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(app.packageName)}` : app.appUrl || undefined) : undefined} onLogout={props.onLogout} headerCenter={eventModeToggle} filterBar={filterBar}>
      {overlay}
      {deletion.dialog}
      {appsError && <div className="mb-4"><Alert>{appsError}</Alert></div>}
      {error && <div className="mb-4"><Alert><CircleAlert size={16} />{error}</Alert></div>}
      {!apps.length ? <Card><Empty title="Add your first app" description="Manage Apps is where you connect an application and its GA4 property." action={<Link className="button-primary" to="/apps"><Plus size={15} /> Manage Apps</Link>} /></Card> : <>
        <div className="overview-workspace">

          <div className="overview-metrics" aria-busy={loading}
            role="group" aria-label="App metrics for all sessions" title="App metrics for all sessions">
            {cards.map((item, i) => <MetricCard key={item.label} {...item} index={i} />)}
          </div>
        </div>
        {!props.googleConnected && <Alert kind="info">Connect Google Analytics to load actual GA4 metrics. Analytics values are not replaced with sample data.</Alert>}
        {props.googleConnected && app && !app.ga4PropertyId && <Alert kind="info">Set and test a GA4 Property ID for this app in Manage Apps before loading metrics.</Alert>}
        <div className="journey-bar [container-type:inline-size]">
          <div className="journey-toolbar">
            <div className="journey-title">
              <h2 className="text-lg font-semibold tracking-tight text-primary">User Journey</h2>
              {data && <span className="journey-count" aria-label={`${orderedFunnels.length} visible funnels`}>
                {query ? `${orderedFunnels.length}/${data.funnels.length}` : data.funnels.length}
              </span>}
            </div>
            <div className="journey-search">
              <Search size={16} aria-hidden="true" />
              <input ref={searchRef} type="search" aria-label="Search funnels and events"
                placeholder="Search events" value={journeySearch}
                onChange={(event) => changeSearch(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Escape") changeSearch(""); }} />
              {journeySearch && <button type="button" aria-label="Clear search" title="Clear search"
                onClick={() => { changeSearch(""); searchRef.current?.focus(); }}><X size={15} /></button>}
            </div>
            <div className="journey-controls" role="group" aria-label="User Journey controls">
              <Link className="new-funnel" aria-label="Create funnel" title="Create funnel" to={`/funnels?app=${encodeURIComponent(appId)}&create=1`}><Plus size={16} /><span>Create funnel</span></Link>
              <label className="journey-sort" data-active={sortMode !== "default"}>
                <ArrowUpDown size={15} aria-hidden="true" />
                <select id="funnel-sort" aria-label="Sort funnels and events by total users" value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as "default" | "asc" | "desc")}>
                  <option value="default">Funnel order</option>
                  <option value="desc">Most users</option>
                  <option value="asc">Fewest users</option>
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
              <button type="button" onClick={toggleAll} disabled={!orderedFunnels.length} className="journey-expand"
                title={allExpanded ? "Collapse all funnels" : "Expand all funnels"}>
                {allExpanded ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
                <span>{allExpanded ? "Collapse all" : "Expand all"}</span>
              </button>
              <div role="group" aria-label="Funnel layout" className="journey-layout">
                <button type="button" aria-pressed={!gridView} onClick={() => setGridView(false)}
                  title="List view" aria-label="List view"><Rows3 size={16} /></button>
                <button type="button" aria-pressed={gridView} onClick={() => setGridView(true)}
                  title="Grid view" aria-label="Grid view"><LayoutGrid size={16} /></button>
              </div>
            </div>
          </div>
          {endDate === anchorToday && <p className="mt-1.5 text-xs text-secondary">Today’s GA4 data is still processing.</p>}
        </div>
        {loading && !data ? <Card><Skeleton rows={5} /></Card> : error && !data ? (
          <Card><Empty title="Could not load funnels" description="Try loading this report again."
            action={<button className="button-secondary" onClick={() => void loadAnalytics()}>Retry</button>} /></Card>
        ) : !data?.funnels.length ? (
          <Card><Empty title={`No funnels created for ${app?.name ?? "this application"}.`} description="Create your first funnel to start analyzing user journeys." action={<Link className="button-primary" to={`/funnels?app=${encodeURIComponent(appId)}&create=1`}><Plus size={15} /> Create Funnel</Link>} /></Card>
        ) : !orderedFunnels.length ? (
          <Card><div role="status"><Empty title="No matching funnels or events" description="Try another name or clear your search."
            action={<button type="button" className="button-secondary" onClick={() => changeSearch("")}>Clear search</button>} /></div></Card>
        ) : (
          <div className={gridView ? "funnel-list journey-grid" : "funnel-list"}>
              <div className="funnel-columns" aria-hidden="true">
                <span />
                <span>Top event</span>
                <span>Total users</span>
                <span>Event count</span>
              </div>
              {orderedFunnels.map((funnel) => (
                <FunnelSection key={funnel.id} sortMode={sortMode} funnel={funnel} expanded={isExpanded(funnel.id)}
                  onToggle={() => updateExpanded((current) => ({ ...current, [funnel.id]: !(current[funnel.id] ?? Boolean(query)) }))}
                  onDelete={() => deletion.ask({ id: funnel.id, name: funnel.name, appName: app?.name ?? "" })}
                  onEdit={() => navigate(`/funnels?app=${encodeURIComponent(appId)}&edit=${encodeURIComponent(funnel.id)}`)} />
              ))}
          </div>
        )}
        {/* <p className="mt-4 text-xs leading-5 text-muted">Event population comparison: users are reported independently for each event. This does not prove that the same users completed events sequentially.</p> */}
      </>}
    </AppShell>
  );
}

// Use the same symbol for a funnel after sorting or filtering.
const funnelGlyphs: [RegExp, typeof Layers][] = [
  [/onboard|launch|splash/i, Rocket], [/profile|account/i, UserRound],
  [/circle|member|group/i, Users], [/code|coupon/i, Ticket],
  [/permission|security/i, ShieldCheck], [/home/i, House],
  [/map|navigation/i, MapIcon], [/timeline|history|calendar/i, CalendarDays],
  [/place|location/i, MapPin], [/invite|email/i, Mail], [/notification/i, Bell],
  [/settings/i, Settings], [/privacy/i, LockKeyhole], [/help|support/i, CircleHelp],
];
function funnelGlyph(name: string) {
  return funnelGlyphs.find(([pattern]) => pattern.test(name))?.[1] ?? Layers;
}

type FunnelSummary = OverviewData["funnels"][number];
function FunnelSection({ sortMode, funnel, expanded, onToggle, onEdit, onDelete }: {
  sortMode: "default" | "asc" | "desc";
  funnel: FunnelSummary;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const rows = funnel.events;
  // Default keeps the stored funnel order; asc/desc sort by total users.
  const sortedRows = sortMode === "default" ? [...rows] : [...rows].sort((a, b) => sortMode === "asc" ? a.activeUsers - b.activeUsers : b.activeUsers - a.activeUsers);
  const top = rows.reduce<typeof rows[number] | undefined>((best, row) =>
    !best || row.activeUsers > best.activeUsers ? row : best, undefined);
  const Glyph = funnelGlyph(funnel.name);
  // Drop % compares each row with the one directly above it, so it follows the active sort (Default / Asc / Desc).
  const displayRows = withAdjacentDrop(sortedRows);

  const maxUsers = Math.max(1, ...displayRows.map((row) => row.activeUsers));
  const maxCount = Math.max(1, ...displayRows.map((row) => row.eventCount));
  const maxDrop = Math.max(0, ...displayRows.map((row) => (row.drop ?? 0) > 0 ? row.drop! : 0));
  const maxGain = Math.max(0, ...displayRows.map((row) => (row.drop ?? 0) < 0 ? Math.abs(row.drop!) : 0));
  return (
    <section className="funnel-card" data-expanded={expanded}>
      <div className="funnel-row-summary">
        <h3>
          <button type="button" onClick={onToggle} aria-label={`${expanded ? "Collapse" : "Expand"} ${funnel.name}`}
            aria-expanded={expanded} aria-controls={`steps-${funnel.id}`} className="funnel-open">
            <ChevronRight size={16} aria-hidden="true" />
            <span className="funnel-glyph"><Glyph size={19} aria-hidden="true" /></span>
            <span title={funnel.name}>{funnel.name}</span>
          </button>
        </h3>
        <div className="funnel-event">
          <span className="sr-only">Top event </span>
          {top ? <EventNames event={top} /> : "—"}
        </div>
        <div className="funnel-users">
          <span><span className="sr-only">Total users </span>{top?.activeUsers.toLocaleString() ?? "—"}</span>
        </div>
        <div className="funnel-events-count">
          <span className="sr-only">Event count </span>{top?.eventCount.toLocaleString() ?? "—"}
        </div>
        <div className="funnel-actions">
          <button type="button" className="funnel-edit" onClick={onEdit} aria-label={`Edit ${funnel.name}`} title="Edit funnel">
            <Pencil size={15} />
          </button>
          <button type="button" className="funnel-remove" onClick={onDelete} aria-label={`Delete ${funnel.name}`} title="Delete funnel">
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      <div id={`steps-${funnel.id}`} className={`collapse-grid ${expanded ? "open" : ""}`} aria-hidden={!expanded}>
        <div>{expanded && <><ul className="mobile-steps divide-y divide-line border-t border-line" aria-label={`${funnel.name} events`}>{displayRows.map((event) => {
          const dropStyle = event.drop === null ? undefined : event.drop > 0 ? heat(event.drop, maxDrop, "244,63,94") : event.drop < 0 ? heat(Math.abs(event.drop), maxGain, "16,185,129") : undefined;
          return <li key={`m-${funnel.id}-${event.eventName}`} className="px-4 py-3"><div className="mb-2 text-sm font-semibold text-primary"><EventNames event={event} /></div><dl className="grid grid-cols-3 gap-2 text-center">
            <div className="heat-cell rounded-lg px-2 py-1.5" style={heat(event.activeUsers, maxUsers, "99,102,241")}><dt className="text-[10px] font-semibold uppercase text-secondary">Users</dt><dd className="text-sm font-semibold tabular-nums">{event.activeUsers.toLocaleString()}</dd></div>
            <div className="heat-cell rounded-lg px-2 py-1.5" style={heat(event.eventCount, maxCount, "14,165,233")}><dt className="text-[10px] font-semibold uppercase text-secondary">Events</dt><dd className="text-sm font-semibold tabular-nums">{event.eventCount.toLocaleString()}</dd></div>
            <div className="heat-cell rounded-lg px-2 py-1.5" style={dropStyle}><dt className="text-[10px] font-semibold uppercase text-secondary">Drop</dt><dd className="text-sm font-semibold tabular-nums">{event.drop === null ? "—" : event.drop > 0 ? <span className="heat-loss">{`-${event.drop.toFixed(1)}%`}</span> : event.drop < 0 ? <span className="heat-gain">{`+${Math.abs(event.drop).toFixed(1)}%`}</span> : `${event.drop.toFixed(1)}%`}</dd></div>
          </dl></li>;
        })}</ul><div className="wide-steps overflow-x-auto"><table className="w-full table-fixed text-left text-xs">
        <thead className="sticky top-0 bg-surface-soft text-xs font-semibold uppercase tracking-wide text-secondary"><tr><th className="w-1/4 px-4 py-3.5 text-left font-bold">Event Name</th><th className="w-1/4 px-4 py-3.5 text-center font-bold">Total Users</th><th className="w-1/4 px-4 py-3.5 text-center font-bold">Event Count</th><th className="w-1/4 px-4 py-3.5 text-center font-bold">Drop %</th></tr></thead>
        <tbody className="divide-y divide-line">{displayRows.map((event) => {
          const cell = "heat-cell w-1/4 px-4 py-3 text-center text-sm tabular-nums";
          const dropStyle = event.drop === null ? undefined : event.drop > 0 ? heat(event.drop, maxDrop, "244,63,94") : event.drop < 0 ? heat(Math.abs(event.drop), maxGain, "16,185,129") : undefined;
          return <tr key={`${funnel.id}-${event.eventName}`} className="transition-colors duration-150 hover:bg-surface-soft">
            <td className="w-1/4 px-4 py-3 text-left"><EventNames event={event} /></td>
            <td className={`${cell} relative font-semibold`} style={heat(event.activeUsers, maxUsers, "99,102,241")}><span className="num-bar" style={{ width: `${Math.max(2, (event.activeUsers / maxUsers) * 100)}%` }} aria-hidden="true" /><span className="relative">{event.activeUsers.toLocaleString()}</span></td>
            <td className={`${cell} font-medium`} style={heat(event.eventCount, maxCount, "14,165,233")}>{event.eventCount.toLocaleString()}</td>
            <td className={`${cell} font-semibold`} style={dropStyle}>{event.drop === null ? "—" : event.drop > 0 ? <span className="heat-loss font-bold">{`-${event.drop.toFixed(1)}%`}</span> : event.drop < 0 ? <span className="heat-gain font-bold">{`+${Math.abs(event.drop).toFixed(1)}%`}</span> : `${event.drop.toFixed(1)}%`}</td>
          </tr>;
        })}</tbody>
      </table></div></>}</div></div>
    </section>
  );
}

const funnelSchema = z.object({ appId: z.string().min(1, "Select an application"), name: z.string().trim().min(1, "Enter a funnel name").max(120), events: z.array(z.string().trim().min(1).max(200)).min(1).max(500) });

type SavedFunnel = { app: Application; feature: Feature };
const eventKey = (value: string) => value.trim().toLowerCase();

function FunnelEditor({ apps, initialApp, existing, saved, connected, onSave, onClose, begin }: {
  begin: ReturnType<typeof useIllustration>["begin"];
  apps: Application[];
  initialApp: Application;
  existing?: Feature;
  saved: SavedFunnel[];
  connected: boolean;
  onSave: (row: SavedFunnel) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stepsList = useRef<HTMLOListElement>(null);
  const [appId, setAppId] = useState(initialApp.id);
  const app = apps.find((item) => item.id === appId);
  const canCheck = Boolean(app?.ga4PropertyId && connected);
  const [name, setName] = useState(existing?.name ?? "");
  const [original] = useState(() => (existing?.events ?? []).slice().sort((a,b) => a.position - b.position).map(e => e.eventName).join("\n"));
  const [text, setText] = useState(original);
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState(!canCheck);
  const [library, setLibrary] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [undo, setUndo] = useState<string | null>(null);
  const saveLock = useRef(false);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("#funnel-name")?.focus();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!canCheck) return;
    let cancelled = false;
    async function read() {
      const zone = await services.ga4TimeZone(appId).catch(() => null);
      if (cancelled) return;
      const end = todayIn(zone?.timeZone);
      const names = await services.discoverEvents(appId, addDays(end, -29), end, "");
      if (!cancelled) setLibrary(names);
    }
    void read().catch(err => { if (!cancelled) setLoadError(messageFrom(err)); });
    return () => { cancelled = true; };
  }, [appId, canCheck, retry]);

  const steps = useMemo(() => text.split(/\r?\n/).map(s => s.trim()).filter(Boolean), [text]);
  const selected = new Set(steps.map(eventKey));
  const duplicates = steps.length - selected.size;
  const known = useMemo(() => new Set(library?.map(eventKey)), [library]);
  const unseen = library ? steps.filter(step => !known.has(eventKey(step))).length : 0;
  const filtered = useMemo(() => (library ?? []).filter(e => eventKey(e).includes(eventKey(query))), [library, query]);
  const nameTaken = saved.some(row => row.app.id === appId && row.feature.id !== existing?.id && eventKey(row.feature.name) === eventKey(name));
  const changed = steps.join("\n") !== original;
  const needsCheck = canCheck && !library && (!existing || changed);
  const needsFix = steps.length > 500 ? "Use up to 500 steps." : steps.some(s => s.length > 200) ? "Each event name can have up to 200 characters." : "";
  const problem = nameTaken ? "This application already has a funnel with that name." : needsFix;
  const close = () => {
    if (saving) return;
    if (name !== (existing?.name ?? "") || changed) setDiscard(true);
    else onClose();
  };
  const replaceSteps = (next: string[]) => {
    setUndo(text);
    setSaveError("");
    setText(next.join("\n"));
  };
  const add = (eventName: string) => {
    if (selected.has(eventKey(eventName)) || steps.length >= 500) return;
    replaceSteps([...steps, eventName]);
    requestAnimationFrame(() => { const list = stepsList.current; if (list) list.scrollTop = list.scrollHeight; });
  };
  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= steps.length || from >= steps.length) return;
    const next = [...steps];
    next.splice(to, 0, next.splice(from, 1)[0]!);
    replaceSteps(next);
    requestAnimationFrame(() => stepsList.current?.children[to]?.scrollIntoView({ block: "nearest" }));
  };
  const disabled = !app || !name.trim() || !steps.length || Boolean(duplicates || problem || needsCheck) || saving;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (disabled || !app || saveLock.current || discard) return;
    const parsed = funnelSchema.safeParse({ appId, name, events: steps });
    if (!parsed.success) { setSaveError(parsed.error.issues[0]?.message ?? "Check your funnel details."); return; }
    saveLock.current = true;
    setSaving(true);
    setSaveError("");
    const progress = begin(existing ? "edit" : "create", parsed.data.name);
    try {
      const feature = existing
        ? await services.updateFeature(existing.id, parsed.data.name, parsed.data.events)
        : await services.createFeature(appId, parsed.data.name, parsed.data.events);
      progress.success();
      onSave({ app, feature });
    } catch (err) {
      progress.fail();
      setSaveError(messageFrom(err));
    }
    finally { saveLock.current = false; setSaving(false); }
  };

  return <dialog ref={dialog} id="funnel-editor" aria-labelledby="builder-title"
    onCancel={e => { e.preventDefault(); if (discard) setDiscard(false); else close(); }}>
    <form onSubmit={submit}>
      <div className="builder-head">
        <span className="builder-symbol"><Workflow size={21} /></span>
        <h2 id="builder-title">{existing ? "Edit funnel" : "Create funnel"}</h2>
        <button type="button" className="builder-icon" aria-label="Close editor" disabled={saving} onClick={close}><X size={19} /></button>
      </div>

      {discard ? <div className="builder-confirm">
        <h3>Discard your changes?</h3><p>Your unsaved funnel changes will be lost.</p>
        <div><button type="button" className="button-secondary" autoFocus onClick={() => setDiscard(false)}>Keep editing</button>
        <button type="button" className="button-danger" onClick={onClose}>Discard changes</button></div>
      </div> : <>
        <fieldset disabled={saving} className="builder-body">
          <div className="builder-details">
            <div><label className="label" htmlFor="funnel-app">Application</label>
              <ApplicationPicker id="funnel-app" apps={apps} value={appId} disabled={Boolean(existing) || saving} onChange={id => {
                if (id === appId) return;
                setAppId(id); setQuery(""); setLibrary(null); setLoadError(""); setSaveError("");
                setManual(!connected || !apps.find(a => a.id === id)?.ga4PropertyId);
              }} />
            </div>
            <div><label className="label" htmlFor="funnel-name">Funnel name</label>
              <input id="funnel-name" className="field" maxLength={120} required autoComplete="off" value={name} aria-invalid={nameTaken}
                placeholder="e.g. First-time onboarding" onChange={e => { setName(e.target.value); setSaveError(""); }} />
            </div>
          </div>
          <div className="builder-columns">
            <section aria-label="Add events" className="builder-source">
              <div className="builder-tabs">
                <button type="button" disabled={!canCheck} aria-pressed={!manual} onClick={() => setManual(false)}>GA4 events</button>
                <button type="button" aria-pressed={manual} onClick={() => setManual(true)}>Paste list</button>
              </div>
              {manual ? <>
                <label className="builder-hint" htmlFor="funnel-events">Edit the full sequence, one event per line. Blank lines are ignored.</label>
                <textarea className="field" id="funnel-events" spellCheck={false} value={text} placeholder={"Splash_launch\nOnboarding_started\nHome_screen_launch"}
                  onChange={e => { setText(e.target.value); setSaveError(""); setUndo(null); }} />
              </> : <>
                <label className="builder-search"><Search size={16} /><input type="search" aria-label="Search GA4 events" value={query} placeholder="Search GA4 events"
                  onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Escape" && query) { e.preventDefault(); setQuery(""); } if (e.key === "Enter") {
                    e.preventDefault(); const match = filtered.find(n => !selected.has(eventKey(n))); if (match) add(match);
                  } }} /></label>
                <div className="builder-hint">{library ? filtered.length.toLocaleString() + " events · Last 30 days" : loadError ? "GA4 events unavailable" : "Loading events…"}</div>
                <div className="builder-catalog">
                  {filtered.slice(0,150).map(n => {
                    const picked = selected.has(eventKey(n));
                    return <button type="button" key={n} aria-label={(picked ? "Added " : "Add ") + n} disabled={picked || steps.length >= 500}
                      data-selected={picked} onClick={() => add(n)}><span>{n}</span>{picked ? <Check size={16} /> : <Plus size={16} />}</button>;
                  })}
                  {filtered.length > 150 && <p className="builder-hint">Showing the first 150 matches. Type more to narrow the search.</p>}
                  {library && !filtered.length && <p className="builder-hint">No matches. Try another search or use Paste list.</p>}
                </div>
              </>}
            </section>
            <section className="builder-target" aria-label="Funnel steps">
              <div className="builder-section-title"><h3>Funnel steps</h3><span>{steps.length} / 500</span>
                {undo !== null && <button type="button" onClick={() => { setText(undo); setUndo(null); }}>Undo</button>}
              </div>
              {!steps.length ? <div className="builder-empty">
                <Workflow size={32} /><h3>Add your first event</h3>
                <p>{manual ? "Enter one event per line to preview your funnel." : "Select an event or paste a list to start your funnel."}</p>
              </div> : <>
                <p className="builder-hint">Use the arrows or drag steps to change their order.</p>
                <ol className="builder-steps" ref={stepsList}>
                  {steps.map((step,i) => {
                    const missing = library && !known.has(eventKey(step));
                    return <li key={i} draggable={!saving} data-over={over === i && drag !== i}
                      onDragStart={e => { e.dataTransfer.setData("text/plain",step); setDrag(i); }}
                      onDragOver={e => { if (drag !== null) { e.preventDefault(); setOver(i); } }}
                      onDrop={e => { e.preventDefault(); if (drag !== null) move(drag,i); setDrag(null); setOver(null); }}
                      onDragEnd={() => { setDrag(null); setOver(null); }}>
                      <GripVertical size={15} className="builder-grip" /><span className="builder-number">{i+1}</span>
                      <div className="builder-stepname">{step}{missing && <small>Not seen in 30 days</small>}</div>
                      <button type="button" className="builder-icon" aria-label={"Move " + step + " up"} disabled={!i} onClick={() => move(i,i-1)}><ArrowUp size={15} /></button>
                      <button type="button" className="builder-icon" aria-label={"Move " + step + " down"} disabled={i === steps.length-1} onClick={() => move(i,i+1)}><ArrowDown size={15} /></button>
                      <button type="button" className="builder-icon remove" aria-label={"Remove " + step} onClick={() => replaceSteps(steps.filter((_,j) => i!==j))}><X size={16} /></button>
                    </li>;
                  })}
                </ol>
              </>}
            </section>
          </div>
        </fieldset>
        <div className="builder-bottom">
          {loadError && <div className="builder-notice" role="alert">{loadError}
            <button type="button" disabled={saving} onClick={() => { setLoadError(""); setRetry(x=>x+1); }}>Retry GA4</button></div>}
          {(saveError || problem) && <div className="builder-error" role="alert">{saveError || problem}</div>}
          {duplicates > 0 && <div className="builder-notice" role="alert">{duplicates} duplicate {duplicates === 1 ? "event" : "events"}.
            <button type="button" disabled={saving} onClick={() => {
              const seen = new Set<string>();
              replaceSteps(steps.filter(s => { const key = eventKey(s); if (seen.has(key)) return false; seen.add(key); return true; }));
            }}>Remove duplicates</button></div>}
          <div className="builder-actions">
            <span role="status">{!canCheck ? "Manual entry · GA4 unavailable" : !library ? loadError ? "GA4 check unavailable" : "Checking GA4…" : !steps.length ? "GA4 connected" : unseen ? (steps.length-unseen)+" matched · "+unseen+" not seen in 30 days" : "All steps matched in GA4"}</span>
            <button type="button" disabled={saving} className="button-secondary" onClick={close}>Cancel</button>
            <button className="button-primary" type="submit" disabled={disabled}>{saving ? "Saving…" : existing ? "Save changes" : "Create funnel"}</button>
          </div>
        </div>
      </>}
    </form>
  </dialog>;
}

export function FunnelsPage(props: Props) {
  const { apps, loading: appsLoading, error: appsError } = useApplications();
  const [features, setFeatures] = useState<Array<{ app: Application; feature: Feature }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedApps, setExpandedApps] = useState<Record<string, boolean>>({});
  const [reordering, setReordering] = useState("");
  const [draggingFunnelId, setDraggingFunnelId] = useState("");
  const [dragOverFunnelId, setDragOverFunnelId] = useState("");
  const { begin, overlay } = useIllustration();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useWorkspace();
  const loadSequence = useRef(0);
  const loadFeatures = useCallback(async () => {
    const request = ++loadSequence.current;
    if (!apps.length) { setFeatures([]); return; }
    setLoading(true);
    try {
      const result = await services.allFeatures();
      if (request !== loadSequence.current) return;
      const appsById = new Map(apps.map(app => [app.id, app]));
      setFeatures(result.flatMap(feature => {
        const app = appsById.get(feature.appsId);
        return app ? [{ app, feature }] : [];
      }));
      setError("");
    } catch (loadError) { if (request === loadSequence.current) setError(messageFrom(loadError)); throw loadError; }
    finally { if (request === loadSequence.current) setLoading(false); }
  }, [apps]);
  useEffect(() => { void loadFeatures().catch(() => undefined); }, [loadFeatures]);
  useRegisterRefresh(loadFeatures, [loadFeatures]);
  const filteredFeatures = features.filter((row) => row.feature.name.toLowerCase().includes((searchParams.get("search") ?? "").trim().toLowerCase()));
  const appGroups = useMemo(() => apps.map((selectedApp) => {
    const allRows = features.filter((row) => row.app.id === selectedApp.id)
      .sort((a, b) => (a.feature.sortOrder ?? 0) - (b.feature.sortOrder ?? 0) || (a.feature.createdAt ?? "").localeCompare(b.feature.createdAt ?? ""));
    return { app: selectedApp, allRows, rows: allRows.filter((row) => filteredFeatures.some((match) => match.feature.id === row.feature.id)) };
  }).filter((group) => group.rows.length > 0), [apps, features, filteredFeatures]);

  const editing = searchParams.get("edit");
  const current = editing ? features.find(row => row.feature.id === editing) : undefined;
  const [lastApp] = useState(() => { try { return localStorage.getItem(SELECTED_APP_KEY); } catch { return null; } });
  const initialApp = current?.app ?? apps.find(a => a.id === searchParams.get("app")) ?? apps.find(a => a.id === lastApp) ?? apps[0];
  const closeEditor = (row?: SavedFunnel) => {
    const next = new URLSearchParams(searchParams);
    next.delete("edit");
    next.delete("create");
    if (row) {
      next.set("app", row.app.id);
      next.delete("search");
      setFeatures(items => [...items.filter(item => item.feature.id !== row.feature.id), row]);
      if (loading) void loadFeatures().catch(() => undefined);
      setExpandedApps(items => ({ ...items, [row.app.id]: true }));
    }
    setSearchParams(next, { replace: true });
  };
  const openCreateEditor = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("edit");
    next.set("create", "1");
    setSearchParams(next, { replace: true });
  };
  const deletion = useFunnelDeletion(id => {
    loadSequence.current++;
    setLoading(false);
    setFeatures(current => current.filter(row => row.feature.id !== id));
    if (editing === id) closeEditor();
  });
  const persistFunnelOrder = async (appKey: string, orderedRows: Array<{ app: Application; feature: Feature }>) => {
    const ids = orderedRows.map((item) => item.feature.id);
    setReordering(appKey);
    try {
      await services.reorderFeatures(appKey, ids);
      const positions = new Map(ids.map((id, position) => [id, position] as const));
      setFeatures((current) => current.map((item) => item.app.id === appKey ? { ...item, feature: { ...item.feature, sortOrder: positions.get(item.feature.id) ?? item.feature.sortOrder } } : item));
      toast("Funnel order saved.");
    } catch (reorderError) { setError(messageFrom(reorderError)); await loadFeatures().catch(() => undefined); }
    finally { setReordering(""); setDraggingFunnelId(""); setDragOverFunnelId(""); }
  };
  const handleFunnelDrop = async (appKey: string, targetId: string) => {
    const sourceId = draggingFunnelId;
    setDragOverFunnelId("");
    if (!sourceId || sourceId === targetId || reordering) return;
    const siblings = features.filter((item) => item.app.id === appKey).sort((x, y) => (x.feature.sortOrder ?? 0) - (y.feature.sortOrder ?? 0) || (x.feature.createdAt ?? "").localeCompare(y.feature.createdAt ?? ""));
    const from = siblings.findIndex((item) => item.feature.id === sourceId), to = siblings.findIndex((item) => item.feature.id === targetId);
    if (from < 0 || to < 0) return;
    const reordered = [...siblings]; const moved = reordered.splice(from, 1)[0]; if (!moved) return; reordered.splice(to, 0, moved);
    const positions = new Map(reordered.map((item, position) => [item.feature.id, position] as const));
    setFeatures((current) => current.map((item) => item.app.id === appKey ? { ...item, feature: { ...item.feature, sortOrder: positions.get(item.feature.id) ?? item.feature.sortOrder } } : item));
    await persistFunnelOrder(appKey, reordered);
  };

  return (
    <AppShell profile={props.profile} googleConnected={props.googleConnected} onLogout={props.onLogout}>
      <PageTitle title="Funnels" action={apps.length
        ? <button className="button-primary" onClick={openCreateEditor}><Plus size={16} /> Create funnel</button>
        : !appsLoading && <Link className="button-primary" to="/apps">Manage apps</Link>} />
      {(error || appsError) && <div className="mb-4"><Alert>{error || appsError}</Alert></div>}
      {initialApp && (current || (!editing && searchParams.get("create") === "1")) &&
        <FunnelEditor begin={begin} key={editing ?? "new"} apps={apps} initialApp={initialApp} existing={current?.feature} saved={features}
          connected={Boolean(props.googleConnected)} onSave={closeEditor} onClose={() => closeEditor()} />}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Layers size={16} /></span><h2 className="text-base font-semibold text-primary">Saved Funnels</h2></div><p className="mt-1 text-xs text-secondary">{features.length} funnels across {new Set(features.map((row) => row.app.id)).size} apps</p></div>
          <div className="flex gap-2"><div className="relative"><Search size={14} className="absolute left-3 top-3 text-muted" /><input className="field !py-2 !pl-9 !text-xs" placeholder="Search funnels" value={searchParams.get("search") ?? ""} onChange={(event) => { const next = new URLSearchParams(searchParams); if (event.target.value) next.set("search", event.target.value); else next.delete("search"); setSearchParams(next, { replace: true }); }} /></div><button className="button-secondary !px-2.5 !py-2" onClick={() => void loadFeatures().catch(() => undefined)} aria-label="Refresh saved funnels"><RefreshCw size={15} /></button></div>
        </div>
        {loading || appsLoading ? <Skeleton rows={4} /> : !apps.length ? <Empty title="Add an application first" description="Connect an app to start building funnels." /> : !appGroups.length
          ? <Empty title={features.length ? "No funnels match your search" : "No funnels created yet"} description={features.length ? "Try another search term." : "Your saved funnels will appear here, grouped by application, as soon as you create one."} action={!features.length ? <button className="button-primary" onClick={openCreateEditor}><Plus size={15} /> Create your first funnel</button> : undefined} />
          : <div className="overflow-x-auto"><table className="resp-table w-full min-w-[640px] text-left text-sm">
            <thead className="bg-surface-soft text-xs font-semibold uppercase tracking-wide text-secondary"><tr><th className="px-5 py-3.5 font-bold">App Name</th><th className="px-5 py-3.5 font-bold">Creation Date</th><th className="px-5 py-3.5 text-right font-bold">Actions</th></tr></thead>
            <tbody className="divide-y divide-line">{appGroups.map((group) => {
              const dates = group.allRows.map((row) => row.feature.createdAt).filter((value): value is string => Boolean(value)).sort();
              const date = dates[0] ?? group.app.createdAt;
              const expanded = Boolean(expandedApps[group.app.id]);
              return <Fragment key={group.app.id}>
                <tr className="transition-colors hover:bg-surface-soft/60">
                  <td className="resp-first px-5 py-4"><div className="flex items-center gap-3"><IconTile app={group.app} size="md" /><div className="min-w-0"><p className="truncate font-semibold text-primary">{group.app.name}</p><p className="mt-0.5 text-xs text-muted">{features.filter((row) => row.app.id === group.app.id).length} saved funnels</p></div></div></td>
                  <td data-label="Created" className="px-5 py-4 text-sm tabular-nums text-secondary">{date ? new Date(date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—"}</td>
                  <td className="px-5 py-4 text-right"><button className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-secondary transition hover:bg-surface-soft hover:text-primary" onClick={() => setExpandedApps((current) => ({ ...current, [group.app.id]: !current[group.app.id] }))} aria-expanded={expanded}><Layers size={14} />{expanded ? "Hide Funnels" : "View Funnels"}<ChevronDown size={14} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} /></button></td>
                </tr>
                {expanded && <tr className="animate-rise bg-surface-soft/40"><td colSpan={3} className="px-5 py-3"><div className="overflow-hidden rounded-xl border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3"><div><p className="text-xs font-semibold text-primary">{group.app.name} · Funnels</p><p className="mt-0.5 text-[11px] text-muted">Drag the grip handle to reorder. Changes save automatically and appear in Overview.</p></div><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">{group.allRows.length} total</span></div>
                  <div className="divide-y divide-line">{group.allRows.map((row, index) => <div key={row.feature.id} draggable={!reordering} onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", row.feature.id); setDraggingFunnelId(row.feature.id); }} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDragOverFunnelId(row.feature.id); }} onDragLeave={() => setDragOverFunnelId((current) => current === row.feature.id ? "" : current)} onDrop={(event) => { event.preventDefault(); void handleFunnelDrop(group.app.id, row.feature.id); }} onDragEnd={() => { setDraggingFunnelId(""); setDragOverFunnelId(""); }} className={"flex flex-wrap items-center gap-3 px-4 py-3 transition-all " + (draggingFunnelId === row.feature.id ? "opacity-40" : "hover:bg-surface-soft/60") + (dragOverFunnelId === row.feature.id ? " bg-indigo-50 ring-2 ring-inset ring-indigo-400 dark:bg-indigo-950/30" : "")}>
                    <button type="button" draggable={false} className="grid h-8 w-8 shrink-0 cursor-grab place-items-center rounded-lg text-secondary transition hover:bg-indigo-50 hover:text-indigo-600 active:cursor-grabbing dark:hover:bg-indigo-950/40" title="Drag to reorder" aria-label={"Drag to reorder " + row.feature.name}><GripVertical size={17} /></button>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-soft text-xs font-semibold tabular-nums text-muted">{index + 1}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-primary">{row.feature.name}</p><p className="mt-0.5 text-[11px] text-muted">{row.feature.events.length} events · Created {row.feature.createdAt ? new Date(row.feature.createdAt).toLocaleDateString() : "date unavailable"}</p></div>
                    <div className="flex items-center gap-1">

                      <button className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-950/40" onClick={() => { const next = new URLSearchParams(searchParams); next.set("app", row.app.id); next.set("edit", row.feature.id); next.delete("create"); setSearchParams(next); }} title="Edit" aria-label={"Edit " + row.feature.name}><Pencil size={14} /></button>
                      <button className="rounded-lg p-2 text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/40" onClick={() => deletion.ask({ id: row.feature.id, name: row.feature.name, appName: row.app.name })} title="Delete" aria-label={"Delete " + row.feature.name}><Trash2 size={14} /></button>
                      <Link className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 dark:hover:bg-emerald-950/40" to={"/overview?app=" + encodeURIComponent(row.app.id)} title="View funnel analytics" aria-label={"View " + row.feature.name + " analytics"}><ArrowRight size={14} /></Link>
                    </div>
                  </div>)}</div>
                </div></td></tr>}
              </Fragment>;
            })}</tbody>
          </table></div>}
      </Card>

      {overlay}
      {deletion.dialog}
    </AppShell>
  );
}

type DeleteTarget = { id: string; name: string; appName: string };

function useFunnelDeletion(onDeleted: (id: string) => void) {
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const { begin, overlay } = useIllustration();
  const confirm = async () => {
    if (!target || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const progress = begin("delete", target.name);
    try {
      await services.deleteFeature(target.id);
      onDeleted(target.id);
      setTarget(null);
      progress.success();
    } catch (err) {
      progress.fail();
      setError(messageFrom(err));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return {
    ask: (item: DeleteTarget) => { if (!locked.current) { setError(""); setTarget(item); } },
    dialog: <>
      {target && <ConfirmDialog title="Delete funnel?" busy={busy} error={error}
        description={`Delete “${target.name}” and its ordered events from ${target.appName}? This action cannot be undone.`}
        onCancel={() => { if (!locked.current) setTarget(null); }} onConfirm={() => void confirm()} />}
      {overlay}
    </>,
  };
}

function ConfirmDialog({ title, description, onCancel, onConfirm, busy = false, error }: { error?: string; busy?: boolean; title: string; description: string; onCancel: () => void; onConfirm: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector("dialog.ocean-motion[open]")) return;
      if (busy && event.key === "Tab") { event.preventDefault(); return; }
      if (!busy && event.key === "Escape") onCancel();
      if (event.key === "Tab") {
        // Trap focus between the two actions
        const first = cancelRef.current, last = confirmRef.current;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onCancel, busy]);
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => { if (!busy && event.target === event.currentTarget) onCancel(); }}><div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" className="w-full max-w-md"><Card className="anim-pop p-5"><h2 id="confirm-title" className="text-base font-semibold text-primary">{title}</h2><p id="confirm-desc" className="mt-2 break-words text-sm leading-6 text-secondary">{description}</p>{error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button ref={cancelRef} disabled={busy} className="button-secondary" onClick={onCancel}>Cancel</button><button ref={confirmRef} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700" onClick={onConfirm}><Trash2 size={14} />{busy ? "Deleting…" : "Delete"}</button></div></Card></div></div>;
}

const appSchema = z.object({
  name: z.string().trim().min(1, "App name is required").max(120),
  packageName: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/, "Enter a valid package or bundle identifier"),
  appUrl: z.string().optional(),
  ga4PropertyId: z.string().trim().regex(/^\d+$/, "Enter a numeric GA4 Property ID"),
  appIconData: z.string().nullable().optional(),
  appIconUrl: z.string().url().nullable().optional(),
});
type AppFormValues = z.infer<typeof appSchema>;

export function ManageAppsPage(props: Props) {
  const { apps, setApps, loading, error, setError, loadApps } = useApplications();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [iconLookupBusy, setIconLookupBusy] = useState(false);
  const [iconLookupError, setIconLookupError] = useState("");
  const [iconSource, setIconSource] = useState<"google-play" | "upload" | "">("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState("");
  const iconLookupSequence = useRef(0);
  const [iconFetchTick, setIconFetchTick] = useState(0);
  const { toast } = useWorkspace();
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<AppFormValues>({ resolver: zodResolver(appSchema), defaultValues: { name: "", packageName: "", appUrl: "", ga4PropertyId: "", appIconData: null } });
  const packageValue = (watch("packageName") ?? "").trim();
  const playUrl = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(packageValue) ? `https://play.google.com/store/apps/details?id=${packageValue}` : "";
  useRegisterRefresh(loadApps, [loadApps]);
  const filteredApps = apps.filter((app) => `${app.name} ${app.packageName ?? ""} ${app.appUrl ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    if (!dialogOpen || !playUrl || iconSource !== "") return;
    const requestId = ++iconLookupSequence.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        setIconLookupBusy(true);
        setIconLookupError("");
        try {
          const icon = await services.googlePlayIcon(playUrl);
          if (requestId !== iconLookupSequence.current) return;
          await new Promise<void>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("The selected Play Store icon did not load. Upload an icon instead."));
            image.src = icon.appIconUrl;
          });
          if (requestId !== iconLookupSequence.current) return;
          setValue("packageName", icon.packageName, { shouldValidate: true });
          setValue("appIconUrl", icon.appIconUrl, { shouldValidate: true });
          setValue("appIconData", null, { shouldValidate: true });
          setIconPreview(icon.appIconUrl);
          setIconSource("google-play");
        } catch (lookupError) {
          if (requestId === iconLookupSequence.current) setIconLookupError(messageFrom(lookupError));
        } finally {
          if (requestId === iconLookupSequence.current) setIconLookupBusy(false);
        }
      })();
    }, iconFetchTick ? 0 : 650);
    return () => {
      window.clearTimeout(timer);
      if (requestId === iconLookupSequence.current) iconLookupSequence.current += 1;
    };
  }, [playUrl, dialogOpen, iconSource, iconFetchTick, setValue]);

  function openForm(app?: Application) {
    const target = app ?? null;
    setEditingApp(target);
    setFormError("");
    setIconPreview(target?.appIconData || target?.appIconUrl || null);
    setIconLookupError("");
    setIconLookupBusy(false);
    setIconSource(target?.appIconData ? "upload" : target?.appIconUrl ? "google-play" : "");
    reset({ name: target?.name ?? "", packageName: target?.packageName ?? "", appUrl: target?.appUrl ?? "", ga4PropertyId: target?.ga4PropertyId ?? "", appIconData: target?.appIconData ?? null, appIconUrl: target?.appIconUrl ?? null });
    setDialogOpen(true);
  }
  function closeForm() { iconLookupSequence.current += 1; setDialogOpen(false); setEditingApp(null); setFormError(""); setIconLookupBusy(false); }

  async function handleIconFile(file?: File) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) { setFormError("Use a PNG, JPG, or WebP app icon."); return; }
    if (file.size > 512 * 1024) { setFormError("App icons must be 512 KB or smaller."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") { setFormError("Could not read the selected icon."); return; }
      setIconPreview(reader.result);
      setIconLookupBusy(false);
      setIconSource("upload");
      setValue("appIconData", reader.result, { shouldValidate: true });
      setValue("appIconUrl", null, { shouldValidate: true });
      setFormError("");
    };
    reader.onerror = () => setFormError("Could not read the selected icon.");
    reader.readAsDataURL(file);
  }

  async function saveApp(values: AppFormValues) {
    setFormError("");
    setBusy(true);
    try {
      const input: ApplicationInput = { ...values, appUrl: `https://play.google.com/store/apps/details?id=${values.packageName}`, appIconData: values.appIconData || null, appIconUrl: values.appIconUrl || null };
      const result = editingApp ? await services.updateApp(editingApp.id, input) : await services.createApp(input);
      setApps((items) => editingApp ? items.map((item) => item.id === result.id ? result : item) : [result, ...items]);
      toast(editingApp ? "App updated." : "App added.");
      closeForm();
    } catch (saveError) { setFormError(messageFrom(saveError)); }
    finally { setBusy(false); }
  }

  async function deleteApp() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await services.deleteApp(pendingDelete.id);
      setApps((items) => items.filter((item) => item.id !== pendingDelete.id));
      toast("App deleted.");
    } catch (deleteError) {
      setError(messageFrom(deleteError));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  }

  async function testConnection(app: Application) {
    if (!app.ga4PropertyId) { setError(`Add a GA4 Property ID for ${app.name} before testing the connection.`); return; }
    setTesting(app.id); setError("");
    try {
      await services.validateProperty(app.id, app.ga4PropertyId);
      toast(`GA4 connection verified for ${app.name}.`);
    } catch (testError) { setError(messageFrom(testError)); }
    finally { setTesting(""); }
  }

  return (
    <AppShell profile={props.profile} googleConnected={props.googleConnected} onLogout={props.onLogout}>
      <PageTitle title="Manage Apps" subtitle="Manage the applications connected to your GA4 analytics workspace." action={<button className="button-primary" onClick={() => openForm()}><Plus size={15} /> Add App</button>} />
      {error && <div className="mb-4"><Alert>{error}<button className="ml-auto" onClick={() => setError("")} aria-label="Dismiss"><X size={15} /></button></Alert></div>}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-primary">Applications</h2><p className="mt-1 text-xs text-secondary">{apps.length} apps in this workspace</p></div><div className="flex gap-2"><div className="relative w-full sm:w-64"><Search size={14} className="absolute left-3 top-3 text-muted" /><input className="field !py-2 !pl-9 !text-xs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search apps" aria-label="Search apps" /></div><button className="button-secondary !px-2.5 !py-2" onClick={() => void loadApps()} aria-label="Refresh apps"><RefreshCw size={15} /></button></div></div>
        {loading ? <Skeleton /> : !filteredApps.length ? <Empty title={apps.length ? "No apps match your search" : "No apps yet"} description={apps.length ? "Try searching by app name, package, or URL." : "Add an app with its GA4 property to start building funnels."} action={!apps.length ? <button className="button-primary" onClick={() => openForm()}><Plus size={15} /> Add App</button> : undefined} /> : <div className="overflow-x-auto"><table className="resp-table resp-apps w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-surface-soft text-xs font-semibold uppercase tracking-wide text-secondary"><tr><th className="px-4 py-3.5 font-bold">Icon</th><th className="px-4 py-3.5 font-bold">App Name</th><th className="px-4 py-3.5 font-bold">App URL</th><th className="px-4 py-3.5 font-bold">GA4 Property ID</th><th className="px-4 py-3.5 font-bold">Funnels</th><th className="px-4 py-3.5 font-bold">Status</th><th className="px-4 py-3.5 font-bold">Actions</th></tr></thead>
          <tbody className="divide-y divide-line">{filteredApps.map((app) => <tr key={app.id} className="transition-colors duration-150 hover:bg-surface-soft">
            <td className="resp-icon px-4 py-3"><IconTile app={app} size="sm" /></td>
            <td className="resp-name px-4 py-3 font-medium text-primary">{app.name}</td>
            <td data-label="URL" className="max-w-48 px-4 py-3">{app.appUrl ? <a href={app.appUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-xs text-indigo-600 hover:underline">{new URL(app.appUrl).host}<ExternalLink size={12} /></a> : <span className="text-muted">—</span>}</td>
            <td data-label="GA4 property" className="px-4 py-3 font-mono text-xs text-secondary">{app.ga4PropertyId || "—"}</td>
            <td data-label="Funnels" className="px-4 py-3 tabular-nums text-secondary">{app._count?.features ?? "—"}</td>
            <td data-label="Status" className="px-4 py-3"><Status connected={props.googleConnected && Boolean(app.ga4PropertyId)} /></td>
            <td className="px-4 py-3"><div className="flex items-center gap-1">
              <button className="rounded-md p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30" onClick={() => openForm(app)} title="Edit" aria-label={`Edit ${app.name}`}><Pencil size={14} /></button>
              <button className="rounded-md p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30" onClick={() => void testConnection(app)} disabled={testing === app.id} title="Test connection" aria-label={`Test connection for ${app.name}`}><RefreshCw size={14} className={testing === app.id ? "animate-spin" : ""} /></button>
              <button className="rounded-md p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30" onClick={() => setPendingDelete(app)} title="Delete" aria-label={`Delete ${app.name}`}><Trash2 size={14} /></button>
            </div></td>
          </tr>)}</tbody>
        </table></div>}
      </Card>
      {dialogOpen && <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}><Card className="max-h-[92vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-base font-semibold text-primary">{editingApp ? "Edit app" : "Add app"}</h2><p className="mt-1 text-xs text-secondary">Connect your product to its GA4 Property ID.</p></div><button className="rounded p-1.5 text-muted hover:bg-surface-soft" onClick={closeForm} aria-label="Close dialog"><X size={17} /></button></div>
        <form onSubmit={(event) => void handleSubmit(saveApp)(event)} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label" htmlFor="app-name">App name</label><input id="app-name" className="field" placeholder="Fitness Pro" {...register("name")} />{errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}</div>
          <div><label className="label" htmlFor="app-package">Package name</label><input id="app-package" className="field" placeholder="com.example.fitness" {...register("packageName", { onChange: () => { if (iconSource === "google-play") { setIconSource(""); setIconPreview(null); setValue("appIconUrl", null); } } })} />{errors.packageName && <p className="mt-1 text-xs text-rose-600">{errors.packageName.message}</p>}</div>
          <div><label className="label" htmlFor="app-property">GA4 Property ID</label><input id="app-property" className="field" inputMode="numeric" placeholder="412345678" {...register("ga4PropertyId")} />{errors.ga4PropertyId && <p className="mt-1 text-xs text-rose-600">{errors.ga4PropertyId.message}</p>}</div>
          <div><label className="label" htmlFor="app-icon">App icon</label><div className="flex flex-wrap items-center gap-3"><label htmlFor="app-icon" className="button-secondary cursor-pointer"><ImagePlus size={15} />Upload fallback</label><input id="app-icon" className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void handleIconFile(event.target.files?.[0])} />{iconPreview ? <img src={iconPreview} alt="App icon preview" className="h-10 w-10 rounded-lg border border-line object-cover" onError={() => { if (iconSource === "google-play") { setIconPreview(null); setValue("appIconUrl", null); setIconLookupError("The app icon could not be loaded. Upload an icon instead."); } }} /> : <span className="text-xs text-muted">No icon selected</span>}{iconPreview && <button type="button" className="text-xs text-rose-600 hover:text-rose-700" onClick={() => { setIconPreview(null); setIconSource(""); setValue("appIconData", null); setValue("appIconUrl", null); }}>Remove icon</button>}</div>{iconLookupBusy && <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-secondary" role="status"><RefreshCw size={13} className="animate-spin" />Checking Google Play icon…</p>}{iconLookupError && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{iconLookupError}</p>}<input type="hidden" {...register("appIconData")} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="app-icon-url">App icon URL</label><div className="flex gap-2"><input id="app-icon-url" className="field font-mono text-xs" type="url" placeholder="Fetched automatically from the package name" {...register("appIconUrl", { onChange: (event) => { const value = event.target.value.trim(); setIconPreview(value || null); setIconSource(value ? "google-play" : ""); if (value) setValue("appIconData", null); } })} /><button type="button" className="button-secondary shrink-0" disabled={iconLookupBusy || !playUrl} onClick={() => { setIconLookupError(""); setIconSource(""); setValue("appIconUrl", null); setIconPreview(null); setIconFetchTick((n) => n + 1); }}><RefreshCw size={14} className={iconLookupBusy ? "animate-spin" : ""} />Fetch icon</button></div><p className="mt-1 text-[11px] text-muted">The icon is fetched from the Play Store using the package name.</p></div>
          {formError && <div className="sm:col-span-2"><Alert>{formError}</Alert></div>}
          <div className="flex justify-end gap-2 border-t border-line pt-4 sm:col-span-2"><button type="button" className="button-secondary" onClick={closeForm}>Cancel</button><button className="button-primary" disabled={busy}>{busy ? "Saving…" : editingApp ? "Save changes" : "Save app"}</button></div>
        </form></Card></div>}
      {pendingDelete && <ConfirmDialog busy={deleting} title="Delete app?" description={`Delete “${pendingDelete.name}” and its funnels, cached analytics, and sync data? This cannot be undone.`} onCancel={() => setPendingDelete(null)} onConfirm={() => void deleteApp()} />}
    </AppShell>
  );
}
