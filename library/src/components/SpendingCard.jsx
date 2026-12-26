import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { expenseBreakdown, formatShare, netting, subcategoryBreakdown, subcategoryName, transferInBreakdown } from "../expense.js";
import { useFirstDraw } from "../firstDraw.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { inLabeledMonth } from "../period.js";
import { startSwipeStep } from "../swipeBack.js";
import { formatCompactRupiah } from "../trend.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { categoryMark, categoryPaint, TransactionRow } from "./TransactionListCard.jsx";
import "./CashflowCard.css";
import "./ExpenseCard.css";
import "./SpendingCard.css";

const VIEWS = [
  { id: "expense", label: "Expense", icon: buttonIcons.expense },
  { id: "cashflow", label: "Cashflow", icon: buttonIcons.transfer },
];

const OTHERS = "#5D5D5F";
const PAGE = 8;
const GAP = 0.022;
const MIN_SPAN = 0.045;

function sliceSpans(amounts, sweep) {
  const count = amounts.length;
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const available = sweep - count * GAP;
  if (count === 0 || total <= 0 || available <= 0) {return amounts.map(() => 0);}
  const floor = Math.min(MIN_SPAN, available / count);
  const spans = amounts.map((amount) => (amount / total) * available);
  const frozen = Array(count).fill(false);
  for (let pass = 0; pass < count; pass += 1) {
    let deficit = 0;
    for (let index = 0; index < count; index += 1) {
      if (frozen[index] || spans[index] >= floor) {continue;}
      deficit += floor - spans[index];
      spans[index] = floor;
      frozen[index] = true;
    }
    if (deficit === 0) {break;}
    let flex = 0;
    for (let index = 0; index < count; index += 1) {if (!frozen[index]) flex += spans[index];}
    if (flex <= 0) {break;}
    for (let index = 0; index < count; index += 1) {
      if (!frozen[index]) {spans[index] -= deficit * (spans[index] / flex);}
    }
  }
  return spans;
}

const closed = sliceSpans([100, 1, 1, 1], Math.PI * 2);
const used = closed.reduce((sum, span) => sum + span, 0) + closed.length * GAP;
if (Math.abs(used - Math.PI * 2) > 1e-6 || closed.some((span) => span < MIN_SPAN - 1e-6)) {
  throw new Error("slice spans do not close the ring");
}

function sliceGlyph(slice, { drill, showFlow, incomeOpen, inbound, categories }) {
  if (slice.name === "Others") {return "expense";}
  if (showFlow && slice.name === "Income") {return "income";}
  if (showFlow && slice.name === "Expense") {return "expense";}
  const type = inbound.has(slice.name) ? "TRANSFER" : incomeOpen ? "INCOME" : "EXPENSE";
  return categoryPaint(drill || slice.name, categories, drill ? "EXPENSE" : type).icon;
}

if (sliceGlyph(
  { name: "Bills" },
  { drill: null, showFlow: false, incomeOpen: false, inbound: new Set(), categories: [{ type: "EXPENSE", l1: "Bills", icon: "bills", color: "#111" }] },
) !== "bills") {
  throw new Error("spend row uses the category icon");
}

function cashflowSlices(transactions, today, startDay) {
  let income = 0;
  let expense = 0;
  const settled = netting(transactions);
  transactions.forEach((row, index) => {
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime()) || !inLabeledMonth(date, today, startDay)) {return;}
    if (settled.type[index] === "INCOME") {income += settled.spend[index];}
    else if (settled.type[index] === "EXPENSE") {expense += settled.spend[index];}
  });
  return [
    { name: "Income", amount: income, color: "#4CAF50" },
    { name: "Expense", amount: expense, color: "#E91E63" },
  ].filter((slice) => slice.amount > 0).sort((left, right) => right.amount - left.amount);
}

const flowCheck = cashflowSlices(
  [
    { type: "INCOME", date: new Date(2026, 11, 2), amount: 20 },
    { type: "EXPENSE", date: new Date(2026, 11, 3), amount: 5 },
    { type: "TRANSFER", date: new Date(2026, 11, 3), amount: 100 },
  ],
  new Date(2026, 11, 9),
  1,
);
if (flowCheck.length !== 2 || flowCheck[0].name !== "Income" || flowCheck[0].amount !== 20 || flowCheck[1].amount !== 5) {
  throw new Error("cashflow slices");
}

/** Share of income kept. Null when there is no income to divide by. */
function savingsRate(income, expense) {
  if (!(income > 0)) {return null;}
  return (income - expense) / income;
}

if (savingsRate(20, 5) !== 0.75 || savingsRate(5, 20) !== -3 || savingsRate(0, 5) !== null) {
  throw new Error("savings rate");
}

/** How much of the expense ring to close. Full once expenses reach income. */
function expenseRing(income, expense) {
  if (income > 0) {return Math.min(1, expense / income);}
  return expense > 0 ? 1 : 0;
}

if (expenseRing(100, 50) !== 0.5 || expenseRing(100, 150) !== 1 || expenseRing(0, 10) !== 1 || expenseRing(0, 0) !== 0) {
  throw new Error("expense ring");
}

