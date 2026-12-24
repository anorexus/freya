import { useId, useLayoutEffect, useRef } from "react";
import { ChartTip } from "./ChartTip.jsx";
import "./PulseChart.css";

/** Room under the line for the two labels, over the tallest block for the tip, and right of the plot for the average. */
const BASE = 44;
const HEAD = 34;
const GUTTER = 52;
const CORNER = 8;
const GLIDE_MS = 450;

/** One line along the floor that rises to each height, crosses, and drops back. A zero stays flat. */
export function pulsePath(heights, width, floor) {
  const cell = width / heights.length;
  const half = cell * 0.27;
  const corners = [[0, floor]];
  for (const [index, height] of heights.entries()) {
    if (height < 0.5) {continue;}
    const left = cell * (index + 0.5) - half;
    const right = left + half * 2;
    corners.push([left, floor], [left, floor - height], [right, floor - height], [right, floor]);
  }
  corners.push([width, floor]);
  const toward = ([x, y], [toX, toY]) => {
    const length = Math.hypot(toX - x, toY - y);
    const step = length ? Math.min(CORNER, length / 2) / length : 0;
    return `${(x + (toX - x) * step).toFixed(2)} ${(y + (toY - y) * step).toFixed(2)}`;
  };
  const turns = corners.slice(1, -1).map((corner, index) =>
    `L${toward(corner, corners[index])}Q${corner[0].toFixed(2)} ${corner[1].toFixed(2)} ${toward(corner, corners[index + 2])}`);
  return `M0 ${floor}${turns.join("")}L${width} ${floor}`;
}

if (pulsePath([0, 0], 100, 50) !== "M0 50L100 50" || pulsePath([20, 0], 100, 50).split("Q").length !== 5) {
  throw new Error("pulse path: a zero stays flat, a value turns four corners");
}

/**
 * Amounts as one square line, with the selected block lit and an optional average across it.
 * @param {{
 *   points: { key: string, top: string, low: string | number, amount: number, label: string }[],
 *   selected: string,
 *   onSelect: (key: string) => void,
 *   format: (amount: number) => string,
 *   average?: number | null,
 *   drawing?: boolean,
 *   label: string,
 * }} props
 */
export function PulseChart({ points, selected, onSelect, format, average = null, drawing = false, label }) {
  const uid = useId().replaceAll(":", "");
  const rootRef = useRef(null);
  const shapeRef = useRef(null);
  const paintRef = useRef(() => {});
  const max = Math.max(1, average ?? 0, ...points.map((point) => point.amount));
  const at = Math.max(0, points.findIndex((point) => point.key === selected));
  // The average fades out where it stood when there is none.
  const target = [at, average == null ? null : average / max, ...points.map((point) => Math.max(0, point.amount) / max)];
  const targetKey = target.join();

  useLayoutEffect(() => {
    const root = rootRef.current;
    const goal = targetKey.split(",").map((value) => (value === "" ? null : Number(value)));
    const paint = () => {
      const [x, mean, ...ratios] = shapeRef.current;
      const width = Math.max(0, root.clientWidth - GUTTER);
      const floor = root.clientHeight - BASE;
      const room = Math.max(0, floor - HEAD);
      const cell = width / ratios.length;
      const heights = ratios.map((ratio) => ratio * room);
      const line = pulsePath(heights, width, floor);
      for (const path of root.querySelectorAll(".pc-line")) {path.setAttribute("d", line);}
      for (const path of root.querySelectorAll(".pc-area")) {path.setAttribute("d", `${line}Z`);}
      const clip = root.querySelector("clipPath rect");
      clip.setAttribute("x", x * cell);
      clip.setAttribute("width", cell);
      clip.setAttribute("height", root.clientHeight + 16);
      const from = Math.floor(x);
      const top = heights[from] + ((heights[from + 1] ?? heights[from]) - heights[from]) * (x - from);
      const tip = root.querySelector(".chart-tip");
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.max(half, (x + 0.5) * cell)}px`;
      tip.style.top = `${floor - top - 32}px`;
      if (mean != null) {root.querySelector(".pc-average").style.top = `${floor - mean * room}px`;}
    };
    paintRef.current = paint;
    const start = shapeRef.current;
    if (!start || start.length !== goal.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shapeRef.current = goal;
      paint();
      return undefined;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now) => {
      const time = Math.min(1, Math.max(0, (now - started) / GLIDE_MS));
      const ease = 1 - (1 - time) ** 3;
      shapeRef.current = goal.map((value, index) => (value == null || start[index] == null ? value : start[index] + (value - start[index]) * ease));
      paint();
      if (time < 1) {frame = requestAnimationFrame(tick);}
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [targetKey]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => paintRef.current());
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className={drawing ? "pc is-draw" : "pc"} style={{ "--pc-gutter": `${GUTTER}px` }}>
      <svg className="pc-svg" aria-hidden="true">
        <defs>
          <clipPath id={`${uid}-lit`}><rect y="-8" /></clipPath>
          <pattern id={`${uid}-dots`} patternUnits="userSpaceOnUse" width="5" height="5"><circle className="pc-dot" cx="2.5" cy="2.5" r="1" /></pattern>
          <pattern id={`${uid}-dots-lit`} patternUnits="userSpaceOnUse" width="5" height="5"><circle className="pc-dot is-lit" cx="2.5" cy="2.5" r="1" /></pattern>
          <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id={`${uid}-mask`} maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill={`url(#${uid}-fade)`} /></mask>
        </defs>
        <path className="pc-area" fill={`url(#${uid}-dots)`} mask={`url(#${uid}-mask)`} />
        <path className="pc-line" pathLength="1" />
        <g clipPath={`url(#${uid}-lit)`}>
          <path className="pc-area" fill={`url(#${uid}-dots-lit)`} mask={`url(#${uid}-mask)`} />
          <path className="pc-line is-lit" pathLength="1" />
        </g>
      </svg>
      <div className={average == null ? "pc-average is-off" : "pc-average"} aria-hidden={average == null}>
        <span>Avg<b>{format(average ?? 0)}</b></span>
      </div>
      <div className="pc-points" role="listbox" aria-label={label}>
        {points.map((point, index) => (
          <button
            // Keyed by place, so focus stays put while the window pages.
            key={index}
            type="button"
            role="option"
            aria-selected={point.key === selected}
            aria-label={point.label}
            className={point.key === selected ? "pc-point is-on" : "pc-point"}
            onClick={() => onSelect(point.key)}
          >
            <span key={point.key} className="pc-labels">
              <span className="pc-top">{point.top}</span>
              <span className="pc-low">{point.low}</span>
            </span>
          </button>
        ))}
      </div>
      <ChartTip>{format(points[at].amount)}</ChartTip>
    </div>
  );
}
