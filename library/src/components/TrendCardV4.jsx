import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button, DropMenu, buttonIcons, useDismiss } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { IncomeCard } from "./IncomeCard.jsx";
import { Pill } from "./Pill.jsx";
import { StepTrack } from "./StepTrack.jsx";
import { countsTowardLiquidity, formatRupiah, formatSignedRupiah, netWorthOf, unpaidDebt } from "../money.js";
import { NO_INVESTMENTS, investmentSeries } from "../../../src/data/investments.ts";
import { monthStartDay, projectedExpenses, projectedExtras, projectedIncome, setProjectedExpenses, setProjectedExtras, setProjectedIncome, setWorthWithInvestments, worthWithInvestments } from "../../../src/data/localLedger.ts";
import { periodForMonth } from "../period.js";
import { useFirstDraw } from "../firstDraw.js";
import { earliestTrendDate, expenseTrend, formatCompactRupiah, monthsBefore } from "../trend.js";
import { wealthOutlook } from "../outlook.js";
import { startSwipeStep } from "../swipeBack.js";
import "./SpendingCard.css";
import "./TrendCardV4.css";

const RANGES = [
  ["7D", "Last 7 days"],
  ["1M", "Last 30 days"],
  ["3M", "Last 3 months"],
  ["6M", "Last 6 months"],
  ["1Y", "Last 12 months"],
  ["All", "All history"],
  ["Custom", "Custom"],
];
const GRAIN = [
  ["week", "Daily", "7D"],
  ["month", "Monthly", "1Y"],
];
const PLOT = 220;
const WORTH_SCOPES = [[false, "Display liquid only"], [true, "Display liquid and investment"]];
const WEALTH_VIEWS = [["actual", "Net worth"], ["outlook", "Outlook"]];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dayCount(start, end) {
  return Math.max(1, Math.round((startOfDay(end) - startOfDay(start)) / 86_400_000) + 1);
}

function roundPolyline(vertices, radius) {
  if (vertices.length === 0) {return "";}
  const parts = [`M ${vertices[0].x} ${vertices[0].y}`];
  for (let index = 1; index < vertices.length - 1; index += 1) {
    const prev = vertices[index - 1];
    const current = vertices[index];
    const next = vertices[index + 1];
    const inLen = Math.hypot(current.x - prev.x, current.y - prev.y);
    const outLen = Math.hypot(next.x - current.x, next.y - current.y);
    const curve = Math.min(radius, inLen / 2, outLen / 2);
    if (curve < 0.5 || inLen === 0 || outLen === 0) {
      parts.push(`L ${current.x} ${current.y}`);
      continue;
    }
    const startX = current.x - ((current.x - prev.x) / inLen) * curve;
    const startY = current.y - ((current.y - prev.y) / inLen) * curve;
    const endX = current.x + ((next.x - current.x) / outLen) * curve;
    const endY = current.y + ((next.y - current.y) / outLen) * curve;
    parts.push(`L ${startX} ${startY} Q ${current.x} ${current.y} ${endX} ${endY}`);
  }
  const last = vertices.at(-1);
  if (vertices.length > 1) {parts.push(`L ${last.x} ${last.y}`);}
  return parts.join(" ");
}

export function segment(index, count, slot) {
  const column = slot / 1.5;
  const inset = (slot - column) / 2;
  const left = index === 0 ? 0 : index * slot + inset;
  const right = index === count - 1 ? count * slot : left + column + (index === 0 ? inset : 0);
  return { left, right };
}

export function columns(points, slot, plotH) {
  const count = points.length;
  const vertices = points.flatMap((point, index) => {
    const { left, right } = segment(index, count, slot);
    return [{ x: left, y: point.y }, { x: right, y: point.y }];
  });
  const stroke = roundPolyline(vertices, 4);
  return { area: stroke ? `${stroke} V ${plotH} H 0 Z` : "", stroke };
}

