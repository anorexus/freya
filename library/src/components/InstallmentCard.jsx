import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TENORS, feeCategory, installmentMonths } from "../installment.js";
import { formatRupiah } from "../money.js";
import { scopeSvg } from "../assets/iconography/index.js";
import { Button, buttonIcons } from "./Button.jsx";
import { DatePickerCard } from "./DatePickerCard.jsx";
import { turnPage } from "./TransactionDetails.jsx";
import "./AddTransactionCardV2.css";
import "./PlanComposer.css";
import "./InstallmentCard.css";
import { startSheetDrag } from "../sheetDrag.js";

function isoOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(date) {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function spendOf(row) {
  const signed = typeof row.signed === "number" ? row.signed : -Math.abs(Number(row.amount) || 0);
  return -signed;
}

function Glyph({ svg }) {
  const uid = useId().replaceAll(":", "");
  return <span className="at2-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

/**
 * Splits one card purchase into monthly rows. `onConfirm({ months })` writes them; the caller cancels the purchase, or removes the payments an edit replaces.
 * `plan` (from `installmentPlan`) opens an existing installment for editing.
 */
export function InstallmentCard({ row, lines, categories = [], plan = null, onClose, onConfirm }) {
  const titleId = useId();
  const [count, setCount] = useState(plan?.count ?? 6);
  const [rate, setRate] = useState(plan?.rate ?? "");
  const [fee, setFee] = useState(plan?.fee ?? "");
  const [first, setFirst] = useState(plan?.first ?? row.date);
  const [dateOpen, setDateOpen] = useState(false);
  // Phones show the date as a card page.
  const [datePage, setDatePage] = useState(false);
  const [dateFocus, setDateFocus] = useState(0);
  const [dateSpot, setDateSpot] = useState({ top: 0, left: 0 });
  const dateRef = useRef(null);
  const datePopRef = useRef(null);
  const typesRef = useRef(null);
  const [pill, setPill] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(event) {
      if (event.key !== "Escape" || busy) {return;}
      if (dateOpen) {setDateOpen(false); return;}
      if (datePage) {turnPage("back", () => setDatePage(false)); return;}
      onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, dateOpen, datePage, onClose]);

  useLayoutEffect(() => {
    function place() {
      const on = typesRef.current?.querySelector(".is-on");
      if (on) {setPill({ x: on.offsetLeft, width: on.offsetWidth });}
    }
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [count, datePage]);

  useLayoutEffect(() => {
    if (!dateOpen) {return undefined;}
    function place() {
      const field = dateRef.current?.getBoundingClientRect();
      const pop = datePopRef.current?.getBoundingClientRect();
      if (!field || !pop) {return;}
      const gap = 8;
      let top = field.bottom + gap;
      if (top + pop.height > window.innerHeight - gap) {top = Math.max(gap, field.top - pop.height - gap);}
      const left = Math.max(gap, Math.min(field.right - pop.width, window.innerWidth - pop.width - gap));
      setDateSpot({ top, left });
    }
    function onPointer(event) {
      if (dateRef.current?.contains(event.target) || datePopRef.current?.contains(event.target)) {return;}
      setDateOpen(false);
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [dateOpen]);

  const ratePct = Number(rate.replace(",", ".")) || 0;
  const adminFee = Number(fee) || 0;
  const source = (lines?.length ? lines : [row]).map((line) => ({
    amount: spendOf(line),
    name: line.name,
    categoryL1: line.category_l1 || "",
    categoryL2: line.category_l2 || "",
  }));
  const months = installmentMonths({ date: isoOf(first), lines: source, count, ratePct, adminFee, feeL1: feeCategory(categories) });
  const monthTotal = (month) => month.lines.reduce((sum, line) => sum + line.amount, 0);

  const leaveDate = () => turnPage("back", () => setDatePage(false));

  function toggleDate() {
    if (window.matchMedia("(width < 1024px)").matches) {
      turnPage("forward", () => setDatePage(true));
      return;
    }
    setDateOpen((current) => !current);
    setDateFocus((current) => current + 1);
  }

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm({ months });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : plan ? "Could not save the plan." : "Could not convert.");
      setBusy(false);
    }
  }

  return createPortal(
    <div className="at2-overlay" onPointerDown={(event) => event.stopPropagation()} onMouseDown={() => { if (!busy) {onClose();} }}>
      <section className="at2 is-install" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()} onPointerDown={(event) => { if (!busy) {startSheetDrag(event, () => window.setTimeout(onClose, 200));} }}>
        <header className="at2-nav">
          <div className="at2-handle" aria-hidden="true" />
          {datePage ? <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={leaveDate} /> : null}
          <h2 id={titleId}>{datePage ? "Select date" : plan ? "Edit installment" : "Convert to installment"}</h2>
          {datePage
            ? <span className="at2-nav-gap" />
            : <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" disabled={busy} onClick={onClose} />}
        </header>
        <div className={datePage ? "at2-shell" : "at2-shell is-form"}>
          {datePage ? (
            <DatePickerCard
              page
              defaultValue={first}
              onCancel={leaveDate}
              onApply={(date) => {
                setFirst(date);
                leaveDate();
              }}
            />
          ) : (<>
          <div className="at2-types" role="tablist" aria-label="Months" ref={typesRef}>
            {pill ? <span className="at2-type-pill" aria-hidden="true" style={{ width: pill.width, transform: `translateX(${pill.x}px)` }} /> : null}
            {TENORS.map((tenor) => (
              <Button
                key={tenor}
                variant="secondary"
                role="tab"
                aria-selected={count === tenor}
                className={count === tenor ? "at2-type is-on" : "at2-type"}
                onClick={() => setCount(tenor)}
              >
                {tenor} months
              </Button>
            ))}
          </div>
          <div className="at2-well">
            <label className="at2-title-row install-interest">
              <input inputMode="decimal" aria-label="Interest per month, percent" placeholder="Interest per month" value={rate} onChange={(event) => setRate(event.target.value.replaceAll(/[^\d.,]/g, ""))} />
              <span className="install-unit" aria-hidden="true">%</span>
            </label>
            <div className="install-line" />
            <label className="at2-title-row">
              <input inputMode="numeric" aria-label="Admin fee" placeholder="Admin fee" value={fee ? Number(fee).toLocaleString("en-US") : ""} onChange={(event) => setFee(event.target.value.replaceAll(/\D/g, ""))} />
            </label>
            <div className="install-line" />
            <div className="at2-date at2-row at2-combo" ref={dateRef}>
              <span>First installment date</span>
              <span className="at2-value">
                <Glyph svg={buttonIcons.calendar} />
                <button
                  type="button"
                  className="plan-pick"
                  aria-label={`First installment date, ${formatDate(first)}`}
                  aria-expanded={dateOpen}
                  disabled={busy}
                  onClick={toggleDate}
                >
                  {formatDate(first)}
                </button>
                <button type="button" className="at2-combo-more" tabIndex={-1} aria-hidden="true" disabled={busy} onClick={toggleDate}>
                  <Glyph svg={buttonIcons.arrowDown} />
                </button>
              </span>
              {dateOpen
                ? createPortal(
                    <div className="at2-date-pop" ref={datePopRef} style={{ top: dateSpot.top, left: dateSpot.left }}>
                      <DatePickerCard
                        defaultValue={first}
                        focusToken={dateFocus}
                        onCancel={() => setDateOpen(false)}
                        onApply={(date) => {
                          setFirst(date);
                          setDateOpen(false);
                        }}
                      />
                    </div>,
                    document.body,
                  )
                : null}
            </div>
            <div className="install-line" />
            <div className="install-schedule">
              <dl>
                {months.map((month) => (
                  <div key={month.label}>
                    <dt>{month.label === "fee" ? "Admin fee" : `Payment ${month.label}`} - {month.date}</dt>
                    <dd>{formatRupiah(monthTotal(month))}</dd>
                  </div>
                ))}
                <div className="is-total">
                  <dt>Total with fees</dt>
                  <dd>{formatRupiah(months.reduce((sum, month) => sum + monthTotal(month), 0))}</dd>
                </div>
              </dl>
            </div>
            {plan ? <p className="install-hint">Saving replaces every payment in this plan, including changes you made to a single payment.</p> : null}
            {error ? <p className="install-error" role="alert">{error}</p> : null}
          </div>
          <div className="at2-footer">
            <Button variant="primary" className="at2-save" type="button" disabled={busy} onClick={confirm}>
              {plan ? (busy ? "Saving" : "Save changes") : (busy ? "Converting" : "Convert")}
            </Button>
          </div>
          </>)}
        </div>
      </section>
    </div>,
    document.body,
  );
}
