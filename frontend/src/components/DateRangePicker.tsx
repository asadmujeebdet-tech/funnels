import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = { start: string; end: string; max: string; onChange: (start: string, end: string) => void };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (v: string) => { const [y, m, d] = v.split("-").map(Number); return new Date(y!, m! - 1, d!); };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (v: string) => parse(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function presets(max: string) {
  const t = parse(max);
  const y = addDays(t, -1);
  const monthStart = new Date(t.getFullYear(), t.getMonth(), 1);
  const lastMonthStart = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const lastMonthEnd = new Date(t.getFullYear(), t.getMonth(), 0);
  return [
    { label: "Today", range: [iso(t), iso(t)] },
    { label: "Yesterday", range: [iso(addDays(t, -1)), iso(addDays(t, -1))] },
    { label: "Last 7 days", range: [iso(addDays(y, -6)), iso(y)] },
    { label: "Last 14 days", range: [iso(addDays(y, -13)), iso(y)] },
    { label: "Last 30 days", range: [iso(addDays(y, -29)), iso(y)] },
    { label: "Last 90 days", range: [iso(addDays(y, -89)), iso(y)] },
    { label: "This month", range: [iso(monthStart), iso(t)] },
    { label: "Last month", range: [iso(lastMonthStart), iso(lastMonthEnd)] },
  ] as const;
}

function Month({ year, month, from, to, max, onPick }: {
  year: number; month: number; from: string; to: string; max: string; onPick: (value: string) => void;
}) {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(year, month, i + 1)))];
  return (
    <div className="w-[204px] shrink-0">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-semibold tracking-wide text-white">{MONTHS[month]} {year}</span>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous month" onClick={() => onPick("PREV")} className="rounded-md p-1 text-white/75 hover:bg-white/10 hover:text-white"><ChevronLeft size={17} /></button>
          <button type="button" aria-label="Next month" onClick={() => onPick("NEXT")} className="rounded-md p-1 text-white/75 hover:bg-white/10 hover:text-white"><ChevronRight size={17} /></button>
        </div>
      </div>
      <div className="mb-1 grid grid-cols-7 border-b border-white/10 pb-2 text-center text-[10px] font-medium text-white/55">
        {WEEK.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((value, i) => {
          if (!value) return <span key={`blank-${i}`} className="h-[27px]" />;
          const disabled = value > max;
          const selected = value === from || value === to;
          const inRange = from && to && value > (from < to ? from : to) && value < (from < to ? to : from);
          return (
            <button key={value} type="button" disabled={disabled} onClick={() => onPick(value)}
              className={`mx-auto flex h-[27px] w-[27px] items-center justify-center rounded-full text-[11px] tabular-nums transition-colors ${selected ? "border border-white/80 bg-white text-[#202020] font-semibold" : inRange ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10"} ${disabled ? "cursor-not-allowed opacity-25" : ""}`}>
              {Number(value.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DateRangePicker({ start, end, max, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [presetOpen, setPresetOpen] = useState(false);
  const maxDate = parse(max);
  const [startView, setStartView] = useState(() => ({ y: maxDate.getFullYear(), m: maxDate.getMonth() }));
  const [endView, setEndView] = useState(() => ({ y: maxDate.getFullYear(), m: maxDate.getMonth() }));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useMemo(() => presets(max), [max]);
  const active = list.find((p) => p.range[0] === start && p.range[1] === end)?.label ?? "Custom";

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  function toggle() {
    if (!open) {
      setFrom(start); setTo(end); setPresetOpen(false);
      const d = parse(max);
      setStartView({ y: d.getFullYear(), m: d.getMonth() });
      setEndView({ y: d.getFullYear(), m: d.getMonth() });
    }
    setOpen((value) => !value);
  }

  function shift(which: "start" | "end", amount: number) {
    const view = which === "start" ? startView : endView;
    const d = new Date(view.y, view.m + amount, 1);
    const next = { y: d.getFullYear(), m: d.getMonth() };
    if (which === "start") setStartView(next); else setEndView(next);
  }

  function pickStart(value: string) {
    setFrom(value);
    if (to && value > to) setTo("");
  }

  function pickEnd(value: string) {
    if (from && value < from) setFrom(value);
    setTo(value);
  }

  const canApply = Boolean(from && to && from <= to);

  return (
    <div ref={root} className="relative">
      <button ref={trigger} type="button" className="field flex h-[42px] items-center gap-2 !py-0 text-left" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <CalendarDays size={15} className="shrink-0 text-muted" />
        <span className="truncate text-sm text-primary">{fmt(start)} – {fmt(end)}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Select date range" className="anim-pop absolute right-0 z-50 flex w-[min(476px,calc(100vw-2rem))] flex-col overflow-visible rounded-2xl border border-white/10 bg-[#202020] text-white shadow-2xl top-full mt-2">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
            <span className="text-sm font-medium text-white">Select date range</span>
            <ChevronDown size={15} className="text-white/65" />
          </div>
          <div className="flex justify-end px-4 pt-3">
            <div className="relative">
              <button type="button" onClick={() => setPresetOpen((value) => !value)} className="flex items-center gap-2 rounded-md border border-white/35 px-3 py-2 text-xs text-white hover:bg-white/10">
                {active === "Custom" ? "Auto date range" : active}<ChevronDown size={13} />
              </button>
              {presetOpen && (
                <div className="absolute right-0 top-full z-[60] mt-1 min-w-[170px] overflow-hidden rounded-lg border border-white/15 bg-[#292929] py-1 shadow-xl">
                  {list.map((p) => (
                    <button key={p.label} type="button" className={`block w-full px-3 py-2 text-left text-xs hover:bg-white/10 ${active === p.label ? "text-white" : "text-white/75"}`}
                      onClick={() => { setFrom(p.range[0]); setTo(p.range[1]); setPresetOpen(false); const s = parse(p.range[0]); const e = parse(p.range[1]); setStartView({ y: s.getFullYear(), m: s.getMonth() }); setEndView({ y: e.getFullYear(), m: e.getMonth() }); }}>{p.label}</button>
                  ))}
                  <button type="button" className="block w-full px-3 py-2 text-left text-xs text-white/75 hover:bg-white/10" onClick={() => setPresetOpen(false)}>Custom</button>
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-3">
            <section>
              <p className="mb-3 text-center text-xs font-semibold text-white/90">Start Date</p>
              <Month year={startView.y} month={startView.m} from={from} to={to} max={max} onPick={(v) => v === "PREV" ? shift("start", -1) : v === "NEXT" ? shift("start", 1) : pickStart(v)} />
            </section>
            <section>
              <p className="mb-3 text-center text-xs font-semibold text-white/90">End Date</p>
              <Month year={endView.y} month={endView.m} from={from} to={to} max={max} onPick={(v) => v === "PREV" ? shift("end", -1) : v === "NEXT" ? shift("end", 1) : pickEnd(v)} />
            </section>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-white/10 px-4 py-3">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-white/55 hover:bg-white/10 hover:text-white" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" disabled={!canApply} onClick={() => { onChange(from, to); setOpen(false); }}
              className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#202020] hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-35">Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}
