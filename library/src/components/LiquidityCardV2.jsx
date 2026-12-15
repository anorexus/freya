import { CopyAmount } from "./CopyAmount.jsx";
import { cashflowSummary } from "../cashflow.js";
import { availableLiquidity, countsTowardLiquidity, formatRupiah, formatSignedRupiah } from "../money.js";
import { PERIOD_START_DAY } from "../period.js";
import { cashflowLevel } from "./CashflowCard.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./LiquidityCardV2.css";

export function LiquidityCardV2({
  wallets,
  transactions,
  today = new Date(),
  includeTransfers = false,
  startDay = PERIOD_START_DAY,
}) {
  const creditOnly = wallets.length > 0 && wallets.every((wallet) => !countsTowardLiquidity(wallet));
  const liquid = creditOnly ? wallets : wallets.filter(countsTowardLiquidity);
  const total = creditOnly
    ? liquid.reduce((sum, wallet) => sum + wallet.balance, 0)
    : availableLiquidity(liquid);
  const summary = cashflowSummary(transactions, today, includeTransfers, startDay);
  const remaining = summary.income > 0 ? Math.max(0, summary.net) / summary.income : 0;
  const amountLabel = creditOnly ? "Available limit" : "Available liquidity";

  return (
    <article className="ob2">
      <div className="ob2-dots" aria-hidden="true" />
      <div className="ob2-balance">
        <p className="ob2-label">{amountLabel}</p>
        <p className="ob2-value"><CopyAmount odometer>{formatRupiah(total)}</CopyAmount></p>
      </div>
      <div className="ob2-well">
        <div className="ob2-split">
          <div className="ob2-side">
            <p>Income</p>
            <p className="ob2-in"><CopyAmount>{formatSignedRupiah(summary.income)}</CopyAmount></p>
          </div>
          <div className="ob2-side is-end">
            <p>Expense</p>
            <p className="ob2-out"><CopyAmount>{formatRupiah(summary.expense)}</CopyAmount></p>
          </div>
        </div>
        <div className="ob2-track" aria-hidden="true">
          <ProgressBar level={cashflowLevel(remaining)} value={remaining * 100} />
        </div>
      </div>
    </article>
  );
}
