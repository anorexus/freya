import { useEffect, useId, useState } from "react";
import { arrowRight } from "../assets/iconography/index.js";
import { formatCompactRupiah } from "../trend.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import { StepTrack } from "./StepTrack.jsx";
import { annulus, donutArcs, ring, wedge } from "./SpendingCard.jsx";
import { categoryMark, categoryPaint } from "./TransactionListCard.jsx";
import "./BudgetCard.css";
import "./SpendingCard.css";

/** One row per category. A parent budget wins; a category with only subcategory budgets sums them (keys hold a NUL). `subs` holds the subcategory budgets. */
export function budgetRows(figures, categories, showOver = false) {
  const measure = (name, { spent, limit }) => {
    const left = showOver ? limit - spent : Math.max(0, limit - spent);
    return { name, limit, left, spent, share: (left / limit) * 100 };
  };
  const parents = new Map();
  const subs = new Map();
  for (const [key, figure] of figures ?? []) {
    if (!(figure.limit > 0)) {continue;}
    const [name, sub] = key.split("\0");
    if (sub) {subs.set(name, [...(subs.get(name) ?? []), measure(sub, figure)]);}
    else {parents.set(name, figure);}
  }
  const rows = [];
  for (const name of new Set([...subs.keys(), ...parents.keys()])) {
    const inner = (subs.get(name) ?? []).sort((a, b) => a.share - b.share);
    const figure = parents.get(name) ?? {
      spent: inner.reduce((sum, row) => sum + row.spent, 0),
      limit: inner.reduce((sum, row) => sum + row.limit, 0),
    };
    rows.push({ ...measure(name, figure), ...categoryPaint(name, categories, "EXPENSE"), own: parents.has(name), subs: inner });
  }
  return rows.sort((a, b) => a.share - b.share);
}

/** The list: every budget that was set. A subcategory sits under its parent's row, or stands alone when the parent has no budget. */
function budgetLines(rows) {
  return rows.flatMap((row) => [
    ...(row.own ? [{ ...row, key: row.name, category: row.name, nested: false }] : []),
    ...row.subs.map((sub) => ({ ...sub, key: `${row.name}/${sub.name}`, category: row.name, icon: row.icon, color: row.color, nested: row.own })),
  ]);
}

const sample = budgetRows(new Map([["Food", { spent: 25, limit: 100 }], ["Food\0Tea", { spent: 1, limit: 2 }], ["Gas\0Toll", { spent: 5, limit: 10 }]]), []);
if (sample.length !== 2 || sample.find((row) => row.name === "Food").left !== 75 || sample.find((row) => row.name === "Gas").limit !== 10) {
  throw new Error("budget rows: parent wins, subcategory-only budgets sum");
}
if (budgetLines(sample).map((line) => `${line.key}:${line.nested}`).join() !== "Gas/Toll:false,Food:false,Food/Tea:true") {
  throw new Error("budget lines: set budgets only, subcategories under their parent");
}

/** Rows that fit beside the 400px dial with the grip under them. */
const PAGE = 7;

function level(share) {
  if (share >= 50) {return "positive";}
  return share >= 20 ? "warning" : "negative";
}

function useWide() {
  const query = "(width >= 1024px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const sync = () => setWide(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return wide;
}

