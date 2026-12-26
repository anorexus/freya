import { useId, useLayoutEffect, useRef, useState } from "react";
import { arrowLeft, savings as investIcon, scopeSvg } from "../assets/iconography/index.js";
import { investmentSeries, seriesChange, tradeAmount } from "../../../src/data/investments.ts";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { startSwipeBack } from "../swipeBack.js";
import { assetMark } from "./assetMark.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { columns, Legend, segment } from "./TrendCardV4.jsx";
import "./Dashboard.css";
import "./Accounts.css";
import "./Planner.css";
import "./TransactionListCard.css";
import "./InvestmentsPage.css";

export const TYPES = [
  { id: "Stocks", color: "var(--blue-60)" },
  { id: "Crypto", color: "var(--purple-40)" },
  { id: "Mutual funds", color: "var(--orange-80)" },
  { id: "Gold", color: "var(--yellow-70)" },
];
const TABS = ["All", ...TYPES.map((type) => type.id)];
const RANGES = [["1D", 1, "Since yesterday"], ["7D", 7, "Last 7 days"], ["1M", 30, "Last 30 days"], ["3M", 91, "Last 3 months"], ["6M", 182, "Last 6 months"], ["1Y", 364, "Last 12 months"], ["All", 0, "All time"]];

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

/** Today where the user is, as in the sheet. */
function todayKey() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function dayLabel(date, options) {
  return new Date(date).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
}

/** Where the moving pill of a button group sits. */
function useOnPill(boxRef, selector, key) {
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const place = () => {
      const on = box.querySelector(selector);
      setPill(on ? { width: on.offsetWidth, transform: `translateX(${on.offsetLeft}px)` } : null);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    return () => observer.disconnect();
  }, [boxRef, selector, key]);
  return pill;
}

function tone(amount) {
  return Math.round(amount) > 0 ? "is-up" : Math.round(amount) < 0 ? "is-down" : "";
}

function percentOf(gain, cost) {
  return cost ? `${gain > 0 ? "+" : ""}${((gain / cost) * 100).toFixed(1)}%` : "";
}

