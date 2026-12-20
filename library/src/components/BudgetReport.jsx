import { useId, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { monthKey, plansForMonth, shiftMonth, spentFor } from "../../../src/data/budgets.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { ledger as reportIcon, scopeSvg } from "../assets/iconography/index.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { labeledPeriod, periodForMonth, useHolidayYears } from "../period.js";
import { monthShare } from "../spendable.js";
import { stepMonth, useViewMonth } from "../viewMonth.js";
import { Button, buttonIcons } from "./Button.jsx";
import { ChartTip } from "./ChartTip.jsx";
import { monthOffsetFor, transactionMonthSpan } from "./Dashboard.jsx";
import { Pill } from "./Pill.jsx";
import { PlanComposer } from "./PlanComposer.jsx";
import "./Dashboard.css";
import "./BudgetReport.css";

/** Sample budgets for the library preview, which has no ledger. */
const SAMPLE_BUDGETS = [
  { id: "bg-bbbb", kind: "budget", name: "Bills & Utilities", amount: 3_000_000, category: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "" },
  { id: "bg-gggg", kind: "budget", name: "Shopping", amount: 1_500_000, category: "Shopping", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "" },
];

const percentOf = (spent, budget) => (budget ? Math.round((spent / budget) * 100) : 0);
const toneFor = (used) => (used <= 50 ? "positive" : used <= 80 ? "warning" : "negative");

function monthDate(key) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

/** The month's envelope: daily, weekly and annual budgets become their share of that month. */
function envelope(plan, key, startDay) {
  const date = monthDate(key);
  const { start, end } = periodForMonth(date.getFullYear(), date.getMonth(), startDay);
  return monthShare(plan.amount, plan.frequency, Math.round((end - start) / 86_400_000) + 1);
}

/** Parent and sub-budgets overlap, so a category counts the larger of the two. */
export function reportTotal(rows) {
  const groups = new Map();
  for (const row of rows) {
    const group = groups.get(row.plan.category) ?? { parent: null, budget: 0, spent: 0 };
    if (row.plan.categoryL2) {
      group.budget += row.budget;
      group.spent += row.spent;
    } else {
      group.parent = row;
    }
    groups.set(row.plan.category, group);
  }
  return [...groups.values()].reduce((total, { parent, budget, spent }) => ({
    budget: total.budget + Math.max(parent?.budget ?? 0, budget),
    spent: total.spent + (parent ? parent.spent : spent),
  }), { budget: 0, spent: 0 });
}

const totalled = reportTotal([
  { plan: { category: "Food", categoryL2: "" }, budget: 100, spent: 60 },
  { plan: { category: "Food", categoryL2: "Coffee" }, budget: 40, spent: 30 },
]);
if (totalled.budget !== 100 || totalled.spent !== 60) {throw new Error("a sub-budget is not counted twice");}

function Trend({ points, name }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...points.map((point) => Math.max(point.spent, point.budget)));
  return (
    <div className="br-trend" role="group" aria-label={`${name}, last 6 months`}>
      {points.map((point) => (
        <button
          key={point.key}
          type="button"
          className={point.spent > point.budget && point.budget ? "br-col is-over" : "br-col"}
          aria-label={`${point.label}: spent ${formatRupiah(point.spent)}, budget ${point.budget ? formatRupiah(point.budget) : "none"}`}
          onMouseEnter={() => setActive(point.key)}
          onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(point.key)}
          onBlur={() => setActive(null)}
          onClick={() => setActive(point.key)}
        >
          <span className="br-plot">
            {active === point.key ? <ChartTip>{formatRupiah(point.spent)}</ChartTip> : null}
            <span className="br-bar" style={{ height: `${(point.spent / max) * 100}%` }} />
            {point.budget ? <span className="br-mark" style={{ bottom: `${(point.budget / max) * 100}%` }} /> : null}
          </span>
          <span className="br-month">{point.label}</span>
        </button>
      ))}
    </div>
  );
}