/** The cashflow chart of SpendingCard: each category's share of the budget, inside a thin ring of what is left. */
function BudgetDial({ share, tone, rows, active, onHover }) {
  const uid = useId().replaceAll(":", "");
  // 8px on screen at the dial's 400px width.
  const band = (8 * 416) / 400;
  const full = ring(true);
  const outer = { ...full, inner: full.outer - band };
  const split = ring(true, band * 2, 0.75);
  const { arcs } = donutArcs(rows.map((row) => row.limit));
  const turn = (Math.min(100, Math.max(0, share)) / 100) * Math.PI * 2;
  const whole = share >= 100;
  const paints = [{ key: "left" }, ...rows.map((row, index) => ({ key: index, color: row.color }))];
  return (
    <svg className={`bgt-dial is-${tone}`} viewBox={full.viewBox} aria-hidden="true" onPointerLeave={() => onHover(null)}>
      <defs>
        {paints.map(({ key, color }) => ["fill", "stroke"].map((part) => (
          <linearGradient key={`${part}-${key}`} className={`bgt-dial-${part}`} id={`${uid}-${part}-${key}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="416">
            <stop offset="0" style={color ? { stopColor: color } : undefined} />
            <stop offset="1" style={color ? { stopColor: color } : undefined} />
          </linearGradient>
        )))}
      </defs>
      {arcs.map((arc, index) => (
        <path key={rows[index].name} d={wedge(arc.start, arc.end, split)} fill={`url(#${uid}-fill-${index})`} stroke={`url(#${uid}-stroke-${index})`} opacity={active && active !== rows[index].name ? 0.35 : 1} onPointerEnter={() => onHover(rows[index].name)} />
      ))}
      <circle className="spend-expense-track" cx={full.cx} cy={full.cy} r={full.outer - band / 2} strokeWidth={band} />
      <path d={whole ? annulus(outer) : wedge(Math.PI / 2, Math.PI / 2 - turn, outer, (32 * 416) / 400)} fill={`url(#${uid}-fill-left)`} stroke={`url(#${uid}-stroke-left)`} fillRule={whole ? "evenodd" : undefined} />
    </svg>
  );
}

/** What is left of this month's category budgets. `showOver` lets overspending go below zero. */
export function BudgetCard({ budgetFigures, categories = [], onSeeMore, showOver = false }) {
  const [open, setOpen] = useState(false);
  const wide = useWide();
  const [hover, setHover] = useState(null);
  const [page, setPage] = useState(0);
  const uid = useId().replaceAll(":", "");
  const rows = budgetRows(budgetFigures, categories, showOver);
  const lines = budgetLines(rows);
  // Phones unfold the whole list; only the fixed-height desktop card pages it.
  const pages = wide
    ? Array.from({ length: Math.max(1, Math.ceil(lines.length / PAGE)) }, (_, index) => lines.slice(index * PAGE, (index + 1) * PAGE))
    : [lines];
  const safePage = Math.min(page, pages.length - 1);
  const limit = rows.reduce((sum, row) => sum + row.limit, 0);
  const left = rows.reduce((sum, row) => sum + row.left, 0);
  const share = limit > 0 ? (left / limit) * 100 : 0;
  const picked = rows.find((row) => row.name === hover);
  const dialLeft = picked ? picked.left : left;
  const leftText = left < 0 ? formatSignedRupiah(left) : formatRupiah(left);

  return (
    <article className={wide ? "bgt is-wide" : "bgt"}>
      <header className="bgt-head">
        <h2>Budget</h2>
        {onSeeMore ? (wide
          ? <Button variant="dropdown" className="bgt-go" onClick={onSeeMore}>See more</Button>
          : <Button variant="nude" rightIcon={arrowRight} onClick={onSeeMore}>See more</Button>) : null}
      </header>
      <div className="bgt-well">
        {wide ? (
          <div className="bgt-gauge" role="img" aria-label={`${share.toFixed(0)} percent of budget left`}>
            <BudgetDial share={share} tone={level(share)} rows={rows} active={picked?.name} onHover={setHover} />
            <div className="bgt-gauge-text">
              <p className="bgt-label">{picked ? picked.name : "Remaining"}</p>
              <p className="bgt-value"><CopyAmount odometer base={leftText}>{dialLeft < 0 ? formatSignedRupiah(dialLeft) : formatRupiah(dialLeft)}</CopyAmount></p>
              <p className="bgt-label">{(picked?.share ?? share).toFixed(1)}% of {formatRupiah(picked?.limit ?? limit)}</p>
            </div>
          </div>
        ) : null}
        <div className="bgt-amount">
          <p className="bgt-label">Remaining budget</p>
          <p className="bgt-value"><CopyAmount odometer>{leftText}</CopyAmount></p>
        </div>
        <div className="bgt-meta">
          <span>Remaining <b>{share.toFixed(1)}%</b></span>
          <span><b>{formatRupiah(limit)}</b></span>
        </div>
        <div className="bgt-track" role="img" aria-label={`${share.toFixed(0)} percent of budget left`}>
          <ProgressBar level={level(share)} value={share} />
        </div>
        <div className={`bgt-fold${open || wide ? " is-open" : ""}`} inert={!open && !wide}>
          <div className="bgt-list">
            <div className="spend-pages">
              <div className="spend-page-track" style={{ width: `${pages.length * 100}%`, transform: `translateX(-${(safePage * 100) / pages.length}%)` }}>
                {pages.map((pageLines, pageIndex) => (
                  <ul className="bgt-rows spend-page" key={pageIndex} aria-hidden={pageIndex === safePage ? undefined : true}>
                    {pageLines.map((row, index) => (
                      <li key={row.key} className={row.nested ? "is-sub" : undefined}>
                        <span className="bgt-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: categoryMark(row.icon, row.category, row.color, `${uid}-${pageIndex}-${index}`) }} />
                        <span className="bgt-name"><span className="bgt-title">{row.name}</span><i aria-hidden="true" /><span className="bgt-share">{row.share < 0 ? "Over budget" : `${row.share.toFixed(1)}% left`}</span></span>
                        <b>{formatCompactRupiah(row.left)}<span className="bgt-total"> / {formatCompactRupiah(row.limit).replace("Rp", "")}</span></b>
                        <div className="bgt-row-track"><ProgressBar level={level(row.share)} value={row.share} /></div>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
            {pages.length > 1 ? (
              <div className="spend-grip bgt-grip">
                <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous budgets" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} />
                <StepTrack steps={pages.length} index={safePage} label="Budget page" onChange={setPage} />
                <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next budgets" disabled={safePage >= pages.length - 1} onClick={() => setPage(safePage + 1)} />
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <div className="bgt-indicators" hidden={wide}>
        <Button variant="nude" className="bgt-more" rightIcon={open ? buttonIcons.arrowUp : buttonIcons.arrowDown} aria-expanded={open} onClick={() => setOpen((on) => !on)}>
          {open ? "See less" : "See more"}
        </Button>
      </div>
    </article>
  );
}
