import { formatRupiah } from "../money.js";
import "./MonthlyPlanCard.css";

function spendShare(spendable, planned) {
  const total = spendable + planned;
  if (total <= 0) {return 0;}
  return Math.min(1, Math.max(0, spendable / total));
}

if (spendShare(5_000_000, 13_500_000) !== 5_000_000 / 18_500_000 || spendShare(0, 0) !== 0) {
  throw new Error("monthly plan split uses spendable over the two amounts");
}

export function MonthlyPlanCard({ spendable = 0, planned = 0 }) {
  const share = spendShare(spendable, planned);
  return (
    <section className="mpc" aria-label="Monthly plan">
      <div className="mpc-amount">
        <div className="mpc-balance">
          <p className="mpc-label">Monthly plan</p>
          <p className="mpc-total">{formatRupiah(spendable + planned)}</p>
        </div>
        <div className="mpc-timeline">
          <div className="mpc-track" aria-hidden="true">
            <span className="mpc-spend" style={{ flexGrow: share }} />
            <span className="mpc-grip" />
            <span className="mpc-plan" style={{ flexGrow: 1 - share }} />
          </div>
          <div className="mpc-legend">
            <span>Spendable cash</span>
            <span>Planned payment</span>
          </div>
        </div>
      </div>
    </section>
  );
}
