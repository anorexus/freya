import { useId, useMemo, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { planWhen } from "../../../src/data/plans.ts";
import { add as addIcon, arrowLeft, calendar, scopeSvg } from "../assets/iconography/index.js";
import { spendableCash } from "../spendable.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CalendarCard } from "./CalendarCard.jsx";
import { MonthlyPlanCard } from "./MonthlyPlanCard.jsx";
import { BILLERS, PlanComposer } from "./PlanComposer.jsx";
import { ActionToast, TransactionDetails } from "./TransactionDetails.jsx";
import { TransactionRow } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./Planner.css";

/** Sample rows for the library preview, which has no ledger. */
const SAMPLE_PLANS = [
  { id: "netflix", kind: "recurring", name: "Netflix", amount: 50_000, category: "Entertainment", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "grok", kind: "recurring", name: "Grok Build", amount: 50_000, category: "Productivity", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "republic", kind: "recurring", name: "MyRepublic", amount: 50_000, category: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "hero", kind: "once", name: "Hero supermarket", amount: 50_000, category: "Shopping", categoryL2: "", personId: "", frequency: "", every: "", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "groceries", kind: "budget", name: "Groceries", amount: 50_000, category: "Shopping", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0 },
];

const KIND_LABEL = { once: "One time", recurring: "Recurring", budget: "Budget", allowance: "Allowance" };

function planDetailRow(plan, people) {
  const person = people.find((item) => item.id === plan.personId);
  return {
    transaction_id: plan.id,
    type: "EXPENSE",
    amount: plan.amount,
    category_l1: plan.category || plan.name,
    category_l2: plan.categoryL2,
    name: plan.name,
    date: plan.date ? new Date(`${plan.date}T00:00:00`) : new Date(),
    time: "",
    wallet_id: "",
    beneficiary: person?.name || "",
    note: "",
  };
}

const mappedPlan = planDetailRow({ id: "netflix", name: "Netflix", amount: 50_000, category: "Entertainment", categoryL2: "", personId: "", date: "2026-11-22" }, []);
if (mappedPlan.transaction_id !== "netflix" || mappedPlan.amount !== 50_000 || mappedPlan.category_l1 !== "Entertainment") {
  throw new Error("plan details keep the plan id, amount, and category");
}

function dueMonth(plan) {
  if (plan.frequency === "annually" && /^\d{2}-\d{2}$/.test(plan.every)) {return Number(plan.every.slice(0, 2));}
  return plan.every;
}

export function plannerCash(plans, categories, beneficiaries, transactions, startDay, today = new Date()) {
  const budgets = new Map(plans.filter((plan) => plan.kind === "budget").map((plan) => [plan.category, plan]));
  const cats = categories.map((category) => {
    const budget = budgets.get(category.l1);
    if (budget) {return { ...category, monthlyBudget: budget.amount, budgetFrequency: budget.frequency };}
    return budgets.size ? { ...category, monthlyBudget: 0 } : category;
  });
  const allowances = beneficiaries.map((person) => {
    const plan = plans.find((item) => item.kind === "allowance" && item.personId === person.id);
    return {
      name: person.name,
      amount: plan?.amount ?? person.monthlyAllowance ?? 0,
      frequency: plan?.frequency ?? person.allowanceFrequency ?? "monthly",
    };
  });
  return spendableCash({
    transactions,
    categories: cats,
    recurring: plans.filter((plan) => plan.kind === "recurring").map((plan) => ({
      amount: plan.amount,
      frequency: plan.frequency,
      paid_month: plan.paidMonth,
      due_month: dueMonth(plan),
    })),
    plans: plans.filter((plan) => plan.kind === "once").map((plan) => ({
      amount: plan.amount,
      paid_month: plan.paidMonth,
    })),
    allowances,
    today,
    startDay,
  });
}

export function Planner({
  onMenu = () => {},
  onBack = () => {},
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  categories = CATEGORIES,
  beneficiaries,
  plans,
  transactions,
  wallets,
  onSave,
  onDelete,
}) {
  const iconUid = useId().replaceAll(":", "");
  const people = beneficiaries ?? [];
  const txs = transactions ?? [];
  const accounts = wallets ?? [];
  const wired = Array.isArray(plans);
  const [localPlans, setLocalPlans] = useState(SAMPLE_PLANS);
  const rows = wired ? plans : localPlans;
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerKey, setComposerKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [toast, setToast] = useState(null);
  const detail = detailId ? rows.find((plan) => plan.id === detailId) ?? null : null;
  const startDay = monthStartDay();
  const cash = useMemo(
    () => plannerCash(rows, categories, people, txs, startDay),
    [rows, categories, people, txs, startDay],
  );

  function openComposer(plan) {
    setEditing(plan);
    setComposerKey((key) => key + 1);
    setComposerOpen(true);
  }

  async function save(plan) {
    if (onSave) {
      await onSave(plan);
      return;
    }
    setLocalPlans((current) => {
      const kept = current.filter((item) => item.id !== plan.id);
      return [plan, ...kept];
    });
  }

  async function remove(plan) {
    if (onDelete) {
      await onDelete(plan);
    } else {
      setLocalPlans((current) => current.filter((item) => item.id !== plan.id));
    }
    setDetailId(null);
    setToast("Deleted !");
  }

  return (
    <main className="dash is-planner">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <button type="button" className="plan-back" aria-label="Back" onClick={onBack}>
            <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, iconUid) }} />
          </button>
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(calendar, iconUid) }} />
          Monthly planner
        </h1>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          <Button
            className="plan-add"
            variant="secondary"
            icon={buttonIcons.addOutline}
            onClick={() => openComposer(null)}
          >
            Add plan
          </Button>
        </div>
      </header>
      <div className="dash-content">
        <MonthlyPlanCard spendable={Math.max(0, cash.spendable)} planned={cash.reserved} />
        <CalendarCard planner title="Calendar" transactions={txs} onSeeMore={() => document.querySelector(".plan-card")?.scrollIntoView({ behavior: "smooth" })} />
        <section className="plan-card" aria-label="Plans">
          <div className="plan-filters">
            <Button variant="dropdown">Sort by</Button>
            <Button variant="dropdown">Type</Button>
          </div>
          <div className="tx-list">
            {rows.length ? rows.map((plan) => (
              <TransactionRow
                key={plan.id}
                row={{
                  date: plan.date ? new Date(`${plan.date}T00:00:00`) : new Date(),
                  type: "EXPENSE",
                  amount: plan.amount,
                  category_l1: plan.category || plan.name,
                  name: KIND_LABEL[plan.kind] || plan.kind,
                  wallet_id: plan.walletId || "",
                }}
                title={plan.name}
                logo={plan.kind === "recurring" ? BILLERS.find((item) => item.name === plan.name)?.svg : undefined}
                stamp={planWhen(plan)}
                progress={plan.kind === "budget" ? cash.budgetUsed.get(plan.category) ?? 0 : undefined}
                iconId={`${iconUid}-${plan.id}`}
                categories={categories}
                wallets={accounts}
                showBeneficiary={false}
                onOpen={() => setDetailId(plan.id)}
              />
            )) : (
              <button type="button" className="tx-row plan-empty-card" onClick={() => openComposer(null)}>
                <span className="tx-main">
                  <span className="tx-mark-wrap">
                    <span className="tx-mark" dangerouslySetInnerHTML={{ __html: scopeSvg(addIcon, iconUid) }} />
                  </span>
                  <span className="tx-copy">
                    <span className="tx-title">
                      <span className="tx-name">Add plan</span>
                    </span>
                  </span>
                </span>
              </button>
            )}
          </div>
        </section>
      </div>
      <PlanComposer
        key={composerKey}
        open={composerOpen}
        initial={editing}
        categories={categories}
        beneficiaries={people}
        onClose={() => setComposerOpen(false)}
        onSave={save}
      />
      <TransactionDetails
        heading="Plan details"
        hideAccount
        hideTime
        when={detail ? planWhen(detail) : ""}
        facts={detail ? [
          { label: "Type", value: KIND_LABEL[detail.kind] || detail.kind },
          ...(detail.kind !== "once" && detail.frequency ? [{ label: "Frequency", value: detail.frequency[0].toUpperCase() + detail.frequency.slice(1) }] : []),
        ] : []}
        row={detail ? planDetailRow(detail, people) : null}
        categories={categories}
        wallets={accounts}
        onClose={() => setDetailId(null)}
        onDelete={() => detail && remove(detail)}
        onEdit={() => {
          if (!detail) {return;}
          setDetailId(null);
          openComposer(detail);
        }}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
  );
}
