import { CopyAmount } from "./CopyAmount.jsx";
import { availableLiquidity, countsTowardLiquidity, formatRupiah } from "../money.js";
import { PERIOD_START_DAY, formatDay, liquidityPeriod } from "../period.js";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./LiquidityCardV2.css";

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysLabel(daysLeft, passed) {
  if (passed) {return "Passed";}
  if (daysLeft === 0) {return "Last day";}
  if (daysLeft === 1) {return "1 day";}
  return `${daysLeft} days`;
}

function liquidityLevel(daysLeft) {
  if (daysLeft <= 7) {return "positive";}
  if (daysLeft <= 14) {return "warning";}
  return "negative";
}

export function LiquidityCardV2({ wallets, periodStartDay = PERIOD_START_DAY, today = new Date(), monthEnd = null }) {
  const creditOnly = wallets.length > 0 && wallets.every((wallet) => !countsTowardLiquidity(wallet));
  const liquid = creditOnly ? wallets : wallets.filter(countsTowardLiquidity);
  const total = creditOnly
    ? liquid.reduce((sum, wallet) => sum + wallet.balance, 0)
    : availableLiquidity(liquid);
  const period = liquidityPeriod(today, periodStartDay, monthEnd);
  const amountLabel = creditOnly ? "Available limit" : "Available liquidity";
  const passed = startOfDay(period.endDate) < startOfDay(new Date());
  const level = liquidityLevel(period.daysLeft);
  const footer = period.calendarMonth ? "Days remaining this month" : "Days remaining to payday";

  return (
    <article className="ob2">
      <div className="ob2-dots" aria-hidden="true" />
      <div className="ob2-balance">
        <p className="ob2-label">{amountLabel}</p>
        <p className="ob2-value"><CopyAmount odometer>{formatRupiah(total)}</CopyAmount></p>
      </div>
      <div className="ob2-well">
        <div className="ob2-days">
          <p>{footer}</p>
          <Pill tone={level}>{daysLabel(period.daysLeft, passed)}</Pill>
        </div>
        <div className="ob2-rule" />
        <div className="ob2-run">
          <span>{formatDay(period.startDate)}</span>
          <div className="ob2-track" aria-hidden="true">
            <ProgressBar
              level={level}
              value={period.totalDays ? (period.elapsedDays / period.totalDays) * 100 : 0}
            />
          </div>
          <span>{formatDay(period.endDate)}</span>
        </div>
      </div>
    </article>
  );
}
