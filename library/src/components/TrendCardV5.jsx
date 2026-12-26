import { Fragment, useId, useLayoutEffect, useRef, useState } from "react";
import { useFirstDraw } from "../firstDraw.js";
import { availableLiquidity, formatRupiah } from "../money.js";
import { Button, DropMenu, buttonIcons, useDismiss } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { asOf, axisLabels, balancesAt, columns, segment, seriesFor, tipDate } from "./TrendCardV4.jsx";
import "./TrendCardV5.css";

const GRAIN = [
  ["7D", "Daily", "7 days", "day"],
  ["1Y", "Monthly", "12 months", "month"],
];

/** Spending in each period, with the money left in every account but cards at the end of it. */
function pairSeries(transactions, wallets, range, focus) {
  return seriesFor(transactions, range, focus, focus, focus, "expense").map((point) => ({
    ...point,
    spending: point.amount,
    liquidity: availableLiquidity(balancesAt(transactions, wallets, asOf(point, range, focus)).held),
  }));
}

const pairCheck = pairSeries(
  [
    { date: new Date(2026, 0, 1), type: "INCOME", wallet_id: "cash", amount: 100, signed: 100 },
    { date: new Date(2026, 0, 3), type: "EXPENSE", wallet_id: "cash", amount: 30, signed: -30 },
    { date: new Date(2026, 0, 4), type: "EXPENSE", wallet_id: "card", amount: 20, signed: -20 },
  ],
  [{ id: "cash", type: "Cash" }, { id: "card", type: "Credit Card" }],
  "7D",
  new Date(2026, 0, 4),
).slice(-3).map((point) => `${point.spending}/${point.liquidity}`).join(" ");
if (pairCheck !== "0/100 30/70 20/70") {throw new Error("card spending counts as spending but leaves liquidity alone");}

function changeOf(points, key) {
  const first = points[0]?.[key] ?? 0;
  return Math.abs(first) < 1 ? null : ((points.at(-1)[key] - first) / Math.abs(first)) * 100;
}

/** Periods to judge spending by: the running one is left out, and so are months before the first spending. */
function finished(points, range, today) {
  const running = asOf(points.at(-1), range, today).toDateString() === today.toDateString();
  const done = running ? points.slice(0, -1) : points;
  return range === "1Y" ? done.slice(Math.max(0, done.findIndex((point) => point.spending > 0))) : done;
}

function averageSpending(points) {
  return points.reduce((sum, point) => sum + point.spending, 0) / Math.max(1, points.length);
}

const finishedDays = [10, 20, 90].map((spending, index) => ({ date: new Date(2026, 0, index + 1), spending }));
if (averageSpending(finished(finishedDays, "7D", new Date(2026, 0, 3))) !== 15 || averageSpending(finished(finishedDays, "7D", new Date(2026, 0, 4))) !== 40) {
  throw new Error("average spending leaves out only the running period");
}

/** `rise` is the pill tone when the value goes up. */
const LINES = [
  { key: "liquidity", name: "Liquidity", color: "var(--fill-positive)", rise: "positive" },
  { key: "spending", name: "Spending", color: "var(--fill-negative)", rise: "negative" },
];

function Stat({ title, amount, change, line, drawing }) {
  const up = (change ?? 0) >= 0;
  return (
    <div className="st5-stat">
      <p><span className="st4-swatch" style={{ background: line.color }} />{title}</p>
      <div className="st4-amount">
        <p className="st4-value"><CopyAmount odometer intro={drawing}>{formatRupiah(amount)}</CopyAmount></p>
        {change == null ? null : (
          <Pill tone={up === (line.rise === "positive") ? "positive" : "negative"}>
            <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: up ? buttonIcons.trendUp : buttonIcons.trendDown }} />
            {`${Math.abs(change).toFixed(2)}%`}
          </Pill>
        )}
      </div>
    </div>
  );
}

