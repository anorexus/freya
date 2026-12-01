import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button, buttonIcons, useDismiss } from "./Button.jsx";
import { ChartTip } from "./ChartTip.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { formatRupiah } from "../money.js";
import { earliestTrendDate, expenseTrend, formatCompactRupiah, monthsBefore, trendChange } from "../trend.js";
import "./TrendCardV4.css";

const RANGES = [
  ["week", "Daily"],
  ["month", "Monthly"],
];
const WINDOW = 7;
const PLOT = 196;

function previousLabel(date, monthly) {
  const prior = monthly
    ? new Date(date.getFullYear(), date.getMonth() - 1, 1)
    : new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return prior.toLocaleDateString("en-GB", monthly ? { month: "short" } : { weekday: "short" });
}

function pageLabel(points, monthly) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return "";
  const side = (point) => {
    const month = point.date.toLocaleDateString("en-GB", { month: "short" });
    return monthly ? `${point.weekday} ${point.day}` : `${point.weekday}, ${point.day} ${month}`;
  };
  return `${side(first)} - ${side(last)}`;
}

function compactLabel(amount) {
  if (Math.abs(amount) < 1000) return formatRupiah(amount);
  return formatCompactRupiah(amount).replace(".", ",");
}

function formatChange(ratio) {
  return `${Math.abs(ratio * 100).toFixed(2)}%`;
}

function dayOffset(today, end) {
  const anchor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((anchor - end) / 86400000);
}

function axisMax(value) {
  const padded = Math.max(value * 1.15, 1);
  const power = 10 ** Math.floor(Math.log10(padded));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= padded) return step * power;
  }
  return 10 * power;
}

