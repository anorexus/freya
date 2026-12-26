import { useId, useState } from "react";
import { useFirstDraw } from "../firstDraw.js";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { monthKey, plansForMonth, shiftMonth, spentFor } from "../../../src/data/budgets.ts";
import { planReceipts } from "../../../src/data/plans.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { arrowLeft, ledger as reportIcon, scopeSvg } from "../assets/iconography/index.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { labeledPeriod, periodForMonth, useHolidayYears } from "../period.js";
import { monthShare } from "../spendable.js";
import { startSwipeBack } from "../swipeBack.js";
import { useViewMonth } from "../viewMonth.js";
import { BudgetCard } from "./BudgetCard.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { MonthPicker } from "./MonthPicker.jsx";
import { Column, compactCash } from "./CashflowCardV2.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { monthOffsetFor, transactionMonthSpan } from "./Dashboard.jsx";
import { Pill } from "./Pill.jsx";
import { PlanComposer } from "./PlanComposer.jsx";
import { StepTrack } from "./StepTrack.jsx";
import { categoryMark, categoryPaint } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./BudgetReport.css";

/** Sample budgets for the library preview, which has no ledger. */
const SAMPLE_BUDGETS = [
  { id: "bg-bbbb", kind: "budget", name: "Bills & Utilities", amount: 3_000_000, category: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "" },
  { id: "bg-gggg", kind: "budget", name: "Shopping", amount: 1_500_000, category: "Shopping", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "" },
];

const percentOf = (spent, budget) => (budget ? Math.round((spent / budget) * 100) : 0);
const toneFor = (used) => (used <= 50 ? "positive" : used <= 80 ? "warning" : "negative");
const money = (value) => (value < 0 ? formatSignedRupiah(value) : formatRupiah(value));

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

/** The cashflow trend card, with the budget as each month's track and spending as its bar. */
function BudgetTrend({ name, mark, month, history, pointFor, action }) {
  const [picked, setPicked] = useState(null);
  const [page, setPage] = useState(0);
  const drawing = useFirstDraw("budget-bars");
  const current = pointFor(month);
  const points = Array.from({ length: 6 }, (_, index) => pointFor(shiftMonth(month, index - 5 - page)));

  const selected = points.find((point) => point.key === picked) ?? points.at(-1);
  const max = Math.max(1, ...points.map((point) => Math.max(point.spent, point.budget)));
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
          <div className={`cf2-chart${drawing ? " is-draw" : ""}`} role="listbox" aria-label={`${name}, 6 months`}>
            {points.map((point, index) => (
              <Column
                key={point.key}
                point={{ weekday: point.month, day: point.year, amount: point.budget ? point.budget - point.spent : 0 }}
                label={`${point.month} ${point.year}: spent ${formatRupiah(point.spent)}, budget ${point.budget ? formatRupiah(point.budget) : "none"}`}
                active={point === selected}
                delay={index * 60}
                incomeRatio={point.budget / max}
                expenseRatio={point.spent / max}
                onSelect={() => setPicked(point.key)}
              />
            ))}
          </div>
          <div className="cf2-page">
            <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Earlier month" disabled={page >= history} onClick={() => setPage(page + 1)} />
            <StepTrack steps={history + 1} index={history - page} label={`${name} month`} onChange={(index) => setPage(history - index)} />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Later month" disabled={page <= 0} onClick={() => setPage(page - 1)} />
          </div>
        </div>
        <footer className="cf2-foot">
          {used(selected)}
          <p className="cf2-note">
            {`Spent in ${selected.month}`}
            <span><CopyAmount>{compactCash(selected.spent)}</CopyAmount></span>
          </p>
        </footer>
      </div>
    </article>
  );
}

export function BudgetReport({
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
  const { offset, chooseMonth, stepMonth } = useViewMonth(0);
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

  const rows = plansForMonth(plans, month, current).filter((plan) => plan.kind === "budget").map((plan) => {
    const budget = envelope(plan, month, startDay);
    const spent = spentFor(plan, month, transactions, startDay, planReceipts(plans, month));
    // Months before the first recorded amount are measured against that amount.
    const first = [...(plan.history ?? [])].filter((row) => row.budgetId === plan.id).sort((a, b) => a.month.localeCompare(b.month))[0];
    const original = plans.find((item) => item.id === plan.id);
    const pointFor = (key) => {
      const then = plansForMonth([original], key, current)[0]
        ?? (first && key < first.month ? { ...plan, amount: first.amount } : undefined);
      return {
        key,
        month: monthDate(key).toLocaleDateString("en-GB", { month: "short" }),
        year: monthDate(key).getFullYear(),
        spent: spentFor(plan, key, transactions, startDay, planReceipts(plans, key)),
        budget: then ? envelope(then, key, startDay) : 0,
      };
    };
    return { plan, budget, spent, pointFor };
  });
  const figures = new Map(rows.map(({ plan, budget, spent }) => [
    plan.categoryL2 ? `${plan.category}\0${plan.categoryL2}` : plan.category,
    { limit: budget, spent },
  ]));

  function markFor(plan) {
    const { icon, color } = categoryPaint(plan.category, categories, "EXPENSE");
    return { color, html: categoryMark(icon, plan.category, color, `${iconUid}-${plan.id}`) };
  }

  return (
    <main className="dash is-budgets" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${iconUid}-back`) }} />
            </button>
          ) : null}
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
          {onBack ? <Button variant="secondary" className="br-planner" onClick={() => onBack()}>Planner</Button> : null}
        </div>
      </header>
      <div className="dash-content">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={offset <= months.min} onClick={() => stepMonth(-1, months.min, Math.max(months.max, latest, 0))} />
            </span>
            <MonthPicker view={monthDate(month)} offset={offset} onChoose={chooseMonth} min={months.min} max={Math.max(months.max, 0)} range={`Ends ${end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`} />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={offset >= Math.max(months.max, 0)} onClick={() => stepMonth(1, months.min, Math.max(months.max, 0))} />
          </div>
        </div>
        {rows.length ? (
          <>
            <BudgetCard budgetFigures={figures} categories={categories} showOver />
            {rows.map((row) => (
              <BudgetTrend
                key={`${row.plan.id}:${month}`}
                name={row.plan.name}
                mark={markFor(row.plan)}
                month={month}
                history={Math.max(0, offset - months.min - 5)}
                pointFor={row.pointFor}
                action={onSave ? (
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
              />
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
