import { useEffect, useId, useState } from "react";
import { currentDue, paymentFor, planWhen } from "../../../src/data/plans.ts";
import { searchBasic as searchIcon } from "../assets/iconography/index.js";
import { formatRupiah } from "../money.js";
import { activeMonth, periodForMonth } from "../period.js";
import { Button, ProcessingButton, WalletDropdown, buttonIcons } from "./Button.jsx";
import { TransactionRow } from "./TransactionListCard.jsx";
import { kindLabel, planLogo } from "./Planner.jsx";
import { CategoryDropdown, matches } from "./Transactions.jsx";
import "./AddTransactionCardV2.css";
import "./PlanPayCard.css";

/** One row per expense receipt; its lines add up. */
function receipts(rows) {
  const found = new Map();
  for (const row of rows) {
    if (row.type !== "EXPENSE" || !row.transaction_id) {continue;}
    const held = found.get(row.transaction_id);
    if (held) {held.amount += Math.abs(Number(row.amount) || 0);}
    else {found.set(row.transaction_id, { ...row, amount: Math.abs(Number(row.amount) || 0) });}
  }
  return [...found.values()];
}

/** Same category first, then the amount closest to the plan's. */
function byFit(plan) {
  const other = (row) => Number(row.category_l1 !== plan.category);
  return (a, b) => other(a) - other(b) || Math.abs(a.amount - plan.amount) - Math.abs(b.amount - plan.amount) || b.date - a.date;
}

const sample = receipts([
  { transaction_id: "a", type: "EXPENSE", amount: 40, category_l1: "Food", date: 1 },
  { transaction_id: "a", type: "EXPENSE", amount: 10, category_l1: "Food", date: 1 },
  { transaction_id: "b", type: "EXPENSE", amount: 100, category_l1: "Bills", date: 1 },
  { transaction_id: "c", type: "INCOME", amount: 100, category_l1: "Bills", date: 1 },
]).sort(byFit({ category: "Bills", amount: 50 }));
if (sample.length !== 2 || sample[0].transaction_id !== "b" || sample[1].amount !== 50) {
  throw new Error("payment choices are one row per expense receipt, matching category first");
}

const monthStart = (date) => new Date(date.getFullYear(), date.getMonth(), 1);

/** The payday month a plan's payment is expected in. */
function planMonth(plan, startDay) {
  const date = plan.kind === "once" && plan.date ? new Date(`${plan.date}T00:00:00`) : currentDue(plan, new Date());
  return activeMonth(date, startDay);
}

