import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { TransactionRow } from "./TransactionListCard.jsx";
import { netting } from "../expense.js";
import { arrowRight, arrowDown, arrowUp,billerNetflix, billerClaude, billerApple, billerYoutube, billerGrokBuild, billerMyRepublic, billerPln } from "../assets/iconography/index.js";
import { Button, buttonIcons } from "./Button.jsx";
import "./CalendarCard.css";

const svgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// Biller logos live in assets/iconography/biller; bills without one fall back to their initial.
const BILLER_LOGOS = {
  netflix: svgUrl(billerNetflix),
  claude: svgUrl(billerClaude),
  apple: svgUrl(billerApple),
  icloud: svgUrl(billerApple),
  youtube: svgUrl(billerYoutube),
  grok: svgUrl(billerGrokBuild),
  myrepublic: svgUrl(billerMyRepublic),
  pln: svgUrl(billerPln),
};
const logoFor = (name) => BILLER_LOGOS[name.toLowerCase().replaceAll(/[^a-z]/g, "")];

const MOCK_BILLS = [
  { offset: -2, name: "Netflix" },
  { offset: 1, name: "Claude" },
  { offset: 2, name: "YouTube" },
  { offset: 2, name: "iCloud" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

function dayFacts(transactions, anchor, date) {
  const key = startOfDay(date).getTime();
  const offset = Math.round((key - startOfDay(anchor).getTime()) / 86_400_000);
  const bills = MOCK_BILLS.filter((bill) => bill.offset === offset).map((bill) => ({ ...bill }));
  let income = 0;
  let expense = 0;
  const settled = netting(transactions);
  transactions.forEach((transaction, index) => {
    if (startOfDay(transaction.date).getTime() !== key) {return;}
    if (settled.type[index] === "INCOME") {income += settled.spend[index];}
    if (settled.type[index] === "EXPENSE") {expense += settled.spend[index];}
    // Beneficiary counts as a bill only when it is a known biller; most are people.
    const biller = String(transaction.beneficiary || "").split(/[,;&]/).map((part) => part.trim()).find((part) => logoFor(part));
    const name = transaction.bill || transaction.subscription || biller;
    if (name && !bills.some((bill) => bill.name === name)) {bills.push({ name });}
  });
  return { income, expense, bills: bills.map((bill) => ({ ...bill, logo: logoFor(bill.name) })) };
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
          {bill.logo ? <img src={bill.logo} alt="" width="20" height="20" /> : bill.name[0]}
        </span>
      ))}
      {extra > 0 ? <span className="cal-sub is-more">+{extra}</span> : null}
    </span>
  );
}

export function CalendarCard({ transactions = [], today = new Date(), focus = today, onToday = () => {}, onSeeMore = () => {}, onOpenUpcoming, upcoming = [], categories = [], wallets = [], title, planner = false }) {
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
      setVisibleCount(width < 560 ? 3 : width < 860 ? 5 : 7);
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
          <Button variant="nude" onClick={onSeeMore}>
            See more
            <span className="cal-more-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: arrowRight }} />
          </Button>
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
      <div ref={wellRef} className={`cal-well${compact ? " is-compact" : ""}`} style={{ "--cal-days": compact ? 7 : visibleCount }}>
        <div className="cal-weekdays">
          {(compact ? days.slice(0, 7) : days).map((day) => (
            <div key={day.getTime()} className="cal-weekday">{compact ? WEEKDAYS[day.getDay()][0] : WEEKDAYS[day.getDay()]}</div>
          ))}
        </div>
        <div className="cal-row">
          {days.map((day) => {
            const time = day.getTime();
            const facts = dayFacts(transactions, anchor, day);
            const isToday = time === realToday.getTime();
            const isSelected = time === selected;
            const upcoming = time > realToday.getTime();
            const outside = compact && expanded && day.getMonth() !== center.getMonth();
            const tone = outside ? "is-outside" : isToday ? "is-today" : isSelected ? "is-selected" : upcoming ? "is-upcoming" : "is-past";
            const bill = facts.bills.length === 1 ? facts.bills[0] : null;
            const billLabel = bill ? bill.name : facts.bills.length > 1 ? `${facts.bills.length} Bills` : "";
            return (
              <button
                key={time}
                type="button"
                className={`cal-day ${tone}`}
                onClick={() => setSelected(time)}
              >
                <div className="cal-date">
                  <span className="cal-num">{day.getDate()}</span>
                  {compact ? (
                    <BillStack bills={facts.bills} />
                  ) : billLabel ? (
                    <span className="cal-bill">
                      {bill?.logo ? <img src={bill.logo} alt="" width="16" height="16" /> : null}
                      {billLabel}
                    </span>
                  ) : null}
                </div>
                {upcoming ? null : (
                  <div className="cal-amounts">
                    {facts.expense > 0 ? <span>{formatCompact(facts.expense, compact)}</span> : null}
                    {facts.income > 0 ? <span className="is-income">{formatCompact(facts.income, compact)}</span> : null}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        {compact && expanded ? null : (
          <div className="cal-grip">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous day" onClick={() => setShift((value) => value - 1)} />
            <span className="cal-track" aria-hidden="true" />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next day" onClick={() => setShift((value) => value + 1)} />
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
      {compact && upcoming.length ? (
        <div className="cal-upcoming">
          {upcoming.map((row, index) => (
            <TransactionRow key={row.id} row={row} iconId={`${upId}-${index}`} categories={categories} wallets={wallets} onOpen={onOpenUpcoming} />
          ))}
        </div>
      ) : null}
    </article>
  );
}






