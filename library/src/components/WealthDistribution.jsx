import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { formatShare } from "../expense.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { utcDay } from "../period.js";
import { formatCompactRupiah } from "../trend.js";
import { accountMarkSvg } from "./accountMark.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { useFirstDraw } from "../firstDraw.js";
import { annulus, donutArcs, fitPieAmount, gaugeTip, PIE_DRAW_MS, ring, useResetPresence, wedge } from "./SpendingCard.jsx";
import "./SpendingCard.css";
import "./TransactionListCard.css";

const VIEWS = [
  { id: "accounts", label: "Liquidity" },
  { id: "networth", label: "Debt" },
];
const DEBT_ARC = "var(--fill-positive)";

function sliceId(id) {
  return String(id).replaceAll(/[^\w-]+/g, "-");
}

function isCredit(account) {
  return String(account.type || "").toLowerCase().includes("credit");
}

function amountOf(row) {
  const signed = typeof row.signed === "number" ? row.signed : Number(row.amount);
  return Number.isFinite(signed) ? Math.abs(signed) : 0;
}

function onOrBefore(row, through) {
  if (!through) {return true;}
  const date = row.date instanceof Date ? row.date : new Date(row.date);
  return !Number.isNaN(date.getTime()) && utcDay(date) <= utcDay(through);
}

/** Credit-card debt plus the Debt category not yet repaid. Debt Collection is money others pay back, so it never lowers it. */
function debtSlices(accounts, transactions, categories, through) {
  const cards = accounts
    .filter((account) => isCredit(account) && account.balance < 0)
    .map((account) => ({ ...account, balance: -account.balance }));
  let borrowed = 0;
  let repaid = 0;
  for (const row of transactions || []) {
    if (!onOrBefore(row, through)) {continue;}
    const name = row.category_l1 || "";
    if (name === "Debt") {borrowed += amountOf(row);}
    if (name === "Repayment") {repaid += amountOf(row);}
  }
  const category = Math.max(0, borrowed - repaid);
  const color = categories?.find((item) => item.l1 === "Debt")?.color || DEBT_ARC;
  const rows = category > 0
    ? [...cards, { id: "debt-category", name: "Debt", type: "Debt", balance: category, color, icon: "" }]
    : cards;
  return rows.sort((a, b) => b.balance - a.balance);
}

/** Outer ring: liquidity left after debt. Full with no debt, empty once debt reaches liquidity. */
function worthArcSweep(liquidity, debt, full) {
  const max = full ? Math.PI * 2 : Math.PI;
  if (liquidity <= 0 || debt >= liquidity) {return 0;}
  return ((liquidity - debt) / liquidity) * max;
}

const worthArcCheck = worthArcSweep(100, 25, true) === Math.PI * 1.5
  && worthArcSweep(100, 0, true) === Math.PI * 2
  && worthArcSweep(100, 140, true) === 0
  && worthArcSweep(0, 10, true) === 0;
if (!worthArcCheck) {throw new Error("net worth arc");}

const debtCheck = debtSlices(
  [{ id: "card", name: "Card", type: "Credit", balance: -40, color: "#111" }, { id: "cash", type: "Cash", balance: 100 }],
  [
    { category_l1: "Debt", signed: 25, date: new Date(2026, 0, 2) },
    { category_l1: "Repayment", signed: -10, date: new Date(2026, 0, 3) },
    { category_l1: "Debt Collection", signed: 7, date: new Date(2026, 0, 4) },
    { category_l1: "Debt", signed: 5, date: new Date(2026, 2, 1) },
  ],
  [{ l1: "Debt", color: "#4CAF50" }],
  new Date(2026, 0, 15),
);
if (debtCheck.length !== 2 || debtCheck[0].balance !== 40 || debtCheck[1].balance !== 15 || debtCheck[1].color !== "#4CAF50") {
  throw new Error("debt is card balance plus Debt category through the cutoff");
}

