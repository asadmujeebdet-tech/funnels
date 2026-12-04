import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = { start: string; end: string; max: string; onChange: (start: string, end: string) => void };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (v: string) => { const [y, m, day] = v.split("-").map(Number); return new Date(y!, m! - 1, day!); };
const fmt = (v: string) => parse(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function Month({ year, month, from, to, selectedDate, max, onPick, onShift }: {
  year: number; month: number; from: string; to: string; selectedDate: string; max: string;
  onPick: (value: string) => void; onShift: (amount: number) => void;
}) {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(year, month, i + 1)))];
  return (
    <div className="w-[204px] shrink-0">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-semibold tracking-wide text-slate-800">{MONTHS[month]} {year}</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous month" onClick={() => onShift(-1)} className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><ChevronLeft size={16} /></button>
          <button type="button" aria-label="Next month" onClick={() => onShift(1)} disabled={iso(new Date(year, month + 1, 1)) > max} className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-25"><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="mb-1 grid grid-cols-7 border-b border-slate-200 pb-2 text-center text-[10px] font-medium text-slate-500">{WEEK.map((w, i) => <span key={i}>{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((value, i) => {
          if (!value) return <span key={`blank-${i}`} className="h-[27px]" />;
          const disabled = value > max;
          const low = from && to && from < to ? from : to && from > to ? to : from;
          const high = from && to && from < to ? to : to && from > to ? from : to;
          const selected = value === selectedDate;
          const inRange = Boolean(low && high && value > low && value < high);
          return <button key={value} type="button" disabled={disabled} onClick={() => onPick(value)}
            className={`mx-auto flex h-[27px] w-[27px] items-center justify-center rounded-full text-[11px] tabular-nums transition-colors ${selected ? "bg-blue-600 font-semibold text-white shadow-sm" : inRange ? "bg-blue-50 text-blue-800" : "bg-transparent text-slate-700 hover:bg-slate-100"} ${disabled ? "cursor-not-allowed opacity-25" : ""}`}>
            {Number(value.slice(8))}
          </button>;
        })}
      </div>
    </div>
  );
}

export function DateRangePicker({ start, end, max, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const maxDate = parse(max);
  const [fromView, setFromView] = useState({ y: maxDate.getFullYear(), m: maxDate.getMonth() });
  const [toView, setToView] = useState({ y: maxDate.getFullYear(), m: maxDate.getMonth() });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  function toggle() {
    if (!open) {
      setFrom(start); setTo(end);
      const current = parse(max);
      setFromView({ y: current.getFullYear(), m: current.getMonth() });
      setToView({ y: current.getFullYear(), m: current.getMonth() });
    }
    setOpen((value) => !value);
  }

  function shift(which: "from" | "to", amount: number) {
    const view = which === "from" ? fromView : toView;
    const date = new Date(view.y, view.m + amount, 1);
    const next = { y: date.getFullYear(), m: date.getMonth() };
    if (which === "from") setFromView(next); else setToView(next);
  }

  function chooseFrom(value: string) {
    setFrom(value);
    if (to && value > to) setTo("");
  }
  function chooseTo(value: string) {
    if (from && value < from) setFrom(value);
    setTo(value);
  }

  const canApply = Boolean(from && to && from <= to);

  return (
    <div ref={root} className="relative">
      <button type="button" className="field filter-btn flex h-[42px] w-full items-center gap-2 !py-0 text-left" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <CalendarDays size={15} className="shrink-0 text-indigo-500" />
        <span className="truncate text-sm text-primary">{fmt(start)} – {fmt(end)}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Choose date range" className="anim-pop absolute right-0 top-full z-50 mt-2 flex w-[min(492px,calc(100vw-2rem))] flex-col overflow-visible rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl">
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-3 py-2.5">
            {([
              ["Today", max],
              ["Yesterday", iso(new Date(parse(max).getFullYear(), parse(max).getMonth(), parse(max).getDate() - 1))],
              ["Last 7 Days", iso(new Date(parse(max).getFullYear(), parse(max).getMonth(), parse(max).getDate() - 6))],
              ["Last 14 Days", iso(new Date(parse(max).getFullYear(), parse(max).getMonth(), parse(max).getDate() - 13))],
              ["This Month", iso(new Date(parse(max).getFullYear(), parse(max).getMonth(), 1))],
            ] as const).map(([label, presetStart]) => {
              const presetEnd = label === "Yesterday" ? presetStart : max;
              const active = from === presetStart && to === presetEnd;
              return <button key={label} type="button" onClick={() => { setFrom(presetStart); setTo(presetEnd); setFromView({ y: parse(presetStart).getFullYear(), m: parse(presetStart).getMonth() }); setToView({ y: parse(presetEnd).getFullYear(), m: parse(presetEnd).getMonth() }); }}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${active ? "bg-blue-50 text-blue-700" : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>{label}</button>;
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-3">
            <section>
              <p className="mb-3 text-center text-xs font-semibold text-slate-700">From</p>
              <Month year={fromView.y} month={fromView.m} from={from} to={to} selectedDate={from} max={max} onPick={chooseFrom} onShift={(amount) => shift("from", amount)} />
            </section>
            <section>
              <p className="mb-3 text-center text-xs font-semibold text-slate-700">To</p>
              <Month year={toView.y} month={toView.m} from={from} to={to} selectedDate={to} max={max} onPick={chooseTo} onShift={(amount) => shift("to", amount)} />
            </section>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-4 py-3">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" disabled={!canApply} onClick={() => { onChange(from, to); setOpen(false); }}
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-blue-700 bg-blue-700 px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none">Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}