export function BudgetReport({
  onMenu = () => {},
  onBack,
  plans = SAMPLE_BUDGETS,
  transactions: transactionsProp,
  categories = CATEGORIES,
  beneficiaries,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  onSave,
}) {
  const iconUid = useId().replaceAll(":", "");
  useHolidayYears();
  const { offset } = useViewMonth();
  const [editing, setEditing] = useState(null);
  const [composer, setComposer] = useState({ open: false, key: 0 });
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = transactionsProp ?? sampleTransactions(now);
  const months = transactionMonthSpan(transactions, now, startDay);
  const latest = monthOffsetFor(transactions, now, startDay);
  const { end } = labeledPeriod(now, offset, startDay);
  const current = monthKey(now, startDay);
  const month = shiftMonth(current, offset);

  const trendKeys = Array.from({ length: 6 }, (_, index) => shiftMonth(month, index - 5));
  const budgetsIn = new Map(trendKeys.map((key) => [key, plansForMonth(plans, key, current).filter((plan) => plan.kind === "budget")]));
  const rows = budgetsIn.get(month).map((plan) => {
    const budget = envelope(plan, month, startDay);
    const spent = spentFor(plan, month, transactions, startDay);
    const points = trendKeys.map((key) => {
      const then = budgetsIn.get(key).find((item) => item.id === plan.id);
      return {
        key,
        label: monthDate(key).toLocaleDateString("en-GB", { month: "short" }),
        spent: spentFor(plan, key, transactions, startDay),
        budget: then ? envelope(then, key, startDay) : 0,
      };
    });
    return { plan, budget, spent, points };
  });
  const total = reportTotal(rows);

  function figures({ budget, spent }) {
    const remaining = budget - spent;
    const used = percentOf(spent, budget);
    return (
      <>
        <dl className="br-figures">
          <div><dt>Budget</dt><dd>{formatRupiah(budget)}</dd></div>
          <div><dt>Spent</dt><dd>{formatRupiah(spent)}</dd></div>
          <div className={remaining < 0 ? "is-over" : undefined}><dt>Remaining</dt><dd>{remaining < 0 ? formatSignedRupiah(remaining) : formatRupiah(remaining)}</dd></div>
        </dl>
        <Pill tone={toneFor(used)}>{`${used}% used`}</Pill>
      </>
    );
  }

  return (
    <main className="dash is-budgets">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(reportIcon, iconUid) }} />
          Budget report
        </h1>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          {onBack ? <Button variant="secondary" onClick={onBack}>Planner</Button> : null}
        </div>
      </header>
      <div className="dash-content">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={offset <= months.min} onClick={() => stepMonth(-1, months.min, Math.max(months.max, latest, 0))} />
            </span>
            <div className="dash-period-copy">
              <p className="dash-month">{monthDate(month).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
              <p className="dash-range">{`Ends ${end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}</p>
            </div>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={offset >= Math.max(months.max, 0)} onClick={() => stepMonth(1, months.min, Math.max(months.max, 0))} />
          </div>
        </div>
        {rows.length ? (
          <>
            <section className="br-card is-total" aria-label="Total">
              <h2 className="br-name">Total</h2>
              {figures(total)}
            </section>
            {rows.map((row) => (
              <section key={row.plan.id} className="br-card" aria-label={row.plan.name}>
                <div className="br-head">
                  <h2 className="br-name">{row.plan.name}</h2>
                  {onSave ? (
                    <Button
                      variant="secondary"
                      aria-label={`Edit ${row.plan.name}`}
                      onClick={() => {
                        setEditing(row.plan);
                        setComposer((state) => ({ open: true, key: state.key + 1 }));
                      }}
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
                {figures(row)}
                <Trend points={row.points} name={row.plan.name} />
              </section>
            ))}
          </>
        ) : (
          <p className="br-empty">No budgets this month. Add one in the monthly planner.</p>
        )}
      </div>
      <PlanComposer
        key={composer.key}
        open={composer.open}
        initial={editing}
        month={month}
        categories={categories}
        beneficiaries={beneficiaries}
        onClose={() => setComposer((state) => ({ ...state, open: false }))}
        onSave={onSave}
      />
    </main>
  );
}
