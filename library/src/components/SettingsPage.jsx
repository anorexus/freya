import { useId, useRef, useState } from "react";
import { customDate, includeSavings, monthStartDay, projectedExpenses, projectedExtras, projectedIncome, setCustomDate, setIncludeSavings, setMonthStartDay, setProjectedExpenses, setProjectedExtras, setProjectedIncome } from "../../../src/data/localLedger.ts";
import { arrowLeft, arrowRight, calendar, calendarDuotone, savings, scopeSvg, settings } from "../assets/iconography/index.js";
import { wealthOutlook } from "../outlook.js";
import { useHolidayYears } from "../period.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button, DropMenu, useDismiss } from "./Button.jsx";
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

export function Select({ label, options, value, onChange, disabled = false, icon = null }) {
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

/** @param {{ onBack?: (how?: { still?: boolean }) => void, transactions?: unknown[], plans?: unknown[], simulation?: boolean }} props */
export function SettingsPage({ onBack, transactions = [], plans = [], simulation = false }) {
  const uid = useId().replaceAll(":", "");
  useHolidayYears();
  // Values are read on every render, so a value synced from the ledger shows.
  const [, setTick] = useState(0);
  const saved = () => setTick((tick) => tick + 1);
  const [incomeOpen, setIncomeOpen] = useState(false);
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
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${uid}-back`) }} />
            </button>
          ) : null}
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
                  <Text title={fixed ? "Start date" : "Usual payday"} detail={fixed ? "Your month starts on this day" : "Used until your salary is recorded"} />
                  <Select label={fixed ? "Start date" : "Usual payday"} icon={<Icon svg={calendar} uid={`${uid}-salary`} />} options={DAYS} value={startDay} onChange={(day) => { setMonthStartDay(day); saved(); }} />
                </div>
              </div>
            ) : null}
            <div className="set-rule" />
            <button type="button" className="set-row" onClick={() => setIncomeOpen(true)}>
              <Icon svg={savings} uid={`${uid}-projection`} />
              <Text title="Projection" detail="Income, bonuses and expenses used in your projection" />
              <Icon svg={arrowRight} uid={`${uid}-projection-go`} />
            </button>
          </div>
        </section>
      </div>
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
          onExtras={(next) => { setProjectedExtras(next); saved(); }}
          onSave={(amount, nextBasis) => {
            setProjectedIncome(amount);
            setProjectedExpenses(nextBasis);
            saved();
          }}
        />
      ) : null}
    </main>
  );
}
