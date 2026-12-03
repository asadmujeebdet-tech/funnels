import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = { start: string; end: string; max: string; onChange: (start: string, end: string) => void };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (v: string) => { const [y, m, d] = v.split("-").map(Number); return new Date(y!, m! - 1, d!); };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (v: string) => parse(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function presets(max: string) {
  const t = parse(max);
  const y = addDays(t, -1);
  const monthStart = new Date(t.getFullYear(), t.getMonth(), 1);
  const lastMonthStart = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const lastMonthEnd = new Date(t.getFullYear(), t.getMonth(), 0);
  return [
    { label: "Today", range: [iso(t), iso(t)] },
    { label: "Yesterday", range: [iso(y), iso(y)] },
    { label: "Last 7 days", range: [iso(addDays(y, -6)), iso(y)] },
    { label: "Last 14 days", range: [iso(addDays(y, -13)), iso(y)] },
    { label: "Last 30 days", range: [iso(addDays(y, -29)), iso(y)] },
    { label: "Last 90 days", range: [iso(addDays(y, -89)), iso(y)] },
    { label: "This month", range: [iso(monthStart), iso(t)] },
    { label: "Last month", range: [iso(lastMonthStart), iso(lastMonthEnd)] },
  ] as const;
}

export function DateRangePicker({ start, end, max, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [hover, setHover] = useState("");
  const [view, setView] = useState(() => { const d = parse(end); return { y: d.getFullYear(), m: d.getMonth() }; });
  const root = useRef<HTMLDivElement>(null);
  const list = useMemo(() => presets(max), [max]);
  const activeLabel = list.find((p) => p.range[0] === from && p.range[1] === to)?.label ?? "Custom";

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  function toggle() {
    if (!open) { setFrom(start); setTo(end); setHover(""); const d = parse(end); setView({ y: d.getFullYear(), m: d.getMonth() }); }
    setOpen((o) => !o);
  }
  function pick(value: string) {
    if (!from || to) { setFrom(value); setTo(""); return; }
    if (value < from) { setTo(from); setFrom(value); } else setTo(value);
  }
  function shift(n: number) { const d = new Date(view.y, view.m + n, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); }

  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(view.y, view.m, i + 1)))];
  const rangeEnd = to || hover;
  const [lo, hi] = rangeEnd && rangeEnd < from ? [rangeEnd, from] : [from, rangeEnd];
  const nextDisabled = iso(new Date(view.y, view.m + 1, 1)) > max;
  const canApply = Boolean(from && to);
  const dayCount = from && to ? Math.round((parse(to).getTime() - parse(from).getTime()) / 86400000) + 1 : 0;

  return (
    <div ref={root} className="relative">
      <button type="button" className="field filter-btn flex h-[42px] w-full items-center gap-2 !py-0 text-left" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <CalendarDays size={15} className="shrink-0 text-indigo-500" />
        <span className="truncate text-sm text-primary">{fmt(start)} – {fmt(end)}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Select date range" className="anim-pop absolute right-0 top-full z-50 mt-2 flex w-[min(500px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface text-primary shadow-2xl sm:flex-row">
          <ul className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-line bg-surface-soft p-2 sm:w-36 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
            {list.map((p) => (
              <li key={p.label}>
                <button type="button" className={`w-full whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-[13px] transition-colors ${activeLabel === p.label ? "bg-indigo-600 font-semibold text-white" : "text-secondary hover:bg-surface hover:text-primary"}`}
                  onClick={() => { onChange(p.range[0], p.range[1]); setOpen(false); }}>{p.label}</button>
              </li>
            ))}
          </ul>
          <div className="min-w-0 flex-1 p-4">
            <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
              <span className={`rounded-lg border px-3 py-2 text-center ${!to ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-line"}`}>{from ? fmt(from) : "Start date"}</span>
              <span className="text-muted">→</span>
              <span className={`rounded-lg border px-3 py-2 text-center ${from && !to ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-line"} ${to ? "" : "text-muted"}`}>{to ? fmt(to) : "End date"}</span>
            </div>
            <div className="mb-1 flex items-center justify-between">
              <button type="button" aria-label="Previous month" className="rounded-lg p-1.5 text-secondary transition hover:bg-surface-soft" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
              <p className="text-sm font-semibold">{MONTHS[view.m]} {view.y}</p>
              <button type="button" aria-label="Next month" disabled={nextDisabled} className="rounded-lg p-1.5 text-secondary transition hover:bg-surface-soft disabled:opacity-30" onClick={() => shift(1)}><ChevronRight size={16} /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted">{WEEK.map((w) => <span key={w} className="py-1.5">{w}</span>)}</div>
            <div className="grid grid-cols-7" onMouseLeave={() => setHover("")}>
              {cells.map((value, i) => {
                if (!value) return <span key={`e${i}`} />;
                const disabled = value > max;
                const isLo = value === lo, isHi = value === hi;
                const edge = isLo || isHi;
                const inBand = lo && hi && value >= lo && value <= hi && lo !== hi;
                const band = inBand ? `dp-band ${isLo ? "rounded-l-full" : ""} ${isHi ? "rounded-r-full" : ""}` : "";
                return (
                  <div key={value} className={`flex justify-center ${band}`}>
                    <button type="button" disabled={disabled} onClick={() => pick(value)} onMouseEnter={() => setHover(value)}
                      className={`h-8 w-8 rounded-full text-xs tabular-nums transition-all ${edge ? "scale-105 bg-indigo-600 font-semibold text-white shadow" : inBand ? "text-primary" : "text-primary hover:bg-indigo-500/15"} ${value === max && !edge ? "ring-1 ring-indigo-400" : ""} ${disabled ? "cursor-not-allowed opacity-30" : ""}`}>
                      {Number(value.slice(8))}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-[11px] text-muted">{canApply ? `${dayCount} day${dayCount > 1 ? "s" : ""} selected` : from ? "Pick an end date" : ""}</span>
              <div className="flex gap-2">
                <button type="button" className="button-secondary !py-1.5 text-xs" onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" className="button-primary !py-1.5 text-xs" disabled={!canApply} onClick={() => { onChange(from, to); setOpen(false); }}>Apply</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