function curve(points) {
  if (points.length === 0) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const bend = (next.x - current.x) / 2;
    path += ` C ${current.x + bend} ${current.y}, ${next.x - bend} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

function TrendPill({ change }) {
  if (change == null) return <Pill>—</Pill>;
  const rose = change > 0;
  return (
    <Pill tone={rose ? "negative" : "positive"}>
      <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: rose ? buttonIcons.trendUp : buttonIcons.trendDown }} />
      {formatChange(change)}
    </Pill>
  );
}

export function TrendCardV4({ transactions, today = new Date(), focus = today }) {
  const [range, setRange] = useState("week");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [selectedTime, setSelectedTime] = useState(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const areaId = useId().replace(/:/g, "");
  const focusTime = new Date(focus.getFullYear(), focus.getMonth(), focus.getDate()).getTime();
  const plotRef = useRef(null);
  const dropRef = useRef(null);

  useEffect(() => {
    setPage(0);
    setSelectedTime(null);
  }, [focusTime]);
  useDismiss(open, dropRef, () => setOpen(false));

  useLayoutEffect(() => {
    const node = plotRef.current;
    if (!node) return undefined;
    const measure = () => setPlotWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const monthly = range === "month";
  const earliest = earliestTrendDate(transactions, "expense");
  const history = earliest ? (monthly ? monthsBefore(earliest, focus) : dayOffset(focus, earliest)) : 0;
  const ahead = monthly ? monthsBefore(focus, today) : dayOffset(today, focus);
  const maxPage = Math.max(0, history - (WINDOW - 1));
  const minPage = -Math.max(0, ahead);
  const safePage = Math.max(minPage, Math.min(page, maxPage));
  const summary = expenseTrend(transactions, range, focus, safePage, WINDOW, "expense");
  const previous = expenseTrend(transactions, range, focus, safePage + WINDOW, WINDOW, "expense");
  const overall = previous.total === 0 ? null : (summary.total - previous.total) / previous.total;
  const selected = summary.points.find((point) => point.date.getTime() === selectedTime) ?? summary.points.at(-1);
  const change = selected ? trendChange(summary.points, selected.date) : null;
  const peak = Math.max(...summary.points.map((point) => Math.abs(point.amount)), 1);
  const scale = axisMax(peak);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((share) => scale * share);
  const width = plotWidth || summary.points.length * 48;
  const slot = summary.points.length ? width / summary.points.length : width;
  const yOf = (value) => PLOT - (Math.abs(value) / scale) * PLOT;
  const xOf = (index) => (summary.points.length <= 1 ? width / 2 : (index / (summary.points.length - 1)) * width);
  const coords = summary.points.map((point, index) => ({
    x: xOf(index),
    y: yOf(point.amount),
  }));
  const stroke = curve(coords);
  const area = coords.length ? `${stroke} L ${coords.at(-1).x} ${PLOT} L ${coords[0].x} ${PLOT} Z` : "";

  return (
    <article className="st4">
      <header className="st4-head">
        <h2>Expense trend</h2>
        <div className="fy-drop" ref={dropRef}>
          <Button variant="dropdown" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
            {RANGES.find(([id]) => id === range)[1]}
          </Button>
          {open ? (
            <ul className="fy-wallet-menu" role="listbox">
              {RANGES.map(([id, label]) => (
                <li key={id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={id === range}
                    onClick={() => {
                      setRange(id);
                      setPage(0);
                      setSelectedTime(null);
                      setOpen(false);
                    }}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>
      <div className="st4-shell">
        <div className="st4-panel">
          <div className="st4-summary">
            <p>Average spending • {pageLabel(summary.points, monthly)}</p>
            <div className="st4-amount">
              <p className="st4-value">
                <CopyAmount>{formatRupiah(summary.average)}</CopyAmount>
              </p>
              <TrendPill change={overall} />
            </div>
          </div>
          <div className="st4-chart">
            <div className="st4-ticks" aria-hidden="true">
              {ticks.map((tick) => (
                <span key={tick} style={{ bottom: `${(tick / scale) * 100}%` }}>{compactLabel(tick)}</span>
              ))}
            </div>
            <div className="st4-stage" ref={plotRef}>
              <svg className="st4-svg" viewBox={`0 0 ${width} ${PLOT}`} width={width} height={PLOT} aria-hidden="true">
                <defs>
                  <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--outline-high)" />
                    <stop offset="100%" stopColor="var(--outline-low)" />
                  </linearGradient>
                </defs>
                {ticks.map((tick) => (
                  <line key={tick} x1="0" x2={width} y1={yOf(tick)} y2={yOf(tick)} />
                ))}
                <path className="st4-area" d={area} fill={`url(#${areaId})`} />
                <path className="st4-stroke" d={stroke} />
              </svg>
              <div className="st4-cols" role="listbox" aria-label="Spending">
                {summary.points.map((point, index) => {
                  const active = selected && point.date.getTime() === selected.date.getTime();
                  const lift = (Math.abs(point.amount) / scale) * PLOT;
                  return (
                    <button
                      key={point.date.getTime()}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={active ? "st4-col is-on" : "st4-col"}
                      onClick={() => setSelectedTime(point.date.getTime())}
                    >
                      <span className={["st4-mark", index === 0 ? "is-start" : "", index === summary.points.length - 1 ? "is-end" : ""].filter(Boolean).join(" ")} style={{ left: xOf(index) - index * slot, bottom: lift }}>
                        {active ? <ChartTip>{compactLabel(point.amount)}</ChartTip> : null}
                        {active ? <span className="st4-dot" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="st4-labels">
            <span className="st4-gutter" />
            {summary.points.map((point) => (
              <span key={point.date.getTime()} className="st4-label">
                <span>{point.weekday}</span>
                <span>{point.day}</span>
              </span>
            ))}
          </div>
          <div className="st4-key" aria-hidden="true">
            <span><i className="st4-swatch" /> Spending</span>
          </div>
          <div className="st4-page">
            <Button
              variant="navigation"
              icon={buttonIcons.arrowLeft}
              aria-label={monthly ? "Previous month" : "Previous day"}
              disabled={safePage >= maxPage}
              onClick={() => setPage((current) => Math.min(maxPage, current + 1))}
            />
            <Button
              variant="navigation"
              icon={buttonIcons.arrowRight}
              aria-label={monthly ? "Next month" : "Next day"}
              disabled={safePage <= minPage}
              onClick={() => setPage((current) => Math.max(minPage, current - 1))}
            />
          </div>
        </div>
        <footer className="st4-foot">
          <TrendPill change={change} />
          <p className="st4-note">
            {selected ? `Compare to ${previousLabel(selected.date, monthly)}, spending in ${selected.weekday}` : "Spending"}
            <span>
              <CopyAmount>{selected ? formatRupiah(selected.amount) : formatRupiah(0)}</CopyAmount>
            </span>
          </p>
        </footer>
      </div>
    </article>
  );
}
