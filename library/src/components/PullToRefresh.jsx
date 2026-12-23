import { useEffect, useRef, useState } from "react";
import { sync as syncIcon } from "../assets/iconography/index.js";
import "./PullToRefresh.css";

const TRIGGER = 64;
const MAX = 96;
// Short syncs would otherwise flash the spinner.
const MIN_SPIN_MS = 600;
const LOCKS = ".at2-overlay, .log-overlay, .side-backdrop, .fy-wallet-menu, .mp-menu, .side-menu, .at2-date-pop";

function atTop(node) {
  for (let el = node; el; el = el.parentElement) {
    if (el.scrollTop > 0) {return false;}
    if (el.matches("main.dash")) {return true;}
  }
  return false;
}

/** Phone-only: pulling down at the top of a page runs onRefresh. */
export function PullToRefresh({ onRefresh, busy = false, disabled = false }) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [held, setHeld] = useState(false);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;

  useEffect(() => {
    if (disabled || busy) {return undefined;}
    let start = null;
    let distance = 0;
    function reset() {
      start = null;
      distance = 0;
      setDragging(false);
      setPull(0);
    }
    function onStart(event) {
      const target = event.target;
      if (event.touches.length !== 1 || window.innerWidth >= 1024 || document.querySelector(LOCKS)) {return;}
      if (!(target instanceof Element) || !target.closest("main.dash > .dash-content") || !atTop(target)) {return;}
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }
    function onMove(event) {
      if (!start) {return;}
      const dx = event.touches[0].clientX - start.x;
      const dy = event.touches[0].clientY - start.y;
      // A sideways or upward gesture belongs to swiping or scrolling.
      if (event.touches.length !== 1 || (distance === 0 && (dy < 0 || Math.abs(dx) > dy))) {
        reset();
        return;
      }
      distance = Math.max(0, Math.min(MAX, dy / 2));
      setDragging(true);
      setPull(distance);
    }
    function onEnd(event) {
      const fire = event.type === "touchend" && distance >= TRIGGER;
      reset();
      if (!fire) {return;}
      setSpinning(true);
      setHeld(true);
      latest.current();
    }
    const passive = { passive: true };
    document.addEventListener("touchstart", onStart, passive);
    document.addEventListener("touchmove", onMove, passive);
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
      reset();
    };
  }, [disabled, busy]);

  useEffect(() => {
    if (!held) {return undefined;}
    const timer = window.setTimeout(() => setHeld(false), MIN_SPIN_MS);
    return () => window.clearTimeout(timer);
  }, [held]);

  useEffect(() => {
    if (spinning && !held && !busy) {setSpinning(false);}
  }, [spinning, held, busy]);

  const shown = spinning || pull > 0;
  const offset = spinning ? TRIGGER : pull;
  return (
    <div
      className={`ptr${shown ? " is-shown" : ""}${dragging ? " is-dragging" : ""}${spinning ? " is-spinning" : ""}${pull >= TRIGGER ? " is-ready" : ""}`}
      style={{ "--ptr-y": `${offset}px`, "--ptr-turn": `${(pull / TRIGGER) * 270}deg` }}
      role="status"
    >
      <span className="ptr-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: syncIcon }} />
      <span className="ptr-label">{spinning ? "Syncing ledger" : ""}</span>
    </div>
  );
}
