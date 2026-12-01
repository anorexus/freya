import { CopyAmount } from "./CopyAmount.jsx";
import { availableLiquidity, formatRupiah } from "../money.js";
import { formatDay, liquidityPeriod } from "../period.js";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./LiquidityCard.css";

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysLabel(daysLeft, passed) {
  if (passed) return "Passed";
  if (daysLeft === 0) return "Last day";
  if (daysLeft === 1) return "1 day";
  return `${daysLeft} days`;
}

function liquidityLevel(daysLeft) {
  if (daysLeft <= 7) return "positive";
  if (daysLeft <= 14) return "warning";
  return "negative";
}

export function LiquidityCard({ wallets, periodStartDay = 1, today = new Date() }) {
  const total = availableLiquidity(wallets);
  const period = liquidityPeriod(today, periodStartDay);
  const walletCount = wallets.length;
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
            <p className="liq-amount-label">Available liquidity</p>
            <p className="liq-amount-value"><CopyAmount>{formatRupiah(total)}</CopyAmount></p>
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
