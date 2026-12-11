import { CopyAmount } from "./CopyAmount.jsx";
import { availableLiquidity, countsTowardLiquidity, formatRupiah } from "../money.js";
import { PERIOD_START_DAY, formatDay, liquidityPeriod } from "../period.js";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./LiquidityCard.css";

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

export function LiquidityCard({ wallets, periodStartDay = PERIOD_START_DAY, today = new Date(), monthEnd = null }) {
  const creditOnly = wallets.length > 0 && wallets.every((wallet) => !countsTowardLiquidity(wallet));
  const liquid = creditOnly ? wallets : wallets.filter(countsTowardLiquidity);
  const total = creditOnly
    ? liquid.reduce((sum, wallet) => sum + wallet.balance, 0)
    : availableLiquidity(liquid);
  const period = liquidityPeriod(today, periodStartDay, monthEnd);
  const walletCount = liquid.length;
  const amountLabel = creditOnly ? "Available limit" : "Available liquidity";
  const passed = startOfDay(period.endDate) < startOfDay(new Date());
  const level = liquidityLevel(period.daysLeft);
  const footer = period.calendarMonth ? "Days remaining this month" : "Days remaining to payday";

  return (
    <article className="liq-card">
      <header className="liq-card-head">
        <h2>Overall balance</h2>
        <p>From {walletCount} {walletCount === 1 ? "wallet" : "wallets"}</p>
      </header>
      <div className="liq-card-body">
        <div className="liq-amount">
          <div className="liq-balance">
            <p className="liq-amount-label">{amountLabel}</p>
            <p className="liq-amount-value"><CopyAmount odometer>{formatRupiah(total)}</CopyAmount></p>
          </div>
          <div className="liq-timeline">
            <div className="liq-dates">
              <span>{formatDay(period.startDate)}</span>
              <span>{formatDay(period.endDate)}</span>
            </div>
            <div className="liq-track" aria-hidden="true">
              <ProgressBar
                level={level}
                value={period.totalDays ? (period.elapsedDays / period.totalDays) * 100 : 0}
              />
            </div>
          </div>
        </div>
        <footer className="liq-foot">
          <p>{footer}</p>
          <Pill tone={level}>{daysLabel(period.daysLeft, passed)}</Pill>
        </footer>
      </div>
    </article>
  );
}
