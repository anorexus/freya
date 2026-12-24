import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { customDate, holidayMoves, includeSavings, monthStartDay, paydayOverrides, projectedExpenses, projectedExtras, projectedIncome, setCustomDate, setHolidayMoves, setIncludeSavings, setMonthStartDay, setPaydayOverride, setProjectedExpenses, setProjectedExtras, setProjectedIncome } from "../../../src/data/localLedger.ts";
import { arrowRight, calendar, calendarDuotone, category, savings, scopeSvg, settings } from "../assets/iconography/index.js";
import { wealthOutlook } from "../outlook.js";
import { paydayDate, useHolidayYears } from "../period.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button, buttonIcons, DropMenu, useDismiss } from "./Button.jsx";
import { IncomeCard } from "./IncomeCard.jsx";
import { Toggle } from "./Toggle.jsx";
import "./Dashboard.css";
import "./Settings.css";

export function ordinal(day) {
  const tail = day % 100 >= 11 && day % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][day % 10] ?? "th";
  return `${day}${tail}`;
}
if ([1, 2, 3, 11, 12, 13, 22, 25].map(ordinal).join() !== "1st,2nd,3rd,11th,12th,13th,22nd,25th") {
  throw new Error("ordinal days");
}

const MODES = [{ value: "calendar", label: "1st of the month" }, { value: "custom", label: "Custom date" }, { value: "payday", label: "Payday" }];
const DAYS = Array.from({ length: 27 }, (_, index) => ({ value: index + 2, label: `Every ${ordinal(index + 2)}` }));

/** Without `svg` it is an empty box of the same size. */
function Icon({ svg, uid }) {
  return <span className="set-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg ? scopeSvg(svg, uid) : "" }} />;
}

function Text({ title, detail }) {
  return <span className="set-text">{title}<small>{detail}</small></span>;
}

function Select({ label, options, value, onChange, disabled = false, icon = null }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useDismiss(open, root, () => setOpen(false));
  return (
    <div className="fy-drop set-drop" ref={root}>
      {icon}
      <Button variant="dropdown" aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}>
        {options.find((option) => option.value === value)?.label}
      </Button>
      <DropMenu open={open}>
        {options.map((option) => (
          <li key={option.value}>
            <button type="button" role="option" aria-selected={option.value === value} onClick={() => { setOpen(false); onChange(option.value); }}>
              {option.label}
            </button>
          </li>
        ))}
      </DropMenu>
    </div>
  );
}

