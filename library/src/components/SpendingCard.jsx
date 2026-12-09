import { useEffect, useId, useRef, useState } from "react";
import { expenseBreakdown, formatShare, subcategoryBreakdown, subcategoryName } from "../expense.js";
import { formatRupiah } from "../money.js";
import { inLabeledMonth } from "../period.js";
import { formatCompactRupiah } from "../trend.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { TransactionRow } from "./TransactionListCard.jsx";
import "./CashflowCard.css";
import "./ExpenseCard.css";
import "./SpendingCard.css";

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

function biggestExpense(transactions, today, category, startDay, subcategory) {
  let best = null;
  for (const row of transactions) {
    if (row.type !== "EXPENSE") {continue;}
    if (category && row.category_l1 !== category) {continue;}
    if (subcategory && subcategoryName(category, row.category_l2) !== subcategory) {continue;}
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime())) {continue;}
    if (!inLabeledMonth(date, today, startDay)) {continue;}
    if (!best || row.amount > best.amount) {best = row;}
  }
  return best;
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

function rgbUnit(hex) {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
const CX = 208;
const CY = 208;
const OUTER = 200;
const INNER = 136;
const CORNER = 4;

function ring(full) {
  return {
    cx: CX,
    cy: full ? CX : CY,
    outer: OUTER,
    inner: INNER,
    sweep: full ? Math.PI * 2 : Math.PI,
    viewBox: full ? "0 0 416 416" : "0 0 416 208",
    filterHeight: full ? 440 : 232,
  };
}

function wedge(start, end, ring) {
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
  let cr = Math.min(CORNER, thickness / 2 - 0.5);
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

export function SpendingCard({ transactions, categories, wallets = [], today = new Date(), landscape = false, limit = 6, onSelect, selected = null, selectedSub = null, startDay = 25 }) {
  const parentSummary = expenseBreakdown(transactions, categories, today, startDay);
  const [drill, setDrill] = useState(null);
  const drilled = drill ? subcategoryBreakdown(transactions, categories, drill, today, startDay) : null;
  const summary = drilled && drilled.slices.length > 1 ? drilled : parentSummary;
  const cardRef = useRef(null);
  const [pinned, setPinned] = useState(null);
  const [hover, setHover] = useState(null);
  const tap = useTapDetails();
  const active = shownName(hover, pinned || (drill ? selectedSub : null), tap);
  const total = summary.total;
  const ranked = summary.slices;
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
  const shape = ring(landscape);
  const uid = useId().replaceAll(':', "");
  const spans = sliceSpans(slices.map((slice) => slice.amount), shape.sweep);
  let cursor = (landscape ? Math.PI / 2 : Math.PI) - GAP / 2;
  const arcs = slices.map((slice, index) => {
    const span = spans[index];
    const start = cursor;
    const end = cursor - span;
    cursor -= span + GAP;
    return { ...slice, share: total > 0 ? slice.amount / total : 0, d: wedge(start, end, shape) };
  });
  const top = arcs[0];
  const hovered = arcs.find((slice) => slice.name === active) ?? null;
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(arcs.length / PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const listed = landscape ? arcs.slice(safePage * PAGE, safePage * PAGE + PAGE) : arcs;
  const lead = landscape
    ? biggestExpense(transactions, today, drill || (hovered?.name === "Others" ? null : hovered?.name), startDay, drill ? hovered?.name : null)
    : null;
  const parentNames = parentSummary.slices.map((slice) => slice.name).join("\0");

  useEffect(() => {
    if (drill && (!parentNames.split("\0").includes(drill) || selected === "all" || (drilled?.slices.length ?? 0) < 2)) {setDrill(null);}
  }, [drill, parentNames, selected]);

  useEffect(() => {
    if (!pinned) {return undefined;}
    const close = (event) => {
      if (!cardRef.current?.contains(event.target)) {setPinned(null);}
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [pinned]);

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

  function back() {
    const name = drill;
    setDrill(null);
    setPinned(null);
    setHover(null);
    setPage(0);
    if (name && selected === name) {onSelect?.(name);}
  }

  function pick(name) {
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
      className={landscape ? "spend-card is-landscape" : "spend-card"}
      onClick={(event) => {
        if (event.target.closest("path, .spend-row, .spend-biggest")) {return;}
        setPinned(null);
      }}
    >
      <header className="spend-head">
        {drill ? (
          <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Back to categories" onClick={back} />
        ) : null}
        <h2>{drill || "Spending by category"}</h2>
      </header>
      <div className="spend-inner">
        <div className="spend-body">
          <div
            className="spend-chart"
            onPointerLeave={(event) => {
              if (!tap && !event.relatedTarget?.closest?.(".spend-biggest")) {setHover(null);}
            }}
          >
            <div className="spend-pie">
            <svg viewBox={shape.viewBox} role="img" aria-label={drill ? `${drill} by sub-category, ${month}` : `Spending by category, ${month}`}>
              <defs>
                {arcs.flatMap((slice) => {
                  const [r, g, b] = rgbUnit(slice.color);
                  const id = slice.name.replaceAll(/\s+/g, "-");
                  return [
                    <linearGradient key={`fill-${id}`} id={`spend-fill-${uid}-${id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={slice.color} stopOpacity="0.48" />
                      <stop offset="1" stopColor={slice.color} stopOpacity="0.08" />
                    </linearGradient>,
                    <linearGradient key={`stroke-${id}`} id={`spend-stroke-${uid}-${id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={slice.color} stopOpacity="0.04" />
                      <stop offset="1" stopColor={slice.color} stopOpacity="0.72" />
                    </linearGradient>,
                    <filter key={`inset-${id}`} id={`spend-inset-${uid}-${id}`} x="-12" y="-12" width="440" height={shape.filterHeight} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                      <feOffset dy="2" />
                      <feGaussianBlur stdDeviation="2" />
                      <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                      <feColorMatrix type="matrix" values={`0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 0.24 0`} />
                      <feBlend in2="shape" />
                    </filter>,
                  ];
                })}
              </defs>
              {arcs.map((slice) => {
                const id = slice.name.replaceAll(/\s+/g, "-");
                return slice.d ? (
                  <path
                    key={slice.name}
                    d={slice.d}
                    fill={`url(#spend-fill-${uid}-${id})`}
                    stroke={`url(#spend-stroke-${uid}-${id})`}
                    strokeWidth="1"
                    filter={`url(#spend-inset-${uid}-${id})`}
                    opacity={active && active !== slice.name ? 0.35 : 1}
                    role="button"
                    tabIndex={0}
                    aria-pressed={pinned === slice.name || (Boolean(drill) && selectedSub === slice.name)}
                    aria-label={`${slice.name}, ${formatShare(slice.share)}`}
                    onPointerEnter={() => {
                      if (!tap) {setHover(slice.name);}
                    }}
                    onClick={() => pick(slice.name)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") {return;}
                      event.preventDefault();
                      pick(slice.name);
                    }}
                  />
                ) : null;
              })}
            </svg>
            <p className="spend-total">
              <strong>
                <CopyAmount>{formatRupiah(hovered ? hovered.amount : total)}</CopyAmount>
              </strong>
              <span>{hovered ? `${hovered.name} ${formatShare(hovered.share)}` : month}</span>
            </p>
            </div>
          </div>
          <div
            className="spend-rows"
            onPointerLeave={() => {
              if (!tap) {setHover(null);}
            }}
          >
            {landscape ? (
              <div className="spend-biggest">
                <p>Biggest spending</p>
                {lead ? (
                  <TransactionRow row={lead} iconId={`${uid}-lead`} categories={categories} wallets={wallets} />
                ) : (
                  <p className="spend-biggest-empty">No expenses yet</p>
                )}
              </div>
            ) : null}
            <div className="spend-pages">
            {Array.from({ length: Math.ceil(listed.length / 2) }, (_, row) => (
              <div key={row}>
                {row > 0 ? <div className="spend-rule" /> : null}
                <div className="spend-pair">
                  {listed.slice(row * 2, row * 2 + 2).map((slice) => (
                    <button
                      key={slice.name}
                      type="button"
                      className={active && active !== slice.name ? "spend-row is-dim" : "spend-row"}
                      aria-pressed={pinned === slice.name || (Boolean(drill) && selectedSub === slice.name)}
                      onPointerEnter={() => {
                        if (!tap) {setHover(slice.name);}
                      }}
                      onClick={() => pick(slice.name)}
                    >
                      <span className="spend-dot" style={{ "--seg": slice.color }} />
                      <span className="spend-meta">
                        <span className="spend-name">{slice.name}</span>
                        <i />
                        <span className="spend-share">{formatShare(slice.share)}</span>
                      </span>
                      <span className="spend-amt">{formatCompactRupiah(slice.amount)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            </div>
            {landscape && pageCount > 1 ? (
              <div className="spend-grip">
                <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous categories" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} />
                <div className="spend-track" aria-hidden="true">
                  <span className="spend-thumb" style={{ width: `${100 / pageCount}%`, marginLeft: `${(safePage * 100) / pageCount}%` }} />
                </div>
                <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next categories" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} />
              </div>
            ) : null}
          </div>
        </div>
        <footer className="spend-foot">
          {top ? (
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
            <p>No expenses yet</p>
          )}
        </footer>
      </div>
    </article>
  );
}
