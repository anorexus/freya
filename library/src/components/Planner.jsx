import { useId, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { dueBeforePayday, dueWhen, isPlanPaid, linkedReceipts, listedDues, monthlyDues, paymentDraft, planReceipts, upsertPayment } from "../../../src/data/plans.ts";
import { add as addIcon, arrowLeft, calendarDuotone, scopeSvg, user as userIcon } from "../assets/iconography/index.js";
import { monthKey, plansForMonth } from "../../../src/data/budgets.ts";
import { spendableCash } from "../spendable.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button, DropMenu, buttonIcons, useDismiss } from "./Button.jsx";
import { CalendarCard } from "./CalendarCard.jsx";
import { MonthlyPlanCard } from "./MonthlyPlanCard.jsx";
import { BILLERS, PlanComposer } from "./PlanComposer.jsx";
import { PlanPayCard, paidFigures, paidWith } from "./PlanPayCard.jsx";
import { ActionToast, TransactionDetails, turnPage } from "./TransactionDetails.jsx";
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

/** Same thresholds as the free to spend card, read from what is left. */
function usedLevel(used) {
  if (used <= 50) {return "positive";}
  return used <= 80 ? "warning" : "negative";
}

export function plannerCash(plans, categories, beneficiaries, transactions, startDay, today = new Date()) {
  plans = plansForMonth(plans, monthKey(today, startDay), monthKey(new Date(), startDay));
  const budgetPlans = plans.filter((plan) => plan.kind === "budget");
  const budgets = new Map(budgetPlans.filter((plan) => !plan.categoryL2).map((plan) => [plan.category, plan]));
  const cats = categories.map((category) => {
    const budget = budgets.get(category.l1);
    const l2Budgets = budgetPlans
      .filter((plan) => plan.category === category.l1 && plan.categoryL2)
      .map((plan) => ({ l2: plan.categoryL2, monthlyBudget: plan.amount, budgetFrequency: plan.frequency }));
    if (budget) {return { ...category, monthlyBudget: budget.amount, budgetFrequency: budget.frequency, l2Budgets };}
    return { ...category, l2Budgets };
  });
  const allowances = beneficiaries.map((person) => {
    const plan = plans.find((item) => item.kind === "allowance" && item.personId === person.id);
    return {
      name: person.name,
      amount: plan?.amount ?? person.monthlyAllowance ?? 0,
      frequency: plan?.frequency ?? person.allowanceFrequency ?? "monthly",
    };
  });
  const due = (kind) => plans.filter((plan) => plan.kind === kind).map((plan) => ({ amount: dueBeforePayday(plan, today, startDay) }));
  return spendableCash({
    transactions,
    categories: cats,
    recurring: due("recurring"),
    plans: due("once"),
    planReceipts: planReceipts(plans, monthKey(today, startDay)),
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
  onReport,
}) {
  const iconUid = useId().replaceAll(":", "");
  const people = beneficiaries ?? [];
  const txs = transactions ?? [];
  const accounts = wallets ?? [];
  const wired = Array.isArray(plans);
  const [localPlans, setLocalPlans] = useState(SAMPLE_PLANS);
  const allPlans = wired ? plans : localPlans;
  const startDay = monthStartDay();
  const current = monthKey(new Date(), startDay);
  const rows = useMemo(() => plansForMonth(allPlans, current, current), [allPlans, current]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [paying, setPaying] = useState(null);
  const [composerKey, setComposerKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [detailKey, setDetailKey] = useState(null);
  const [toast, setToast] = useState(null);
  const [sort, setSort] = useState("");
  const [kind, setKind] = useState("");
  // One entry per due date: a payday month can hold a monthly plan twice.
  const entries = useMemo(
    () => rows.flatMap((plan) => listedDues(plan, new Date(), startDay).map((due, index) => ({ plan, due, key: `${plan.id}-${index}` }))),
    [rows, startDay],
  );
  const shown = useMemo(() => {
    const list = kind ? entries.filter(({ plan }) => plan.kind === kind) : [...entries];
    if (sort) {list.sort((a, b) => PLAN_SORTS[sort][1](a.plan, b.plan));}
    // Paid plans sink to the bottom; the chosen order holds within each group.
    const done = ({ plan, due }) => Number(isPlanPaid(plan, due, startDay));
    return list.sort((a, b) => done(a) - done(b));
  }, [entries, sort, kind, startDay]);
  const opened = detailKey ? entries.find((entry) => entry.key === detailKey) : undefined;
  const detail = opened?.plan ?? null;
  const cash = useMemo(
    () => plannerCash(rows, categories, people, txs, startDay),
    [rows, categories, people, txs, startDay],
  );

  function openComposer(plan) {
    setEditing(plan);
    setComposerKey((key) => key + 1);
    setComposerOpen(true);
  }

  async function save(plan, payment) {
    if (onSave) {
      await onSave(plan, payment);
      return;
    }
    if (payment) {
      setLocalPlans((current) => current.map((item) => item.id === plan.id
        ? { ...item, payments: upsertPayment(item.payments ?? [], payment, item.kind === "once") }
        : item));
      return;
    }
    setLocalPlans((current) => {
      const kept = current.filter((item) => item.id !== plan.id);
      return [plan, ...kept];
    });
  }

  const settled = ({ plan, due }) => isPlanPaid(plan, due, startDay);

  /** Spent against the month's envelope for budget and allowance plans. */
  function planFigures(plan) {
    if (plan.kind === "budget") {return cash.budgetFigures?.get(plan.categoryL2 ? `${plan.category}\0${plan.categoryL2}` : plan.category) ?? { spent: 0, limit: plan.amount };}
    if (plan.kind !== "allowance") {return null;}
    const name = people.find((item) => item.id === plan.personId)?.name ?? plan.name;
    return cash.allowanceFigures?.get(name.toLowerCase()) ?? { spent: 0, limit: plan.amount };
  }

  /** What is left of the open budget or allowance. */
  function breakdownFor(plan) {
    const figures = planFigures(plan);
    if (!figures) {return undefined;}
    const remaining = Math.max(0, figures.limit - figures.spent);
    const percent = figures.limit ? (remaining / figures.limit) * 100 : 0;
    return { remaining, percent, level: usedLevel(100 - percent) };
  }

  // Full month of every plan. A budget with sub-budgets counts the larger of the two, like the reservation does.
  // shortcut: monthly plans count each due date; weekly, daily and annual ones count one charge; revisit if weekly bills matter.
  const planTotal = (() => {
    let total = 0;
    const parents = new Map();
    const subs = new Map();
    for (const plan of rows) {
      const limit = planFigures(plan)?.limit ?? plan.amount * (monthlyDues(plan, new Date(), startDay)?.length ?? 1);
      if (plan.kind !== "budget") {total += limit;}
      else if (plan.categoryL2) {subs.set(plan.category, (subs.get(plan.category) ?? 0) + limit);}
      else {parents.set(plan.category, limit);}
    }
    for (const category of new Set([...parents.keys(), ...subs.keys()])) {
      total += Math.max(parents.get(category) ?? 0, subs.get(category) ?? 0);
    }
    return total;
  })();


  /** Unpaying saves at once; paying asks which transaction did it first. */
  function togglePaid(entry) {
    if (settled(entry)) {return markPaid(entry, "pending");}
    turnPage("forward", () => setPaying(entry));
    return undefined;
  }

  async function markPaid({ plan, due }, status, transactionId) {
    await save(plan, paymentDraft(plan, status, due, startDay, transactionId));
    setDetailKey(null);
    setPaying(null);
    setToast(status === "paid" ? "Marked paid" : "Marked unpaid");
  }

  async function remove(plan) {
    if (onDelete) {
      await onDelete(plan);
    } else {
      setLocalPlans((current) => current.filter((item) => item.id !== plan.id));
    }
    setDetailKey(null);
    setToast("Deleted !");
  }

  return (
    <main className="dash is-planner" onPointerDown={(event) => startSwipeBack(event, onBack)}>
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <button type="button" className="plan-back" aria-label="Back" onClick={onBack}>
            <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, iconUid) }} />
          </button>
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(calendarDuotone, iconUid) }} />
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
        </div>
      </header>
      <div className="dash-content">
        <MonthlyPlanCard income={cash.income} total={planTotal} onReport={onReport} onAdd={() => openComposer(null)} />
        <CalendarCard planner title="Calendar" categories={categories} wallets={accounts} planLogo={planLogo} transactions={txs} plans={rows} onSeeMore={() => document.querySelector(".plan-card")?.scrollIntoView({ behavior: "smooth" })} />
        <section className="plan-card" aria-label="Plans">
          <div className="plan-filters">
            <PlanFilter label="Sort by" options={Object.entries(PLAN_SORTS).map(([id, [name]]) => [id, name])} value={sort} onChange={setSort} />
            <PlanFilter label="Type" options={Object.entries(KIND_LABEL)} value={kind} onChange={setKind} />
          </div>
          <div className="tx-list">
            {shown.length ? shown.map((entry) => {
              const { plan, due, key } = entry;
              const when = dueWhen(plan, due, new Date(), startDay);
              const figures = planFigures(plan);
              const dateless = plan.kind === "allowance" || plan.kind === "budget";
              const used = figures?.limit ? (figures.spent / figures.limit) * 100 : figures ? 0 : undefined;
              return (
              <TransactionRow
                key={key}
                row={{
                  date: plan.date ? new Date(`${plan.date}T00:00:00`) : new Date(),
                  type: "EXPENSE",
                  amount: plan.amount,
                  category_l1: plan.category || plan.name,
                  name: dateless ? "" : kindLabel(plan),
                  wallet_id: plan.walletId || "",
                  beneficiary: plan.kind === "once" || plan.kind === "recurring" ? people.find((item) => item.id === plan.personId)?.name || "" : "",
                }}
                title={plan.name}
                logo={planLogo(plan)}
                stamp={dateless ? kindLabel(plan) : settled(entry) ? `Paid · ${when}` : when}
                progress={used === undefined ? undefined : Math.max(0, 100 - used)}
                level={used === undefined ? undefined : usedLevel(used)}
                spentOf={figures ?? paidFigures(plan, due, txs, startDay)}
                iconId={`${iconUid}-${key}`}
                categories={categories}
                wallets={accounts}
                onOpen={() => setDetailKey(key)}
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
        subpage={paying ? (
          <PlanPayCard
            plan={paying.plan}
            due={paying.due}
            transactions={txs}
            categories={categories}
            wallets={accounts}
            startDay={startDay}
            taken={linkedReceipts(allPlans)}
            onPick={(transactionId) => markPaid(paying, "paid", transactionId)}
            onClose={() => turnPage("back", () => setPaying(null))}
          />
        ) : null}
        heading="Plan details"
        logo={detail ? planLogo(detail) : undefined}
        hideAccount
        hideTime
        hideDate={detail?.kind === "budget" || detail?.kind === "allowance"}
        when={opened ? dueWhen(opened.plan, opened.due, new Date(), startDay) : ""}
        facts={detail ? [
          { label: "Type", value: KIND_LABEL[detail.kind] || detail.kind },
          ...(detail.kind !== "once" && detail.frequency ? [{ label: "Frequency", value: detail.frequency[0].toUpperCase() + detail.frequency.slice(1) }] : []),
          ...paidWith(detail, opened.due, txs, startDay),
        ] : []}
        row={detail ? planDetailRow(detail, people) : null}
        breakdown={detail ? breakdownFor(detail) : undefined}
        paid={opened ? settled(opened) : false}
        onTogglePaid={detail && (detail.kind === "once" || detail.kind === "recurring") ? () => togglePaid(opened) : undefined}
        categories={categories}
        wallets={accounts}
        onShowAll={onShowAll && (detail?.kind === "budget" || detail?.kind === "allowance") ? (filter) => {
          setDetailKey(null);
          // An allowance's "category" is the person's name, so filter by person only.
          onShowAll(detail.kind === "allowance" ? { category: "", person: filter.person } : { category: filter.category, person: "all" });
        } : undefined}
        onClose={() => setDetailKey(null)}
        onDelete={() => detail && remove(detail)}
        onEdit={() => {
          if (!detail) {return;}
          setDetailKey(null);
          openComposer(detail);
        }}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
  );
}
