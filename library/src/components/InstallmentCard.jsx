import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { FEE_CATEGORY, TENORS, installmentMonths } from "../installment.js";
import { formatRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import "./AddTransactionCardV2.css";

function isoOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function spendOf(row) {
  const signed = typeof row.signed === "number" ? row.signed : -Math.abs(Number(row.amount) || 0);
  return -signed;
}

/** Splits one card purchase into monthly rows. `onConfirm({ months })` writes them; the caller removes the original. */
export function InstallmentCard({ row, lines, onClose, onConfirm }) {
  const titleId = useId();
  const [count, setCount] = useState(6);
  const [rate, setRate] = useState("");
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !busy) {onClose();}
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const ratePct = Number(rate.replace(",", ".")) || 0;
  const adminFee = Number(fee.replaceAll(/\D/g, "")) || 0;
  const source = (lines?.length ? lines : [row]).map((line) => ({
    amount: spendOf(line),
    name: line.name,
    categoryL1: line.category_l1 || "",
    categoryL2: line.category_l2 || "",
  }));
  const months = installmentMonths({ date: isoOf(row.date), lines: source, count, ratePct, adminFee });
  const monthTotal = (month) => month.lines.reduce((sum, line) => sum + line.amount, 0);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm({ months });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not convert.");
      setBusy(false);
    }
  }

  return createPortal(
    <div className="at2-overlay" onPointerDown={(event) => event.stopPropagation()} onMouseDown={() => { if (!busy) {onClose();} }}>
      <section className="at2" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="at2-nav">
          <h2 id={titleId}>Convert to installment</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" disabled={busy} onClick={onClose} />
        </header>
        <div className="at2-shell is-form">
          <div className="at2-types" role="tablist" aria-label="Months">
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
            <label className="at2-title-row">
              <input inputMode="decimal" aria-label="Interest per month, percent" placeholder="Interest per month (%)" value={rate} onChange={(event) => setRate(event.target.value.replaceAll(/[^\d.,]/g, ""))} />
            </label>
            <label className="at2-title-row">
              <input inputMode="numeric" aria-label="Admin fee" placeholder="Admin fee (Rp), month 1 only" value={fee} onChange={(event) => setFee(event.target.value.replaceAll(/\D/g, ""))} />
            </label>
            {months.map((month, index) => (
              <div className="at2-row" key={month.date}>
                <span>{index + 1}/{count} · {month.date}</span>
                <span className="at2-value">{formatRupiah(monthTotal(month))}</span>
              </div>
            ))}
            <div className="at2-row">
              <span>Total with fees ({FEE_CATEGORY})</span>
              <span className="at2-value">{formatRupiah(months.reduce((sum, month) => sum + monthTotal(month), 0))}</span>
            </div>
            {error ? <p role="alert">{error}</p> : null}
          </div>
          <div className="at2-footer">
            <Button variant="primary" className="at2-save" type="button" disabled={busy} onClick={confirm}>
              {busy ? "Converting" : "Convert"}
            </Button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
