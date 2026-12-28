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
  ChevronUp,
  CircleAlert,
  ExternalLink,
    ImagePlus,
  Info,
  LayoutGrid,
  Rows3,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  ArrowUpDown,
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
import { AppShell } from "../components/AppShell";
import { DateRangePicker } from "../components/DateRangePicker";
import { services, type ApplicationInput, type EventMode } from "../services/api";
import { addDays, daysAgo, messageFrom, today, todayIn } from "../utils/dates";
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
    <button id={id} type="button" className="field flex h-[42px] items-center justify-between gap-2 !py-0 text-left disabled:opacity-60" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-controls={`${id}-options`} disabled={disabled} onClick={() => setOpen((current) => !current)} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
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
  tone: "blue" | "violet" | "rose" | "green" | "amber" | "cyan";
}) {
  const tones = { blue: "bg-blue-50 text-blue-600", violet: "bg-violet-50 text-violet-600", rose: "bg-rose-50 text-rose-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", cyan: "bg-cyan-50 text-cyan-600" };
  const change = raw !== null && previous !== null && Number.isFinite(raw) && Number.isFinite(previous) ? (previous === 0 ? (raw === 0 ? 0 : null) : ((raw - previous) / Math.abs(previous)) * 100) : null;
  const good = change === null || change === 0 ? null : (change > 0) !== lowerIsBetter;
  const deltaTone = good === null ? "text-muted" : good ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300";
  return <section style={{ "--d": `${index * 70}ms` } as React.CSSProperties} className="metric-card is-static anim-rise rounded-2xl border border-line bg-surface p-4 shadow-card lg:p-5"><div className="flex items-start gap-2.5"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon size={17} aria-hidden="true" /></span><p className="min-h-9 text-[13px] font-semibold leading-[18px] text-secondary">{label}</p></div><p className="mt-4 truncate text-3xl font-semibold tabular-nums tracking-tight text-primary">{raw === null ? "—" : format(raw)}</p><p className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${deltaTone}`} title={previous === null ? "No comparison data for the previous period" : `Previous period: ${format(previous)}`}>{change === null ? <span><span className="sm:hidden">— vs prev.</span><span className="hidden sm:inline">— vs previous period</span></span> : <>{change > 0 ? <TrendingUp size={13} /> : change < 0 ? <TrendingDown size={13} /> : <Minus size={13} />}<span className="tabular-nums">{change > 0 ? "+" : ""}{change.toFixed(1)}%</span><span className="font-normal text-muted"><span className="sm:hidden">vs prev.</span><span className="hidden sm:inline">vs previous period</span></span></>}</p></section>;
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
  { value: "offline", label: "Offline" },
  { value: "online", label: "Online" },
  { value: "second", label: "Second Sessions" },
] as const;

type OverviewSnapshot = OverviewData & {
  secondSessionUsers?: number | null;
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
      setData(response);
      setError("");
    } catch (loadError) {
      if (requestId !== requestSequence.current) return;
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
    { label: "Active Users", raw: metrics.activeUsers, previous: prevMetrics?.activeUsers ?? null, format: int, icon: Users, tone: "blue" as const },
    { label: "New Users", raw: metrics.newUsers, previous: prevMetrics?.newUsers ?? null, format: int, icon: UserPlus, tone: "violet" as const },
    { label: "Crash-affected Users", raw: metrics.crashAffectedUsers, previous: prevMetrics?.crashAffectedUsers ?? null, lowerIsBetter: true, format: int, icon: Bug, tone: "rose" as const },
    { label: "Avg engagement time / active user", raw: perActive, previous: prevPerActive, format: formatEngagementTime, icon: Clock3, tone: "amber" as const },
    { label: "Engaged sessions / active user", raw: metrics.engagedSessionsPerActiveUser, previous: prevMetrics?.engagedSessionsPerActiveUser ?? null, format: (n: number) => metricNumber(n, 2), icon: Activity, tone: "cyan" as const },
    { label: "Avg engagement time / session", raw: metrics.averageEngagementTimePerSession, previous: prevMetrics?.averageEngagementTimePerSession ?? null, format: formatEngagementTime, icon: Timer, tone: "violet" as const },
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
      {eventModes.map(({ value, label }) => (
        <label key={value}>
          <input className="sr-only" type="radio" name="event-mode" value={value}
            checked={eventMode === value} onChange={() => changeEventMode(value)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );

  return (
    <AppShell profile={props.profile} googleConnected={props.googleConnected} playStoreUrl={app ? (app.packageName ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(app.packageName)}` : app.appUrl || undefined) : undefined} onLogout={props.onLogout} headerCenter={eventModeToggle}>
      {appsError && <div className="mb-4"><Alert>{appsError}</Alert></div>}
      {error && <div className="mb-4"><Alert><CircleAlert size={16} />{error}</Alert></div>}
      {!apps.length ? <Card><Empty title="Add your first app" description="Manage Apps is where you connect an application and its GA4 property." action={<Link className="button-primary" to="/apps"><Plus size={15} /> Manage Apps</Link>} /></Card> : <>
        <section aria-label="Filters" className="relative z-30 mb-5 rounded-2xl border border-line bg-surface p-3.5 shadow-card sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex items-center gap-2"><SlidersHorizontal size={15} className="text-indigo-500" /><h2 className="text-sm font-semibold text-primary">Filters</h2>{activeFilterCount > 0 && <span className="badge badge-info">{activeFilterCount} active</span>}</div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-secondary">
              {app && <><span>Latest version <span className="font-semibold text-primary">{playMetadata.latestVersion || "—"}</span></span><span>Last update <span className="font-semibold text-primary">{formattedLastUpdate}</span></span></>}
              {filtersChanged && <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-indigo-600 transition hover:bg-surface-soft dark:text-indigo-300"><RotateCcw size={12} />Reset filters</button>}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:gap-4"><div className="contents">
            <div><label className="label" htmlFor="overview-app">Application</label><ApplicationPicker id="overview-app" apps={apps} value={appId} onChange={(value) => { setAppId(value); setVersion(""); setCountry(""); changeSearch(""); setData(null); }} /></div>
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
            <div className="w-full min-w-0 sm:col-span-2 md:col-span-1">
              <label className="label">Date range</label>
              <DateRangePicker start={startDate} end={endDate} max={anchorToday} onChange={(from, to) => setRange({ start: from, end: to })} />
            </div>
          </div></div>
          {loading && <div className="filter-progress" role="status" aria-label="Applying filters"><span /></div>}
        </section>
        {!props.googleConnected && <Alert kind="info">Connect Google Analytics to load actual GA4 metrics. Analytics values are not replaced with sample data.</Alert>}
        {props.googleConnected && app && !app.ga4PropertyId && <Alert kind="info">Set and test a GA4 Property ID for this app in Manage Apps before loading metrics.</Alert>}
        {eventMode === "second" && <h2 className="mt-4 text-sm font-semibold text-secondary">App overview · All sessions</h2>}
        <div className="laptop-grid-6 mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4" aria-busy={loading}>
          {cards.map((item, i) => <MetricCard key={item.label} {...item} index={i} />)}
        </div>
        {eventMode === "second" && data && (
          <div role="status" className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-[var(--info-bg)] px-4 py-3 text-sm text-[var(--info-fg)]">
            <Users size={17} aria-hidden="true" />
            <strong>Second-session users</strong>
            <span className="text-lg font-bold tabular-nums">{data.secondSessionUsers == null ? "Unavailable" : int(data.secondSessionUsers)}</span>
            <span className="text-xs">Each user counts once across all events ending in <code>_ss</code>.</span>
          </div>
        )}
        <div className="mb-3 mt-7 [container-type:inline-size]">
          <div className="journey-toolbar">
            <div>
              <h2 className="text-lg font-semibold text-primary">User Journey</h2>
              {endDate === anchorToday && <p className="text-xs text-secondary">Today’s GA4 data is still processing.</p>}
            </div>
            <div className="journey-search relative min-w-0">
              <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input type="search" aria-label="Search funnels and events" placeholder="Search funnels and events"
                className="field h-10 !py-0 !pl-9 !text-xs" value={journeySearch}
                onChange={(event) => changeSearch(event.target.value)} />
            </div>
            <div className="journey-controls" role="group" aria-label="User Journey controls">
              <div className="relative min-w-0">
                <ArrowUpDown size={14} aria-hidden="true" className="journey-sort-icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <select id="funnel-sort" aria-label="Sort funnels and events by total users" value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as "default" | "asc" | "desc")}
                  className="field h-10 cursor-pointer appearance-none !py-0 !pl-9 !pr-7 !text-xs font-semibold">
                  <option value="default">Default order</option>
                  <option value="asc">Total users: Asc</option>
                  <option value="desc">Total users: Desc</option>
                </select>
                <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
              </div>
              <button type="button" onClick={toggleAll} disabled={!orderedFunnels.length} className="journey-action">
                {allExpanded ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
                {allExpanded ? "Collapse all" : "Expand all"}
              </button>
              <button type="button" onClick={() => setGridView((v) => !v)} aria-pressed={gridView}
                title="Switch between list and two-column grid" className="journey-action">
                {gridView ? <Rows3 size={14} /> : <LayoutGrid size={14} />}
                {gridView ? "List view" : "Grid view"}
              </button>
            </div>
          </div>
        </div>
        {loading && !data ? <Card><Skeleton rows={5} /></Card> : !data?.funnels.length ? (
          <Card><Empty title={`No funnels created for ${app?.name ?? "this application"}.`} description="Create your first funnel to start analyzing user journeys." action={<Link className="button-primary" to={`/funnels?app=${encodeURIComponent(appId)}`}><Plus size={15} /> Create Funnel</Link>} /></Card>
        ) : !orderedFunnels.length ? (
          <Card><div role="status"><Empty title="No matching funnels or events" description="Try another name or clear your search."
            action={<button type="button" className="button-secondary" onClick={() => changeSearch("")}>Clear search</button>} /></div></Card>
        ) : (
          <div className={gridView ? "grid items-start gap-4 xl:grid-cols-2" : "space-y-4"}>
            {orderedFunnels.map((funnel) => (
              <FunnelSection key={funnel.id} sortMode={sortMode} app={app} funnel={funnel} expanded={isExpanded(funnel.id)}
                onToggle={() => updateExpanded((current) => ({ ...current, [funnel.id]: !(current[funnel.id] ?? Boolean(query)) }))}
                onEdit={() => navigate(`/funnels?app=${encodeURIComponent(appId)}&edit=${encodeURIComponent(funnel.id)}`)} />
            ))}
          </div>
        )}
        <p className="mt-4 text-xs leading-5 text-muted">Event population comparison: users are reported independently for each event. This does not prove that the same users completed events sequentially.</p>
      </>}
    </AppShell>
  );
}