/** Picks a month and the day it pays, for the ones the rule gets wrong. */
function PaydayCard({ startDay, onSave, onClose }) {
  const titleId = useId();
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState(null);
  const shown = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const month = `${shown.getFullYear()}-${String(shown.getMonth() + 1).padStart(2, "0")}`;
  const usual = paydayDate(shown.getFullYear(), shown.getMonth(), startDay);
  const day = picked ?? (usual.getMonth() === shown.getMonth() ? usual.getDate() : 1);
  const last = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  const step = (by) => { setOffset(offset + by); setPicked(null); };

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") {onClose();}
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="at2-overlay" onMouseDown={onClose}>
      <section className="at2 is-install" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="at2-nav">
          <h2 id={titleId}>Change payday for one month</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={onClose} />
        </header>
        <div className="at2-shell is-form set-payday">
          <div className="set-row set-step">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" onClick={() => step(-1)} />
            <span className="set-text" aria-live="polite">{shown.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" onClick={() => step(1)} />
          </div>
          <div className="set-row set-step">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Earlier payday" disabled={day <= 1} onClick={() => setPicked(day - 1)} />
            <span className="set-text" aria-live="polite">{new Date(shown.getFullYear(), shown.getMonth(), day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Later payday" disabled={day >= last} onClick={() => setPicked(day + 1)} />
          </div>
          <Button variant="primary" onClick={() => onSave(month, day)}>Save payday</Button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/** @param {{ onMenu?: () => void, onBack?: (how?: { still?: boolean }) => void, onCategories?: () => void, transactions?: unknown[], plans?: unknown[], simulation?: boolean }} props */
export function SettingsPage({ onMenu, onBack, onCategories, transactions = [], plans = [], simulation = false }) {
  const uid = useId().replaceAll(":", "");
  useHolidayYears();
  // Values are read on every render, so a value synced from the ledger shows.
  const [, setTick] = useState(0);
  const saved = () => setTick((tick) => tick + 1);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [paydayOpen, setPaydayOpen] = useState(false);
  const startDay = monthStartDay();
  const cycle = startDay > 1;
  const fixed = customDate();
  const mode = !cycle ? "calendar" : fixed ? "custom" : "payday";
  const withSavings = includeSavings();
  const income = projectedIncome();
  const extras = projectedExtras();
  const basis = projectedExpenses();
  const outlook = wealthOutlook({ transactions, plans, netWorth: 0, income, extras, expenseBasis: basis, startDay });

  return (
    <main className="dash is-settings" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(settings, `${uid}-title`) }} />
          Settings
        </h1>
      </header>
      <div className="dash-content">
        <section className="set-card">
          <h2>Preferences</h2>
          <div className="set-sheet">
            <div className="set-row">
              <Icon svg={savings} uid={`${uid}-savings`} />
              <Text title="Count savings as free to spend" detail="Adds savings balances to the Free to spend card" />
              <Toggle aria-label="Count savings as free to spend" checked={withSavings} onChange={(next) => { setIncludeSavings(next); saved(); }} />
            </div>
            <div className="set-rule" />
            <div className="set-row">
              <Icon svg={calendarDuotone} uid={`${uid}-calendar`} />
              <Text title="Month starts on" detail={simulation ? "Simulation always uses calendar months" : "Sets the dates each month covers"} />
              <Select label="Month starts on" options={MODES} value={mode} disabled={simulation} onChange={(next) => { if (next !== "calendar") {setCustomDate(next === "custom");} setMonthStartDay(next === "calendar" ? 1 : cycle ? startDay : 25); saved(); }} />
            </div>
            {cycle ? (
              <div className="set-mode" key={mode}>
                <div className="set-row">
                  <Icon />
                  <Text title={fixed ? "Start date" : "Usual payday"} detail={fixed ? "Your month starts on this day" : "Your month starts when you get paid"} />
                  <Select label={fixed ? "Start date" : "Usual payday"} icon={<Icon svg={calendar} uid={`${uid}-salary`} />} options={DAYS} value={startDay} onChange={(day) => { setMonthStartDay(day); saved(); }} />
                </div>
                {fixed ? null : (
                  <>
                    <div className="set-row">
                      <Icon />
                      <Text title="Adjust for days off" detail="If payday is a weekend or Indonesian holiday, use the workday before" />
                      <Toggle aria-label="Adjust for days off" checked={holidayMoves()} onChange={(next) => { setHolidayMoves(next); saved(); }} />
                    </div>
                    <button type="button" className="set-row" onClick={() => setPaydayOpen(true)}>
                      <Icon />
                      <Text title="Change payday for one month" detail="For months you're paid on a different day" />
                      <Icon svg={arrowRight} uid={`${uid}-month`} />
                    </button>
                    {paydayOverrides().map(([month, day]) => {
                      const name = new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
                      return (
                        <div className="set-row set-override" key={month}>
                          <span className="set-dot" aria-hidden="true" />
                          <Text title={name} detail={`Payday on the ${ordinal(day)}`} />
                          <Button variant="nude" iconOnly icon={buttonIcons.delete} aria-label={`Remove the ${name} payday`} onClick={() => { setPaydayOverride(month, null); saved(); }} />
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            ) : null}
            <div className="set-rule set-desktop" />
            <button type="button" className="set-row set-desktop" onClick={onCategories}>
              <Icon svg={category} uid={`${uid}-categories`} />
              <Text title="Categories" detail="Add, rename or delete categories" />
              <Icon svg={arrowRight} uid={`${uid}-categories-go`} />
            </button>
            <div className="set-rule" />
            <button type="button" className="set-row" onClick={() => setIncomeOpen(true)}>
              <Icon svg={savings} uid={`${uid}-projection`} />
              <Text title="Projection" detail="Income, bonuses and expenses used in your projection" />
              <Icon svg={arrowRight} uid={`${uid}-projection-go`} />
            </button>
          </div>
        </section>
      </div>
      {paydayOpen ? (
        <PaydayCard
          startDay={startDay}
          onClose={() => setPaydayOpen(false)}
          onSave={(month, day) => { setPaydayOverride(month, day); setPaydayOpen(false); saved(); }}
        />
      ) : null}
      {incomeOpen ? (
        <IncomeCard
          income={income}
          extras={extras}
          median={outlook.medianIncome}
          months={outlook.incomeMonths}
          expenseBasis={basis}
          planned={outlook.plannedExpenses}
          averages={outlook.averages}
          onClose={() => setIncomeOpen(false)}
          onSave={(amount, added, nextBasis) => {
            setProjectedIncome(amount);
            setProjectedExtras(added);
            setProjectedExpenses(nextBasis);
            setIncomeOpen(false);
            saved();
          }}
        />
      ) : null}
    </main>
  );
}
