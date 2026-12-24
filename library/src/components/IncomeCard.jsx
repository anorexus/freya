import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { scopeSvg } from "../assets/iconography/index.js";
import { formatRupiah } from "../money.js";
import { startSheetDrag } from "../sheetDrag.js";
import { BigAmount, Radio } from "./AddTransactionCardV2.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { SlideDelete } from "./SlideDelete.jsx";
import { turnPage } from "./TransactionDetails.jsx";
import "./AddTransactionCardV2.css";
import "./InstallmentCard.css";
import "./IncomeCard.css";

const TABS = [["income", "Income", buttonIcons.income], ["expense", "Expense", buttonIcons.expense]];
const SOURCES = [["typed", "Set amount"], ["median", "Typical income"]];
const BASES = [["custom", "Custom"], ["planned", "Based on monthly plan"], ["6", "6-month average"], ["12", "12-month average"]];

const digits = (text) => text.slice(0, 12);
const rounded = (amount) => (amount > 0 ? String(Math.round(amount)) : "");
const monthName = (month, style) => new Date(2026, month - 1, 1).toLocaleDateString("en-GB", { month: style });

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

function Glyph({ svg }) {
  const uid = useId().replaceAll(":", "");
  return <span className="income-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

/** Folds away when there is nothing to say, and keeps its last words while it does. */
function Note({ text }) {
  const last = useRef(text);
  useEffect(() => { if (text) {last.current = text;} }, [text]);
  return (
    <div className={text ? "at2-slot is-open" : "at2-slot"} inert={!text}>
      <div className="at2-slot-in"><p className="income-note" role="status">{text || last.current}</p></div>
    </div>
  );
}

/** Adds a bonus, or opens a saved one, which turns editable once a field is touched. */
function BonusPage({ bonus, onSave, onDelete }) {
  const [amount, setAmount] = useState(bonus ? String(bonus.amount) : "");
  const [name, setName] = useState(bonus?.name ?? "");
  const [month, setMonth] = useState(bonus?.month ?? new Date().getMonth() + 1);
  const [editing, setEditing] = useState(!bonus);
  const nameRef = useRef(null);
  const busyRef = useRef(false);
  const step = (by) => { setMonth((current) => ((current + by + 11) % 12) + 1); setEditing(true); };

  return (
    <form
      className="at2-shell is-form"
      onFocus={(event) => { if (event.target.matches("input")) {setEditing(true);} }}
      onSubmit={(event) => {
        event.preventDefault();
        if (amount && name.trim()) {onSave({ name: name.trim(), month, amount: Number(amount) });}
      }}
    >
      <BigAmount label="Amount" value={amount} onChange={(next) => setAmount(digits(next))} />
      <div className="at2-well">
        <label className="at2-title-row">
          <input ref={nameRef} aria-label="Bonus name" placeholder="Bonus name" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="install-line" />
        <div className="income-row">
          <span>Bonus every</span>
          <div className="income-month">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Earlier month" onClick={() => step(-1)} />
            <span aria-live="polite">{monthName(month, "short")}</span>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Later month" onClick={() => step(1)} />
          </div>
        </div>
      </div>
      {editing ? (
        <div className="at2-footer income-actions" key="save">
          <Button variant="primary" className="at2-save" type="submit" disabled={!amount || !name.trim()}>Save</Button>
        </div>
      ) : (
        <SlideDelete key="view" className="income-actions" busyRef={busyRef} onDelete={onDelete}>
          <Button variant="secondary" className="at2-detail-edit" icon={buttonIcons.edit} onClick={() => nameRef.current?.focus()}>Edit</Button>
        </SlideDelete>
      )}
    </form>
  );
}

/**
 * Sets what the projection counts: monthly income, yearly bonuses and the expense basis.
 * Bonuses save on their own page through `onExtras`. `onSave` gets a null income for the median, and a number as the basis for typed expenses.
 */
export function IncomeCard({ income, extras, median, months, expenseBasis, planned, averages, onExtras, onSave, onClose }) {
  const titleId = useId();
  const [tab, setTab] = useState("income");
  const [source, setSource] = useState(income === null && months > 0 ? "median" : "typed");
  const [amount, setAmount] = useState(income === null ? "" : String(income));
  const [basis, setBasis] = useState(typeof expenseBasis === "number" ? "custom" : expenseBasis);
  const [custom, setCustom] = useState(typeof expenseBasis === "number" ? String(expenseBasis) : "");
  // null: the settings. An index into `extras`, or -1 for a new bonus.
  const [bonus, setBonus] = useState(null);
  const [out, setOut] = useState(false);
  const typed = source === "typed";
  const basisAmount = basis === "planned" ? planned || averages[6] : averages[basis];
  const blank = tab === "income" ? typed && !amount : basis === "custom" && !custom;
  const close = () => setOut(true);
  const leaveBonus = () => turnPage("back", () => setBonus(null));

  useEffect(() => {
    function onKey(event) {
      if (event.key !== "Escape") {return;}
      if (bonus === null) {close();} else {leaveBonus();}
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function incomeNote() {
    if (typed) {return "";}
    return months ? `The middle value of your salary over the last ${months} full ${months === 1 ? "month" : "months"}` : "No full month logged yet. Set an amount instead.";
  }

  function expenseNote() {
    if (basis === "custom") {return "";}
    if (basis === "planned" && planned) {return "Budgets, allowances and bills in your planner";}
    if (!months) {return "No full month logged yet, so there's no average";}
    if (basis === "planned") {return "No monthly plans yet, so this uses your 6-month average";}
    const averaged = basis === "12" ? months : Math.min(6, months);
    return `Average spending over your last ${averaged} full ${averaged === 1 ? "month" : "months"}`;
  }

  function pickBasis(next) {
    // Starts from the figure on screen, so there is something to adjust.
    if (next === "custom" && !custom) {setCustom(rounded(basisAmount));}
    setBasis(next);
  }

  function settingsPage() {
    return (
      <form
        className="at2-shell is-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (blank) {return;}
          // A field left blank on the other tab keeps what was saved.
          const nextIncome = amount ? Number(amount) : income;
          const nextCustom = custom ? Number(custom) : expenseBasis;
          onSave(typed ? nextIncome : null, basis === "custom" ? nextCustom : basis);
          close();
        }}
      >
        <Choice label="Projection settings" options={TABS} value={tab} onChange={setTab} />
        {tab === "income" ? (
          <div className="income-panel" key="income">
            <BigAmount
              label={typed ? "Monthly income" : "Typical income"}
              value={typed ? amount : rounded(median)}
              onChange={typed ? (next) => setAmount(digits(next)) : null}
              note={<Note text={incomeNote()} />}
            />
            <div className="at2-well">
              <Choice label="Income source" options={SOURCES} value={source} onChange={setSource} />
              <div className="install-line" />
              {extras.map((item, index) => (
                <button type="button" className="income-row income-bonus" key={index} onClick={() => turnPage("forward", () => setBonus(index))}>
                  <span className="income-name">{item.name}<small>Every {monthName(item.month, "long")}</small></span>
                  <span className="income-value">{formatRupiah(item.amount)}<Glyph svg={buttonIcons.arrowRight} /></span>
                </button>
              ))}
              <button type="button" className="income-row" onClick={() => turnPage("forward", () => setBonus(-1))}>
                <span>Add bonus</span>
                <span className="income-value"><Glyph svg={buttonIcons.addOutline} /></span>
              </button>
            </div>
          </div>
        ) : (
          <div className="income-panel" key="expense">
            <BigAmount
              label="Monthly expenses"
              value={basis === "custom" ? custom : rounded(basisAmount)}
              onChange={basis === "custom" ? (next) => setCustom(digits(next)) : null}
              note={<Note text={expenseNote()} />}
            />
            <div className="at2-well" role="radiogroup" aria-label="Expenses based on">
              {BASES.map(([id, label]) => (
                <label className="income-basis" key={id}>
                  <input type="radio" name={`${titleId}-basis`} checked={basis === id} onChange={() => pickBasis(id)} />
                  {label}
                  <Radio state={basis === id ? "selected" : "unselected"} />
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="at2-footer income-actions">
          <Button variant="primary" className="at2-save" type="submit" disabled={blank}>Save</Button>
        </div>
      </form>
    );
  }

  return createPortal(
    <div className={`at2-overlay${out ? " is-out" : ""}`} onPointerDown={(event) => event.stopPropagation()} onMouseDown={close} onAnimationEnd={(event) => { if (out && event.target.classList.contains("at2")) {onClose();} }}>
      <section className="at2 is-install is-projection" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()} onPointerDown={(event) => startSheetDrag(event, () => { setOut(true); window.setTimeout(onClose, 200); })}>
        <header className="at2-nav">
          <div className="at2-handle" aria-hidden="true" />
          {bonus === null ? null : <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={leaveBonus} />}
          <h2 id={titleId}>{bonus === null ? "Projection settings" : bonus < 0 ? "Add bonus" : "Bonus"}</h2>
          {bonus === null ? <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={close} /> : null}
        </header>
        {bonus === null ? settingsPage() : (
          <BonusPage
            bonus={extras[bonus]}
            onSave={(next) => { onExtras(bonus < 0 ? [...extras, next] : extras.map((item, index) => (index === bonus ? next : item))); leaveBonus(); }}
            onDelete={() => { onExtras(extras.filter((_, index) => index !== bonus)); leaveBonus(); }}
          />
        )}
      </section>
    </div>,
    document.body,
  );
}