function biggestExpense(transactions, today, category, startDay, subcategory, type = "EXPENSE") {
  const settled = netting(transactions);
  let best = null;
  transactions.forEach((row, index) => {
    const amount = settled.spend[index];
    if (settled.type[index] !== type || !(amount > 0)) {return;}
    if (category && row.category_l1 !== category) {return;}
    if (subcategory && subcategoryName(category, row.category_l2) !== subcategory) {return;}
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime()) || !inLabeledMonth(date, today, startDay)) {return;}
    if (!best || amount > best.spent) {best = { ...row, spent: amount, shownType: settled.type[index] };}
  });
  return best;
}

const biggestRefund = biggestExpense(
  [
    { type: "EXPENSE", amount: 40, signed: -40, category_l1: "Travel", transaction_id: "hajj", date: new Date(2026, 11, 2) },
    { type: "INCOME", amount: 60, signed: 60, category_l1: "Refund", transaction_id: "hajj", date: new Date(2026, 11, 3) },
  ],
  new Date(2026, 11, 9),
  null,
  1,
  null,
  "INCOME",
);
if (biggestRefund?.category_l1 !== "Refund" || biggestRefund.spent !== 20) {throw new Error("biggest uses the net refund");}

function biggestTransferIn(transactions, today, category, startDay) {
  let best = null;
  transactions.forEach((row) => {
    if (row.type !== "TRANSFER") {return;}
    const signed = typeof row.signed === "number" ? row.signed : Number(row.amount);
    if (!(signed > 0)) {return;}
    if (category && row.category_l1 !== category) {return;}
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime()) || !inLabeledMonth(date, today, startDay)) {return;}
    if (!best || signed > best.spent) {best = { ...row, spent: signed, shownType: "TRANSFER" };}
  });
  return best;
}

function preferLarger(current, next) {
  if (!next) {return current;}
  if (!current || next.spent > current.spent) {return next;}
  return current;
}

if (preferLarger({ spent: 10 }, { spent: 40 })?.spent !== 40 || preferLarger(null, { spent: 5 })?.spent !== 5) {
  throw new Error("prefer larger lead");
}

const TAP_QUERY = "(width < 1024px), (hover: none), (pointer: coarse)";

