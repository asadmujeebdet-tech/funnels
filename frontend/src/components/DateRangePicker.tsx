import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = { start: string; end: string; max: string; onChange: (start: string, end: string) => void };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (v: string) => { const [y, m, day] = v.split("-").map(Number); return new Date(y!, m! - 1, day!); };
const addDays = (v: string, n: number) => { const d = parse(v); d.setDate(d.getDate() + n); return iso(d); };
const fmt = (v: string) => parse(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const monthLabel = (y: number, m: number) => new Date(y, m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

type Preset = { label: string; range: (max: string) => [string, string] };
// Completed ranges exclude today. Current-day GA4 data can change.
const PRESETS: Preset[] = [
  { label: "Today", range: (max) => [max, max] },
  { label: "7 days incl. today", range: (max) => [addDays(max, -6), max] },
  { label: "Yesterday", range: (max) => [addDays(max, -1), addDays(max, -1)] },
  { label: "7 completed days", range: (max) => [addDays(max, -7), addDays(max, -1)] },
  { label: "Last 14 days", range: (max) => [addDays(max, -14), addDays(max, -1)] },
  { label: "Last 30 days", range: (max) => [addDays(max, -30), addDays(max, -1)] },
  { label: "Last 90 days", range: (max) => [addDays(max, -90), addDays(max, -1)] },
  { label: "This month", range: (max) => { const d = parse(max); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), max]; } },
];

function Month({ year, month, from, to, hover, max, onPick, onHover }: {
  year: number; month: number; from: string; to: string; hover: string; max: string;
  onPick: (value: string) => void; onHover: (value: string) => void;
}) {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(year, month, i + 1)))];
  const end = to || hover;
  const low = from && end ? (from < end ? from : end) : from;
  const high = from && end ? (from < end ? end : from) : from;
  return (
    <div className="w-[216px] shrink-0">
      <p className="mb-2 text-center text-[13px] font-semibold text-primary">{monthLabel(year, month)}</p>
      <div className="grid grid-cols-7 pb-1 text-center text-[10px] font-medium uppercase text-muted">{WEEK.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((value, i) => {
          if (!value) return <span key={`b-${i}`} className="h-8" />;
          const disabled = value > max;
          const isEdge = value === low || value === high;
          const inRange = Boolean(low && high && value > low && value < high);
          return (
            <button key={value} type="button" disabled={disabled} onClick={() => onPick(value)} onMouseEnter={() => onHover(value)}
              className={`h-8 text-xs tabular-nums transition-colors ${isEdge ? "rounded-lg bg-indigo-600 font-semibold text-white" : inRange ? "bg-indigo-500/15 text-primary" : "rounded-lg text-primary hover:bg-surface-soft"} ${disabled ? "cursor-not-allowed opacity-30" : ""}`}>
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
  const [hover, setHover] = useState("");
  const [view, setView] = useState(() => { const d = parse(end); return { y: d.getFullYear(), m: d.getMonth() }; });
  const root = useRef<HTMLDivElement>(null);

  const activePreset = useMemo(() => PRESETS.find((p) => { const [a, b] = p.range(max); return a === start && b === end; })?.label, [start, end, max]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  function toggle() {
    if (!open) { setFrom(start); setTo(end); const d = parse(end); setView({ y: d.getFullYear(), m: d.getMonth() }); }
    setOpen((value) => !value);
  }
  function pick(value: string) {
    // First click starts a range; second click completes it.
    if (!from || to) { setFrom(value); setTo(""); return; }
    if (value < from) { setTo(from); setFrom(value); } else setTo(value);
  }
  function shift(amount: number) {
    const d = new Date(view.y, view.m + amount, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  }
  function applyPreset(preset: Preset) {
    const [a, b] = preset.range(max);
    onChange(a, b);
    setOpen(false);
  }

  const prev = new Date(view.y, view.m - 1, 1);
  const canApply = Boolean(from && to);
  const nextDisabled = iso(new Date(view.y, view.m + 1, 1)) > max;

  return (
    <div ref={root} className="relative">
      <button type="button" id="overview-dates" className="field filter-btn flex h-[42px] w-full items-center gap-2 !py-0 text-left" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <CalendarDays size={15} className="shrink-0 text-indigo-500" />
        <span className="min-w-0 flex-1 truncate text-sm" title={activePreset || undefined}>
          {start === end ? fmt(start) : `${start.slice(0,7) === end.slice(0,7) ? start.slice(-2) : fmt(start)} – ${fmt(end)}`}
        </span>
        <ChevronDown size={15} className="shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <div role="dialog" aria-label="Choose date range" className="anim-pop fixed inset-x-3 top-24 z-50 flex max-h-[80vh] flex-col overflow-y-auto rounded-xl border border-line bg-surface shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-none sm:flex-row sm:overflow-visible">
          <ul className="flex shrink-0 gap-1 overflow-x-auto border-b border-line p-2 sm:w-40 sm:flex-col sm:border-b-0 sm:border-r">
            {PRESETS.map((preset) => (
              <li key={preset.label}>
                <button type="button" onClick={() => applyPreset(preset)} className={`w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${activePreset === preset.label ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300" : "text-secondary hover:bg-surface-soft hover:text-primary"}`}>{preset.label}</button>
              </li>
            ))}
          </ul>
          <div>
            <div className="flex items-center justify-between px-4 pt-3">
              <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="rounded-md p-1.5 text-secondary hover:bg-surface-soft"><ChevronLeft size={16} /></button>
              <button type="button" aria-label="Next month" onClick={() => shift(1)} disabled={nextDisabled} className="rounded-md p-1.5 text-secondary hover:bg-surface-soft disabled:opacity-30"><ChevronRight size={16} /></button>
            </div>
            <div className="-mt-6 flex flex-col gap-4 px-4 pb-3 pt-1 sm:flex-row sm:gap-6" onMouseLeave={() => setHover("")}>
              <div className="hidden sm:block"><Month year={prev.getFullYear()} month={prev.getMonth()} from={from} to={to} hover={hover} max={max} onPick={pick} onHover={(v) => { if (from && !to) setHover(v); }} /></div>
              <Month year={view.y} month={view.m} from={from} to={to} hover={hover} max={max} onPick={pick} onHover={(v) => { if (from && !to) setHover(v); }} />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
              <span className="text-xs text-secondary">{from && to ? `${fmt(from < to ? from : to)} – ${fmt(from < to ? to : from)}` : from ? "Select an end date" : "Select a start date"}</span>
              <div className="flex gap-2">
                <button type="button" className="button-secondary !px-3 !py-1.5 !text-xs" onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" disabled={!canApply} className="button-primary !px-3 !py-1.5 !text-xs" onClick={() => { onChange(from < to ? from : to, from < to ? to : from); setOpen(false); }}>Apply</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