type FunnelSummary = OverviewData["funnels"][number];
function FunnelSection({ sortMode, app, funnel, expanded, onToggle, onEdit }: {
  sortMode: "default" | "asc" | "desc";
  app?: Application;
  funnel: FunnelSummary;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const rows = funnel.events;
  // Default keeps the stored funnel order; asc/desc sort by total users.
  const sortedRows = sortMode === "default" ? [...rows] : [...rows].sort((a, b) => sortMode === "asc" ? a.activeUsers - b.activeUsers : b.activeUsers - a.activeUsers);
  const previewRows = [...rows].sort((a, b) => b.activeUsers - a.activeUsers).slice(0, 3);
  // Drop % compares each row with the one directly above it, so it follows the active sort (Default / Asc / Desc).
  const displayRows = withAdjacentDrop(sortedRows);

  const maxUsers = Math.max(1, ...displayRows.map((row) => row.activeUsers));
  const maxCount = Math.max(1, ...displayRows.map((row) => row.eventCount));
  const maxDrop = Math.max(0, ...displayRows.map((row) => (row.drop ?? 0) > 0 ? row.drop! : 0));
  const maxGain = Math.max(0, ...displayRows.map((row) => (row.drop ?? 0) < 0 ? Math.abs(row.drop!) : 0));
  return (
    <Card className="funnel-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 sm:px-5">
        <button onClick={onToggle} className="rounded-md p-1.5 text-secondary hover:bg-surface-soft" aria-label={`${expanded ? "Collapse" : "Expand"} ${funnel.name}`} aria-expanded={expanded}>{expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</button>
        {app ? <IconTile app={app} size="sm" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Layers size={17} /></span>}
        <div className="min-w-0 flex-1"><h3 className="flex items-center gap-1.5 truncate text-sm font-semibold text-primary">{funnel.name}<span title="Drop % compares each event with the row directly above it in the current sort order. Event populations are reported independently, so it does not prove users completed events sequentially." className="inline-flex cursor-help text-muted" role="img" aria-label="About event population comparison"><Info size={14} /></span></h3></div>
        {!expanded && <div className="grid min-w-0 flex-[3] grid-cols-3 items-center gap-x-4 border-l border-line pl-4 max-sm:order-last max-sm:basis-full max-sm:border-l-0 max-sm:border-t max-sm:pl-0 max-sm:pt-3">
          {previewRows[0] ? <>
            <div className="min-w-0 text-center"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Top Event</p><div className="truncate text-sm font-semibold text-primary"><EventNames event={previewRows[0]} /></div></div>
            <div className="min-w-0 text-center"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Total Users</p><p className="text-sm font-semibold tabular-nums text-primary">{previewRows[0].activeUsers.toLocaleString()}</p></div>
            <div className="min-w-0 text-center"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Event Count</p><p className="text-sm font-semibold tabular-nums text-primary">{previewRows[0].eventCount.toLocaleString()}</p></div>
          </> : <p className="col-span-3 text-center text-xs text-muted">No matching events.</p>}
        </div>}
        <button className="button-secondary !px-2.5 !py-2 text-xs" onClick={onEdit} aria-label={`Edit ${funnel.name}`}><Pencil size={14} className="text-rose-600" /><span className="hidden sm:inline">Edit</span></button>
      </div>
      <div className={`collapse-grid ${expanded ? "open" : ""}`}><div><ul className="divide-y divide-line border-t border-line sm:hidden" aria-label={`${funnel.name} events`}>{displayRows.map((event) => {
          const dropStyle = event.drop === null ? undefined : event.drop > 0 ? heat(event.drop, maxDrop, "244,63,94") : event.drop < 0 ? heat(Math.abs(event.drop), maxGain, "16,185,129") : undefined;
          return <li key={`m-${funnel.id}-${event.eventName}`} className="px-4 py-3"><div className="mb-2 text-sm font-semibold text-primary"><EventNames event={event} /></div><dl className="grid grid-cols-3 gap-2 text-center">
            <div className="heat-cell rounded-lg px-2 py-1.5" style={heat(event.activeUsers, maxUsers, "99,102,241")}><dt className="text-[10px] font-semibold uppercase text-secondary">Users</dt><dd className="text-sm font-semibold tabular-nums">{event.activeUsers.toLocaleString()}</dd></div>
            <div className="heat-cell rounded-lg px-2 py-1.5" style={heat(event.eventCount, maxCount, "14,165,233")}><dt className="text-[10px] font-semibold uppercase text-secondary">Events</dt><dd className="text-sm font-semibold tabular-nums">{event.eventCount.toLocaleString()}</dd></div>
            <div className="heat-cell rounded-lg px-2 py-1.5" style={dropStyle}><dt className="text-[10px] font-semibold uppercase text-secondary">Drop</dt><dd className="text-sm font-semibold tabular-nums">{event.drop === null ? "—" : event.drop > 0 ? <span className="heat-loss">{`-${event.drop.toFixed(1)}%`}</span> : event.drop < 0 ? <span className="heat-gain">{`+${Math.abs(event.drop).toFixed(1)}%`}</span> : `${event.drop.toFixed(1)}%`}</dd></div>
          </dl></li>;
        })}</ul><div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[520px] table-fixed text-left text-xs">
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
      </table></div></div></div>
    </Card>
  );
}

const funnelSchema = z.object({ appId: z.string().min(1, "Select an application"), name: z.string().trim().min(1, "Enter a funnel name").max(120), events: z.array(z.string().trim().min(1).max(200)).min(1).max(500) });

export function FunnelsPage(props: Props) {
  const { apps, loading: appsLoading } = useApplications();
  const [features, setFeatures] = useState<Array<{ app: Application; feature: Feature }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [appId, setAppId] = useState("");
  const [name, setName] = useState("");
  const [eventText, setEventText] = useState("");
  const [startDate] = useState(daysAgo(29));
  const [endDate] = useState(today());
  const [knownEvents, setKnownEvents] = useState<string[] | null>(null);
  const [validated, setValidated] = useState(false);
  const [editing, setEditing] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [expandedApps, setExpandedApps] = useState<Record<string, boolean>>({});
  const [reordering, setReordering] = useState("");
  const [draggingFunnelId, setDraggingFunnelId] = useState("");
  const [dragOverFunnelId, setDragOverFunnelId] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useWorkspace();
  const app = apps.find((item) => item.id === appId);
  const inputEvents = useMemo(() => eventText.split(/\r?\n/).map((event) => event.trim()).filter(Boolean), [eventText]);
  const uniqueEvents = inputEvents;
  const duplicateEvents = useMemo(() => {
    const seen = new Set<string>();
    return [...new Set(inputEvents.filter((event) => {
      const normalized = event.toLocaleLowerCase();
      if (seen.has(normalized)) return true;
      seen.add(normalized);
      return false;
    }))];
  }, [inputEvents]);
  const knownEventNames = useMemo(() => new Set((knownEvents ?? []).map((event) => event.toLocaleLowerCase())), [knownEvents]);
  const missingEvents = knownEvents ? uniqueEvents.filter((event) => !knownEventNames.has(event.toLocaleLowerCase())) : [];
  const matchedEvents = knownEvents ? uniqueEvents.filter((event) => knownEventNames.has(event.toLocaleLowerCase())) : [];

  const loadFeatures = useCallback(async () => {
    if (!apps.length) { setFeatures([]); return; }
    setLoading(true);
    try {
      const result = await Promise.all(apps.map(async (selectedApp) => (await services.features(selectedApp.id)).map((feature) => ({ app: selectedApp, feature }))));
      setFeatures(result.flat());
      setError("");
    } catch (loadError) { setError(messageFrom(loadError)); throw loadError; }
    finally { setLoading(false); }
  }, [apps]);
  useEffect(() => { if (!appId && apps[0]) setAppId(searchParams.get("app") ?? apps[0].id); }, [apps, appId, searchParams]);
  useEffect(() => { void loadFeatures().catch(() => undefined); }, [loadFeatures]);
  useRegisterRefresh(loadFeatures, [loadFeatures]);
  useEffect(() => {
    if (!editorOpen) return;
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") closeEditorRef.current(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [editorOpen]);

  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId) { setEditing(""); return; }
    const row = features.find((item) => item.feature.id === editId);
    if (!row) return;
    setEditorOpen(true);
    setEditing(editId);
    setAppId(row.app.id);
    setName(row.feature.name);
    setEventText(row.feature.events.slice().sort((a, b) => a.position - b.position).map((event) => event.eventName).join("\n"));
    setKnownEvents(null);
    setValidated(true);
  }, [features, searchParams]);

  const filteredFeatures = features.filter((row) => row.feature.name.toLowerCase().includes((searchParams.get("search") ?? "").trim().toLowerCase()));
  const appGroups = useMemo(() => apps.map((selectedApp) => {
    const allRows = features.filter((row) => row.app.id === selectedApp.id)
      .sort((a, b) => (a.feature.sortOrder ?? 0) - (b.feature.sortOrder ?? 0) || (a.feature.createdAt ?? "").localeCompare(b.feature.createdAt ?? ""));
    return { app: selectedApp, allRows, rows: allRows.filter((row) => filteredFeatures.some((match) => match.feature.id === row.feature.id)) };
  }).filter((group) => group.rows.length > 0), [apps, features, filteredFeatures]);

  const closeEditorRef = useRef<() => void>(() => undefined);
  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(""); setName(""); setEventText(""); setKnownEvents(null); setValidated(false);
    const next = new URLSearchParams(searchParams); next.delete("edit"); setSearchParams(next, { replace: true });
  };
  closeEditorRef.current = closeEditor;
  const openCreateEditor = () => { closeEditor(); setError(""); setEditorOpen(true); };
  const validateEvents = async () => {
    if (!appId || !app?.ga4PropertyId) { setError("Select an app with a GA4 Property ID to validate events."); return; }
    setBusy(true); setError("");
    try { setKnownEvents(await services.discoverEvents(appId, startDate, endDate, "")); setValidated(true); }
    catch (validationError) { setError(messageFrom(validationError)); }
    finally { setBusy(false); }
  };
  const saveFunnel = async (event: FormEvent) => {
    event.preventDefault();
    if (duplicateEvents.length > 0) { setError("Duplicate events found (event names are case-insensitive): " + duplicateEvents.join(", ") + ". Remove duplicates before saving."); return; }
    const parsed = funnelSchema.safeParse({ appId, name, events: uniqueEvents });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Complete all required fields."); return; }
    const duplicateName = features.find((row) =>
      row.app.id === appId &&
      row.feature.id !== editing &&
      row.feature.name.trim().toLocaleLowerCase() === parsed.data.name.trim().toLocaleLowerCase()
    );
    if (duplicateName) {
      setError(`A funnel named "${duplicateName.feature.name}" already exists for this application. Edit the saved funnel or choose a different name.`);
      return;
    }
    if (!validated && props.googleConnected && app?.ga4PropertyId) { setError("Validate events before saving this funnel."); return; }
    setBusy(true); setError("");
    try {
      const feature = editing ? await services.updateFeature(editing, parsed.data.name, parsed.data.events) : await services.createFeature(appId, parsed.data.name, parsed.data.events);
      setFeatures((current) => {
        const without = current.filter((row) => row.feature.id !== feature.id);
        const targetApp = apps.find((item) => item.id === appId)!;
        return [...without, { app: targetApp, feature }];
      });
      toast(editing ? "Funnel updated successfully." : "Funnel saved successfully.");
      closeEditor();
    } catch (saveError) { setError(messageFrom(saveError)); }
    finally { setBusy(false); }
  };
  const deleteFunnel = async () => {
    if (!pendingDelete) return;
    try {
      await services.deleteFeature(pendingDelete.id);
      setFeatures((current) => current.filter((row) => row.feature.id !== pendingDelete.id));
      if (editing === pendingDelete.id) closeEditor();
      toast("Funnel deleted.");
      setPendingDelete(null);
    } catch (deleteError) { setError(messageFrom(deleteError)); }
  };
  const reorderEvents = (index: number, delta: number) => {
    const next = [...uniqueEvents];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setEventText(next.join("\n"));
    setValidated(true);
  };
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
      <PageTitle title="Funnels" action={<button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 ring-1 ring-indigo-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-xl" onClick={openCreateEditor}><Plus size={16} /> Create Funnel</button>} />
      {error && <div className="mb-4 animate-rise"><Alert>{error}<button className="ml-auto" onClick={() => setError("")} aria-label="Dismiss"><X size={15} /></button></Alert></div>}
      {editorOpen && <div className="fixed inset-0 z-[60] bg-slate-950/40" aria-hidden="true" onMouseDown={closeEditor} />}
      {editorOpen && <div id="funnel-editor" role="dialog" aria-modal="true" aria-label={editing ? "Edit funnel" : "Create funnel"} className="fixed inset-y-0 right-0 z-[65] w-full max-w-2xl overflow-y-auto bg-app p-3 shadow-2xl animate-rise sm:p-4">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Workflow size={16} /></span><h2 className="text-base font-semibold text-primary">{editing ? "Edit Funnel" : "Create a Funnel"}</h2></div><p className="mt-1 text-xs text-secondary">Choose an app, name your funnel, and add GA4 events in the order users should complete them.</p></div>
            <button className="button-secondary !px-2.5 !py-2 !text-xs" onClick={closeEditor}><X size={14} />Close</button>
          </div>
          <form onSubmit={(event) => void saveFunnel(event)} className="space-y-5 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="funnel-app">Application</label><ApplicationPicker id="funnel-app" apps={apps} value={appId} disabled={Boolean(editing)} onChange={(value) => { setAppId(value); setKnownEvents(null); setValidated(false); }} /></div>
              <div><label className="label" htmlFor="funnel-name">Funnel Name</label><input id="funnel-name" className="field" maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Onboarding Journey" /></div>
            </div>
            <div><div className="mb-2 flex items-center justify-between"><label className="label mb-0" htmlFor="funnel-events">GA4 Events</label><span className="rounded-full bg-surface-soft px-2.5 py-1 text-[11px] font-semibold tabular-nums text-secondary">{inputEvents.length} events</span></div><textarea id="funnel-events" className="field min-h-[180px] resize-y font-mono text-[13px] leading-6" value={eventText} onChange={(event) => { setEventText(event.target.value); setValidated(false); }} placeholder={"Enter one GA4 event name per line\n\nExample:\nsplash_launch\nonboarding_started\nonboarding_next\nonboarding_completed"} /><p className="mt-2 text-xs leading-5 text-muted">Add 1–500 events. Blank lines are ignored, original event spelling is preserved, and duplicate detection is case-insensitive.</p></div>

            {(validated || duplicateEvents.length > 0) && <div className="animate-rise overflow-hidden rounded-xl border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Check size={16} /></span><div><p className="text-sm font-semibold text-primary">Event Validation</p><p className="text-[11px] text-secondary">{validated ? "Review matching and missing GA4 events." : "Duplicate event names need attention."}</p></div></div><span className={"rounded-full px-2.5 py-1 text-[10px] font-semibold " + (duplicateEvents.length ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300")}>{duplicateEvents.length ? "Needs attention" : knownEvents ? "Validation complete" : "Not validated"}</span></div>
              <div className="grid grid-cols-3 gap-2 p-3 sm:gap-3 sm:p-4">
                <div className="rounded-lg bg-emerald-50/80 p-3 dark:bg-emerald-950/25"><p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Matched</p><p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{knownEvents ? matchedEvents.length : "—"}</p></div>
                <div className="rounded-lg bg-amber-50/80 p-3 dark:bg-amber-950/25"><p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Not found</p><p className="mt-1 text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{knownEvents ? missingEvents.length : "—"}</p></div>
                <div className="rounded-lg bg-rose-50/80 p-3 dark:bg-rose-950/25"><p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">Duplicates</p><p className="mt-1 text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">{duplicateEvents.length}</p></div>
              </div>
              {duplicateEvents.length > 0 && <div className="mx-3 mb-3 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"><p className="font-semibold">Duplicate event names (case-insensitive)</p><p className="mt-1">{duplicateEvents.join(", ")}. Remove one occurrence of each duplicate before saving.</p></div>}
              {validated && uniqueEvents.length > 0 && <div className="border-t border-line">
                <div className="flex items-center justify-between px-4 py-3"><p className="text-xs font-semibold text-primary">Ordered event list</p><span className="text-[10px] text-muted">Use arrows to adjust event sequence</span></div>
                <ol className="max-h-72 divide-y divide-line overflow-y-auto">{uniqueEvents.map((eventName, index) => {
                  const matched = Boolean(knownEvents && knownEventNames.has(eventName.toLocaleLowerCase()));
                  const duplicate = duplicateEvents.some((item) => item.toLocaleLowerCase() === eventName.toLocaleLowerCase());
                  return <li key={eventName + "-" + index} className="flex items-center gap-2 px-4 py-2.5 transition-colors hover:bg-surface-soft/60">
                    <span className="w-6 text-xs tabular-nums text-muted">{index + 1}</span><span className="min-w-0 flex-1 truncate font-mono text-xs text-primary">{eventName}</span>
                    <span className={"rounded-full px-2 py-1 text-[10px] font-semibold " + (duplicate ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : matched ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300")}>{duplicate ? "Duplicate" : !knownEvents ? "Not validated" : matched ? "Matched" : "Not found"}</span>
                    <button type="button" className="rounded p-1 text-muted transition hover:bg-surface-soft disabled:opacity-30" aria-label={"Move " + eventName + " up"} disabled={index === 0} onClick={() => reorderEvents(index, -1)}><ArrowUp size={13} /></button>
                    <button type="button" className="rounded p-1 text-muted transition hover:bg-surface-soft disabled:opacity-30" aria-label={"Move " + eventName + " down"} disabled={index === uniqueEvents.length - 1} onClick={() => reorderEvents(index, 1)}><ArrowDown size={13} /></button>
                    <button type="button" className="rounded p-1 text-muted transition hover:bg-rose-50 hover:text-rose-600" aria-label={"Remove " + eventName} onClick={() => setEventText(uniqueEvents.filter((_, position) => position !== index).join("\n"))}><X size={13} /></button>
                  </li>;
                })}</ol>
              </div>}
            </div>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 ring-1 ring-indigo-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-violet-700 hover:to-indigo-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-45" disabled={!app?.ga4PropertyId || !props.googleConnected || busy || !uniqueEvents.length} onClick={() => void validateEvents()}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <Check size={16} />}{knownEvents ? "Revalidate Events" : "Validate Events"}</button>
              <div className="flex gap-2"><button type="button" className="button-secondary" onClick={closeEditor}>Cancel</button><button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 ring-1 ring-emerald-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:from-emerald-700 hover:to-teal-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-45" disabled={busy || appsLoading}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <Check size={16} />}{busy ? "Saving…" : editing ? "Save Changes" : "Save Funnel"}</button></div>
            </div>
          </form>
        </Card>
      </div>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Layers size={16} /></span><h2 className="text-base font-semibold text-primary">Saved Funnels</h2></div><p className="mt-1 text-xs text-secondary">{features.length} funnels across {new Set(features.map((row) => row.app.id)).size} apps</p></div>
          <div className="flex gap-2"><div className="relative"><Search size={14} className="absolute left-3 top-3 text-muted" /><input className="field !py-2 !pl-9 !text-xs" placeholder="Search funnels" value={searchParams.get("search") ?? ""} onChange={(event) => { const next = new URLSearchParams(searchParams); if (event.target.value) next.set("search", event.target.value); else next.delete("search"); setSearchParams(next, { replace: true }); }} /></div><button className="button-secondary !px-2.5 !py-2" onClick={() => void loadFeatures()} aria-label="Refresh saved funnels"><RefreshCw size={15} /></button></div>
        </div>
        {loading || appsLoading ? <Skeleton rows={4} /> : !appGroups.length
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

                      <button className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-950/40" onClick={() => { const next = new URLSearchParams(searchParams); next.set("app", row.app.id); next.set("edit", row.feature.id); setAppId(row.app.id); setSearchParams(next); }} title="Edit" aria-label={"Edit " + row.feature.name}><Pencil size={14} /></button>
                      <button className="rounded-lg p-2 text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/40" onClick={() => setPendingDelete({ id: row.feature.id, name: row.feature.name })} title="Delete" aria-label={"Delete " + row.feature.name}><Trash2 size={14} /></button>
                      <Link className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 dark:hover:bg-emerald-950/40" to={"/overview?app=" + encodeURIComponent(row.app.id)} title="View funnel analytics" aria-label={"View " + row.feature.name + " analytics"}><ArrowRight size={14} /></Link>
                    </div>
                  </div>)}</div>
                </div></td></tr>}
              </Fragment>;
            })}</tbody>
          </table></div>}
      </Card>

      {pendingDelete && <ConfirmDialog title="Delete funnel?" description={"Delete “" + pendingDelete.name + "” and its ordered events? This action cannot be undone."} onCancel={() => setPendingDelete(null)} onConfirm={() => void deleteFunnel()} />}
    </AppShell>
  );
}
function ConfirmDialog({ title, description, onCancel, onConfirm, busy = false }: { busy?: boolean; title: string; description: string; onCancel: () => void; onConfirm: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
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
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => { if (!busy && event.target === event.currentTarget) onCancel(); }}><div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" className="w-full max-w-md"><Card className="anim-pop p-5"><h2 id="confirm-title" className="text-base font-semibold text-primary">{title}</h2><p id="confirm-desc" className="mt-2 text-sm leading-6 text-secondary">{description}</p><div className="mt-5 flex justify-end gap-2"><button ref={cancelRef} disabled={busy} className="button-secondary" onClick={onCancel}>Cancel</button><button ref={confirmRef} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700" onClick={onConfirm}><Trash2 size={14} />{busy ? "Deleting…" : "Delete"}</button></div></Card></div></div>;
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
