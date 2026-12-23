import { useState } from "react";
import { afford, arrowDown, insight } from "../assets/iconography/index.js";
import { formatRupiah, freeToSpend } from "../money.js";
import { PERIOD_START_DAY, formatDay, liquidityPeriod } from "../period.js";
import { Checkbox } from "./AddTransactionCardV2.jsx";
import { Button } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./FreeToSpendCard.css";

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

function Row({ name, share, amount, free = false, total = false, hidden = false }) {
  return (
    <li className={`${free ? "is-free " : ""}${total ? "is-total " : ""}${hidden ? "is-hidden" : ""}`} aria-hidden={hidden}>
      <div className="sts-row">
        <span className="sts-name">{name}<i className="sts-dot" aria-hidden="true" /><em>{share}%</em></span>
        <b>{formatRupiah(amount)}</b>
      </div>
    </li>
  );
}

const NOTHING_HELD = { reserved: 0, categoryRemaining: 0, allowanceRemaining: 0, recurringUnpaid: 0, plansUnpaid: 0 };

/**
 * Mobile summary of the cash no bill, budget, or plan needs before payday.
 * A closed month holds nothing back: it shows cash minus card debt on its last day.
 */
export function FreeToSpendCard({
  cash,
  wallets = [],
  periodStartDay = PERIOD_START_DAY,
  today = new Date(),
  closed = false,
  withSavings = false,
  onWithSavings,
  onAfford,
  onInsight,
}) {
  const [open, setOpen] = useState(false);
  const period = liquidityPeriod(today, periodStartDay);
  const { reserved, categoryRemaining, allowanceRemaining, recurringUnpaid, plansUnpaid } = closed ? NOTHING_HELD : cash;
  const title = closed ? "Ending balance" : "Free to spend";
  const { cash: everyday, savings, debt, base, free } = freeToSpend(wallets, reserved, withSavings);
  const rows = [
    ["Card debt", debt],
    ["Bills", recurringUnpaid],
    ["Plans", plansUnpaid],
    ["Budgets left", categoryRemaining],
    ["Allowances left", allowanceRemaining],
  ];

  return (
    <article className="sts">
      <div className="sts-dots" aria-hidden="true" />
      <div className="sts-balance">
        <p className="sts-label">{title}</p>
        <p className="sts-value"><CopyAmount odometer>{formatRupiah(free)}</CopyAmount></p>
      </div>
      <div className="sts-well">
        <div className="sts-days">
          <p>{closed ? "Month" : period.calendarMonth ? "Days left this month" : "Days to payday"}</p>
          <Pill tone={level(period.daysLeft)}>{closed ? "Ended" : daysLabel(period.daysLeft)}</Pill>
        </div>
        <div className="sts-track" aria-hidden="true">
          <ProgressBar level={level(period.daysLeft)} value={(period.elapsedDays / period.totalDays) * 100} />
        </div>
        <div className={`sts-fold${open ? "" : " is-open"}`} inert={open}>
          <div className="sts-keys">
            <span>{formatDay(period.startDate)}</span>
            <button type="button" className="sts-toggle" aria-label="Show breakdown" aria-expanded={open} onClick={() => setOpen(true)}>
              <span className="sts-chevron" aria-hidden="true" dangerouslySetInnerHTML={{ __html: arrowDown }} />
            </button>
            <span>{formatDay(period.endDate)}</span>
          </div>
        </div>
        <div className={`sts-fold${open ? " is-open" : ""}`} inert={!open}>
          <div className="sts-body">
            <ul className="sts-rows">
              <Row free name="Cash" share={percent(everyday, base)} amount={everyday} />
              {savings !== 0 ? <Row free name="Savings" hidden={!withSavings} share={percent(savings, freeToSpend(wallets, reserved, true).base)} amount={savings} /> : null}
              {rows.filter(([, amount]) => amount > 0).map(([name, amount]) => (
                <Row key={name} name={name} share={percent(amount, base)} amount={-amount} />
              ))}
              <Row free total name={title} share={percent(free, base)} amount={free} />
            </ul>
            {savings !== 0 && onWithSavings ? (
              <button type="button" role="checkbox" aria-checked={withSavings} className="sts-savings" onClick={() => onWithSavings(!withSavings)}>
                <Checkbox checked={withSavings} />
                <span>Include savings</span>
                <b>{formatRupiah(savings)}</b>
              </button>
            ) : null}
            <button type="button" className="sts-toggle" aria-label="Hide breakdown" onClick={() => setOpen(false)}>
              <span className="sts-chevron is-open" aria-hidden="true" dangerouslySetInnerHTML={{ __html: arrowDown }} />
            </button>
          </div>
        </div>
        <div className="sts-actions">
          <Button variant="secondary" icon={afford} onClick={onAfford}>Can I afford it?</Button>
          <Button variant="secondary" icon={insight} onClick={onInsight}>See insights</Button>
        </div>
      </div>
    </article>
  );
}
