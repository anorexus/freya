import { CopyAmount } from "./CopyAmount.jsx";
import { cashflowSummary } from "../cashflow.js";
import { formatShare } from "../expense.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import "./LiquidityCard.css";
import "./CashflowCard.css";

export function cashflowLevel(share) {
  if (share < 1 / 3) {return "negative";}
  if (share < 2 / 3) {return "warning";}
  return "positive";
}

export function CashflowCard({ transactions, today = new Date(), includeTransfers = false, startDay = 25 }) {
  const summary = cashflowSummary(transactions, today, includeTransfers, startDay);
  const surplus = summary.net >= 0;
  const rate = summary.income > 0 ? summary.net / summary.income : null;
  const remaining = summary.income > 0 ? Math.max(0, summary.net) / summary.income : 0;

  return (
    <article className="liq-card">
      <header className="liq-card-head">
        <h2>Net cashflow</h2>
      </header>
      <div className="liq-card-body">
        <div className="liq-amount">
          <div className="liq-balance">
            <p className="liq-amount-label">Cashflow</p>
            <p className="liq-amount-value"><CopyAmount odometer>{formatRupiah(summary.net)}</CopyAmount></p>
          </div>
          <div className="cf-timeline is-split">
            <div className="cf-split">
              <p>
                <span>Income</span>
                <span className="cf-income"><CopyAmount>{formatSignedRupiah(summary.income)}</CopyAmount></span>
              </p>
              <p>
                <span>Expense</span>
                <span className="cf-expense"><CopyAmount>{formatRupiah(summary.expense)}</CopyAmount></span>
              </p>
            </div>
            <div className="cf-track" aria-hidden="true">
              <ProgressBar level={cashflowLevel(remaining)} value={remaining * 100} />
            </div>
          </div>
        </div>
        <footer className="liq-foot">
          <Pill tone={rate == null ? "down" : surplus ? "positive" : "negative"}>{rate == null ? "—" : formatShare(rate)}</Pill>
          <p className="cf-note">
            {surplus ? "Surplus" : "Deficit"}
            <span className="cf-avg">
              <CopyAmount>{formatRupiah(Math.abs(summary.net))}</CopyAmount>
            </span>
          </p>
        </footer>
      </div>
    </article>
  );
}