function units(count) {
  return count.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

/** The trend chart at rest: same dots and line, flat and grey. */
function EmptyChart({ note }) {
  const uid = useId().replaceAll(":", "");
  return (
    <div className="st4-chart">
      <div className="st4-plot">
        <div className="st4-stage inv-stage">
          <svg className="st4-svg is-draw" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-line`} x1="0" x2="1" y1="0" y2="0" gradientUnits="objectBoundingBox">
                <stop offset="0%" stopColor="var(--fill-quaternary)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--fill-quaternary)" />
              </linearGradient>
            </defs>
            <rect x="0" y="49.5" width="100" height="1" fill={`url(#${uid}-line)`} />
          </svg>
          <span className="inv-dots" aria-hidden="true" />
          <p className="inv-note">{note}</p>
        </div>
      </div>
    </div>
  );
}

/** Value as the green line of the net worth card, money put in minus money taken out as the thin grey one. */
function PriceChart({ points: series }) {
  // Once more came out than went in, none of the capital is left in, so the line rests at zero.
  const points = series.map((point) => ({ ...point, invested: Math.max(0, point.paid) }));
  const uid = useId().replaceAll(":", "");
  const ref = useRef(null);
  const drag = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const width = Math.max(size.width, 240);
  const height = Math.max(size.height, 1);
  const levels = points.flatMap((point) => [point.value, point.invested]);
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  const pad = Math.max(high - low, 1) * 0.18;
  const yOf = (value) => ((high + pad - value) / (high - low + 2 * pad)) * (height - 8) + 4;
  const slot = width / points.length;
  const xOf = (index) => {
    const { left, right } = segment(index, points.length, slot);
    return (left + right) / 2;
  };
  const value = columns(points.map((point) => ({ y: yOf(point.value) })), slot, height);
  const paid = columns(points.map((point) => ({ y: yOf(point.invested) })), slot, height);
  const last = points.length - 1;
  const paidEnd = yOf(points[last].invested);
  const ticks = Math.min(last, width < 500 && last !== 7 ? 4 : 6);
  const active = hover === null ? null : points[Math.min(hover, last)];
  const before = hover ? points[hover - 1] : null;
  const step = active && before ? active.value - active.paid - before.value + before.paid : null;

  function pointAt(clientX) {
    const box = ref.current.getBoundingClientRect();
    setHover(Math.max(0, Math.min(last, Math.floor(((clientX - box.left) / box.width) * points.length))));
  }
  function release(event) {
    drag.current = false;
    if (event.pointerType !== "mouse") {setHover(null);}
  }

  return (
    <div className="st4-chart">
      <div className="st4-plot">
        <div
          className="st4-stage"
          ref={ref}
          tabIndex={0}
          role="group"
          aria-label="Value over time. Use the left and right arrow keys to read each day."
          onPointerDown={(event) => {
            drag.current = true;
            pointAt(event.clientX);
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
          }}
          onPointerMove={(event) => { if (event.pointerType === "mouse" || drag.current) {pointAt(event.clientX);} }}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={() => { if (!drag.current) {setHover(null);} }}
          onBlur={() => setHover(null)}
          onKeyDown={(event) => {
            const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!by) {return;}
            event.preventDefault();
            setHover(hover === null ? last : Math.max(0, Math.min(last, hover + by)));
          }}
        >
          <svg className={size.width ? "st4-svg is-draw" : "st4-svg"} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <defs>
              <pattern id={`${uid}-dots`} patternUnits="userSpaceOnUse" width="5" height="5">
                <rect width="5" height="5" fill="var(--fill-positive)" opacity="0.16" />
                <circle cx="2.5" cy="2.5" r="1" fill="var(--fill-positive)" />
              </pattern>
              <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="white" stopOpacity="0.72" />
                <stop offset="100%" stopColor="white" stopOpacity="0" />
              </linearGradient>
              <mask id={`${uid}-mask`} maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill={`url(#${uid}-fade)`} /></mask>
              <linearGradient id={`${uid}-stroke`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={width} y2="0">
                <stop offset="0%" stopColor="var(--fill-positive)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--fill-positive)" />
              </linearGradient>
            </defs>
            <path d={value.area} fill={`url(#${uid}-dots)`} mask={`url(#${uid}-mask)`} />
            <path className="inv-paid" d={paid.stroke} />
            <path className="st4-stroke" d={value.stroke} stroke={`url(#${uid}-stroke)`} />
            <text className="inv-paid-label" x={width - 4} y={points[last].value >= points[last].invested ? Math.min(paidEnd + 16, height - 4) : Math.max(paidEnd - 8, 12)} textAnchor="end">Invested</text>
          </svg>
          {active ? (
            <span aria-live="polite">
              <span className="st4-guide" style={{ left: `${(xOf(hover) / width) * 100}%` }} />
              <span
                className={["st4-pin", yOf(active.value) < 110 ? "is-below" : "", xOf(hover) < 120 ? "is-start" : "", xOf(hover) > width - 120 ? "is-end" : ""].filter(Boolean).join(" ")}
                style={{ left: `${(xOf(hover) / width) * 100}%`, top: `${(yOf(active.value) / height) * 100}%` }}
              >
                <span className="st4-dot" style={{ background: "var(--fill-positive)" }} />
                <span className="st4-pop">
                  <span className="st4-when">{dayLabel(active.date, { day: "numeric", month: "short", year: "numeric" })}</span>
                  <span className="st4-pop-row"><span className="st4-swatch" style={{ background: "var(--fill-positive)" }} /><span>Value</span><CopyAmount>{formatRupiah(active.value)}</CopyAmount></span>
                  <span className="st4-pop-row"><span className="st4-swatch" style={{ background: "var(--neutral-60)" }} /><span>Invested</span><CopyAmount>{formatRupiah(active.invested)}</CopyAmount></span>
                  {step === null ? null : <span className={step < 0 ? "st4-pop-change is-down" : "st4-pop-change"}><CopyAmount>{formatSignedRupiah(step)}</CopyAmount><span>that day</span></span>}
                </span>
              </span>
            </span>
          ) : null}
        </div>
        <div className="st4-axis" aria-hidden="true">
          {Array.from({ length: ticks + 1 }, (_, tick) => {
            const index = Math.round((tick / ticks) * last);
            const options = last === 7 ? { weekday: "short" } : last > 366 ? { month: "short", year: "numeric" } : last > 100 ? { month: "short" } : { day: "numeric", month: "short" };
            return <span key={tick} style={{ left: `${(xOf(index) / width) * 100}%`, transform: `translateX(${tick === 0 ? "0" : tick === ticks ? "-100%" : "-50%"})` }}>{dayLabel(points[index].date, options)}</span>;
          })}
        </div>
      </div>
    </div>
  );
}

function Gain({ amount, note }) {
  return (
    <span className={`inv-gain ${tone(amount)}`}>
      <CopyAmount>{formatSignedRupiah(amount)}</CopyAmount>
      {note ? ` (${note})` : ""}
    </span>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const TRADE_NAMES = { BUY: "Buy", SELL: "Sell", DIVIDEND: "Dividend", MOVE_IN: "Moved in", MOVE_OUT: "Moved out", SWAP: "Swap result" };

/** The icon container of the transaction list, in the logo's color. An asset without a logo gets its category's color. */
export function AssetMark({ row }) {
  const uid = useId().replaceAll(":", "");
  const logo = assetMark(row.asset);
  if (logo) {return <span className="tx-mark inv-mark" style={{ "--tx": logo.color }}><img src={logo.url} alt="" draggable={false} /></span>;}
  const color = TYPES.find((type) => type.id === row.category)?.color ?? "var(--typography-body)";
  return <span className="tx-mark inv-mark" style={{ "--tx": color, color }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(investIcon.replaceAll("#E8E8E8", "currentColor").replaceAll('stop-color="white"', 'stop-color="currentColor"'), uid) }} />;
}

/** A row that unfolds into the trades of its position, newest first. */
function AssetRow({ row, trades, children }) {
  const uid = useId().replaceAll(":", "");
  const [open, setOpen] = useState(false);
  const mine = trades.filter((trade) => trade.id === row.id).reverse();
  return (
    <li className={open ? "inv-asset is-open" : "inv-asset"}>
      {/* The button's click bubbles up here, so the whole row toggles once. */}
      <div className="inv-asset-head" onClick={() => setOpen((on) => !on)}>
        <AssetMark row={row} />
        <span className="acct-copy">
          <button type="button" className="acct-name inv-toggle" aria-expanded={open} aria-controls={`${uid}-history`}>
            {row.asset}
            <span className="inv-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(buttonIcons.arrowDown, `${uid}-chevron`) }} />
          </button>
          <span className="acct-type">{row.app}</span>
        </span>
        {children}
      </div>
      <div className="inv-fold" id={`${uid}-history`} inert={!open}>
        <div>
          {mine.length ? (
            <ol className="inv-history" aria-label={`${row.asset} history`}>
              {mine.map((trade, index) => (
                <li key={index}>
                  <span className="acct-copy">
                    <span className="inv-trade">{TRADE_NAMES[trade.type] ?? trade.type}</span>
                    <span className="inv-from">{dayLabel(trade.date, { day: "numeric", month: "short", year: "numeric" })}</span>
                  </span>
                  <span className="inv-value">
                    <span className="inv-trade"><CopyAmount>{trade.type === "SWAP" ? formatSignedRupiah(trade.gain) : formatRupiah(tradeAmount(trade))}</CopyAmount></span>
                    {trade.units ? <span className="inv-from">{`${units(Math.abs(trade.units))} × ${formatRupiah(tradeAmount(trade) / Math.abs(trade.units))}`}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="inv-history inv-from">No history recorded</p>}
        </div>
      </div>
    </li>
  );
}

function HoldingRow({ row, trades }) {
  const fund = row.category === "Mutual funds";
  return (
    <AssetRow row={row} trades={trades}>
      <dl className="inv-facts">
        <Fact label={{ Stocks: "Shares", Crypto: "Coins", Gold: "Grams" }[row.category] ?? "Units"}>{units(row.units)}</Fact>
        <Fact label={fund ? "Average NAV" : "Average price"}><CopyAmount>{formatRupiah(row.cost / row.units)}</CopyAmount></Fact>
        <Fact label={fund ? "Last NAV" : "Last price"}>{row.price ? <CopyAmount>{formatRupiah(row.price)}</CopyAmount> : "No price"}</Fact>
      </dl>
      <span className="inv-value">
        <span className="acct-balance"><CopyAmount>{formatRupiah(row.value)}</CopyAmount></span>
        <Gain amount={row.gainHeld} note={percentOf(row.gainHeld, row.cost)} />
      </span>
    </AssetRow>
  );
}

/** `investments` comes from the ledger's investment tabs, which the app never writes. */
export function InvestmentsPage({ investments, initialTab = "All", onBack, syncedLabel, onSync, syncDisabled = false }) {
  const uid = useId().replaceAll(":", "");
  const [tab, setTab] = useState(initialTab);
  const [range, setRange] = useState("1M");
  const tabsRef = useRef(null);
  const rangesRef = useRef(null);
  const tabPill = useOnPill(tabsRef, ".is-on", tab);

  const rows = investments.positions.filter((row) => tab === "All" || row.category === tab);
  const held = rows.filter((row) => row.units > 0).sort((a, b) => b.value - a.value);
  const earned = rows.filter((row) => row.gainSold || row.dividends);
  const value = sum(rows, "value");
  const gainHeld = sum(rows, "gainHeld");
  const gainSold = sum(rows, "gainSold");
  const dividends = sum(rows, "dividends");
  const gain = gainHeld + gainSold + dividends;
  const today = todayKey();
  // One missing price would draw its position flat at cost, so the line waits until every holding has one.
  const charted = held.length > 0 && held.every((row) => investments.prices.has(row.asset));
  const [, back, caption] = RANGES.find(([id]) => id === range);
  // Trades come oldest first, so "All" starts at the first one of this tab.
  const start = investments.trades.find((trade) => rows.some((row) => row.id === trade.id))?.date ?? today;
  const days = back || Math.max(1, Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000));
  const points = charted ? investmentSeries(investments, rows, today, days) : null;
  // Over all time, the change is the total gain shown below it.
  const moved = points && back ? seriesChange(points) : null;
  const rangePill = useOnPill(rangesRef, ".is-on", `${range}-${charted}`);
  const colorOf = (category) => TYPES.find((type) => type.id === category)?.color;
  const share = (amount) => `${value ? ((amount / value) * 100).toFixed(1) : "0.0"}%`;
  const legend = tab === "All"
    ? TYPES.map((type) => ({ name: type.id, color: type.color, amount: sum(held.filter((row) => row.category === type.id), "value") })).filter((item) => item.amount)
    : held.map((row) => ({ name: row.asset, color: colorOf(row.category), amount: row.value }));
  const items = legend.length ? legend.map((item) => ({ ...item, note: share(item.amount) })) : [{ name: tab === "All" ? "Investments" : tab, color: "var(--fill-quaternary)", amount: 0, note: "0.0%" }];

  return (
    <main className="dash is-investments" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${uid}-back`) }} />
            </button>
          ) : null}
          Investments
        </h1>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
        </div>
      </header>
      <div className="dash-content">
            <article className="st4 is-tabbed">
              <header className="spend-head st4-tabhead">
                <div className="spend-tabs" role="group" aria-label="Investment type" ref={tabsRef}>
                  {tabPill ? <span className="spend-tab-pill" style={tabPill} /> : null}
                  {TABS.map((id) => (
                    <Button key={id} variant="secondary" aria-pressed={id === tab} className={id === tab ? "spend-tab is-on" : "spend-tab"} onClick={() => setTab(id)}>{id}</Button>
                  ))}
                </div>
              </header>
              <div className="st4-shell">
                <div className="st4-panel">
                  <div className="st4-summary">
                    <p>{held.length ? `Total value${points ? ` · ${caption}` : ""}` : `No ${tab === "All" ? "investments" : tab.toLowerCase()} held now`}</p>
                    <div className="st4-amount">
                      <p className="st4-value"><CopyAmount odometer>{formatRupiah(value)}</CopyAmount></p>
                      {moved?.percent == null ? null : (
                        <Pill key={`${tab}-${range}`} tone={moved.change < 0 ? "negative" : "positive"}>
                          <span className="pill-arrow" dangerouslySetInnerHTML={{ __html: moved.change < 0 ? buttonIcons.trendDown : buttonIcons.trendUp }} />
                          {`${Math.abs(moved.percent).toFixed(2)}%`}
                        </Pill>
                      )}
                    </div>
                    <div className="inv-changes">
                      {moved ? (
                        <p className={moved.change < 0 ? "st4-change is-down" : "st4-change"}>
                          <span>Changes</span>
                          <CopyAmount>{formatSignedRupiah(moved.change)}</CopyAmount>
                        </p>
                      ) : null}
                      <p className={gain < 0 ? "st4-change is-down" : "st4-change"}>
                        <span>Total gain</span>
                        <CopyAmount>{formatSignedRupiah(gain)}</CopyAmount>
                      </p>
                    </div>
                    <dl className="inv-facts inv-split">
                      <Fact label="On holdings"><Gain amount={gainHeld} /></Fact>
                      <Fact label="From sales"><Gain amount={gainSold} /></Fact>
                      <Fact label="Dividends"><Gain amount={dividends} /></Fact>
                    </dl>
                  </div>
                  {points ? <PriceChart key={`${tab}-${range}`} points={points} /> : <EmptyChart note={held.length ? "No price history yet" : "Nothing held now"} />}
                  <div className="st4-ranges" role="group" aria-label="Range" ref={rangesRef}>
                    {rangePill ? <span className="st4-range-pill" style={rangePill} /> : null}
                    {RANGES.map(([id]) => <button key={id} type="button" className={points && id === range ? "is-on" : undefined} aria-pressed={id === range} disabled={!points} onClick={() => setRange(id)}>{id}</button>)}
                  </div>
                  <Legend key={tab} items={items} label="Split" />
                </div>
              </div>
            </article>
            <div className="inv-lists" key={tab}>
              {TYPES.map((type) => {
                const list = held.filter((row) => row.category === type.id);
                if (!list.length) {return null;}
                return (
                  <article className="acct-card" key={type.id}>
                    <header className="acct-head inv-head">
                      <h2><span className="inv-key" style={{ background: type.color }} />{type.id}</h2>
                      <span className="acct-balance"><CopyAmount>{formatRupiah(sum(list, "value"))}</CopyAmount></span>
                    </header>
                    <ul className="acct-rows inv-rows">{list.map((row) => <HoldingRow key={`${row.asset}-${row.app}`} row={row} trades={investments.trades} />)}</ul>
                  </article>
                );
              })}
              {earned.length ? (
                <article className="acct-card">
                  <header className="acct-head"><h2>Sales and dividends</h2></header>
                  <ul className="acct-rows inv-rows">
                    {earned.map((row) => (
                      <AssetRow key={`${row.asset}-${row.app}`} row={row} trades={investments.trades}>
                        <span className="inv-value">
                          <span className={`acct-balance ${tone(row.gainSold + row.dividends)}`}><CopyAmount>{formatSignedRupiah(row.gainSold + row.dividends)}</CopyAmount></span>
                          <span className="inv-from">{!row.dividends ? "Sales" : row.gainSold ? "Sales and dividends" : "Dividends"}</span>
                        </span>
                      </AssetRow>
                    ))}
                  </ul>
                </article>
              ) : null}
            </div>
      </div>
    </main>
  );
}
