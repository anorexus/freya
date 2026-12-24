import { useState } from "react";
import { useFirstDraw } from "../firstDraw.js";
import { shiftMonth } from "../../../src/data/budgets.ts";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import { compactCash } from "./CashflowCardV2.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { PulseChart } from "./PulseChart.jsx";
import { StepTrack } from "./StepTrack.jsx";
import "./BudgetReport.css";

const percentOf = (spent, budget) => (budget ? Math.round((spent / budget) * 100) : 0);
const toneFor = (used) => (used <= 50 ? "positive" : used <= 80 ? "warning" : "negative");
const money = (value) => (value < 0 ? formatSignedRupiah(value) : formatRupiah(value));

/**
 * What was spent on one budget each month, against the average of the finished months on screen.
 * Library only for now: the budget report still draws `BudgetTrend`. `pointFor` also says if a month is `finished`.
 * `chart` draws the months: `PulseChart`, or `BudgetBars` for spending inside its budget.
 */
export function BudgetTrendV2({ name, mark, month, history, pointFor, action, chart: Chart = PulseChart }) {
  const [picked, setPicked] = useState(null);
  const [page, setPage] = useState(0);
  const drawing = useFirstDraw("budget-line");
  const current = pointFor(month);
  const points = Array.from({ length: 6 }, (_, index) => pointFor(shiftMonth(month, index - 5 - page)));

  const selected = points.find((point) => point.key === picked) ?? points.at(-1);
  // The running month and months before the ledger began would pull the average down.
  const finished = points.filter((point) => point.finished);
  const average = finished.length ? finished.reduce((sum, point) => sum + point.spent, 0) / finished.length : null;
  const used = (point) => (point.budget ? <Pill tone={toneFor(percentOf(point.spent, point.budget))}>{`${percentOf(point.spent, point.budget)}% used`}</Pill> : <Pill>—</Pill>);
  return (
    <article className="cf2 br-cf2" aria-label={name}>
      <header className="cf2-head">
        <span className="tx-mark br-mark" aria-hidden="true" style={{ "--tx": mark.color }} dangerouslySetInnerHTML={{ __html: mark.html }} />
        <h2>{name}</h2>
        {action}
      </header>
      <div className="cf2-shell">
        <div className="cf2-panel">
          <div className="cf2-summary">
            <p>{current.budget ? `Remaining of ${formatRupiah(current.budget)}` : "No budget"}</p>
            <div className="cf2-amount">
              <p className="cf2-value"><CopyAmount odometer>{money(current.budget - current.spent)}</CopyAmount></p>
              {used(current)}
            </div>
          </div>
          <Chart
            points={points.map((point) => ({
              key: point.key,
              top: point.month,
              low: point.year,
              amount: point.spent,
              budget: point.budget,
              label: `${point.month} ${point.year}: spent ${formatRupiah(point.spent)}, budget ${point.budget ? formatRupiah(point.budget) : "none"}`,
            }))}
            selected={selected.key}
            onSelect={setPicked}
            format={compactCash}
            average={average}
            drawing={drawing}
            label={`${name}, 6 months`}
          />
          <div className="cf2-page">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Earlier month" disabled={page >= history} onClick={() => setPage(page + 1)} />
            <StepTrack steps={history + 1} index={history - page} label={`${name} month`} onChange={(index) => setPage(history - index)} />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Later month" disabled={page <= 0} onClick={() => setPage(page - 1)} />
          </div>
        </div>
        <footer className="cf2-foot">
          {used(selected)}
          <p className="cf2-note">
            {selected.budget ? `${selected.spent > selected.budget ? "Over" : "Left of"} ${compactCash(selected.budget)} in ${selected.month}` : `Spent in ${selected.month}`}
            <span><CopyAmount>{compactCash(selected.budget ? Math.abs(selected.budget - selected.spent) : selected.spent)}</CopyAmount></span>
          </p>
        </footer>
      </div>
    </article>
  );
}
