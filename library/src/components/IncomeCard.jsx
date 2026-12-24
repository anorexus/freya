import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import "./AddTransactionCardV2.css";
import "./InstallmentCard.css";
import "./IncomeCard.css";

const SOURCES = [["typed", "Set amount"], ["median", "Typical salary"]];
const BASES = [["planned", "Planned"], ["6", "6-month avg"], ["12", "12-month avg"]];

const digits = (text) => text.replaceAll(/\D/g, "").replace(/^0+/, "").slice(0, 12);
const monthName = (month) => new Date(2026, month - 1, 1).toLocaleDateString("en-GB", { month: "short" });

export function Choice({ label, options, value, onChange, disabled = false }) {
  const tabsRef = useRef(null);
  const [pill, setPill] = useState(null);

  useLayoutEffect(() => {
    function place() {
      const on = tabsRef.current?.querySelector(".is-on");
      if (on) {setPill({ x: on.offsetLeft, width: on.offsetWidth });}
    }
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [value]);

  return (
    <div className="at2-types" role="tablist" aria-label={label} ref={tabsRef}>
      {pill ? <span className="at2-type-pill" aria-hidden="true" style={{ width: pill.width, transform: `translateX(${pill.x}px)` }} /> : null}
      {options.map(([id, text, icon], index) => (
        <Button
          key={id}
          variant="secondary"
          role="tab"
          icon={icon}
          tabIndex={value === id ? 0 : -1}
          aria-selected={value === id}
          disabled={disabled && value !== id}
          className={value === id ? "at2-type is-on" : "at2-type"}
          onKeyDown={(event) => {
            if (disabled || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) {return;}
            event.preventDefault();
            const next = (index + (event.key === "ArrowRight" ? 1 : options.length - 1)) % options.length;
            onChange(options[next][0]);
            event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
          }}
          onClick={() => onChange(id)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
}

/** Sets what the projection counts: monthly income, yearly bonuses and the expense basis. `onSave` gets a null income for the median. */
export function IncomeCard({ income, extras, median, months, expenseBasis, planned, averages, onSave, onClose }) {
  const titleId = useId();
  const [source, setSource] = useState(income === null && months > 0 ? "median" : "typed");
  const [amount, setAmount] = useState(income === null ? "" : String(income));
  const [basis, setBasis] = useState(expenseBasis);
  const averaged = basis === "12" ? months : Math.min(6, months);
  const typed = source === "typed";
  const nextKey = useRef(extras.length);
  const [rows, setRows] = useState(() => extras.map((item, index) => ({ ...item, amount: String(item.amount), key: index })));
  const patch = (key, change) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const filled = rows.filter((row) => row.name.trim() || row.amount);
  const incomplete = filled.some((row) => !row.name.trim() || !row.amount);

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
          <h2 id={titleId}>Projection</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={onClose} />
        </header>
        <form
          className="at2-shell is-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(typed ? Number(amount) : null, filled.map((row) => ({ name: row.name.trim(), month: row.month, amount: Number(row.amount) })), basis);
          }}
        >
          <div className="income-scroll">
            <h3 className="income-label">Monthly income</h3>
            <Choice label="Income source" options={SOURCES} value={source} onChange={setSource} />
            <div className="at2-well">
              <label className="at2-title-row">
                <input
                  autoFocus
                  inputMode="numeric"
                  aria-label="Monthly income"
                  placeholder="Take-home pay a month"
                  readOnly={!typed}
                  value={typed ? (amount ? formatRupiah(Number(amount)) : "") : formatRupiah(median)}
                  onChange={(event) => setAmount(digits(event.target.value))}
                />
              </label>
              <p className="install-hint">
                {typed
                  ? "Your normal take-home pay. Add bonuses below."
                  : months ? `The middle value of your salary over the last ${months} full ${months === 1 ? "month" : "months"}. It updates as you log.` : "No full month logged yet. Set an amount instead."}
              </p>
              <div className="install-line" />
              {rows.map((row) => (
                <div className="income-extra" role="group" aria-label={row.name || "Bonus"} key={row.key}>
                  <label className="at2-title-row income-name">
                    <input aria-label="Name" placeholder="Bonus name" maxLength={40} value={row.name} onChange={(event) => patch(row.key, { name: event.target.value })} />
                  </label>
                  <label className="at2-title-row income-amount">
                    <input inputMode="numeric" aria-label="Bonus amount" placeholder="Amount" value={row.amount ? formatRupiah(Number(row.amount)) : ""} onChange={(event) => patch(row.key, { amount: digits(event.target.value) })} />
                  </label>
                  <div className="income-month">
                    <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Earlier month" onClick={() => patch(row.key, { month: ((row.month + 10) % 12) + 1 })} />
                    <span aria-live="polite">{monthName(row.month)}</span>
                    <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Later month" onClick={() => patch(row.key, { month: (row.month % 12) + 1 })} />
                  </div>
                  <Button variant="secondary" iconOnly className="income-remove" icon={buttonIcons.delete} aria-label={`Remove ${row.name || "bonus"}`} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} />
                </div>
              ))}
              <div className="income-add">
                <Button
                  variant="secondary"
                  icon={buttonIcons.addOutline}
                  onClick={() => {
                    const key = nextKey.current;
                    nextKey.current += 1;
                    setRows((current) => [...current, { name: "", month: new Date().getMonth() + 1, amount: "", key }]);
                  }}
                >
                  Add bonus
                </Button>
              </div>
              <p className="install-hint">
                {incomplete ? "Give each bonus a name and an amount to save." : "Enter only what you get on top of normal pay that month, after tax. It repeats every year."}
              </p>
            </div>
            <h3 className="income-label">Monthly expenses</h3>
            <Choice label="Expenses based on" options={BASES} value={basis} onChange={setBasis} />
            <div className="at2-well">
              <p className="at2-title-row income-basis" aria-live="polite">{formatRupiah(Math.round(basis === "planned" ? planned || averages[6] : averages[basis]))}</p>
              <p className="install-hint">
                {basis === "planned"
                  ? planned
                    ? `Budgets, allowances and bills in your planner. Your 6-month average is ${formatRupiah(Math.round(averages[6]))}.`
                    : "No monthly plans yet, so this uses your 6-month average."
                  : months ? `Average spending over your last ${averaged} full ${averaged === 1 ? "month" : "months"}, one-time purchases included.` : "No full month logged yet, so there's no average."}
              </p>
            </div>
          </div>
          <div className="at2-footer">
            <Button variant="primary" className="at2-save" type="submit" disabled={(typed && !amount) || incomplete}>Save</Button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}
