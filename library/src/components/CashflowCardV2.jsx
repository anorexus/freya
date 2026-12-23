import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, buttonIcons } from "./Button.jsx";
import { ChartTip } from "./ChartTip.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { useFirstDraw } from "../firstDraw.js";
import { formatRupiah } from "../money.js";
import { earliestTrendDate, expenseTrend, monthsBefore, trendChange } from "../trend.js";
import "./CashflowCardV2.css";

const WINDOW = 6;
const SLOT = 76;
const PLOT = 200;
const MIN_BAR = 48;

function windowSpan(width) {
  if (!width) {return WINDOW;}
  return Math.min(12, Math.max(WINDOW, Math.floor(width / SLOT)));
}

function previousMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() - 1, 1).toLocaleDateString("en-GB", { month: "short" });
}

function rangeLabel(points) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) {return "";}
  return `${first.weekday} ${first.day} - ${last.weekday} ${last.day}`;
}

export function compactCash(amount) {
  const sign = amount < 0 ? "-" : "";
  const value = Math.abs(amount);
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    const body = millions >= 100 ? String(Math.round(millions)) : millions.toFixed(1).replace(".", ",");
    return `${sign}Rp${body}M`;
  }
  if (value >= 1000) {
    const [whole, frac] = (value / 1000).toFixed(1).split(".");
    const grouped = whole.replaceAll(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `${sign}Rp${grouped},${frac}K`;
  }
  return formatRupiah(amount);
}

function changeRatio(current, previous) {
  if (previous == null || previous === 0) {return null;}
  return (current - previous) / previous;
}

function keptSelection(selectedTime, times) {
  if (selectedTime == null) {return null;}
  if (times.includes(selectedTime)) {return selectedTime;}
  return times.at(-1) ?? null;
}

if (keptSelection(2, [1, 2]) !== 2 || keptSelection(9, [1, 2]) !== 2 || keptSelection(null, [1]) !== null) {
  throw new Error("selection stays in the window, otherwise the rightmost bar");
}

function TrendPill({ change }) {
  if (change == null) {return <Pill>—</Pill>;}
  const rose = change > 0;
  return (
    <Pill tone={rose ? "positive" : "negative"}>
      <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: rose ? buttonIcons.trendUp : buttonIcons.trendDown }} />
      {`${Math.abs(change * 100).toFixed(2)}%`}
    </Pill>
  );
}

function plotSize(ratio, extra = 0) {
  return `calc(max(${MIN_BAR}px, ${ratio} * var(--cf2-plot, ${PLOT}px)) + ${extra}px)`;
}

export function Column({ point, active, incomeRatio, expenseRatio, delay, label, onSelect }) {
  const stack = plotSize(Math.max(incomeRatio, expenseRatio), expenseRatio > incomeRatio ? 2 : 0);
  const motion = { animationDelay: `${delay}ms` };
  return (
    <button type="button" role="option" aria-selected={active} aria-label={label} className={active ? "cf2-col is-on" : "cf2-col"} onClick={onSelect}>
      <span className="cf2-overlay">
        <span aria-hidden={active ? undefined : true}>
          <ChartTip amount={point.amount} tone="signed">
            {compactCash(point.amount)}
          </ChartTip>
        </span>
        <span className="cf2-stack" style={{ height: stack, ...motion }}>
          <span className="cf2-income" style={{ height: plotSize(incomeRatio), ...motion }} />
          <span className="cf2-expense" style={{ height: plotSize(expenseRatio), ...motion }}>
            <span className="cf2-month">{point.weekday}</span>
          </span>
        </span>
        <span className="cf2-year">{point.day}</span>
      </span>
    </button>
  );
}