/** Available liquidity and spending on one plot and one rupiah scale from zero, so the same height is the same amount. */
export function TrendCardV5({ transactions, wallets = [], today = new Date(), focus = today }) {
  const [range, setRange] = useState("1Y");
  const [hover, setHover] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [redraw, setRedraw] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const uid = useId().replaceAll(":", "");
  const menuRef = useRef(null);
  const stageRef = useRef(null);
  const dragRef = useRef(false);
  useDismiss(menuOpen, menuRef, () => setMenuOpen(false));
  const first = useFirstDraw("trend-pair");
  const drawing = first || redraw;

  useLayoutEffect(() => {
    const node = stageRef.current;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const points = pairSeries(transactions, wallets, range, focus);
  const [, grain, caption, unit] = GRAIN.find(([id]) => id === range);
  const settled = finished(points, range, today);
  const labels = axisLabels(points);
  const width = Math.max(size.width, 240);
  const height = Math.max(size.height, 60);
  const slot = width / points.length;
  const levels = points.flatMap((point) => [point.liquidity, point.spending]);
  const low = Math.min(0, ...levels);
  const span = Math.max(Math.max(...levels) - low, 1);
  const lines = LINES.map((line) => {
    const coords = points.map((point, index) => {
      const { left, right } = segment(index, points.length, slot);
      return { x: (left + right) / 2, y: height - 16 - ((point[line.key] - low) / span) * (height - 32) };
    });
    return { ...line, coords, ...columns(coords, slot, height) };
  });
  const active = hover == null ? null : points[hover];
  const x = active ? lines[0].coords[hover].x : 0;
  // The tip sits above both dots, or below both when there is no room, so it covers neither.
  const dots = active ? lines.map((line) => line.coords[hover].y) : [0];
  const below = Math.min(...dots) < 88;
  const tipY = below && Math.max(...dots) < height - 100 ? Math.max(...dots) : Math.min(...dots);

  function pointAt(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * points.length);
    setHover(Math.min(points.length - 1, Math.max(0, index)));
  }

  return (
    <article className="st4 is-spend st5">
      <header className="st4-head">
        <h2>Liquidity and spending</h2>
        <div className="fy-drop" ref={menuRef}>
          <Button variant="dropdown" aria-expanded={menuOpen} onClick={() => setMenuOpen((current) => !current)}>{grain}</Button>
          <DropMenu open={menuOpen}>
            {GRAIN.map(([id, label]) => (
              <li key={id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={id === range}
                  onClick={() => {
                    setMenuOpen(false);
                    if (id === range) {return;}
                    setRange(id);
                    setRedraw(true);
                    setHover(null);
                  }}
                >
                  {label}
                </button>
              </li>
            ))}
          </DropMenu>
        </div>
      </header>
      <div className="st4-shell">
        <div className="st4-panel">
          <div className="st5-stats">
            <Stat title="Available liquidity" amount={points.at(-1).liquidity} change={changeOf(points, "liquidity")} line={LINES[0]} drawing={drawing} />
            <Stat title={`Avg. spent a ${unit}`} amount={averageSpending(settled)} change={changeOf(settled, "spending")} line={LINES[1]} drawing={drawing} />
          </div>
          <div className="st4-chart">
            <div className="st4-plot">
              <div
                className="st4-stage"
                ref={stageRef}
                onPointerDown={(event) => {
                  dragRef.current = true;
                  pointAt(event);
                  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
                }}
                onPointerMove={(event) => {
                  if (event.pointerType === "mouse" || dragRef.current) {pointAt(event);}
                }}
                onPointerUp={(event) => {
                  dragRef.current = false;
                  if (event.pointerType !== "mouse") {setHover(null);}
                }}
                onPointerCancel={() => {
                  dragRef.current = false;
                  setHover(null);
                }}
                onPointerLeave={() => {
                  if (!dragRef.current) {setHover(null);}
                }}
              >
                <svg className={drawing && size.width > 0 ? "st4-svg is-draw" : "st4-svg"} onAnimationEnd={() => setRedraw(false)} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Available liquidity and spending, last ${caption}, on one scale from zero`}>
                  <defs>
                    <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="white" stopOpacity="0.72" />
                      <stop offset="100%" stopColor="white" stopOpacity="0" />
                    </linearGradient>
                    <mask id={`${uid}-mask`} maskContentUnits="objectBoundingBox">
                      <rect width="1" height="1" fill={`url(#${uid}-fade)`} />
                    </mask>
                    {lines.map(({ key, color }) => (
                      <Fragment key={key}>
                        <pattern id={`${uid}-${key}-dots`} patternUnits="userSpaceOnUse" width="5" height="5">
                          <rect width="5" height="5" fill={color} opacity="0.16" />
                          <circle cx="2.5" cy="2.5" r="1" fill={color} />
                        </pattern>
                        {/* User space: a flat line has no box height, so a box gradient would not paint. */}
                        <linearGradient id={`${uid}-${key}-stroke`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={width} y2="0">
                          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
                          <stop offset="100%" stopColor={color} stopOpacity="1" />
                        </linearGradient>
                      </Fragment>
                    ))}
                  </defs>
                  {lines.map(({ key, area }) => <path key={key} d={area} fill={`url(#${uid}-${key}-dots)`} mask={`url(#${uid}-mask)`} />)}
                  {lines.map(({ key, stroke }) => <path key={key} className="st4-stroke" d={stroke} stroke={`url(#${uid}-${key}-stroke)`} />)}
                </svg>
                {active ? (
                  <>
                    <span className="st4-guide" style={{ left: `${(x / width) * 100}%` }} />
                    {lines.map(({ key, color, coords }) => (
                      <span key={key} className="st4-pin" style={{ left: `${(x / width) * 100}%`, top: `${(coords[hover].y / height) * 100}%` }}>
                        <span className="st4-dot" style={{ background: color }} />
                      </span>
                    ))}
                    <span
                      className={["st4-pin", below ? "is-below" : "", x < 120 ? "is-start" : "", x > width - 120 ? "is-end" : ""].filter(Boolean).join(" ")}
                      style={{ left: `${(x / width) * 100}%`, top: `${(tipY / height) * 100}%` }}
                    >
                      <span className="st4-pop">
                        <span className="st4-when">{tipDate(active, range)}</span>
                        {LINES.map(({ key, name, color }) => (
                          <span className="st4-pop-row" key={key}>
                            <span className="st4-swatch" style={{ background: color }} />
                            <span>{name}</span>
                            <CopyAmount>{formatRupiah(active[key])}</CopyAmount>
                          </span>
                        ))}
                      </span>
                    </span>
                  </>
                ) : null}
              </div>
              <div className="st4-axis">
                {labels.map((item) => {
                  const { left, right } = segment(item.index, points.length, 100 / points.length);
                  return <span key={item.index} style={{ left: `${(left + right) / 2}%`, transform: "translateX(-50%)" }}>{item.label}</span>;
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
