import { useState } from "react";
import { afford, arrowDown, insight } from "../assets/iconography/index.js";
import { availableLiquidity, creditCardDebt, formatRupiah } from "../money.js";
import { PERIOD_START_DAY, liquidityPeriod } from "../period.js";
import { Button } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./SafeToSpendCard.css";

function daysLabel(daysLeft) {
  if (daysLeft <= 0) {return "Last day";}
  return daysLeft === 1 ? "1 day" : `${daysLeft} days`;
}

function level(daysLeft) {
  if (daysLeft <= 7) {return "positive";}
  if (daysLeft <= 14) {return "warning";}
  return "negative";
}

function percent(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}

function Row({ name, share, amount, free = false, total = false }) {
  return (
    <li className={`${free ? "is-free " : ""}${total ? "is-total" : ""}`}>
      <span className="sts-name">{name}<i className="sts-dot" aria-hidden="true" /><em>{share}%</em></span>
      <b>{formatRupiah(amount)}</b>
    </li>
  );
}

/** Mobile summary of what is left to spend after bills, budgets, and plans are set aside. */
export function SafeToSpendCard({
  cash,
  wallets = null,
  periodStartDay = PERIOD_START_DAY,
  today = new Date(),
  monthEnd = null,
  onAfford,
  onInsight,
}) {
  const [open, setOpen] = useState(false);
  const period = liquidityPeriod(today, periodStartDay, monthEnd);
  const { reserved, categoryOpen, allowanceOpen, recurringUnpaid, plansUnpaid } = cash;
  // With wallets the base is available liquidity, which already has spending taken out. Without, it is income.
  const byLiquidity = Array.isArray(wallets);
  const base = byLiquidity ? availableLiquidity(wallets) : cash.income;
  const debt = byLiquidity ? creditCardDebt(wallets) : 0;
  const spendable = byLiquidity ? base - debt - reserved : cash.spendable;
  const spent = cash.spent;
  const free = Math.max(0, spendable);
  const split = free + debt + reserved > 0 ? Math.min(100, (free / (free + debt + reserved)) * 100) : 0;
  // Card debt, then planner labels with remaining amounts only.
  const rows = [
    ["Credit card debt", debt],
    ["Budget", categoryOpen],
    ["Allowance", allowanceOpen],
    ["Recurring", recurringUnpaid],
    ["One time", plansUnpaid],
  ];

  return (
    <article className="sts">
      <div className="sts-dots" aria-hidden="true" />
      <div className="sts-balance">
        <p className="sts-label">Safe to spend</p>
        <p className="sts-value"><CopyAmount odometer>{formatRupiah(spendable)}</CopyAmount></p>
      </div>
      <div className="sts-well">
        <div className="sts-days">
          <p>Days left</p>
          <Pill tone={level(period.daysLeft)}>{daysLabel(period.daysLeft)}</Pill>
        </div>
        <div className="sts-track" role="img" aria-label={`Safe to spend ${split.toFixed(0)} percent, planned ${(100 - split).toFixed(0)} percent`}>
          <ProgressBar level={split >= 50 ? "positive" : split >= 20 ? "warning" : "negative"} value={split} />
        </div>
        <div className={`sts-fold${open ? "" : " is-open"}`} inert={open}>
          <div className="sts-keys">
            <span className="is-free">Safe to spend</span>
            <button type="button" className="sts-toggle" aria-label="Show breakdown" aria-expanded={open} onClick={() => setOpen(true)}>
              <span className="sts-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: arrowDown }} />
            </button>
            <span>Planned</span>
          </div>
        </div>
        <div className={`sts-fold${open ? " is-open" : ""}`} inert={!open}>
          <div className="sts-body">
            <ul className="sts-rows">
              <Row free name={byLiquidity ? "Cash available" : "Income"} share={percent(base, base)} amount={base} />
              {byLiquidity ? null : <Row name="Expense" share={percent(spent, base)} amount={spent} />}
              {rows.filter(([, amount]) => amount > 0).map(([name, amount]) => (
                <Row key={name} name={name} share={percent(amount, base)} amount={amount} />
              ))}
              <Row free total name="Safe to spend" share={percent(free, base)} amount={free} />
            </ul>
            <button type="button" className="sts-toggle" aria-label="Hide breakdown" onClick={() => setOpen(false)}>
              <span className="sts-chevron is-open" aria-hidden="true" dangerouslySetInnerHTML={{ __html: arrowDown }} />
            </button>
          </div>
        </div>
        <div className="sts-actions">
          <Button variant="secondary" icon={afford} onClick={onAfford}>Can I afford?</Button>
          <Button variant="secondary" icon={insight} onClick={onInsight}>See insights</Button>
        </div>
      </div>
    </article>
  );
}




