import { useId, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { planWhen } from "../../../src/data/plans.ts";
import { add as addIcon, arrowLeft, calendar, scopeSvg, user as userIcon } from "../assets/iconography/index.js";
import { isSettled, paydayLabel, spendableCash } from "../spendable.js";
import { Button, DropMenu, buttonIcons, useDismiss } from "./Button.jsx";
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

export const KIND_LABEL = { once: "One time", recurring: "Recurring", budget: "Budget", allowance: "Allowance" };

const PLAN_SORTS = {
  highest: ["Highest amount", (a, b) => b.amount - a.amount],
  lowest: ["Lowest amount", (a, b) => a.amount - b.amount],
  az: ["Item (A-Z)",(a, b) => a.name.localeCompare(b.name)],
  date: ["Date", (a, b) => String(a.date).localeCompare(String(b.date))],
};

function PlanFilter({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  useDismiss(open, rootRef, () => setOpen(false));
  return (
    <div className="fy-drop" ref={rootRef}>
      <Button variant="dropdown" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((current) => !current)}>
        {options.find(([id]) => id === value)?.[1] ?? label}
      </Button>
      <DropMenu open={open}>
        {[["", label === "Type" ? "All types" : "Default order"], ...options].map(([id, name]) => (
          <li key={id}>
            <button type="button" role="option" aria-selected={id === value} onClick={() => { onChange(id); setOpen(false); }}>
              {name}
            </button>
          </li>
        ))}
      </DropMenu>
    </div>
  );
}

export const FREQUENCY_LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", annually: "Annual" };

/** "Monthly recurring", "Annual budget"; one-time plans stay "One time". */
export function kindLabel(plan) {
  const kind = KIND_LABEL[plan.kind] || plan.kind;
  const frequency = FREQUENCY_LABEL[plan.frequency];
  return plan.kind === "once" || !frequency ? kind : `${frequency} ${kind.toLowerCase()}`;
}

export function planLogo(plan) {
  if (plan.kind === "recurring") {return BILLERS.find((item) => item.name === plan.biller)?.svg;}
  return plan.kind === "allowance" ? userIcon : undefined;
}

function planDetailRow(plan, people) {
  const person = people.find((item) => item.id === plan.personId);
  return {
    transaction_id: plan.id,
    type: "EXPENSE",
    amount: plan.amount,
    category_l1: plan.personId ? plan.name : plan.category || plan.name,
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

/** Same thresholds as safe to spend, read from what is left. */
function usedLevel(used) {
  if (used <= 50) {return "positive";}
  return used <= 80 ? "warning" : "negative";
}

/** The budget or allowance a one-time or recurring plan draws from, shaped for the details sheet. */
export function planAllocation(plan, plans, cash, people, onOpen) {
  if (plan.kind !== "once" && plan.kind !== "recurring") {return undefined;}
  const parent = plans.find((item) => (plan.personId
    ? item.kind === "allowance" && item.personId === plan.personId
    : item.kind === "budget" && item.category === plan.category && (item.categoryL2 ? item.categoryL2 === plan.categoryL2 : true)));
  if (!parent) {return undefined;}
  const figures = parent.kind === "budget"
    ? cash.budgetFigures?.get(parent.categoryL2 ? `${parent.category}\0${parent.categoryL2}` : parent.category)
    : cash.allowanceFigures?.get((people.find((item) => item.id === parent.personId)?.name ?? parent.name).toLowerCase());
  const limits = figures ?? { spent: 0, limit: parent.amount };
  const used = limits.limit ? (limits.spent / limits.limit) * 100 : 0;
  return {
    row: { ...planDetailRow(parent, people), name: KIND_LABEL[parent.kind], wallet_id: "", beneficiary: "" },
    title: parent.name,
    stamp: new Date().toLocaleDateString("en-GB", { month: "short" }),
    progress: Math.max(0, 100 - used),
    level: usedLevel(used),
    figures: limits,
    onOpen: onOpen ? () => onOpen(parent) : undefined,
  };
}

export function plannerCash(plans, categories, beneficiaries, transactions, startDay, today = new Date()) {
  const budgetPlans = plans.filter((plan) => plan.kind === "budget");
  const budgets = new Map(budgetPlans.filter((plan) => !plan.categoryL2).map((plan) => [plan.category, plan]));
  const cats = categories.map((category) => {
    const budget = budgets.get(category.l1);
    const l2Budgets = budgetPlans
      .filter((plan) => plan.category === category.l1 && plan.categoryL2)
      .map((plan) => ({ l2: plan.categoryL2, monthlyBudget: plan.amount, budgetFrequency: plan.frequency }));
    if (budget) {return { ...category, monthlyBudget: budget.amount, budgetFrequency: budget.frequency, l2Budgets };}
    return budgetPlans.length ? { ...category, monthlyBudget: 0, l2Budgets } : category;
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
      category: plan.category,
      person: beneficiaries.find((item) => item.id === plan.personId)?.name,
    })),
    plans: plans.filter((plan) => plan.kind === "once").map((plan) => ({
      amount: plan.amount,
      paid_month: plan.paidMonth,
      category: plan.category,
      person: beneficiaries.find((item) => item.id === plan.personId)?.name,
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
  onShowAll,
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
  const [sort, setSort] = useState("");
  const [kind, setKind] = useState("");
  const shown = useMemo(() => {
    const list = kind ? rows.filter((plan) => plan.kind === kind) : rows;
    return sort ? [...list].sort(PLAN_SORTS[sort][1]) : list;
  }, [rows, sort, kind]);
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

  const settled = (plan) => isSettled({ paid_month: plan.paidMonth }, new Date(), startDay, plan.kind === "once");

  /** Spent against the month's envelope for budget and allowance plans. */
  function planFigures(plan) {
    if (plan.kind === "budget") {return cash.budgetFigures?.get(plan.categoryL2 ? `${plan.category}\0${plan.categoryL2}` : plan.category) ?? { spent: 0, limit: plan.amount };}
    if (plan.kind !== "allowance") {return null;}
    const name = people.find((item) => item.id === plan.personId)?.name ?? plan.name;
    return cash.allowanceFigures?.get(name.toLowerCase()) ?? { spent: 0, limit: plan.amount };
  }

  /** One-time and recurring plans drawn from the open budget or allowance, with what is left of it. */
  function breakdownFor(plan) {
    const figures = planFigures(plan);
    if (!figures) {return undefined;}
    const remaining = Math.max(0, figures.limit - figures.spent);
    const percent = figures.limit ? (remaining / figures.limit) * 100 : 0;
    const inside = rows.filter((item) => (item.kind === "once" || item.kind === "recurring") && (plan.kind === "allowance"
      ? item.personId === plan.personId
      : !item.personId && item.category === plan.category && (!plan.categoryL2 || item.categoryL2 === plan.categoryL2)));
    return {
      remaining,
      percent,
      level: usedLevel(100 - percent),
      rows: inside.map((item) => ({
        row: { ...planDetailRow(item, people), name: kindLabel(item), wallet_id: item.walletId || "", beneficiary: "" },
        title: item.name,
        logo: planLogo(item),
        stamp: planWhen(item),
        onOpen: () => setDetailId(item.id),
      })),
    };
  }

  // Full month of every plan. A budget with sub-budgets counts the larger of the two, like the reservation does.
  // shortcut: recurring plans count their plan amount per charge, not a frequency-adjusted share; revisit if weekly bills matter.
  const planTotal = (() => {
    let total = 0;
    const parents = new Map();
    const subs = new Map();
    for (const plan of rows) {
      const limit = planFigures(plan)?.limit ?? plan.amount;
      if (plan.kind !== "budget") {total += limit;}
      else if (plan.categoryL2) {subs.set(plan.category, (subs.get(plan.category) ?? 0) + limit);}
      else {parents.set(plan.category, limit);}
    }
    for (const category of new Set([...parents.keys(), ...subs.keys()])) {
      total += Math.max(parents.get(category) ?? 0, subs.get(category) ?? 0);
    }
    return total;
  })();


  async function togglePaid(plan) {
    const paidMonth = settled(plan) ? "" : paydayLabel(new Date(), startDay);
    await save({ ...plan, paidMonth, transactionId: "" });
    setDetailId(null);
    setToast(paidMonth ? "Marked paid" : "Marked unpaid");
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
        <MonthlyPlanCard spendable={Math.max(0, cash.income - planTotal)} planned={Math.min(planTotal, cash.income)} total={planTotal} />
        <CalendarCard planner title="Calendar" categories={categories} wallets={accounts} planLogo={planLogo} transactions={txs} plans={rows} onSeeMore={() => document.querySelector(".plan-card")?.scrollIntoView({ behavior: "smooth" })} />
        <section className="plan-card" aria-label="Plans">
          <div className="plan-filters">
            <PlanFilter label="Sort by" options={Object.entries(PLAN_SORTS).map(([id, [name]]) => [id, name])} value={sort} onChange={setSort} />
            <PlanFilter label="Type" options={Object.entries(KIND_LABEL)} value={kind} onChange={setKind} />
          </div>
          <div className="tx-list">
            {shown.length ? shown.map((plan) => {
              const figures = planFigures(plan);
              const used = figures?.limit ? (figures.spent / figures.limit) * 100 : figures ? 0 : undefined;
              return (
              <TransactionRow
                key={plan.id}
                row={{
                  date: plan.date ? new Date(`${plan.date}T00:00:00`) : new Date(),
                  type: "EXPENSE",
                  amount: plan.amount,
                  category_l1: plan.personId ? plan.name : plan.category || plan.name,
                  name: kindLabel(plan),
                  wallet_id: plan.walletId || "",
                  beneficiary: plan.kind === "once" || plan.kind === "recurring" ? people.find((item) => item.id === plan.personId)?.name || "" : "",
                }}
                title={plan.name}
                logo={planLogo(plan)}
                stamp={settled(plan) ? `Paid · ${planWhen(plan)}` : planWhen(plan)}
                progress={used === undefined ? undefined : Math.max(0, 100 - used)}
                level={used === undefined ? undefined : usedLevel(used)}
                spentOf={figures ?? undefined}
                iconId={`${iconUid}-${plan.id}`}
                categories={categories}
                wallets={accounts}
                onOpen={() => setDetailId(plan.id)}
              />
              );
            }) : (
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
        logo={detail ? planLogo(detail) : undefined}
        hideAccount
        hideTime
        hideDate={detail?.kind === "budget" || detail?.kind === "allowance"}
        when={detail ? planWhen(detail) : ""}
        facts={detail ? [
          { label: "Type", value: KIND_LABEL[detail.kind] || detail.kind },
          ...(detail.kind !== "once" && detail.frequency ? [{ label: "Frequency", value: detail.frequency[0].toUpperCase() + detail.frequency.slice(1) }] : []),
        ] : []}
        row={detail ? planDetailRow(detail, people) : null}
        breakdown={detail ? breakdownFor(detail) : undefined}
        allocation={detail ? planAllocation(detail, rows, cash, people, (parent) => setDetailId(parent.id)) : undefined}
        paid={detail ? settled(detail) : false}
        onTogglePaid={detail && (detail.kind === "once" || detail.kind === "recurring") ? () => togglePaid(detail) : undefined}
        categories={categories}
        wallets={accounts}
        onShowAll={onShowAll && (detail?.kind === "budget" || detail?.kind === "allowance") ? (filter) => {
          setDetailId(null);
          // An allowance's "category" is the person's name, so filter by person only.
          onShowAll(detail.kind === "allowance" ? { category: "", person: filter.person } : { category: filter.category, person: "all" });
        } : undefined}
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