export function WealthDistribution({ accounts, cards = accounts, transactions = [], categories = [], through = null, onOpenWallet }) {
  const uid = useId().replaceAll(":", "");
  const [view, setView] = useState("accounts");
  const tabsRef = useRef(null);
  const [tabPill, setTabPill] = useState(null);
  const [pieWidth, setPieWidth] = useState(0);
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(width < 1024px)").matches);
  const [detailsOpen, setDetailsOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(width < 1024px)");
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const compact = phone;
  const net = view === "networth";
  const owed = debtSlices(cards, transactions, categories, through);
  const source = net ? owed : accounts;
  const slices = [...source].sort((a, b) => b.balance - a.balance);
  const drawn = slices.filter((account) => account.balance > 0);
  const total = drawn.reduce((sum, account) => sum + account.balance, 0);
  const donut = donutArcs(drawn.map((account) => account.balance), !compact);
  const arcs = donut.arcs.map((arc, index) => ({ ...drawn[index], ...arc }));
  const legend = drawn.length ? arcs : slices.map((account) => ({ ...account, share: 0 }));
  const cardRef = useRef(null);
  const pieRef = useRef(null);
  const gaugeKey = `${view}|${compact ? "half" : "full"}|${drawn.map((account) => `${account.id}:${account.balance}`).join("|")}`;
  const drawing = useFirstDraw("wealth-pie");
  const [intro] = useState(drawing);
  const gaugeRef = useRef(drawing ? 0 : 1);
  const paintGauge = useRef(() => {});
  const band = net ? (8 * 416) / (pieWidth || 240) : 0;
  const shape = ring(!compact, Math.min(band * 2, 88), net ? 0.75 : 1);
  const debtShape = { cx: 208, cy: shape.cy, outer: 200, inner: Math.max(1, 200 - band) };
  const liquidity = accounts.reduce((sum, account) => sum + (account.balance > 0 ? account.balance : 0), 0);
  const debt = owed.reduce((sum, account) => sum + account.balance, 0);
  const arcStart = compact ? Math.PI : Math.PI / 2;
  const arcSweep = worthArcSweep(liquidity, debt, !compact);
  paintGauge.current = () => {
    const svg = pieRef.current?.querySelector("svg");
    if (!svg) {return;}
    const progress = gaugeRef.current;
    svg.querySelectorAll("[data-gauge]").forEach((node) => {
      const start = Number(node.dataset.start);
      const end = Number(node.dataset.end);
      const tip = gaugeTip(start, end, Number(node.dataset.origin), Number(node.dataset.sweep), progress);
      if (tip == null) {
        node.setAttribute("d", "");
        return;
      }
      if (node.dataset.debt === "1" && !compact && progress >= 1 && arcSweep >= Math.PI * 2) {
        node.setAttribute("d", annulus(debtShape));
        return;
      }
      node.setAttribute("d", wedge(start, tip, node.dataset.debt === "1" ? debtShape : shape));
    });
  };
  useLayoutEffect(() => {
    const el = pieRef.current;
    if (!el) {return undefined;}
    const measure = () => {
      const width = el.clientWidth;
      if (width > 0) {setPieWidth(width);}
      fitPieAmount(el);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    paintGauge.current();
    const root = tabsRef.current;
    const on = root?.querySelector(".spend-tab.is-on");
    if (!root || !on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setTabPill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });
  useEffect(() => {
    if (!drawing) {
      gaugeRef.current = 1;
      paintGauge.current();
      return undefined;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now) => {
      const t = Math.min(1, (now - started) / PIE_DRAW_MS);
      gaugeRef.current = 1 - (1 - t) ** 3;
      paintGauge.current();
      if (t < 1) {frame = requestAnimationFrame(tick);}
    };
    gaugeRef.current = 0;
    paintGauge.current();
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [gaugeKey, drawing]);
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);
  const [netOn, setNetOn] = useState(false);
  function resetChart() {
    setPinned(null);
    setHover(null);
    setNetOn(false);
  }
  function showNetWorth() {
    setPinned(null);
    setHover(null);
    setNetOn(true);
  }
  const resetState = useResetPresence(Boolean(pinned || netOn));
  const shown = netOn
    ? null
    : pinned
      ? (legend.find((arc) => arc.id === pinned) ?? null)
      : (arcs.find((arc) => arc.id === hover) ?? null);
  const netWorth = liquidity - debt;
  const worthDate = through instanceof Date ? through : through ? new Date(through) : new Date();
  const worthNow = new Date();
  const worthLabel = worthDate.getFullYear() === worthNow.getFullYear() && worthDate.getMonth() === worthNow.getMonth()
    ? "Net worth this month"
    : `Net worth ${worthDate.toLocaleDateString("en-GB", { month: "long" })}`;
  const centerAmount = netOn
    ? formatSignedRupiah(netWorth)
    : formatRupiah(shown ? shown.balance : (net ? debt : total));
  const restingAmount = netOn || pinned ? centerAmount : formatRupiah(net ? debt : total);
  useLayoutEffect(() => {
    fitPieAmount(pieRef.current);
  }, [centerAmount, pieWidth]);
  const lead = slices[0] ?? null;
  const leadMark = lead ? accountMarkSvg(lead.icon, lead.id, `${uid}-lead`) : "";

  return (
    <article
      ref={cardRef}
      className={["spend-card is-landscape wealth-dist", compact ? "is-phone" : "", compact && !detailsOpen ? "is-collapsed" : ""].filter(Boolean).join(" ")}
      onPointerLeave={() => setHover(null)}
    >
      <header className="spend-head">
        <div className="spend-tabs" role="tablist" aria-label="Wealth view" ref={tabsRef}>
          {tabPill ? <span className="spend-tab-pill" style={{ width: tabPill.width, transform: `translateX(${tabPill.x}px)` }} /> : null}
          {VIEWS.map((item, index) => (
            <Button
              key={item.id}
              variant="secondary"
              role="tab"
              tabIndex={view === item.id ? 0 : -1}
              aria-selected={view === item.id}
              className={view === item.id ? "spend-tab is-on" : "spend-tab"}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {return;}
                event.preventDefault();
                const next = (index + (event.key === "ArrowRight" ? 1 : VIEWS.length - 1)) % VIEWS.length;
                setView(VIEWS[next].id);
                setPinned(null);
                setHover(null);
                setNetOn(false);
                event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
              }}
              onClick={() => {
                setView(item.id);
                setPinned(null);
                setHover(null);
                setNetOn(false);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </header>
      <div className="spend-inner">
        <div className="spend-body">
          {resetState ? (
            <Button
              variant="secondary"
              icon={buttonIcons.back}
              iconOnly
              className="spend-reset"
              data-state={resetState}
              aria-label="Back"
              onClick={resetChart}
            />
          ) : null}
          <div className="spend-chart">
            <div className="spend-pie" ref={pieRef}>
              <svg viewBox={donut.viewBox} role="img" aria-label={net ? `Net worth, debt ${formatRupiah(debt)} of ${formatRupiah(liquidity)} liquidity` : `Total liquidity, ${formatRupiah(total)}`}>
                <defs>
                  {arcs.map((slice) => {
                    const gid = sliceId(slice.id);
                    const fade = donut.sweep > 4 ? 416 : 208;
                    return (
                      <g key={slice.id}>
                        <linearGradient id={`wealth-fill-${uid}-${gid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={fade}>
                          <stop offset="0" stopColor={slice.color} stopOpacity="0.48" />
                          <stop offset="1" stopColor={slice.color} stopOpacity="0.08" />
                        </linearGradient>
                        <linearGradient id={`wealth-stroke-${uid}-${gid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={fade}>
                          <stop offset="0" stopColor={slice.color} stopOpacity="0.04" />
                          <stop offset="1" stopColor={slice.color} stopOpacity="0.72" />
                        </linearGradient>
                      </g>
                    );
                  })}
                  {net && band > 0 ? (
                    <g>
                      <linearGradient id={`wealth-debt-fill-${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={donut.sweep > 4 ? 416 : 208}>
                        <stop offset="0" stopColor={DEBT_ARC} stopOpacity="0.48" />
                        <stop offset="1" stopColor={DEBT_ARC} stopOpacity="0.08" />
                      </linearGradient>
                      <linearGradient id={`wealth-debt-stroke-${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={donut.sweep > 4 ? 416 : 208}>
                        <stop offset="0" stopColor={DEBT_ARC} stopOpacity="0.04" />
                        <stop offset="1" stopColor={DEBT_ARC} stopOpacity="0.72" />
                      </linearGradient>
                    </g>
                  ) : null}
                </defs>
                {arcs.length === 0 ? (
                  <path className="wealth-track" d={donut.track} />
                ) : null}
                {arcs.map((slice) => (
                  slice.d ? (
                    <path
                      key={slice.id}
                      className="spend-slice"
                      data-gauge=""
                      data-start={slice.start}
                      data-end={slice.end}
                      data-origin={donut.origin}
                      data-sweep={donut.sweep}
                      d=""
                      fill={`url(#wealth-fill-${uid}-${sliceId(slice.id)})`}
                      stroke={`url(#wealth-stroke-${uid}-${sliceId(slice.id)})`}
                      strokeWidth="1"
                      opacity={netOn || (shown && shown.id !== slice.id) ? 0.35 : 1}
                      role="button"
                      tabIndex={0}
                      aria-pressed={pinned === slice.id}
                      aria-label={`${slice.name}, ${formatShare(slice.share)}`}
                      onPointerEnter={() => {
                        if (!pinned && !netOn) {setHover(slice.id);}
                      }}
                      onClick={() => {
                        setNetOn(false);
                        if (pinned === slice.id) {resetChart(); return;}
                        setPinned(slice.id);
                        setHover(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") {return;}
                        event.preventDefault();
                        setNetOn(false);
                        if (pinned === slice.id) {resetChart(); return;}
                        setPinned(slice.id);
                        setHover(null);
                      }}
                    />
                  ) : null
                ))}
                {net && band > 0 && (liquidity > 0 || debt > 0) ? (
                  <circle className="spend-expense-track" cx="208" cy="208" r={200 - band / 2} strokeWidth={band} />
                ) : null}
                {net && band > 0 && arcSweep > 0 ? (
                  <path
                    className="spend-expense-ring"
                    data-gauge=""
                    data-debt="1"
                    data-start={arcStart}
                    data-end={arcStart - arcSweep}
                    data-origin={arcStart}
                    data-sweep={arcSweep || 1}
                    d=""
                    fill={`url(#wealth-debt-fill-${uid})`}
                    stroke={`url(#wealth-debt-stroke-${uid})`}
                    strokeWidth="1"
                    role="button"
                    tabIndex={0}
                    aria-pressed={netOn}
                    aria-label={`Net worth, ${formatSignedRupiah(netWorth)}`}
                    onClick={showNetWorth}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") {return;}
                      event.preventDefault();
                      showNetWorth();
                    }}
                  />
                ) : null}
              </svg>
              <p className="spend-total">
                <strong className={netOn ? (netWorth < 0 ? "is-deficit" : "is-surplus") : undefined}><CopyAmount odometer intro={intro} base={restingAmount}>{centerAmount}</CopyAmount></strong>
                <span>
                  {netOn ? worthLabel : shown ? `${shown.name} ${formatShare(shown.share)}` : net ? `${formatRupiah(netWorth)} left` : "Total liquidity"}
                </span>
              </p>
            </div>
          </div>
          {compact && !detailsOpen ? null : <div className="spend-rows">
            <div className="spend-biggest">
              <p>{net ? "Largest debt" : "Most balance"}</p>
              {lead ? (
                <button
                  type="button"
                  className="tx-row"
                  onPointerEnter={() => setHover(lead.id)}
                  onClick={() => {
                    setPinned(lead.id);
                    if (view === "accounts" || lead.id !== "debt-category") {onOpenWallet?.(lead.id);}
                  }}
                >
                  <div className="tx-main">
                    <span className="tx-mark" style={{ "--tx": lead.color }} dangerouslySetInnerHTML={leadMark ? { __html: leadMark } : undefined} />
                    <span className="tx-copy">
                      <span className="tx-title">
                        <span className="tx-name">{lead.name}</span>
                      </span>
                      {lead.type && lead.type !== lead.name ? (
                        <span className="tx-meta">
                          <span className="tx-date">{lead.type}</span>
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <span className="tx-side">
                    <span className="tx-figures">
                      <span className="tx-amount">{formatRupiah(lead.balance)}</span>
                    </span>
                  </span>
                </button>
              ) : (
                <p className="spend-biggest-empty">{net ? "No debt" : "No accounts yet"}</p>
              )}
            </div>
            <div className="spend-pages">
              {Array.from({ length: Math.ceil(legend.length / 2) }, (_, row) => (
                <div key={row}>
                  {row > 0 ? <div className="spend-rule" /> : null}
                  <div className="spend-pair">
                    {legend.slice(row * 2, row * 2 + 2).map((slice) => (
                      <button
                        key={slice.id}
                        type="button"
                        className={shown && shown.id !== slice.id ? "spend-row is-dim" : "spend-row"}
                        onPointerEnter={() => setHover(slice.id)}
                        aria-pressed={pinned === slice.id}
                        onClick={() => setPinned((current) => (current === slice.id ? null : slice.id))}
                      >
                        <span className="spend-dot" style={{ "--seg": slice.color }} />
                        <span className="spend-meta">
                          <span className="spend-name">{slice.name}</span>
                          <i />
                          <span className="spend-share">{formatShare(slice.share)}</span>
                        </span>
                        <span className="spend-amt">{formatCompactRupiah(slice.balance)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>}
        </div>
        {compact ? (
          <div className="spend-more-bar">
            <Button
              variant="nude"
              className="spend-more"
              icon={detailsOpen ? buttonIcons.arrowUp : buttonIcons.arrowDown}
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((open) => !open)}
            >
              {detailsOpen ? "See less" : "See more"}
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