function useTapDetails() {
  const [tap, setTap] = useState(() => window.matchMedia(TAP_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(TAP_QUERY);
    const update = () => setTap(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return tap;
}

// Hover previews on a pointer. A tap pins until another tap or a tap outside.
function shownName(hover, pinned, tap) {
  return (tap ? null : hover) ?? pinned;
}
if (shownName("Food", "Rent", false) !== "Food" || shownName(null, "Rent", false) !== "Rent" || shownName("Food", "Rent", true) !== "Rent") {
  throw new Error("a tap stays pinned after the pointer leaves");
}

const NEGATIVE = "#E91E63";
const CX = 208;
const CY = 208;
const OUTER = 200;
const INNER = 136;
const HOLE = (INNER * 2) / 416;

/** Shrink the center amount so it stays inside the donut hole. */
export function fittedAmountSize(size, width, hole) {
  if (!(hole > 0) || !(width > hole) || !(size > 0)) {return size;}
  return Math.max(12, (size * hole) / width);
}
if (fittedAmountSize(20, 200, 150) !== 15 || fittedAmountSize(20, 100, 150) !== 20 || fittedAmountSize(32, 400, 100) !== 12) {
  throw new Error("pie amount shrinks to the hole");
}

const RESET_MS = 150;

export function useResetPresence(open) {
  const [shown, setShown] = useState(false);
  const [state, setState] = useState("closed");
  useEffect(() => {
    if (open) {
      setShown(true);
      setState("open");
      return undefined;
    }
    setState("closed");
    const timer = window.setTimeout(() => setShown(false), RESET_MS);
    return () => window.clearTimeout(timer);
  }, [open]);
  return shown ? state : null;
}

export function fitPieAmount(pie) {
  const strong = pie?.querySelector(".spend-total strong");
  const amount = strong?.querySelector(".fy-amount");
  const node = amount || strong;
  if (!node) {return;}
  strong.style.fontSize = "";
  if (amount) {amount.style.fontSize = "";}
  const size = Number.parseFloat(getComputedStyle(node).fontSize);
  const next = fittedAmountSize(size, node.scrollWidth, pie.clientWidth * HOLE * 0.88);
  if (next === size) {return;}
  const fitted = `${next}px`;
  strong.style.fontSize = fitted;
  if (amount) {amount.style.fontSize = fitted;}
}
const CORNER = 4;

export function ring(full, inset = 0, scale = 1) {
  const outer = OUTER - inset;
  return {
    cx: CX,
    cy: full ? CX : CY,
    outer,
    inner: outer - (OUTER - INNER) * scale,
    sweep: full ? Math.PI * 2 : Math.PI,
    viewBox: full ? "0 0 416 416" : "0 0 416 208",
  };
}

export function wedge(start, end, ring, corner = CORNER) {
  const { cx, cy, outer, inner } = ring;
  const point = (radius, angle) => [cx + radius * Math.cos(angle), cy - radius * Math.sin(angle)];
  const shift = (origin, angle, distance) => {
    const tx = -Math.sin(angle);
    const ty = -Math.cos(angle);
    return [origin[0] + tx * distance, origin[1] + ty * distance];
  };
  const fmt = (xy) => `${xy[0].toFixed(2)} ${xy[1].toFixed(2)}`;
  const span = start - end;
  if (span <= 0.012) {return "";}
  const thickness = outer - inner;
  let cr = Math.min(corner, thickness / 2 - 0.5);
  let betaOuter = Math.asin(Math.min(1, cr / (outer - cr)));
  let betaInner = Math.asin(Math.min(1, cr / (inner + cr)));
  if (span <= betaOuter + betaInner + 0.01) {
    cr = Math.max(1, (span * inner) / 3);
    betaOuter = Math.asin(Math.min(1, cr / (outer - cr)));
    betaInner = Math.asin(Math.min(1, cr / (inner + cr)));
  }

  const outerLeft = point(outer, start - betaOuter);
  const outerRight = point(outer, end + betaOuter);
  const innerRight = point(inner, end + betaInner);
  const innerLeft = point(inner, start - betaInner);
  const capOuterLeft = shift(point(outer - cr, start - betaOuter), start - betaOuter, cr);
  const capInnerLeft = shift(point(inner + cr, start - betaInner), start - betaInner, cr);
  const capOuterRight = shift(point(outer - cr, end + betaOuter), end + betaOuter, -cr);
  const capInnerRight = shift(point(inner + cr, end + betaInner), end + betaInner, -cr);
  const largeOuter = (start - betaOuter) - (end + betaOuter) > Math.PI ? 1 : 0;
  const largeInner = (start - betaInner) - (end + betaInner) > Math.PI ? 1 : 0;

  return [
    `M ${fmt(outerLeft)}`,
    `A ${outer} ${outer} 0 ${largeOuter} 1 ${fmt(outerRight)}`,
    `A ${cr} ${cr} 0 0 1 ${fmt(capOuterRight)}`,
    `L ${fmt(capInnerRight)}`,
    `A ${cr} ${cr} 0 0 1 ${fmt(innerRight)}`,
    `A ${inner} ${inner} 0 ${largeInner} 0 ${fmt(innerLeft)}`,
    `A ${cr} ${cr} 0 0 1 ${fmt(capInnerLeft)}`,
    `L ${fmt(capOuterLeft)}`,
    `A ${cr} ${cr} 0 0 1 ${fmt(outerLeft)}`,
    "Z",
  ].join(" ");
}

/** How far a clockwise wedge is drawn. Null means the needle has not reached it. */
export function gaugeTip(start, end, origin, sweep, progress) {
  if (progress >= 1) {return end;}
  const needle = origin - sweep * Math.min(1, Math.max(0, progress));
  if (needle >= start) {return null;}
  return Math.max(end, needle);
}
if (gaugeTip(1, 0.5, 1, 1, 0) !== null || gaugeTip(1, 0.5, 1, 1, 0.25) !== 0.75 || gaugeTip(1, 0.5, 1, 1, 1) !== 0.5) {
  throw new Error("gauge tip");
}

export const PIE_DRAW_MS = 900;

/** Full donut, same gap and start as the landscape spending chart. */
export function donutArcs(amounts, full = true) {
  const shape = ring(full);
  const spans = sliceSpans(amounts, shape.sweep);
  const origin = (full ? Math.PI / 2 : Math.PI) - GAP / 2;
  let cursor = origin;
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const arcs = amounts.map((amount, index) => {
    const span = spans[index];
    const start = cursor;
    const end = cursor - span;
    cursor -= span + GAP;
    return { share: total > 0 ? amount / total : 0, d: wedge(start, end, shape), start, end };
  });
  const track = wedge(origin, origin - Math.max(shape.sweep - GAP, 0.02), shape);
  return { viewBox: shape.viewBox, origin, sweep: shape.sweep, arcs, track };
}

const wealthCheck = donutArcs([3, 1]);
if (wealthCheck.arcs.length !== 2 || wealthCheck.arcs[0].share !== 0.75 || !wealthCheck.arcs[0].d || !donutArcs([], false).track) {
  throw new Error("donut arcs");
}

export function annulus(ring) {
  const { cx, cy, outer, inner } = ring;
  return [
    `M ${cx + outer} ${cy}`,
    `A ${outer} ${outer} 0 1 1 ${cx - outer} ${cy}`,
    `A ${outer} ${outer} 0 1 1 ${cx + outer} ${cy}`,
    `M ${cx + inner} ${cy}`,
    `A ${inner} ${inner} 0 1 0 ${cx - inner} ${cy}`,
    `A ${inner} ${inner} 0 1 0 ${cx + inner} ${cy}`,
    "Z",
  ].join(" ");
}

export function SpendingCard({ transactions, categories, wallets = [], today = new Date(), landscape = false, tabs = false, limit = 6, onSelect, onOpen, selected = null, selectedSub = null, startDay = 25, transferIn = false, incomeBase = null, shareLimit = 0, header = null }) {
  // Hover re-renders this card with the same props, so the totals are kept between hovers.
  const parentSummary = useMemo(() => expenseBreakdown(transactions, categories, today, startDay), [transactions, categories, today, startDay]);
  const incomeSummary = useMemo(() => expenseBreakdown(transactions, categories, today, startDay, "INCOME"), [transactions, categories, today, startDay]);
  const pooledIncome = useMemo(
    () => (incomeBase == null ? incomeSummary.total : expenseBreakdown(incomeBase, categories, today, startDay, "INCOME").total),
    [incomeBase, incomeSummary, categories, today, startDay],
  );
  const inbound = useMemo(
    () => (transferIn ? transferInBreakdown(transactions, categories, today, startDay) : { total: 0, slices: [] }),
    [transferIn, transactions, categories, today, startDay],
  );
  const [drill, setDrill] = useState(null);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [view, setView] = useState("expense");
  const drilled = useMemo(
    () => (drill ? subcategoryBreakdown(transactions, categories, drill, today, startDay) : null),
    [drill, transactions, categories, today, startDay],
  );
  const summary = drilled && drilled.slices.length > 1 ? drilled : parentSummary;
  const tabbed = landscape || tabs;
  const showFlow = tabbed && view === "cashflow" && !drill && !incomeOpen;
  const cashflow = showFlow;
  const flow = useMemo(
    () => (tabbed && view === "cashflow" && !drill ? cashflowSlices(transactions, today, startDay) : null),
    [tabbed, view, drill, transactions, today, startDay],
  );
  const cardRef = useRef(null);
  const tabsRef = useRef(null);
  const [tabPill, setTabPill] = useState(null);
  useLayoutEffect(() => {
    const root = tabsRef.current;
    const on = root?.querySelector(".spend-tab.is-on");
    if (!root || !on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setTabPill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });
  const [pinned, setPinned] = useState(null);
  const [hover, setHover] = useState(null);
  const [expenseOn, setExpenseOn] = useState(false);
  const [expenseHover, setExpenseHover] = useState(false);
  const tap = useTapDetails();
  const marked = pinned || (drill ? selectedSub : null) || (showFlow && selected && selected !== "all" ? selected : null);
  const active = shownName(hover, marked, tap);
  const inboundNames = new Set(inbound.slices.map((slice) => slice.name));
  const withInbound = incomeOpen || showFlow;
  const total = withInbound ? incomeSummary.total + inbound.total : summary.total;
  const ranked = withInbound
    ? [...incomeSummary.slices, ...inbound.slices].sort((left, right) => right.amount - left.amount)
    : summary.slices;
  const slices = ranked.length <= limit
    ? ranked
    : [
        ...ranked.slice(0, limit - 1),
        {
          name: "Others",
          amount: ranked.slice(limit - 1).reduce((sum, slice) => sum + slice.amount, 0),
          color: OTHERS,
        },
      ];
  const month = today.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const pieRef = useRef(null);
  const [pieWidth, setPieWidth] = useState(0);
  useLayoutEffect(() => {
    const el = pieRef.current;
    if (!el) {return undefined;}
    const measure = () => {
      const width = el.clientWidth;
      if (width > 0) {setPieWidth(width);}
      fitPieAmount(el);
    };
    measure();
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  const band = showFlow ? (8 * 416) / (pieWidth || 240) : 0;
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(width < 1024px)").matches);
  const [detailsOpen, setDetailsOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(width < 1024px)");
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const compact = landscape && phone;
  const shape = ring(landscape && !compact, Math.min(band * 2, INNER - 48), showFlow ? 0.75 : 1);
  const uid = useId().replaceAll(':', "");
  const spans = sliceSpans(slices.map((slice) => slice.amount), shape.sweep);
  const origin = (landscape && !compact ? Math.PI / 2 : Math.PI) - GAP / 2;
  let cursor = origin;
  const arcs = slices.map((slice, index) => {
    const span = spans[index];
    const start = cursor;
    const end = cursor - span;
    cursor -= span + GAP;
    return { ...slice, share: total > 0 ? slice.amount / total : 0, start, end };
  });
  const top = arcs[0];
  const hovered = arcs.find((slice) => slice.name === active) ?? null;
  const [page, setPage] = useState(0);
  const gaugeKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}-${drill ?? ""}-${view}`;
  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cardHeight = useRef(0);
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || reduceMotion) {return undefined;}
    const next = card.offsetHeight;
    const prev = cardHeight.current;
    cardHeight.current = next;
    if (prev === 0 || prev === next) {return undefined;}
    card.style.height = `${prev}px`;
    card.getBoundingClientRect();
    card.style.transition = "height 0.45s cubic-bezier(0.22, 1, 0.36, 1)";
    card.style.height = `${next}px`;
    function done(event) {
      if (event.propertyName !== "height") {return;}
      card.style.height = "";
      card.style.transition = "";
    }
    card.addEventListener("transitionend", done);
    return () => {
      card.removeEventListener("transitionend", done);
      card.style.height = "";
      card.style.transition = "";
    };
  }, [view, reduceMotion]);
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || card.style.height) {return;}
    cardHeight.current = card.offsetHeight;
  });
  const drawing = useFirstDraw("spending-pie");
  const [intro] = useState(drawing);
  const gaugeRef = useRef(drawing ? 0 : 1);
  const paintGauge = useRef(() => {});
  const legend = showFlow
    ? ranked.map((slice) => ({
      ...slice,
      share: total > 0 ? slice.amount / total : 0,
    }))
    : arcs;
  const pageCount = Math.max(1, Math.ceil(legend.length / PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const listed = landscape ? legend.slice(safePage * PAGE, safePage * PAGE + PAGE) : arcs;
  const pages = landscape
    ? Array.from({ length: pageCount }, (_, index) => legend.slice(index * PAGE, index * PAGE + PAGE))
    : [listed];
  const income = (flow?.find((slice) => slice.name === "Income")?.amount ?? 0) + (view === "cashflow" ? inbound.total : 0);
  const expense = flow?.find((slice) => slice.name === "Expense")?.amount ?? 0;
  const headlineIncome = cashflow ? income : incomeSummary.total;
  const headlineExpense = cashflow ? expense : parentSummary.total;
  const shareOf = shareLimit > 0 ? shareLimit : (incomeBase == null ? headlineIncome : pooledIncome);
  const shareCaption = shareOf > 0 ? `${formatShare(headlineExpense / shareOf)} ${shareLimit > 0 ? "from limit" : "from income"}` : "—";
  const showGap = landscape && !drill && !incomeOpen;
  const showExpense = cashflow && (expenseOn || expenseHover);
  const amountFor = (slice, onExpense) => formatRupiah(onExpense ? expense : slice ? slice.amount : showGap ? (cashflow ? headlineIncome : headlineExpense) : total);
  const centerAmount = amountFor(hovered, showExpense);
  // The amount with no hover on it: a tap, a month, or a filter rolls the digits, a hover does not.
  const restingAmount = amountFor(arcs.find((slice) => slice.name === marked), cashflow && expenseOn);
  useLayoutEffect(() => {
    fitPieAmount(pieRef.current);
  }, [centerAmount, pieWidth]);
  const saved = income - expense;
  const rate = cashflow ? savingsRate(income, expense) : null;
  const expenseRatio = expenseRing(income, expense);
  const expenseShape = { cx: CX, cy: shape.cy, outer: OUTER, inner: Math.max(1, OUTER - band) };
  const expenseStart = compact ? Math.PI : Math.PI / 2;
  const expenseSweep = (expenseRatio >= 1 ? 1 : expenseRatio) * (compact ? Math.PI : Math.PI * 2);
  const expenseCorner = (32 * 416) / (pieWidth || 240);
  paintGauge.current = () => {
    const svg = pieRef.current?.querySelector("svg");
    if (!svg) {return;}
    const progress = gaugeRef.current;
    svg.querySelectorAll("[data-gauge]").forEach((node) => {
      const start = Number(node.dataset.start);
      const end = Number(node.dataset.end);
      const from = Number(node.dataset.origin);
      const sweep = Number(node.dataset.sweep);
      const tip = gaugeTip(start, end, from, sweep, progress);
      if (tip == null) {
        node.setAttribute("d", "");
        return;
      }
      if (node.dataset.full === "1" && progress >= 1) {
        node.setAttribute("d", annulus(expenseShape));
      } else {
        const drawn = node.dataset.full != null
          ? wedge(start, tip, expenseShape, expenseCorner)
          : wedge(start, tip, shape);
        node.setAttribute("d", drawn);
      }
    });
  };
  useLayoutEffect(() => {
    paintGauge.current();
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
  const leadType = inboundNames.has(hovered?.name) ? "TRANSFER" : landscape && view === "cashflow" && hovered?.name !== "Expense" ? "INCOME" : "EXPENSE";
  const incomeLead = biggestExpense(
    transactions,
    today,
    incomeOpen && hovered && hovered.name !== "Others" ? hovered.name : cashflow ? null : drill || (hovered?.name === "Others" ? null : hovered?.name),
    startDay,
    cashflow || incomeOpen ? null : drill ? hovered?.name : null,
    leadType === "EXPENSE" ? "EXPENSE" : "INCOME",
  );
  const lead = !landscape
    ? null
    : leadType === "TRANSFER"
      ? biggestTransferIn(transactions, today, hovered?.name, startDay)
      : leadType === "INCOME" && transferIn
        ? preferLarger(incomeLead, biggestTransferIn(transactions, today, null, startDay))
        : incomeLead;
  const parentNames = parentSummary.slices.map((slice) => slice.name).join("\0");

  useEffect(() => {
    if (drill && (!parentNames.split("\0").includes(drill) || selected === "all" || (drilled?.slices.length ?? 0) < 2)) {setDrill(null);}
  }, [drill, parentNames, selected]);

  // The pinned slice follows the page filter, so resetting or changing it there clears the arc too.
  useEffect(() => {
    setPinned((current) => (current === selected ? current : null));
  }, [selected]);

  // A category chosen outside the chart (filter dropdown) opens the same sub-breakdown a slice click does.
  useEffect(() => {
    if (!landscape || !selected || selected === "all" || selected === drill || showFlow || incomeOpen) {return;}
    if (!parentNames.split("\0").includes(selected)) {return;}
    if (subcategoryBreakdown(transactions, categories, selected, today, startDay).slices.length < 2) {return;}
    setDrill(selected);
    setPinned(null);
    setHover(null);
    setPage(0);
  }, [selected]);

  const categoryPick = selected && selected !== "all" ? selected : null;
  const chartPicked = Boolean(pinned || drill || incomeOpen || expenseOn || categoryPick || selectedSub);
  const resetState = useResetPresence(chartPicked);

  function resetChart() {
    setPinned(null);
    setHover(null);
    setExpenseOn(false);
    setExpenseHover(false);
    setIncomeOpen(false);
    setDrill(null);
    setPage(0);
    if (categoryPick) {onSelect?.(categoryPick);}
  }

  function reveal(name) {
    setPinned((current) => (current === name ? null : name));
  }

  function openCategory(name) {
    setDrill(name);
    setPinned(null);
    setHover(null);
    setPage(0);
    if (selected !== name) {onSelect?.(name);}
  }

  function pick(name, fromGraph) {
    setExpenseOn(false);
    setExpenseHover(false);
    const sameSlice = pinned === name
      || (drill && selectedSub === name)
      || (showFlow && selected === name)
      || (incomeOpen && selected === name)
      || (!drill && !showFlow && !incomeOpen && categoryPick === name);
    if (sameSlice) {
      resetChart();
      return;
    }
    if (showFlow) {
      if (fromGraph && name === "Income" && incomeSummary.slices.length > 0) {
        setIncomeOpen(true);
        setPinned(null);
        setHover(null);
        setPage(0);
        return;
      }
      if (name !== "Others") {onSelect?.(name);}
      return;
    }
    if (incomeOpen) {
      if (name !== "Others") {
        if (onSelect) {onSelect(name);}
        else {reveal(name);}
      }
      return;
    }
    if (landscape && !drill && name !== "Others") {
      const next = subcategoryBreakdown(transactions, categories, name, today, startDay);
      if (next.slices.length > 1) {
        openCategory(name);
        return;
      }
      onSelect?.(name);
    }
    if (drill) {
      if (name !== "Others") {
        if (onSelect) {onSelect(name, true);}
        else {reveal(name);}
      }
      return;
    }
    reveal(name);
  }

  return (
    <article
      ref={cardRef}
      className={["spend-card", landscape ? "is-landscape" : "", compact ? "is-phone" : "", compact && !detailsOpen ? "is-collapsed" : ""].filter(Boolean).join(" ")}
    >
      <header className="spend-head">
        {tabbed ? (
          <div className="spend-tabs" role="tablist" aria-label="Spending view" ref={tabsRef}>
            {tabPill ? <span className="spend-tab-pill" style={{ width: tabPill.width, transform: `translateX(${tabPill.x}px)` }} /> : null}
            {VIEWS.map((item, index) => (
              <Button
                key={item.id}
                variant="secondary"
                role="tab"
                icon={item.icon}
                tabIndex={view === item.id ? 0 : -1}
                aria-selected={view === item.id}
                className={view === item.id ? "spend-tab is-on" : "spend-tab"}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {return;}
                  event.preventDefault();
                  const next = (index + (event.key === "ArrowRight" ? 1 : VIEWS.length - 1)) % VIEWS.length;
                  resetChart();
                  setView(VIEWS[next].id);
                  event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
                }}
                onClick={() => {
                  resetChart();
                  setView(item.id);
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        ) : (
          <h2>Spending by category</h2>
        )}
      </header>
      <div className="spend-inner">
        {header}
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
          <div
            className="spend-chart"
            onPointerLeave={(event) => {
              if (!tap && !event.relatedTarget?.closest?.(".spend-biggest")) {
                setHover(null);
                setExpenseHover(false);
              }
            }}
          >
            <div className="spend-pie" ref={pieRef}>
            <svg
              viewBox={shape.viewBox}
              role="img"
              aria-label={cashflow ? `Income by category, expenses ${formatShare(expenseRing(income, expense))} of income, ${month}` : drill ? `${drill} by sub-category, ${month}` : `Spending by category, ${month}`}
            >
              <defs>
                {arcs.flatMap((slice) => {
                  const id = slice.name.replaceAll(/\s+/g, "-");
                  return [
                    <linearGradient key={`fill-${id}`} id={`spend-fill-${uid}-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={shape.sweep > 4 ? 416 : 208}>
                      <stop offset="0" stopColor={slice.color} stopOpacity="0.48" />
                      <stop offset="1" stopColor={slice.color} stopOpacity="0.08" />
                    </linearGradient>,
                    <linearGradient key={`stroke-${id}`} id={`spend-stroke-${uid}-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={shape.sweep > 4 ? 416 : 208}>
                      <stop offset="0" stopColor={slice.color} stopOpacity="0.04" />
                      <stop offset="1" stopColor={slice.color} stopOpacity="0.72" />
                    </linearGradient>,
                  ];
                })}
                {cashflow && band > 0 ? (
                  <>
                    <linearGradient id={`spend-expense-fill-${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={shape.sweep > 4 ? 416 : 208}>
                      <stop offset="0" stopColor={NEGATIVE} stopOpacity="0.48" />
                      <stop offset="1" stopColor={NEGATIVE} stopOpacity="0.08" />
                    </linearGradient>
                    <linearGradient id={`spend-expense-stroke-${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={shape.sweep > 4 ? 416 : 208}>
                      <stop offset="0" stopColor={NEGATIVE} stopOpacity="0.04" />
                      <stop offset="1" stopColor={NEGATIVE} stopOpacity="0.72" />
                    </linearGradient>
                  </>
                ) : null}
              </defs>
              {landscape && arcs.every((slice) => slice.start - slice.end <= 0.012) ? (
                <path className="spend-empty-ring" d={annulus(shape)} fill="var(--background-secondary)" fillRule="evenodd" />
              ) : null}
              {arcs.map((slice) => {
                const id = slice.name.replaceAll(/\s+/g, "-");
                return slice.start - slice.end > 0.012 ? (
                  <path
                    key={slice.name}
                    className="spend-slice"
                    data-gauge=""
                    data-start={slice.start}
                    data-end={slice.end}
                    data-origin={origin}
                    data-sweep={shape.sweep}
                    d=""
                    fill={`url(#spend-fill-${uid}-${id})`}
                    stroke={`url(#spend-stroke-${uid}-${id})`}
                    strokeWidth="1"
                    opacity={showExpense || (active && active !== slice.name) ? 0.35 : 1}
                    role="button"
                    tabIndex={0}
                    aria-pressed={pinned === slice.name || (Boolean(drill) && selectedSub === slice.name) || (showFlow && selected === slice.name)}
                    aria-label={`${slice.name}, ${formatShare(slice.share)}`}
                    onPointerEnter={() => {
                      if (tap || expenseOn) {return;}
                      setExpenseHover(false);
                      setHover(slice.name);
                    }}
                    onClick={() => pick(slice.name, true)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") {return;}
                      event.preventDefault();
                      pick(slice.name, true);
                    }}
                  />
                ) : null;
              })}
              {cashflow && band > 0 && (income > 0 || expense > 0) ? (
                <circle
                  className="spend-expense-track"
                  cx={CX}
                  cy={shape.cy}
                  r={OUTER - band / 2}
                  strokeWidth={band}
                />
              ) : null}
              {cashflow && band > 0 && expenseRatio > 0 ? (
                <path
                  className="spend-expense-ring"
                  data-gauge=""
                  data-start={expenseStart}
                  data-end={expenseStart - expenseSweep}
                  data-origin={expenseStart}
                  data-sweep={expenseSweep || 1}
                  data-full={!compact && expenseRatio >= 1 ? "1" : "0"}
                  d=""
                  fill={`url(#spend-expense-fill-${uid})`}
                  stroke={`url(#spend-expense-stroke-${uid})`}
                  strokeWidth="1"
                  fillRule={expenseRatio >= 1 ? "evenodd" : undefined}
                  role="button"
                  tabIndex={0}
                  aria-pressed={expenseOn}
                  aria-label={`Expenses, ${formatRupiah(expense)}, ${income > 0 ? formatShare(expense / income) : formatShare(expenseRatio)} of income`}
                  onPointerEnter={() => {
                    if (tap || expenseOn) {return;}
                    setHover(null);
                    setExpenseHover(true);
                  }}
                  onClick={() => {
                    setPinned(null);
                    setHover(null);
                    setIncomeOpen(false);
                    setDrill(null);
                    setPage(0);
                    if (categoryPick) {onSelect?.(categoryPick);}
                    setExpenseOn(true);
                    setExpenseHover(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") {return;}
                    event.preventDefault();
                    setPinned(null);
                    setHover(null);
                    setIncomeOpen(false);
                    setDrill(null);
                    setPage(0);
                    if (categoryPick) {onSelect?.(categoryPick);}
                    setExpenseOn(true);
                    setExpenseHover(false);
                  }}
                />
              ) : null}
            </svg>
            <p className="spend-total">
              <strong>
                <CopyAmount odometer intro={intro} base={restingAmount}>
                  {centerAmount}
                </CopyAmount>
              </strong>
              <span className={showGap && !compact && cashflow && !showExpense && !hovered ? "spend-gap" : undefined}>
                {showExpense ? `Expenses ${income > 0 ? formatShare(expense / income) : formatShare(expenseRatio)} of income` : hovered ? (
                  cashflow && hovered.name === "Income"
                    ? (rate < 0 ? "Overspent" : `${formatShare(rate)} income left`)
                    : `${hovered.name} ${formatShare(cashflow && income > 0 ? hovered.amount / income : hovered.share)}${cashflow && income > 0 ? " of income" : incomeOpen ? " of income" : " of expenses"}`
                ) : showGap && !compact && cashflow ? (
                  <>
                    <span className={saved < 0 ? "is-deficit" : "is-surplus"}>
                      <CopyAmount>{formatSignedRupiah(saved)}</CopyAmount>
                      {saved < 0 ? "Deficit" : "Surplus"}
                    </span>
                  </>
                ) : showGap && !compact ? shareCaption : (cashflow || incomeOpen ? "Total income" : "Total spending")}
              </span>
            </p>
            </div>
          </div>
          <div
            className="spend-rows"
            inert={compact && !detailsOpen ? "" : undefined}
            onPointerLeave={() => {
              if (!tap) {setHover(null);}
            }}
          >
            <div className="spend-fold">
            {landscape ? (
              <div className="spend-biggest">
                <p>{leadType === "INCOME" ? "Biggest income" : leadType === "TRANSFER" ? "Biggest transfer" : "Biggest spending"}</p>
                {lead ? (
                  <TransactionRow row={lead} iconId={`${uid}-lead`} categories={categories} wallets={wallets} onOpen={onOpen} showBeneficiary={false} />
                ) : (
                  <div className="tx-row is-empty">
                    <div className="tx-main">
                      <span className="tx-mark" style={{ "--tx": "#FFFFFF" }} dangerouslySetInnerHTML={{ __html: categoryMark("unknown", "Unknown", "#FFFFFF", `${uid}-empty`) }} />
                      <span className="tx-copy">
                        <span className="tx-title">
                          <span className="tx-name">No transactions this month</span>
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
            <div className="spend-pages" onPointerDown={pageCount > 1 ? (event) => startSwipeStep(event, (by) => setPage(Math.max(0, Math.min(safePage + by, pageCount - 1)))) : undefined}>
            <div
              className="spend-page-track"
              style={{
                width: `${pages.length * 100}%`,
                transform: `translateX(-${(safePage * 100) / pages.length}%)`,
              }}
            >
            {pages.map((pageSlices, pageIndex) => (
            <div className="spend-page" key={pageIndex}>
            {Array.from({ length: Math.ceil(pageSlices.length / 2) }, (_, row) => (
              <div key={row}>
                {row > 0 ? <div className="spend-rule" /> : null}
                <div className="spend-pair">
                  {pageSlices.slice(row * 2, row * 2 + 2).map((slice, sliceIndex) => (
                    <button
                      key={slice.name}
                      type="button"
                      className={active && active !== slice.name ? "spend-row is-dim" : "spend-row"}
                      style={compact ? { animationDelay: `${(pageIndex * PAGE + row * 2 + sliceIndex) * 45}ms` } : undefined}
                      aria-pressed={pinned === slice.name || (Boolean(drill) && selectedSub === slice.name) || (showFlow && selected === slice.name)}
                      onPointerEnter={() => {
                        if (!tap) {setHover(slice.name);}
                      }}
                      onClick={() => pick(slice.name)}
                    >
                      <span
                        className="spend-mark"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: categoryMark(sliceGlyph(slice, { drill, showFlow, incomeOpen, inbound: inboundNames, categories }), slice.name, slice.color, `${uid}-${slice.name.replaceAll(/\W/g, "")}`) }}
                      />
                      <span className="spend-meta">
                        <span className="spend-name">{slice.name}</span>
                        {cashflow && slice.name === "Income" ? null : (
                          <>
                            <i />
                            <span className="spend-share">{formatShare(cashflow && income > 0 ? slice.amount / income : slice.share)}</span>
                          </>
                        )}
                      </span>
                      <span className="spend-amt">{formatCompactRupiah(slice.amount)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            </div>
            ))}
            </div>
            </div>
            {landscape && pageCount > 1 ? (
              <>
              <div className="spend-spacer" />
              <div className="spend-grip">
                <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous categories" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} />
                <div className="spend-track" aria-hidden="true">
                  <span className="spend-thumb" style={{ width: `${100 / pageCount}%`, marginLeft: `${(safePage * 100) / pageCount}%` }} />
                </div>
                <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next categories" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} />
              </div>
              </>
            ) : null}
            </div>
          </div>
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
        {landscape ? null : <footer className="spend-foot">
          {cashflow ? (
            rate == null ? (
              <p>No income this month</p>
            ) : (
              <>
                <Pill className="ex-pill" style={{ "--pill": (rate < 0 ? flow.find((slice) => slice.name === "Expense") : flow.find((slice) => slice.name === "Income"))?.color }}>{rate < 0 ? "Overspent" : "Saved"}</Pill>
                <p className="cf-note">
                  of income
                  <span className="cf-avg">
                    <CopyAmount>{formatSignedRupiah(saved)}</CopyAmount>
                  </span>
                </p>
              </>
            )
          ) : top ? (
            <>
              <Pill className="ex-pill" style={{ "--pill": top.color }}>{top.name}</Pill>
              <p className="cf-note">
                {drill ? "Top sub-category with total" : "Top category with total"}
                <span className="cf-avg">
                  <CopyAmount>{formatRupiah(top.amount)}</CopyAmount>
                  {` (${formatShare(top.share)})`}
                </span>
              </p>
            </>
          ) : (
            <p>No spending this month</p>
          )}
        </footer>}
      </div>
    </article>
  );
}
