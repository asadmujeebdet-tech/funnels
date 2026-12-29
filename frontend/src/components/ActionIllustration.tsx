import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import "./motion.css";

const labels = {
  create: ["Creating funnel", "Funnel created"],
  edit: ["Updating funnel", "Funnel updated"],
  delete: ["Deleting funnel", "Funnel deleted"],
  filter: ["Applying filters", "Filters applied"],
} as const;
type Kind = keyof typeof labels;
type Operation = { id: number; kind: Kind; detail: string; started: number; resolved: boolean };

// Resolve only the illustration that belongs to this request. Hiding it does
// not cancel a pending write, and a stale response cannot finish a newer one.
export function useIllustration() {
  const [op, setOp] = useState<Operation | null>(null);
  const sequence = useRef(0);
  const dismiss = useCallback(() => setOp(null), []);
  const begin = useCallback((kind: Kind, detail: string) => {
    const id = ++sequence.current;
    setOp({ id, kind, detail, started: performance.now(), resolved: false });
    return {
      success: () => setOp((active) => (active?.id === id ? { ...active, resolved: true } : active)),
      fail: () => setOp((active) => (active?.id === id ? null : active)),
    };
  }, []);
  return { begin, overlay: op && <ActionIllustration key={op.id} op={op} dismiss={dismiss} /> };
}

function ActionIllustration({ op, dismiss }: { op: Operation; dismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState(false);
  const [slow, setSlow] = useState(false);
  const [running, complete] = labels[op.kind];
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const slowTimer = window.setTimeout(() => setSlow(true), 4500);
    return () => {
      window.clearTimeout(slowTimer);
      el.close();
    };
  }, []);
  useEffect(() => {
    if (!op.resolved) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minimum = reduced ? 0 : op.kind === "filter" ? 680 : 1100;
    const remaining = Math.max(0, minimum - (performance.now() - op.started));
    const check = window.setTimeout(() => setDone(true), remaining);
    const close = window.setTimeout(dismiss, remaining + (reduced ? 400 : 620));
    return () => {
      window.clearTimeout(check);
      window.clearTimeout(close);
    };
  }, [op, dismiss]);
  return (
    <dialog
      ref={ref}
      className={`ocean-motion action-${op.kind}${done ? " finished" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      aria-label={done ? complete : running}
    >
      <div className="status-content" role="status" aria-live="polite" aria-atomic="true">
        <button
          type="button"
          className="hide-progress"
          onClick={dismiss}
          aria-label="Hide progress"
          title="Hide progress"
        >
          <X size={16} />
        </button>
        <div className="mark" aria-hidden="true">
          {done ? (
            <div className="success">
              <svg viewBox="0 0 40 40">
                <path
                  d="M8 21l8 8 16-18"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="4"
                  pathLength="1"
                />
              </svg>
            </div>
          ) : (
            <Graphic kind={op.kind} />
          )}
        </div>
        <div className="summary">
          <strong>{done ? complete : running}</strong>
          <p>{slow && !op.resolved ? "Still working. You can hide this window." : op.detail}</p>
        </div>
        <div className="timeline" aria-hidden="true">
          <div />
        </div>
      </div>
    </dialog>
  );
}

function Graphic({ kind }: { kind: Kind }) {
  if (kind === "delete")
    return (
      <svg viewBox="0 0 156 120" className="illustration" aria-hidden="true">
        <ellipse cx="78" cy="106" rx="30" ry="4" fill="#fad8df"></ellipse>
        <g className="paper">
          <rect x="63" y="15" width="30" height="34" rx="5" fill="white" stroke="#ed7c90" strokeWidth="2.5"></rect>
          <path d="M70 24h16m-16 6h11m-11 6h14" stroke="#ed7c90" strokeWidth="2.5" strokeLinecap="round"></path>
        </g>
        <g className="bin">
          <path d="M51 49h54l-5 46q-1 8-9 8H65q-8 0-9-8Z" fill="#ed526f"></path>
          <path d="M66 60l2 29m10-29v29m12-29-2 29" stroke="#ffbfc9" strokeWidth="4" strokeLinecap="round"></path>
          <g className="lid">
            <path d="M67 41v-5a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v5" stroke="#bb2850" strokeWidth="4" fill="none"></path>
            <rect x="45" y="39" width="66" height="9" rx="4.5" fill="#bd224b"></rect>
          </g>
        </g>
      </svg>
    );
  if (kind === "filter")
    return (
      <svg viewBox="0 0 156 120" className="illustration" aria-hidden="true">
        <g transform="translate(0 35)">
          <path d="M33 0h90" stroke="#b0e5ed" strokeWidth="7" strokeLinecap="round"></path>
          <g className="slider k0">
            <circle r="10" fill="#008ba1"></circle>
            <circle r="4" fill="#fff"></circle>
          </g>
        </g>
        <g transform="translate(0 60)">
          <path d="M33 0h90" stroke="#b0e5ed" strokeWidth="7" strokeLinecap="round"></path>
          <g className="slider k1">
            <circle r="10" fill="#008ba1"></circle>
            <circle r="4" fill="#fff"></circle>
          </g>
        </g>
        <g transform="translate(0 85)">
          <path d="M33 0h90" stroke="#b0e5ed" strokeWidth="7" strokeLinecap="round"></path>
          <g className="slider k2">
            <circle r="10" fill="#008ba1"></circle>
            <circle r="4" fill="#fff"></circle>
          </g>
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 156 120" className="illustration" aria-hidden="true">
      <ellipse cx="78" cy="106" rx="19" ry="3" fill="#c6dafe"></ellipse>
      <g className="stack">
        <path d="M65 78h26l-6 9v9l-14 6V87z" fill="#1444a2"></path>
        <path d="M50 53h56L94 72H62Z" fill="#2479f0"></path>
        <path d="M34 28q-2-4 3-4h82q5 0 3 4l-13 19H47Z" fill="#55bafa"></path>
      </g>
      <g className="stars" fill="#2264d3">
        <path d="M29 52l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM120 67l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"></path>
        <circle cx="114" cy="14" r="2.5"></circle>
        <circle cx="45" cy="83" r="2.5"></circle>
      </g>
    </svg>
  );
}
