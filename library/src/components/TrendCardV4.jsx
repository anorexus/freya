import { useId, useLayoutEffect, useRef, useState } from "react";
import { buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { activeMonth, periodForMonth } from "../period.js";
import { earliestTrendDate, expenseTrend, formatCompactRupiah, monthsBefore } from "../trend.js";
import "./TrendCardV4.css";

const RANGES = [
  ["7D", "Last 7 days"],
  ["1M", "Last 30 days"],
  ["1Y", "Last 12 months"],
  ["MAX", "All history"],
  ["Custom", "Custom"],
];
const PLOT = 220;

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dayCount(start, end) {
  return Math.max(1, Math.round((startOfDay(end) - startOfDay(start)) / 86_400_000) + 1);
}

function axisMax(value) {
  const padded = Math.max(value * 1.2, 1);
  const power = 10 ** Math.floor(Math.log10(padded));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= padded) {return step * power;}
  }
  return 10 * power;
}

function step(points) {
  if (points.length === 0) {return "";}
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const next = points[index + 1];
    path += ` H ${next.x} V ${next.y}`;
  }
  return path;
}

function accumulate(points, invert) {
  let running = 0;
  const values = points.map((point) => {
    running += point.amount;
    return { ...point, value: invert ? -running : running };
  });
  const first = points[0];
  if (!first) {return [];}
  const origin = new Date(first.date.getFullYear(), first.date.getMonth(), first.date.getDate() - 1);
  return [{ date: origin, weekday: "", day: "", value: 0, label: "" }, ...values];
}

function yearSeries(transactions, focus, metric) {
  const startDay = monthStartDay();
  const earliest = earliestTrendDate(transactions, metric) ?? focus;
  const firstYear = activeMonth(earliest, startDay).getFullYear();
  const lastYear = activeMonth(focus, startDay).getFullYear();
  const points = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    const anchor = year === lastYear ? focus : periodForMonth(year, 11, startDay).end;
    const months = year === lastYear ? activeMonth(focus, startDay).getMonth() + 1 : 12;
    const summary = expenseTrend(transactions, "month", anchor, 0, months, metric, startDay);
    points.push({
      date: new Date(year, 0, 1),
      weekday: String(year),
      day: year,
      amount: summary.total,
      label: String(year),
    });
  }
  return points;
}

function seriesFor(transactions, range, focus, customStart, customEnd, metric) {
  if (range === "MAX") {return yearSeries(transactions, focus, metric);}
  if (range === "1Y") {
    return expenseTrend(transactions, "month", focus, 0, 12, metric).points.map((point) => ({
      ...point,
      label: point.weekday,
    }));
  }
  if (range === "Custom") {
    const end = customEnd < customStart ? customStart : customEnd;
    const start = customEnd < customStart ? customEnd : customStart;
    const days = dayCount(start, end);
    if (days > 120) {
      const months = Math.max(1, monthsBefore(start, end) + 1);
      return expenseTrend(transactions, "month", end, 0, months, metric).points.map((point) => ({
        ...point,
        label: point.weekday,
      }));
    }
    return expenseTrend(transactions, "week", end, 0, days, metric).points.map((point) => ({
      ...point,
      label: String(point.day),
    }));
  }
  const count = range === "7D" ? 7 : 30;
  return expenseTrend(transactions, "week", focus, 0, count, metric).points.map((point) => ({
    ...point,
    label: range === "7D" ? point.weekday : String(point.day),
  }));
}

function isoDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function tipDate(point, range) {
  if (range === "MAX" && point.label) {return point.label;}
  if (range === "1Y") {return point.date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });}
  const month = point.date.toLocaleDateString("en-GB", { month: "short" });
  return `${point.date.getDate()} ${month} ${point.date.getFullYear()}`;
}

function axisLabels(points) {
  const marked = points.map((point, index) => ({ index, label: point.label })).filter((item) => item.label);
  const count = Math.min(marked.length, 6);
  if (count === 0) {return [];}
  if (count === marked.length) {return marked;}
  const last = marked.length - 1;
  return Array.from({ length: count }, (_, step) => marked[Math.round((last * step) / (count - 1))]);
}

