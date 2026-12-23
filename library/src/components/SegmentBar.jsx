import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFirstDraw } from "../firstDraw.js";
import { ChartTip } from "./ChartTip.jsx";
import "./ExpenseCard.css";

const TIP_DELAY = 280;

export function SegmentBar({ slices, label = "Breakdown" }) {
  const key = slices.map((slice) => `${slice.name}:${slice.amount}`).join("|");
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const drawing = useFirstDraw("segment-bar");
  const [shown, setShown] = useState(false);
  const [tip, setTip] = useState(null);
  const trackRef = useRef(null);
  const tipRef = useRef(null);
  const live = useRef(false);
  const wait = useRef(0);
  const pending = useRef(null);

  useEffect(() => {
    if (!drawing) {return undefined;}
    setShown(false);
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [key, drawing]);

  useEffect(() => () => window.clearTimeout(wait.current), []);

  useLayoutEffect(() => {
    const el = tipRef.current;
    const track = trackRef.current;
    if (!el || !track || !tip) {return;}
    const half = el.offsetWidth / 2;
    const x = Math.min(Math.max(tip.x, half), Math.max(half, track.clientWidth - half));
    el.style.left = `${x}px`;
  }, [tip]);

  function show(seg, travel) {
    const text = seg?.dataset.tip;
    if (!text) {return;}
    const next = { text, x: seg.offsetLeft + seg.offsetWidth / 2, on: travel };
    live.current = true;
    setTip(next);
    if (travel) {return;}
    requestAnimationFrame(() => {
      setTip((current) => (current && current.text === text ? { ...current, on: true } : current));
    });
  }

  function over(event) {
    const seg = event.target.closest?.(".ex-seg");
    if (!seg || !trackRef.current?.contains(seg) || !seg.dataset.tip) {return;}
    if (live.current) {
      show(seg, true);
      return;
    }
    pending.current = seg;
    if (wait.current) {return;}
    wait.current = window.setTimeout(() => {
      wait.current = 0;
      show(pending.current, false);
    }, reduce ? 0 : TIP_DELAY);
  }

  function out() {
    window.clearTimeout(wait.current);
    wait.current = 0;
    live.current = false;
    setTip((current) => (current ? { ...current, on: false } : null));
  }

  return (
    <div
      ref={trackRef}
      className={!drawing || shown ? "ex-track is-shown" : "ex-track"}
      role="img"
      aria-label={label}
      onPointerOver={over}
      onPointerLeave={out}
    >
      {slices.map((slice) => (
        <div
          key={slice.id || slice.name}
          className="ex-seg"
          data-tip={slice.tip || undefined}
          style={{ flexGrow: Math.max(slice.amount, 0), "--seg": slice.color }}
        />
      ))}
      {tip ? (
        <span ref={tipRef} className={tip.on ? "ex-float is-on" : "ex-float"}>
          <ChartTip>{tip.text}</ChartTip>
        </span>
      ) : null}
    </div>
  );
}
