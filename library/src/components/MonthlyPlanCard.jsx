import { report as reportIcon } from "../assets/iconography/index.js";
import { formatRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import "./MonthlyPlanCard.css";

function planSplit(income, total) {
  const left = Math.max(0, income - total);
  const short = Math.max(0, total - income);
  return { left, short, share: income > 0 ? left / income : 0 };
}

if (planSplit(20, 5).share !== 0.75 || planSplit(5, 20).short !== 15 || planSplit(0, 0).share !== 0) {
  throw new Error("monthly plan split is what income leaves after plans");
}

export function MonthlyPlanCard({ income = 0, total = 0, onAdd, onReport }) {
  const { left, short, share } = planSplit(income, total);
  return (
    <section className="mpc" aria-label="Monthly plan">
      <div className="mpc-amount">
        <div className="mpc-balance">
          <p className="mpc-label">Monthly plan</p>
          <p className="mpc-total">{formatRupiah(total)}</p>
          <p className="mpc-label">All plans, from {formatRupiah(income)} income</p>
        </div>
        <div className="mpc-timeline">
          <div className="mpc-track" aria-hidden="true">
            <span className="mpc-spend" style={{ flexGrow: share }} />
            <span className="mpc-grip" />
            <span className="mpc-plan" style={{ flexGrow: 1 - share }} />
          </div>
          <div className="mpc-legend">
            <span className={short ? "is-short" : undefined}>
              {short ? "Short" : "Left over"} {formatRupiah(short || left)}
            </span>
            <span>Planned {formatRupiah(total)}</span>
          </div>
        </div>
        <div className="mpc-actions">
          <Button variant="secondary" icon={buttonIcons.addOutline} onClick={onAdd}>Add plan</Button>
          {onReport ? <Button className="mpc-report" variant="secondary" icon={reportIcon} onClick={onReport}>Budget report</Button> : null}
        </div>
      </div>
    </section>
  );
}