export function CashflowCardV2({ transactions, today = new Date(), focus = today }) {
  const chartRef = useRef(null);
  const drawing = useFirstDraw("cashflow-bars");
  const [chartWidth, setChartWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [selectedTime, setSelectedTime] = useState(null);
  const focusTime = new Date(focus.getFullYear(), focus.getMonth(), focus.getDate()).getTime();

  useEffect(() => {
    setPage(0);
    setSelectedTime(null);
  }, [focusTime]);

  useLayoutEffect(() => {
    const node = chartRef.current;
    if (!node) {return undefined;}
    const measure = () => setChartWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const span = windowSpan(chartWidth);
  const earliest = earliestTrendDate(transactions, "cashflow");
  const history = earliest ? monthsBefore(earliest, focus) : 0;
  const maxPage = Math.max(0, history - (span - 1));
  const minPage = -Math.max(0, monthsBefore(focus, today));
  const safePage = Math.max(minPage, Math.min(page, maxPage));
  const summary = expenseTrend(transactions, "month", focus, safePage, span, "cashflow");
  const windowKey = summary.points.map((point) => point.date.getTime()).join(",");
  useEffect(() => {
    const times = windowKey ? windowKey.split(",").map(Number) : [];
    setSelectedTime((current) => keptSelection(current, times));
  }, [windowKey]);
  const previous = expenseTrend(transactions, "month", focus, safePage + span, span, "cashflow");
  const overall = changeRatio(summary.total, previous.total);
  const selected = summary.points.find((point) => point.date.getTime() === selectedTime) ?? summary.points.at(-1);
  const priorMonth = expenseTrend(transactions, "month", focus, safePage + 1, 1, "cashflow").points[0];
  const priorAmount = priorMonth ? priorMonth.amount : null;
  const change = selected
    ? trendChange(summary.points, selected.date) ?? changeRatio(selected.amount, selected.date.getTime() === summary.points[0]?.date.getTime() ? priorAmount : null)
    : null;
  const max = Math.max(...summary.points.map((point) => Math.max(point.income || 0, point.expense || 0)), 1);

  return (
    <article className="cf2">
      <header className="cf2-head">
        <h2>Cashflow trend</h2>
      </header>
      <div className="cf2-shell">
        <div className="cf2-panel">
          <div className="cf2-summary">
            <p>Average cashflow • {rangeLabel(summary.points)}</p>
            <div className="cf2-amount">
              <p className="cf2-value">
                <CopyAmount odometer>{formatRupiah(summary.average)}</CopyAmount>
              </p>
              <TrendPill change={overall} />
            </div>
          </div>
          <div className={drawing ? "cf2-chart is-draw" : "cf2-chart"} ref={chartRef} role="listbox" aria-label="Cashflow">
            {summary.points.map((point, index) => {
              const income = point.income || 0;
              const expense = point.expense || 0;
              return (
                <Column
                  key={point.date.getTime()}
                  point={point}
                  active={selected && point.date.getTime() === selected.date.getTime()}
                  delay={index * 60}
                  incomeRatio={income / max}
                  expenseRatio={expense / max}
                  onSelect={() => setSelectedTime(point.date.getTime())}
                />
              );
            })}
          </div>
          <div className="cf2-page">
            <Button
              variant="navigation"
              icon={buttonIcons.arrowLeft}
              aria-label="Earlier months"
              disabled={safePage >= maxPage}
              onClick={() => setPage((current) => Math.min(maxPage, current + 1))}
            />
            <Button
              variant="navigation"
              icon={buttonIcons.arrowRight}
              aria-label="Later months"
              disabled={safePage <= minPage}
              onClick={() => setPage((current) => Math.max(minPage, current - 1))}
            />
          </div>
        </div>
        <footer className="cf2-foot">
          <TrendPill change={change} />
          <p className="cf2-note">
            {selected ? `Compare to ${previousMonth(selected.date)}, cashflow in ${selected.weekday}` : "Cashflow"}
            <span>
              <CopyAmount>{compactCash(selected ? selected.amount : 0)}</CopyAmount>
            </span>
          </p>
        </footer>
      </div>
    </article>
  );
}