/** Why a receipt can't be picked: another plan has it, or this plan does for another period. */
function takenStamp(plan, transactionId) {
  const own = plan.payments?.find((item) => item.status === "paid" && item.transactionId === transactionId);
  if (!own) {return "Linked to another plan";}
  if (!/^\d{4}-\d{2}$/.test(own.period)) {return "Already linked to this plan";}
  const month = new Date(`${own.period}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  return `Already linked for ${month}`;
}

const linked = { payments: [{ status: "paid", transactionId: "a", period: "2026-12" }] };
if (takenStamp(linked, "a") !== "Already linked for December 2026" || takenStamp(linked, "b") !== "Linked to another plan") {
  throw new Error("a receipt this plan already used is not blamed on another plan");
}

/** What the linked transaction actually cost this period; nothing when none is linked or found. */
export function paidFigures(plan, transactions, startDay) {
  const payment = paymentFor(plan, currentDue(plan, new Date()), startDay);
  const id = payment?.status === "paid" ? payment.transactionId : "";
  const row = id ? receipts(transactions).find((item) => item.transaction_id === id) : undefined;
  return row ? { label: "Paid", limit: plan.amount, spent: row.amount } : undefined;
}

/** The "Linked transaction" line of a paid plan; nothing when it was marked without a transaction. */
export function paidWith(plan, transactions, startDay) {
  const id = plan && paymentFor(plan, currentDue(plan, new Date()), startDay)?.transactionId;
  if (!id) {return [];}
  const row = receipts(transactions).find((item) => item.transaction_id === id);
  if (!row) {return [{ label: "Linked transaction", value: "Transaction not found" }];}
  const date = row.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return [{ label: "Linked transaction", value: `${row.name || row.category_l1} · ${formatRupiah(row.amount)} · ${date}` }];
}

/** Picks the transaction that paid a one-time or recurring plan. `onPick("")` marks it paid without one. */
export function PlanPayCard({ plan, transactions, categories, wallets, startDay, takenIds, onPick, onClose }) {
  const titleId = useId();
  const latest = activeMonth(new Date(), startDay);
  const [month, setMonth] = useState(() => {
    const due = planMonth(plan, startDay);
    return due > latest ? latest : due;
  });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [walletId, setWalletId] = useState("all");
  const [picked, setPicked] = useState("");
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && saving === null) {onClose();}
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  const all = receipts(transactions);
  const earliest = all.reduce((low, row) => Math.min(low, activeMonth(row.date, startDay).getTime()), month.getTime());
  const monthRows = all.filter((row) => activeMonth(row.date, startDay).getTime() === month.getTime());
  const needle = query.trim().toLowerCase();
  const shown = monthRows
    .filter((row) => category === "all" || row.category_l1 === category)
    .filter((row) => walletId === "all" || row.wallet_id === walletId)
    .filter((row) => !needle || matches(row, needle))
    .sort(byFit(plan));
  const filterCategories = [...new Set(monthRows.map((row) => row.category_l1).filter(Boolean))]
    .map((l1) => categories.find((item) => item.l1 === l1 && item.type === "EXPENSE") ?? { l1 });
  const filterWallets = wallets.filter((wallet) => wallet.id === walletId || monthRows.some((row) => row.wallet_id === wallet.id));
  const { start, end } = periodForMonth(month.getFullYear(), month.getMonth(), startDay);
  const day = (date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  // A row hidden by the filters can't be confirmed.
  const choice = shown.find((row) => row.transaction_id === picked && !takenIds.has(picked));

  function step(by) {
    setMonth(monthStart(new Date(month.getFullYear(), month.getMonth() + by, 1)));
    setPicked("");
  }

  async function confirm(transactionId) {
    if (saving !== null) {return;}
    setSaving(transactionId);
    setError("");
    try {
      await onPick(transactionId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't save the payment. Try again.");
      setSaving(null);
    }
  }

  return (
    <>
      <header className="at2-nav">
        <div className="at2-handle" aria-hidden="true" />
        <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" autoFocus disabled={saving !== null} onClick={onClose} />
        <h2 id={titleId}>Select transaction</h2>
        <span className="at2-nav-gap" />
      </header>
      <div className="at2-shell" inert={saving !== null}>
        <div className="pay-month">
          <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={month.getTime() <= earliest} onClick={() => step(-1)} />
          <div aria-live="polite">
            <p className="pay-month-name">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
            <p className="pay-month-range">{day(start)} – {day(end)}</p>
          </div>
          <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={month >= latest} onClick={() => step(1)} />
        </div>
        <div className="pay-plan">
          <TransactionRow
            still
            row={{ date: new Date(), type: "EXPENSE", amount: plan.amount, category_l1: plan.category || plan.name, name: kindLabel(plan), wallet_id: plan.walletId || "" }}
            title={plan.name}
            logo={planLogo(plan)}
            stamp={planWhen(plan)}
            iconId={`${titleId}-plan`}
            categories={categories}
            wallets={wallets}
          />
        </div>
        <div className="pay-tools">
          <label className="at2-search">
            <span className="at2-glyph" dangerouslySetInnerHTML={{ __html: searchIcon }} />
            <input type="search" placeholder="Search" aria-label="Search transactions" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="pay-filters">
            <CategoryDropdown categories={filterCategories} value={category} onChange={setCategory} />
            <WalletDropdown className="tx-filter" wallets={filterWallets} value={walletId} onChange={setWalletId} emptyLabel="Accounts" />
          </div>
        </div>
        <div className="pay-list tx-list">
          {shown.map((row) => {
            const taken = takenIds.has(row.transaction_id);
            return (
              <TransactionRow
                key={row.transaction_id}
                row={row}
                iconId={`${titleId}-${row.transaction_id}`}
                categories={categories}
                wallets={wallets}
                stamp={taken ? takenStamp(plan, row.transaction_id) : undefined}
                disabled={taken || saving !== null}
                selected={row.transaction_id === picked}
                onOpen={() => setPicked(row.transaction_id)}
              />
            );
          })}
          {shown.length ? null : <p className="tx-empty">No expenses match this month.</p>}
        </div>
        {error ? <p className="pay-error" role="alert">{error}</p> : null}
        <div className={saving === null ? "pay-actions at2-detail-btns" : "pay-actions at2-detail-btns is-marking"}>
          {saving === "" ? <ProcessingButton className="at2-detail-edit">Marking as paid</ProcessingButton> : (
            <Button variant="secondary" onClick={() => confirm("")}>Mark without transaction</Button>
          )}
          {saving ? <ProcessingButton className="at2-detail-edit">Marking as paid</ProcessingButton> : (
            <Button variant="primary" disabled={!choice} onClick={() => confirm(choice.transaction_id)}>Mark as paid</Button>
          )}
        </div>
      </div>
    </>
  );
}
