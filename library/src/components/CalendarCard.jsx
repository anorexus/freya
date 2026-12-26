import { createPortal } from "react-dom";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { TransactionRow, categoryMarkUrl, categoryPaint } from "./TransactionListCard.jsx";
import { netting } from "../expense.js";
import { arrowRight, arrowDown, arrowUp,billerNetflix, billerClaude, billerApple, billerYoutube, billerGrokBuild, billerMyRepublic, billerPln, billerGoogle, billerGrab, billerFigma, check, add as plus } from "../assets/iconography/index.js";
import { Button, buttonIcons } from "./Button.jsx";
import { startSheetDrag } from "../sheetDrag.js";
import { startSwipeStep } from "../swipeBack.js";
import { formatRupiah } from "../money.js";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { isPlanSettled, monthlyDue } from "../../../src/data/plans.ts";
import "./AddTransactionCardV2.css";
import "./CalendarCard.css";

const svgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// Biller logos live in assets/iconography/biller; bills without one show their category icon.
const BILLER_LOGOS = {
  netflix: svgUrl(billerNetflix),
  claude: svgUrl(billerClaude),
  apple: svgUrl(billerApple),
  icloud: svgUrl(billerApple),
  youtube: svgUrl(billerYoutube),
  grok: svgUrl(billerGrokBuild),
  myrepublic: svgUrl(billerMyRepublic),
  pln: svgUrl(billerPln),
  google: svgUrl(billerGoogle),
  grab: svgUrl(billerGrab),
  figma: svgUrl(billerFigma),
};
const logoFor = (name) => BILLER_LOGOS[name.toLowerCase().replaceAll(/[^a-z]/g, "")];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Does this once/recurring plan fall due on `date`? Paid and skipped periods are excluded.
function dueOn(plan, date) {
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  if (isPlanSettled(plan, date, monthStartDay())) {return false;}
  const every = String(plan.every || "");
  if (plan.kind === "once") {return plan.date === `${stamp}-${String(date.getDate()).padStart(2, "0")}`;}
  if (plan.kind !== "recurring") {return false;}
  if (plan.frequency === "daily") {return true;}
  if (plan.frequency === "weekly") {return WEEKDAYS[date.getDay()].toLowerCase() === every.slice(0, 3).toLowerCase();}
  if (plan.frequency === "monthly") {return monthlyDue(plan, date.getFullYear(), date.getMonth())?.getDate() === date.getDate();}
  if (plan.frequency === "annually") {return every === `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;}
  return false;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, count) {
  const next = startOfDay(date);
  next.setDate(next.getDate() + count);
  return next;
}

function formatCompact(amount, short = false) {
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1_000_000) {
    const jt = (abs / 1_000_000).toFixed(1).replace(/\.0$/, "").replace(".", ",");
    return short ? `${jt}jt` : `Rp${jt}jt`;
  }
  if (short) {return abs >= 1000 ? `${Math.round(abs / 1000)}rb` : String(abs);}
  const body = abs.toString().replaceAll(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `Rp${body}`;
}

function dayFacts(transactions, plans, date, categories) {
  const key = startOfDay(date).getTime();
  const bills = plans.filter((plan) => dueOn(plan, date)).map((plan) => ({ name: plan.name, biller: plan.biller, category: plan.category || plan.name }));
  // Rows for the day sheet: bills still due, then what was spent or received.
  const items = plans.filter((plan) => dueOn(plan, date)).map((plan) => ({ id: `plan-${plan.name}`, amount: plan.amount, due: true, row: { name: "", category_l1: plan.category || plan.name, beneficiary: "", wallet_id: plan.walletId || "", type: "EXPENSE", amount: plan.amount, spent: plan.amount, date, time: "" }, title: plan.name, plan }));
  let income = 0;
  let expense = 0;
  const settled = netting(transactions);
  transactions.forEach((transaction, index) => {
    if (startOfDay(transaction.date).getTime() !== key) {return;}
    const spend = settled.spend[index];
    if (spend && (settled.type[index] === "INCOME" || settled.type[index] === "EXPENSE")) {
      items.push({ id: `tx-${index}`, amount: spend, income: settled.type[index] === "INCOME", row: { ...transaction, spent: spend, shownType: settled.type[index] } });
    }
    if (settled.type[index] === "INCOME") {income += settled.spend[index];}
    if (settled.type[index] === "EXPENSE") {expense += settled.spend[index];}
    // Beneficiary counts as a bill only when it is a known biller; most are people.
    const biller = String(transaction.beneficiary || "").split(/[,;&]/).map((part) => part.trim()).find((part) => logoFor(part));
    const name = transaction.bill || transaction.subscription || biller;
    if (name && !bills.some((bill) => bill.name === name)) {bills.push({ name, biller: name, category: transaction.category_l1 });}
  });
  return { income, expense, items, bills: bills.map((bill) => {
    const paint = categoryPaint(bill.category, categories, "EXPENSE");
    return { name: bill.name, logo: logoFor(bill.biller || "") || categoryMarkUrl(paint.icon, bill.category || "", paint.color) };
  }) };
}

// Overlapping 16px marks, never more than 3 slots; overflow becomes "+N" in the last slot.
function BillStack({ bills }) {
  if (bills.length === 0) {return <span className="cal-subs" />;}
  const shown = bills.length > 3 ? bills.slice(0, 2) : bills;
  const extra = bills.length - shown.length;
  return (
    <span className="cal-subs" aria-label={bills.map((bill) => bill.name).join(", ")}>
      {shown.map((bill) => (
        <span key={bill.name} className="cal-sub">
          <img src={bill.logo} alt="" width="20" height="20" />
        </span>
      ))}
      {extra > 0 ? <span className="cal-sub is-more">+{extra}</span> : null}
    </span>
  );
}

// Same row structure as an upcoming payment, for the no-plans and all-done states.
function PlanState({ icon, tone, title, meta, onClick }) {
  return (
    <button type="button" className="tx-row" disabled={!onClick} onClick={onClick} style={onClick ? undefined : { pointerEvents: "none" }}>
      <div className="tx-main">
        <span className="tx-mark-wrap">
          <span className="tx-mark" style={{ "--tx": tone, color: tone }} dangerouslySetInnerHTML={{ __html: icon.replaceAll("#E8E8E8", "currentColor") }} />
        </span>
        <span className="tx-copy">
          <span className="tx-title"><span className="tx-name">{title}</span></span>
          <span className="tx-meta"><span className="tx-date">{meta}</span></span>
        </span>
      </div>
    </button>
  );
}

export function CalendarCard({ transactions = [], plans = [], today = new Date(), focus = today, onToday = () => {}, onSeeMore = () => {}, onAddPlan, onOpenUpcoming, upcoming = [], categories = [], wallets = [], title, planner = false, planLogo }) {
  const upId = useId().replaceAll(":", "");
  const cardRef = useRef(null);
  const [visibleCount, setVisibleCount] = useState(7);
  const realToday = startOfDay(today);
  const anchor = startOfDay(focus);
  const focusTime = anchor.getTime();
  const [shift, setShift] = useState(0);
  // Month view is only reachable from the planner's "See more" toggle on mobile.
  const [monthOpen, setMonthOpen] = useState(false);
  const expanded = planner && monthOpen;
  const wellRef = useRef(null);
  const wellHeight = useRef(0);
  const wasCompact = useRef(null);
  const [selected, setSelected] = useState(focusTime);
  // Slides the days in from the side they come from, for both the arrows and a swipe.
  function step(by) {
    setShift((value) => value + by);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {return;}
    wellRef.current?.querySelectorAll(".cal-weekdays, .cal-row").forEach((node) => node.animate(
      [{ transform: `translateX(${by * 32}px)`, opacity: 0.4, filter: "blur(var(--transition-blur-side))" }, { transform: "none", opacity: 1, filter: "blur(0)" }],
      { duration: 200, easing: "ease-out" },
    ));
  }
  // Day sheet: `sheet` is the open day; `shown` outlives it so the exit animation can play.
  const [sheet, setSheet] = useState(null);
  const [shown, setShown] = useState(null);
  const closeSheet = () => setSheet(null);

  useEffect(() => {
    if (sheet !== null) {
      setShown(sheet);
      const onKey = (event) => { if (event.key === "Escape") {setSheet(null);} };
      document.addEventListener("keydown", onKey);
      const previous = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.removeEventListener("keydown", onKey);
        document.body.style.overflow = previous;
      };
    }
    // Matches the details card: 0.2s card leave plus the overlay fade.
    const timer = window.setTimeout(() => setShown(null), 300);
    return () => window.clearTimeout(timer);
  }, [sheet]);

  useEffect(() => {
    setShift(0);
    setSelected(focusTime);
  }, [focusTime]);

  // Layout effect: measure before first paint so mobile never flashes the desktop layout.
  useLayoutEffect(() => {
    const node = cardRef.current;
    if (!node) {return undefined;}
    const apply = () => {
      const width = node.clientWidth;
      const narrowView = !planner && window.innerWidth < 1024;
      setVisibleCount(narrowView || width < 560 ? 3 : width < 860 ? 5 : 7);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const compact = visibleCount === 3;
  const center = addDays(anchor, shift);
  let days;
  if (compact && !expanded) {
    // Mobile: seven days centered on the focus day, one day per step like desktop.
    days = Array.from({ length: 7 }, (_, index) => addDays(center, index - 3));
  } else if (compact) {
    // Mobile expanded: the whole month's Sunday-first weeks.
    const first = expanded ? new Date(center.getFullYear(), center.getMonth(), 1) : center;
    const last = expanded ? new Date(center.getFullYear(), center.getMonth() + 1, 0) : center;
    const from = addDays(first, -first.getDay());
    const count = Math.ceil((Math.round((last - from) / 86_400_000) + 1) / 7) * 7;
    days = Array.from({ length: count }, (_, index) => addDays(from, index));
  } else {
    const span = Math.floor(visibleCount / 2);
    days = Array.from({ length: visibleCount }, (_, index) => addDays(center, index - span));
  }

  // Animate the well between week and month height (standard curve), skipped for reduced motion.
  useLayoutEffect(() => {
    const node = wellRef.current;
    if (!node) {return undefined;}
    node.style.height = "";
    const to = node.offsetHeight;
    const from = wellHeight.current;
    wellHeight.current = to;
    const layoutChanged = wasCompact.current !== compact;
    wasCompact.current = compact;
    if (layoutChanged || !from || from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {return undefined;}
    node.style.height = `${from}px`;
    node.style.overflow = "hidden";
    node.getBoundingClientRect();
    node.style.transition = "height 300ms cubic-bezier(0.4, 0, 0.2, 1)";
    node.style.height = `${to}px`;
    node.querySelector(".cal-row")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
    const done = () => {
      node.style.transition = "";
      node.style.height = "";
      node.style.overflow = "";
    };
    node.addEventListener("transitionend", done, { once: true });
    // Fallback: a page that disables transitions never fires transitionend.
    const fallback = window.setTimeout(done, 350);
    return () => {
      node.removeEventListener("transitionend", done);
      window.clearTimeout(fallback);
    };
  }, [expanded, compact, shift]);

  return (
    <article className={`cal-card${planner ? " is-planner" : ""}`} ref={cardRef}>
      <header className="cal-head">
        <h2>{title || (compact ? "Upcoming payment" : "Calendar")}</h2>
        {compact && !planner ? (
          <Button variant="nude" rightIcon={arrowRight} onClick={onSeeMore}>See more</Button>
        ) : (
          <Button
            variant="secondary"
            onClick={() => {
              setShift(0);
              setSelected(realToday.getTime());
              onToday();
            }}
          >
            Today
          </Button>
        )}
      </header>
      <div ref={wellRef} className={`cal-well${compact ? " is-compact" : ""}`} style={{ "--cal-days": compact ? 7 : visibleCount }} onPointerDown={compact && expanded ? undefined : (event) => startSwipeStep(event, step)}>
        <div className="cal-weekdays">
          {(compact ? days.slice(0, 7) : days).map((day) => (
            <div key={day.getTime()} className="cal-weekday">{compact ? WEEKDAYS[day.getDay()][0] : WEEKDAYS[day.getDay()]}</div>
          ))}
        </div>
        <div className="cal-row">
          {days.map((day) => {
            const time = day.getTime();
            const facts = dayFacts(transactions, plans, day, categories);
            const isToday = time === realToday.getTime();
            const isSelected = time === selected;
            const upcoming = time > realToday.getTime();
            const outside = compact && expanded && day.getMonth() !== center.getMonth();
            const tone = compact && isSelected ? "is-selected" : outside ? "is-outside" : isToday ? "is-today" : isSelected ? "is-selected" : upcoming ? "is-upcoming" : "is-past";
            // A phone day still to come shows what is due on it.
            const expense = facts.expense + (compact && upcoming ? facts.items.reduce((sum, item) => sum + (item.due ? item.amount : 0), 0) : 0);
            const amounts = [
              expense > 0 ? <span key="expense">{formatCompact(expense, compact)}</span> : null,
              facts.income > 0 ? <span key="income" className="is-income">{formatCompact(facts.income, compact)}</span> : null,
            ];
            const bill = facts.bills.length === 1 ? facts.bills[0] : null;
            const billLabel = bill ? bill.name : facts.bills.length > 1 ? `${facts.bills.length} Bills` : "";
            return (
              <button
                key={time}
                type="button"
                className={`cal-day ${tone}`}
                aria-current={isToday ? "date" : undefined}
                onClick={() => {
                  setSelected(time);
                  setSheet(time);
                }}
              >
                <div className="cal-date">
                  <span className="cal-num">{day.getDate()}</span>
                  {compact ? (
                    <BillStack bills={facts.bills} />
                  ) : billLabel ? (
                    <span className="cal-bill">
                      {bill ? <img src={bill.logo} alt="" width="16" height="16" /> : null}
                      {billLabel}
                    </span>
                  ) : null}
                </div>
                {upcoming && !compact ? null : (
                  <div className="cal-amounts">{compact ? amounts.reverse() : amounts}</div>
                )}
              </button>
            );
          })}
        </div>
        {compact && expanded ? null : (
          <div className="cal-grip">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous day" onClick={() => step(-1)} />
            <span className="cal-track" aria-hidden="true" />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next day" onClick={() => step(1)} />
          </div>
        )}
      </div>
      {compact && planner ? (
        <Button variant="nude" onClick={() => {
          // Record the height we are leaving so the well animates from the real size.
          wellHeight.current = wellRef.current?.offsetHeight ?? 0;
          setMonthOpen((open) => !open);
        }} aria-expanded={monthOpen}>
          {monthOpen ? "See less" : "See more"}
          <span className="cal-more-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: monthOpen ? arrowUp : arrowDown }} />
        </Button>
      ) : null}
      {shown === null ? null : (() => {
        const day = new Date(shown);
        const facts = dayFacts(transactions, plans, day, categories);
        const diff = Math.round((shown - realToday.getTime()) / 86_400_000);
        const label = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : "";
        const date = day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
        const heading = label ? `${label}, ${date}` : date;
        const count = facts.items.length;
        const total = facts.items.reduce((sum, item) => sum + (item.income ? 0 : item.amount), 0);
        return createPortal(
          <div className={sheet === null ? "at2-overlay is-out" : "at2-overlay"} onMouseDown={closeSheet}>
            <section className="at2 is-detail is-day" role="dialog" aria-modal="true" aria-label={heading} onMouseDown={(event) => event.stopPropagation()} onPointerDown={(event) => startSheetDrag(event, closeSheet)}>
              <header className="at2-nav at2-detail-nav">
                <h2>{heading}</h2>
                <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={closeSheet} />
              </header>
              <div className="at2-shell">
                <div className="at2-handle" aria-hidden="true" />
                <div className="at2-amount is-details">
                  <label className="is-filled">{formatRupiah(total)}</label>
                  <span className="at2-amount-name">{heading} · {count === 0 ? "No payments" : `${count} ${count === 1 ? "payment" : "payments"}`}</span>
                </div>
                <div className="cal-upcoming cal-day-list">
                  {facts.items.map((item, index) => (
                    <TransactionRow key={item.id} row={item.row} title={item.title} logo={item.plan ? planLogo?.(item.plan) : undefined} stamp={item.due ? (diff === 0 ? "Due today" : diff < 0 ? "Overdue" : `Due in ${diff}d`) : undefined} showBeneficiary={false} iconId={`${upId}-day-${index}`} categories={categories} wallets={wallets} />
                  ))}
                </div>
              </div>
            </section>
          </div>,
          document.body,
        );
      })()}
      {compact && upcoming.length ? (
        <div className="cal-upcoming">
          {upcoming.map((row, index) => (
            <TransactionRow key={row.id} row={row} title={row.title} logo={row.logo} stamp={row.stamp} showBeneficiary={false} iconId={`${upId}-${index}`} categories={categories} wallets={wallets} onOpen={onOpenUpcoming} />
          ))}
        </div>
      ) : compact && !planner ? (
        <div className="cal-upcoming">
          {plans.some((plan) => plan.kind === "once" || plan.kind === "recurring") ? (
            <PlanState icon={check} tone="var(--typography-positive)" title="All done" meta="No more payments coming up" />
          ) : (
            <PlanState icon={plus} tone="var(--typography-body)" title="Add scheduled payment" meta="Nothing planned yet" onClick={onAddPlan} />
          )}
        </div>
      ) : null}
    </article>
  );
}