export function TrendCardV4({ transactions, today = new Date(), focus = today, kind = "expense", detail = "", netWorth }) {
  const [range, setRange] = useState(kind === "wealth" ? "1Y" : "MAX");
  const [customStart, setCustomStart] = useState(() => startOfDay(new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() - 29)));
  const [customEnd, setCustomEnd] = useState(() => startOfDay(focus));
  const [plotWidth, setPlotWidth] = useState(0);
  const [hover, setHover] = useState(null);
  const plotRef = useRef(null);
  const areaId = useId().replaceAll(':', "");
  const dotId = `${areaId}-dots`;
  const strokeId = `${areaId}-stroke`;

  useLayoutEffect(() => {
    const node = plotRef.current;
    if (!node) {return undefined;}
    const measure = () => setPlotWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const wealth = kind === "wealth";
  const metric = wealth ? "cashflow" : "expense";
  const flow = accumulate(seriesFor(transactions, range, focus, customStart, customEnd, metric), !wealth);
  const endFlow = flow.at(-1)?.value ?? 0;
  const points = wealth && Number.isFinite(netWorth)
    ? flow.map((point) => ({ ...point, value: netWorth - endFlow + point.value }))
    : flow;
  const latest = wealth && Number.isFinite(netWorth) ? netWorth : (points.at(-1)?.value ?? 0);
  const baseline = points.at(-2)?.value ?? 0;
  const delta = (points.at(-1)?.value ?? 0) - baseline;
  const rangeChange = (points.at(-1)?.value ?? 0) - (points[0]?.value ?? 0);
  const percent = baseline === 0 ? null : (delta / Math.abs(baseline)) * 100;
  const width = Math.max(plotWidth, 240);
  const levels = points.map((point) => point.value);
  const useWorth = wealth && Number.isFinite(netWorth);
  const minLevel = Math.min(...levels, latest);
  const maxLevel = Math.max(...levels, latest);
  const span = Math.max(maxLevel - minLevel, 1);
  const axisLow = minLevel - span * 0.18;
  const axisHigh = maxLevel + span * 0.18;
  const scale = useWorth ? 0 : axisMax(Math.max(...levels.map((value) => Math.abs(value)), 1));
  const ticks = useWorth ? [axisHigh, (axisHigh + axisLow) / 2, axisLow] : [scale, 0, -scale];
  const yOf = (value) => (useWorth
    ? ((axisHigh - value) / (axisHigh - axisLow)) * (PLOT - 8) + 4
    : PLOT / 2 - (value / scale) * (PLOT / 2 - 16));
  const xOf = (index) => (points.length <= 1 ? width / 2 : (index / (points.length - 1)) * width);
  const coords = points.map((point, index) => ({ x: xOf(index), y: yOf(point.value) }));
  const stroke = step(coords);
  const area = coords.length ? `${stroke} L ${coords.at(-1).x} ${PLOT} L ${coords[0].x} ${PLOT} Z` : "";
  const labels = axisLabels(points);
  const caption = RANGES.find(([id]) => id === range)?.[1] ?? "All history";
  const rose = delta < 0;
  const tone = latest < 0 ? "var(--fill-negative)" : "var(--fill-positive)";
  const active = hover == null ? null : points[hover];
  const activeCoord = hover == null ? null : coords[hover];

  function onPlotMove(event) {
    const node = plotRef.current;
    if (!node || points.length === 0) {return;}
    const x = ((event.clientX - node.getBoundingClientRect().left) / node.clientWidth) * width;
    let nearest = 0;
    let distance = Infinity;
    coords.forEach((coord, index) => {
      const gap = Math.abs(coord.x - x);
      if (gap < distance) {
        distance = gap;
        nearest = index;
      }
    });
    setHover(nearest);
  }

  return (
    <article className="st4">
      <header className="st4-head">
        <h2>{wealth ? "Net worth" : "Expense trend"}</h2>
        {detail ? <p className="st4-detail">{detail}</p> : null}
      </header>
      <div className="st4-shell">
        <div className="st4-panel">
          <div className="st4-summary">
            <p>{wealth ? "Total wealth" : "Total spending"} · {caption}</p>
            <div className="st4-amount">
              <p className="st4-value">
                <CopyAmount>{useWorth ? formatRupiah(latest) : formatSignedRupiah(latest)}</CopyAmount>
              </p>
              {percent == null ? null : (
                <Pill tone={rose ? "negative" : "positive"}>
                  <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: rose ? buttonIcons.trendDown : buttonIcons.trendUp }} />
                  {`${Math.abs(percent).toFixed(2)}%`}
                </Pill>
              )}
            </div>
            {useWorth ? (
              <p className={rangeChange < 0 ? "st4-change is-down" : "st4-change"}>
                <span>Changes</span>
                <CopyAmount>{formatSignedRupiah(rangeChange)}</CopyAmount>
              </p>
            ) : null}
          </div>
          <div className="st4-chart">
            <div className="st4-ticks" aria-hidden="true">
              {ticks.map((tick) => (
                <span key={tick}>{formatCompactRupiah(tick)}</span>
              ))}
            </div>
            <div className="st4-plot">
            <div className="st4-stage" ref={plotRef} onMouseMove={onPlotMove} onMouseLeave={() => setHover(null)}>
              <svg className="st4-svg" viewBox={`0 0 ${width} ${PLOT}`} width={width} height={PLOT} role="img" aria-label={wealth ? "Wealth over time" : "Spending over time"}>
                <defs>
                  <pattern id={dotId} patternUnits="userSpaceOnUse" width="5" height="5">
                    <rect width="5" height="5" fill={tone} opacity="0.08" />
                    <circle cx="2.5" cy="2.5" r="1" fill={tone} opacity="0.5" />
                  </pattern>
                  <linearGradient id={strokeId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={tone} stopOpacity="0.4" />
                    <stop offset="100%" stopColor={tone} stopOpacity="1" />
                  </linearGradient>
                </defs>
                {ticks.map((tick) => (
                  <line key={tick} x1="0" x2={width} y1={yOf(tick)} y2={yOf(tick)} />
                ))}
                <path className="st4-area" d={area} fill={`url(#${dotId})`} />
                <path className="st4-stroke" d={stroke} stroke={`url(#${strokeId})`} />
              </svg>
              {active && activeCoord ? (
                <>
                  <span className="st4-guide" style={{ left: `${(activeCoord.x / width) * 100}%` }} />
                  <span
                    className={["st4-pin", activeCoord.y < 88 ? "is-below" : "", activeCoord.x < 120 ? "is-start" : "", activeCoord.x > width - 120 ? "is-end" : ""].filter(Boolean).join(" ")}
                    style={{ left: `${(activeCoord.x / width) * 100}%`, top: `${(activeCoord.y / PLOT) * 100}%` }}
                  >
                    <span className="st4-dot" style={{ background: tone }} />
                    <span className="st4-pop">
                      <span className="st4-when">{tipDate(active, range)}</span>
                      <span className="st4-pop-row">
                        <span className="st4-swatch" style={{ background: tone }} />
                        <span>{wealth ? "Wealth" : "Spending"}</span>
                        <CopyAmount>{useWorth ? formatRupiah(active.value) : formatSignedRupiah(active.value)}</CopyAmount>
                      </span>
                    </span>
                  </span>
                </>
              ) : null}
            </div>
            <div className="st4-axis">
              {labels.map((item) => {
                const pct = (item.index / Math.max(points.length - 1, 1)) * 100;
                const transform = pct < 4 ? "translateX(0)" : pct > 96 ? "translateX(-100%)" : "translateX(-50%)";
                return (
                  <span key={`${item.index}-${item.label}`} style={{ left: `${pct}%`, transform }}>{item.label}</span>
                );
              })}
            </div>
            </div>
          </div>
          {range === "Custom" ? (
            <div className="st4-custom">
              <label>
                From
                <input type="date" value={isoDate(customStart)} onChange={(event) => setCustomStart(startOfDay(new Date(`${event.target.value}T00:00:00`)))} />
              </label>
              <label>
                To
                <input type="date" value={isoDate(customEnd)} onChange={(event) => setCustomEnd(startOfDay(new Date(`${event.target.value}T00:00:00`)))} />
              </label>
            </div>
          ) : null}
          <div className="st4-ranges" role="group" aria-label="Range">
            {RANGES.filter(([id]) => id !== "Custom" && !(wealth && id === "MAX")).map(([id]) => (
              <button key={id} type="button" className={id === range ? "is-on" : undefined} aria-pressed={id === range} onClick={() => setRange(id)}>
                {id}
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