const flatLine = columns([{ y: 40 }, { y: 40 }, { y: 40 }], 20, 100);
if (!flatLine.stroke.startsWith("M 0 40") || !flatLine.stroke.endsWith("60 40")) {
  throw new Error("a flat wealth series draws no line");
}
const monthEdges = [0, 1, 2].map((index) => segment(index, 3, 90));
if (monthEdges[0].left !== 0 || monthEdges[2].right !== 270 || monthEdges[1].left <= monthEdges[0].right || monthEdges[2].left <= monthEdges[1].right) {
  throw new Error("month gaps stay between the ends");
}

const MONTH_LABELS = new Set(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

function rowSigned(row) {
  const value = typeof row.signed === "number" ? row.signed : Number(row.amount);
  return Number.isFinite(value) ? value : 0;
}

function isCard(wallet) {
  return !countsTowardLiquidity(wallet);
}

/** Every account's balance at the end of `cutoff`, and the rows behind it. */
export function balancesAt(transactions, wallets, cutoff) {
  const known = new Map(wallets.map((wallet) => [wallet.id, wallet]));
  const end = startOfDay(cutoff).getTime();
  const totals = new Map();
  const rows = [];
  for (const row of transactions) {
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (!Number.isFinite(date.getTime()) || startOfDay(date).getTime() > end) {continue;}
    rows.push(row);
    const id = row.wallet_id || row.walletId;
    if (!id) {continue;}
    totals.set(id, (totals.get(id) || 0) + rowSigned(row));
  }
  return { held: [...totals].map(([id, balance]) => ({ ...known.get(id), balance })), rows };
}

function wealthAt(transactions, wallets, cutoff) {
  const { held, rows } = balancesAt(transactions, wallets, cutoff);
  return netWorthOf(held, unpaidDebt(rows));
}

const wealthCheck = wealthAt(
  [
    { date: new Date(2026, 0, 1), wallet_id: "cash", signed: 100 },
    { date: new Date(2026, 0, 2), wallet_id: "card", signed: 40 },
    { date: new Date(2026, 0, 3), wallet_id: "card", signed: -15 },
  ],
  [{ id: "cash", type: "Cash" }, { id: "card", type: "Credit Card" }],
  new Date(2026, 0, 3),
);
if (wealthCheck !== 100) {throw new Error("wealth is balances minus card debt, and the limit stays out");}

export function asOf(point, range, focus) {
  const startDay = monthStartDay();
  let end = point.date;
  if (range === "3M" || range === "6M" || range === "1Y" || range === "All" || MONTH_LABELS.has(point.weekday)) {
    end = periodForMonth(point.date.getFullYear(), point.date.getMonth(), startDay).end;
  }
  const cap = startOfDay(focus);
  const day = startOfDay(end);
  return day < cap ? day : cap;
}

/** Every month since the first record. Labels carry the year, since month names repeat. */
function allSeries(transactions, focus, metric) {
  const earliest = earliestTrendDate(transactions, metric) ?? focus;
  const count = Math.max(1, monthsBefore(earliest, focus) + 1);
  return expenseTrend(transactions, "month", focus, 0, count, metric).points.map((point) => ({
    ...point,
    label: `${point.weekday} ${String(point.day).slice(-2)}`,
  }));
}

const allCheck = allSeries([{ date: new Date(2025, 10, 10), type: "INCOME", amount: 1 }], new Date(2027, 0, 10), "cashflow");
if (allCheck.length !== 15 || allCheck[0].label !== "Nov 25" || allCheck.at(-1).label !== "Jan 27") {throw new Error("all history runs monthly from the first record");}

export function seriesFor(transactions, range, focus, customStart, customEnd, metric) {
  if (range === "All") {return allSeries(transactions, focus, metric);}
  const months = range === "3M" ? 3 : range === "6M" ? 6 : range === "1Y" ? 12 : 0;
  if (months) {
    return expenseTrend(transactions, "month", focus, 0, months, metric).points.map((point) => ({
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

/** Investment value by day, from `from` to `today`. */
function investedByDay(investments, from, today) {
  const line = investmentSeries(investments, investments.positions, isoDate(today), dayCount(from, today) - 1);
  return new Map(line.map((point) => [point.date, point.value]));
}

const investedCheck = investedByDay(
  {
    positions: [{ id: "a", asset: "A", units: 2, value: 50, cost: 20 }],
    trades: [{ date: "2026-01-02", type: "BUY", id: "a", units: 2, costChange: 20, gain: 0 }],
    prices: new Map([["A", [{ date: "2026-01-03", price: 15 }]]]),
  },
  new Date(2026, 0, 1),
  new Date(2026, 0, 4),
);
if ([...investedCheck].join(" ") !== "2026-01-01,0 2026-01-02,20 2026-01-03,30 2026-01-04,50") {throw new Error("net worth reads investments by local day, up to today");}

function stepChange(current, previous) {
  if (previous == null) {return null;}
  const delta = current - previous;
  const percent = Math.abs(previous) < 1 ? null : (delta / Math.abs(previous)) * 100;
  return { delta, percent };
}

const stepCheck = stepChange(110, 100);
if (!stepCheck || stepCheck.delta !== 10 || stepCheck.percent !== 10) {throw new Error("node change is the step from the previous point");}

export function tipDate(point, range) {
  if (range === "1Y" || range === "All") {return point.date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });}
  const month = point.date.toLocaleDateString("en-GB", { month: "short" });
  return `${point.date.getDate()} ${month} ${point.date.getFullYear()}`;
}

export function axisLabels(points, max = 7) {
  const marked = points.map((point, index) => ({ index, label: point.label })).filter((item) => item.label);
  if (marked.length <= max) {return marked;}
  const last = marked.length - 1;
  let step = Math.max(1, Math.round(last / (max - 1)));
  while (Math.floor(last / step) + 1 > max) {step += 1;}
  const start = last % step;
  const labels = [];
  for (let index = start; index <= last; index += step) {labels.push(marked[index]);}
  return labels;
}

const weekAxis = axisLabels(["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map((label) => ({ label }))).map((item) => item.label).join(" ");
if (weekAxis !== "Sat Sun Mon Tue Wed Thu Fri") {throw new Error("7 day axis drops a weekday");}
const monthAxis = axisLabels(Array.from({ length: 30 }, (_, index) => ({ label: String(index + 1) })));
const monthGaps = monthAxis.slice(1).map((item, index) => item.index - monthAxis[index].index);
if (monthGaps.length === 0 || monthGaps.some((gap) => gap !== monthGaps[0])) {throw new Error("month axis gaps are uneven");}

const LEGEND_PAGE = 4;

/** Accounts behind the net worth line. A card counts only for what it owes, as in `wealthAt`. */
function accountLegend(wallets) {
  const held = wallets
    .map((wallet) => ({ ...wallet, balance: isCard(wallet) ? Math.min(wallet.balance, 0) : wallet.balance }))
    .filter((wallet) => wallet.balance)
    .sort((a, b) => b.balance - a.balance);
  const assets = held.reduce((sum, wallet) => sum + Math.max(wallet.balance, 0), 0);
  return held.map((wallet) => ({
    name: wallet.name,
    note: wallet.balance < 0 ? "owed" : `${((wallet.balance / assets) * 100).toFixed(1)}%`,
    amount: wallet.balance,
    color: wallet.color || "var(--fill-tertiary)",
  }));
}

const legendCheck = accountLegend([{ name: "Card", type: "Credit Card", balance: 40 }, { name: "Loan", type: "Cash", balance: -10 }, { name: "Cash", type: "Cash", balance: 100 }]);
if (legendCheck.map((item) => `${item.name} ${item.note}`).join() !== "Cash 100.0%,Loan owed") {throw new Error("legend shares are of assets, and a card limit stays out");}

function outlookLegend(outlook) {
  const extras = outlook.months.flatMap((month) => month.extras.map((item) => ({ ...item, date: month.date })));
  return [
    { name: "Monthly salary", amount: outlook.salary, color: "var(--fill-positive)" },
    { name: "Monthly expenses", amount: -outlook.expenses, color: "var(--fill-negative)" },
    ...extras.map((item) => ({
      name: `${item.name} in ${item.date.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`,
      amount: item.amount,
      color: "var(--green-20)",
    })),
    ...(outlook.planned ? [{ name: outlook.expenseBasis === "planned" ? "Above budget, 1 year" : "Planned, next 12 months", amount: -outlook.planned, color: "var(--fill-warning)" }] : []),
    { name: "Monthly savings", amount: outlook.saved, color: "var(--fill-primary)" },
  ];
}

/** The category list of SpendingCard, under the line instead of beside a pie. */
export function Legend({ items, label }) {
  const [page, setPage] = useState(0);
  const pages = Array.from({ length: Math.ceil(items.length / LEGEND_PAGE) }, (_, index) => items.slice(index * LEGEND_PAGE, (index + 1) * LEGEND_PAGE));
  const safePage = Math.max(0, Math.min(page, pages.length - 1));
  return (
    <div className="spend-rows st4-legend" role="group" aria-label={label}>
      <div className="spend-pages" onPointerDown={pages.length > 1 ? (event) => startSwipeStep(event, (by) => setPage(Math.max(0, Math.min(safePage + by, pages.length - 1)))) : undefined}>
        <div className="spend-page-track" style={{ width: `${pages.length * 100}%`, transform: `translateX(-${(safePage * 100) / Math.max(1, pages.length)}%)` }}>
          {pages.map((list, pageIndex) => (
            <div className="spend-page" key={pageIndex} aria-hidden={pageIndex === safePage ? undefined : true}>
              {Array.from({ length: Math.ceil(list.length / 2) }, (_, row) => (
                <div key={row}>
                  {row > 0 ? <div className="spend-rule" /> : null}
                  <div className="spend-pair">
                    {list.slice(row * 2, row * 2 + 2).map((item, column) => (
                      <div className="spend-row" key={column}>
                        <span className="spend-dot" style={{ "--seg": item.color }} />
                        <span className="spend-meta">
                          <span className="spend-name">{item.name}</span>
                          {item.note ? <><i /><span className="spend-share">{item.note}</span></> : null}
                        </span>
                        <span className="spend-amt">{item.amount < 0 ? "-" : ""}{formatCompactRupiah(Math.abs(item.amount))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 ? (
        <div className="spend-grip">
          <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous items" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} />
          <StepTrack steps={pages.length} index={safePage} label="List page" onChange={setPage} />
          <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next items" disabled={safePage === pages.length - 1} onClick={() => setPage(safePage + 1)} />
        </div>
      ) : null}
    </div>
  );
}

export function TrendCardV4({ transactions, wallets = [], today = new Date(), focus = today, kind = "expense", detail = "", netWorth, plans, investments = NO_INVESTMENTS }) {
  const [range, setRange] = useState("1Y");
  const [customStart, setCustomStart] = useState(() => startOfDay(new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() - 29)));
  const [customEnd, setCustomEnd] = useState(() => startOfDay(focus));
  const [plotWidth, setPlotWidth] = useState(0);
  const [plotHeight, setPlotHeight] = useState(0);
  const [hover, setHover] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const rangesRef = useRef(null);
  const [rangePill, setRangePill] = useState(null);
  const plotRef = useRef(null);
  const dragRef = useRef(false);
  const menuRef = useRef(null);
  useDismiss(menuOpen, menuRef, () => setMenuOpen(false));
  const areaId = useId().replaceAll(':', "");
  const dotId = `${areaId}-dots`;
  const fadeId = `${areaId}-fade`;
  const maskId = `${areaId}-mask`;
  const strokeId = `${areaId}-stroke`;

  useLayoutEffect(() => {
    const node = plotRef.current;
    if (!node) {return undefined;}
    const measure = () => {
      setPlotWidth(node.clientWidth);
      setPlotHeight(node.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const root = rangesRef.current;
    const on = root?.querySelector("button.is-on");
    if (!root || !on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setRangePill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });

  const wealth = kind === "wealth";
  const metric = wealth ? "cashflow" : "expense";
  const drawing = useFirstDraw(`trend-${kind}`);
  const [intro] = useState(drawing);
  const [view, setView] = useState("actual");
  const tabsRef = useRef(null);
  const [tabPill, setTabPill] = useState(null);
  const [income, setIncome] = useState(projectedIncome);
  const [extras, setExtras] = useState(projectedExtras);
  const [expenseBasis, setExpenseBasis] = useState(projectedExpenses);
  const [incomeOpen, setIncomeOpen] = useState(false);
  useLayoutEffect(() => {
    const on = tabsRef.current?.querySelector(".spend-tab.is-on");
    if (!on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setTabPill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });
  const tabbed = wealth && Boolean(plans);
  const ahead = tabbed && view === "outlook";
  const [invested, setInvested] = useState(worthWithInvestments);
  const [redraw, setRedraw] = useState(false);
  // The outlook projects salary and spending, so it stays on liquid money.
  const scoped = tabbed && !ahead && investments.positions.length > 0;
  const withInvestments = scoped && invested;
  const window_ = ahead ? "6M" : range;
  const series = seriesFor(transactions, window_, focus, customStart, customEnd, metric);
  const holdings = withInvestments ? investedByDay(investments, asOf(series[0], window_, focus), focus) : null;
  const worthOn = (day) => wealthAt(transactions, wallets, day) + (holdings?.get(isoDate(day)) ?? 0);
  const worth = wealth ? worthOn(focus) : netWorth;
  const past = wealth
    ? series.map((point) => ({ ...point, value: worthOn(asOf(point, window_, focus)) }))
    : series.map((point) => ({ ...point, value: point.amount }));
  const outlook = ahead ? wealthOutlook({ transactions, plans, netWorth: worth, income, extras, expenseBasis, today: focus, startDay: monthStartDay() }) : null;
  const points = outlook
    ? [...past, ...outlook.months.map((month) => ({ ...month, label: month.date.toLocaleDateString("en-GB", { month: "short" }), projected: true }))]
    : past;
  const spent = points.reduce((sum, point) => sum + point.value, 0);
  const latest = outlook ? points.at(-1).value : wealth ? worth : spent;
  const baseline = outlook ? worth : points[0]?.value ?? 0;
  const delta = (points.at(-1)?.value ?? 0) - baseline;
  const rangeChange = delta;
  const percent = Math.abs(baseline) < 1 ? null : (delta / Math.abs(baseline)) * 100;
  const width = Math.max(plotWidth, 240);
  const plotH = wealth ? (plotHeight > 0 ? plotHeight : PLOT) : Math.max(plotHeight, PLOT);
  const levels = points.map((point) => point.value);
  const useWorth = wealth && Number.isFinite(worth);
  const minLevel = levels.length ? Math.min(...levels) : 0;
  const maxLevel = levels.length ? Math.max(...levels) : 1;
  const span = Math.max(maxLevel - minLevel, 1);
  const axisLow = minLevel - span * 0.18;
  const axisHigh = maxLevel + span * 0.18;
  const yOf = (value) => ((axisHigh - value) / (axisHigh - axisLow)) * (plotH - 8) + 4;
  const slot = points.length === 0 ? width : width / points.length;
  const coords = points.map((point, index) => {
    const { left, right } = segment(index, points.length, slot);
    return { x: (left + right) / 2, y: yOf(point.value) };
  });
  const { area, stroke } = columns(coords, slot, plotH);
  const labels = axisLabels(points, window_ === "All" ? 5 : 7);
  // Where the solid line ends: the middle of the current month.
  const todayX = outlook ? coords[past.length - 1].x : width;
  const byLabel = outlook ? points.at(-1).date.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
  const caption = outlook ? `by ${byLabel}` : RANGES.find(([id]) => id === range)?.[1] ?? "All history";
  const rose = wealth ? delta < 0 : delta > 0;
  const active = hover == null ? null : points[hover];
  const activeCoord = hover == null ? null : coords[hover];
  const nodeStep = active ? stepChange(active.value, points[hover - 1]?.value) : null;
  const pickedIndex = hover == null ? points.length - 1 : hover;
  const picked = points[pickedIndex];
  const prior = points[pickedIndex - 1];
  const footChange = !picked || !prior || prior.value === 0 ? null : (picked.value - prior.value) / Math.abs(prior.value);
  const footRose = (footChange ?? 0) > 0;
  const grain = range === "1Y" ? "month" : "week";
  const line = wealth ? "var(--fill-positive)" : "var(--fill-primary)";

  function pointAt(clientX) {
    const node = plotRef.current;
    if (!node || points.length === 0) {return;}
    const x = ((clientX - node.getBoundingClientRect().left) / node.clientWidth) * width;
    setHover(Math.min(points.length - 1, Math.max(0, Math.floor(x / slot))));
  }

  function onPointerDown(event) {
    dragRef.current = true;
    pointAt(event.clientX);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  }

  function onPointerMove(event) {
    if (event.pointerType !== "mouse" && !dragRef.current) {return;}
    pointAt(event.clientX);
  }

  function onPointerUp(event) {
    dragRef.current = false;
    if (event.pointerType !== "mouse") {setHover(null);}
  }

  return (
    <article className={wealth ? (tabbed ? "st4 is-tabbed" : "st4") : "st4 is-spend"}>
      {tabbed ? (
        <header className="spend-head st4-tabhead">
          <div className="spend-tabs" role="tablist" aria-label="Net worth view" ref={tabsRef}>
            {tabPill ? <span className="spend-tab-pill" style={{ width: tabPill.width, transform: `translateX(${tabPill.x}px)` }} /> : null}
            {WEALTH_VIEWS.map(([id, label], index) => (
              <Button
                key={id}
                variant="secondary"
                role="tab"
                tabIndex={view === id ? 0 : -1}
                aria-selected={view === id}
                className={view === id ? "spend-tab is-on" : "spend-tab"}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {return;}
                  event.preventDefault();
                  const next = 1 - index;
                  setView(WEALTH_VIEWS[next][0]);
                  setHover(null);
                  event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
                }}
                onClick={() => {
                  setView(id);
                  setHover(null);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </header>
      ) : (
      <header className="st4-head">
        <h2>{wealth ? "Net worth" : "Spending trend"}</h2>
        {detail ? <p className="st4-detail">{detail}</p> : null}
        {wealth ? null : (
          <div className="fy-drop" ref={menuRef}>
            <Button variant="dropdown" aria-expanded={menuOpen} onClick={() => setMenuOpen((current) => !current)}>
              {GRAIN.find(([id]) => id === grain)[1]}
            </Button>
            <DropMenu open={menuOpen}>
              {GRAIN.map(([id, label, next]) => (
                <li key={id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={id === grain}
                    onClick={() => {
                      setRange(next);
                      setHover(null);
                      setMenuOpen(false);
                    }}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </DropMenu>
          </div>
        )}
      </header>
      )}
      <div className="st4-shell">
        <div className="st4-panel">
          <div className="st4-summary">
            {outlook ? <Button variant="secondary" className="st4-edit" icon={buttonIcons.edit} aria-label="Edit projection" onClick={() => setIncomeOpen(true)}>Edit</Button> : null}
            {scoped ? (
              <div className="fy-drop st4-scope" ref={menuRef}>
                <Button variant="secondary" iconOnly icon={buttonIcons.arrowDown} aria-label="Choose what net worth includes" aria-haspopup="listbox" aria-expanded={menuOpen} onClick={() => setMenuOpen((current) => !current)} />
                <DropMenu open={menuOpen}>
                  {WORTH_SCOPES.map(([on, label]) => (
                    <li key={label}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={on === invested}
                        onClick={() => {
                          setMenuOpen(false);
                          if (on === invested) {return;}
                          setWorthWithInvestments(on);
                          setInvested(on);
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
            ) : null}
            <p>{outlook ? "Projected net worth" : wealth ? "Net worth" : "Total spending"} · {caption}{tabbed && !outlook && detail ? ` · ${detail}${withInvestments ? " and investments" : ""}` : ""}</p>
            <div className="st4-amount">
              <p className="st4-value">
                <CopyAmount odometer={wealth} intro={wealth && intro}>{wealth ? (useWorth ? formatRupiah(latest) : formatSignedRupiah(latest)) : formatRupiah(latest)}</CopyAmount>
              </p>
              {percent == null ? null : (
                <Pill key={`${rose ? "down" : "up"}-${Math.abs(percent).toFixed(2)}`} tone={rose ? "negative" : "positive"}>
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
            <div className="st4-plot">
            <div
              className="st4-stage"
              ref={plotRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => {
                if (!dragRef.current) {setHover(null);}
              }}
            >
              <svg key={ahead ? "outlook" : wealth ? `${range}-${withInvestments}` : "spend"} onAnimationEnd={() => setRedraw(false)} className={wealth && (drawing || redraw) && plotWidth > 0 ? "st4-svg is-draw" : "st4-svg"} viewBox={`0 0 ${width} ${plotH}`} width={width} height={plotH} role="img" aria-label={outlook ? `Net worth, last 6 months and projected to ${byLabel}` : wealth ? "Net worth over time" : "Spending over time"}>
                <defs>
                  <pattern id={dotId} patternUnits="userSpaceOnUse" width="5" height="5">
                    <rect width="5" height="5" fill={line} opacity="0.16" />
                    <circle cx="2.5" cy="2.5" r="1" fill={line} />
                  </pattern>
                  <linearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="white" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="white" stopOpacity="0" />
                  </linearGradient>
                  <mask id={maskId} maskContentUnits="objectBoundingBox">
                    <rect width="1" height="1" fill={`url(#${fadeId})`} />
                  </mask>
                  <linearGradient id={strokeId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={line} stopOpacity="0.4" />
                    <stop offset="100%" stopColor={line} stopOpacity="1" />
                  </linearGradient>
                  <clipPath id={`${areaId}-past`}><rect x="-4" y="-8" width={todayX + 4} height={plotH + 16} /></clipPath>
                  <clipPath id={`${areaId}-next`}><rect x={todayX} y="-8" width={Math.max(0, width - todayX) + 4} height={plotH + 16} /></clipPath>
                </defs>
                <g clipPath={outlook ? `url(#${areaId}-past)` : undefined}>
                  <path className="st4-area" d={area} fill={`url(#${dotId})`} mask={`url(#${maskId})`} />
                  <path className="st4-stroke" d={stroke} stroke={`url(#${strokeId})`} />
                </g>
                {outlook ? (
                  <path className="st4-stroke is-projected" d={stroke} stroke={line} clipPath={`url(#${areaId}-next)`} />
                ) : null}
              </svg>
              {active && activeCoord ? (
                <>
                  <span className="st4-guide" style={{ left: `${(activeCoord.x / width) * 100}%` }} />
                  <span
                    className={["st4-pin", activeCoord.y < 88 ? "is-below" : "", activeCoord.x < 120 ? "is-start" : "", activeCoord.x > width - 120 ? "is-end" : ""].filter(Boolean).join(" ")}
                    style={{ left: `${(activeCoord.x / width) * 100}%`, top: `${(activeCoord.y / plotH) * 100}%` }}
                  >
                    <span className="st4-dot" style={{ background: line }} />
                    <span className="st4-pop">
                      <span className="st4-when">{tipDate(active, ahead ? "1Y" : range)}{active.projected ? " · projected" : ""}</span>
                      <span className="st4-pop-row">
                        <span className="st4-swatch" style={{ background: line }} />
                        <span>{wealth ? "Net worth" : "Spending"}</span>
                        <CopyAmount>{wealth ? (useWorth ? formatRupiah(active.value) : formatSignedRupiah(active.value)) : formatRupiah(active.value)}</CopyAmount>
                      </span>
                      {wealth && nodeStep ? (
                        <span className={nodeStep.delta < 0 ? "st4-pop-change is-down" : "st4-pop-change"}>
                          <CopyAmount>{formatSignedRupiah(nodeStep.delta)}</CopyAmount>
                          {nodeStep.percent == null ? null : (
                            <span>{`${nodeStep.delta > 0 ? "+" : ""}${nodeStep.percent.toFixed(2)}%`}</span>
                          )}
                        </span>
                      ) : null}
                      {active.projected ? (
                        <>
                          <span className="st4-pop-row"><span>Salary</span><CopyAmount>{formatRupiah(active.salary)}</CopyAmount></span>
                          {active.extras.map((item, index) => (
                            <span className="st4-pop-row" key={index}><span>{item.name}</span><CopyAmount>{formatRupiah(item.amount)}</CopyAmount></span>
                          ))}
                          <span className="st4-pop-row"><span>Expenses</span><CopyAmount>{formatRupiah(active.expenses)}</CopyAmount></span>
                          {active.planned.map((item, index) => (
                            <span className="st4-pop-row" key={index}><span>{item.name}</span><CopyAmount>{formatRupiah(item.amount)}</CopyAmount></span>
                          ))}
                        </>
                      ) : null}
                    </span>
                  </span>
                </>
              ) : null}
            </div>
            <div className="st4-axis">
              {labels.map((item) => {
                const edge = segment(item.index, points.length, slot);
                const pct = ((edge.left + edge.right) / 2 / width) * 100;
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
          {outlook ? (
            <div className="st4-basis">
              <p>
                Projection uses {income === null ? "your typical salary and " : "the salary you set and "}
                {typeof outlook.expenseBasis === "number" ? "the expenses you set." : outlook.expenseBasis === "planned" ? "your planned expenses." : `your ${outlook.expenseMonths}-month average expenses.`}
              </p>
            </div>
          ) : wealth ? (
            <div className="st4-ranges" role="group" aria-label="Range" ref={rangesRef}>
              {rangePill ? <span className="st4-range-pill" style={{ width: rangePill.width, transform: `translateX(${rangePill.x}px)` }} /> : null}
              {RANGES.filter(([id]) => id !== "Custom").map(([id]) => (
                <button key={id} type="button" className={id === range ? "is-on" : undefined} aria-pressed={id === range} onClick={() => setRange(id)}>
                  {id}
                </button>
              ))}
            </div>
          ) : null}
          {tabbed ? <Legend key={`${view}-${withInvestments}`} items={outlook ? outlookLegend(outlook) : accountLegend(withInvestments ? [...wallets, { name: "Investments", balance: holdings.get(isoDate(focus)), color: "var(--blue-60)" }] : wallets)} label={outlook ? "What the projection counts" : withInvestments ? "Accounts and investments" : "Accounts"} /> : null}
        </div>
      </div>
      {incomeOpen && outlook ? (
        <IncomeCard
          income={income}
          extras={extras}
          median={outlook.medianIncome}
          months={outlook.incomeMonths}
          expenseBasis={expenseBasis}
          planned={outlook.plannedExpenses}
          averages={outlook.averages}
          onClose={() => setIncomeOpen(false)}
          onExtras={(next) => { setProjectedExtras(next); setExtras(next); }}
          onSave={(amount, basis) => {
            setProjectedIncome(amount);
            setIncome(amount);
            setProjectedExpenses(basis);
            setExpenseBasis(basis);
          }}
        />
      ) : null}
      {wealth || !picked ? null : (
        <footer className="st4-foot">
          {footChange == null ? <Pill>—</Pill> : (
            <Pill tone={footRose ? "negative" : "positive"}>
              <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: footRose ? buttonIcons.trendUp : buttonIcons.trendDown }} />
              {`${Math.abs(Math.round(footChange * 100))}%`}
            </Pill>
          )}
          <p>
            {`Spending in ${picked.weekday || picked.label}`}
            <span><CopyAmount>{formatRupiah(picked.value)}</CopyAmount></span>
          </p>
        </footer>
      )}
    </article>
  );
}
