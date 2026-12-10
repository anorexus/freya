import { useEffect, useId, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];
import { dashboard as dashboardIcon, scopeSvg } from "../assets/iconography/index.js";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { activeMonth, labeledPeriod, useHolidayYears } from "../period.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { ActionToast, TransactionDetails, draftFromRow, linesFor } from "./TransactionDetails.jsx";
import { Button, WalletDropdown, buttonIcons } from "./Button.jsx";
import { CalendarCard } from "./CalendarCard.jsx";
import { CashflowCard } from "./CashflowCard.jsx";
import { CashflowCardV2 } from "./CashflowCardV2.jsx";
import { ExpenseCard } from "./ExpenseCard.jsx";
import { SpendingCard } from "./SpendingCard.jsx";
import { LiquidityCard } from "./LiquidityCard.jsx";
import { Notification } from "./Notification.jsx";
import { TransactionListCard } from "./TransactionListCard.jsx";
import { TrendCardV3 } from "./TrendCardV3.jsx";
import "./Dashboard.css";

function balancesFor(transactions) {
  const totals = new Map();
  let signed = false;
  for (const row of transactions) {
    if (typeof row.signed !== "number" || !row.wallet_id) {continue;}
    signed = true;
    totals.set(row.wallet_id, (totals.get(row.wallet_id) ?? 0) + row.signed);
  }
  return signed ? totals : null;
}

const WALLETS = [
  { id: "bca", name: "BCA", balance: 12_400_000 },
  { id: "cash", name: "Main Cash", balance: 4_820_000 },
  { id: "gopay", name: "GoPay", balance: 1_280_000 },
];

function formatMonth(date) {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function formatRange(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return sameYear ? `${startLabel} – ${endLabel}` : `${startLabel} ${start.getFullYear()} – ${endLabel}`;
}

const SAMPLE_NOTICE = {
  title: "Row 14 excluded.",
  detail: "Invalid amount. Fix it in the sheet, then sync. Logging stays available.",
};

export function Dashboard({
  onMenu = () => {},
  transactions: transactionsProp,
  wallets: walletsProp,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  notice,
  onSeeMore,
  onSave,
  onDelete,
  addDisabled = false,
  loggedIn = false,
  onLogIn,
  categories = CATEGORIES,
  beneficiaries = NO_PEOPLE,
}) {
  const iconUid = useId().replaceAll(':', "");
  useHolidayYears();
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthChosen, setMonthChosen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [detail, setDetail] = useState(null);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    function onAdd() {
      setLogOpen(true);
    }
    window.addEventListener("freya-add-transaction", onAdd);
    return () => window.removeEventListener("freya-add-transaction", onAdd);
  }, []);
  const [walletId, setWalletId] = useState("all");
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = transactionsProp ?? sampleTransactions(now);
  useEffect(() => {
    if (monthChosen || transactionsProp === undefined) {return;}
    const offset = monthOffsetFor(transactionsProp, now, startDay);
    if (offset !== 0) {setMonthOffset(offset);}
  }, [transactionsProp, monthChosen, now.getFullYear(), now.getMonth(), startDay]);
  const wallets = walletsProp ?? WALLETS;
  const canFilter = transactions.some((row) => row.wallet_id);
  const visible = !canFilter || walletId === "all" ? transactions : transactions.filter((row) => row.wallet_id === walletId);
  const balances = balancesFor(transactions);
  const listed = walletId === "all" ? wallets : wallets.filter((wallet) => wallet.id === walletId);
  const visibleWallets = balances
    ? listed.map((wallet) => ({ ...wallet, balance: balances.get(wallet.id) ?? 0 }))
    : listed;
  const banner = notice === undefined && transactionsProp === undefined ? SAMPLE_NOTICE : notice;
  const { start: rangeStart, end: rangeEnd, asOf: today } = labeledPeriod(now, monthOffset, startDay);
  const view = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);

  return (
    <main className="dash">
      <header className="dash-bar">
        <button type="button" className="dash-title" onClick={onMenu}>
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(dashboardIcon, iconUid) }} />
          Dashboard
        </button>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          {loggedIn ? (
            <Button className="dash-add" variant="primary" icon={buttonIcons.add} disabled={addDisabled} onClick={() => { setEditDraft(null); setLogOpen(true); }}>Add transaction</Button>
          ) : (
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Login with Google</Button>
          )}
          <WalletDropdown className="dash-wallets-bar" wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>
      </header>
      <div className="dash-content">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" onClick={() => { setMonthChosen(true); setMonthOffset((offset) => offset - 1); }} />
            </span>
            <div className="dash-period-copy">
              <p className="dash-month">{formatMonth(view)}</p>
              <p className="dash-range">{formatRange(rangeStart, rangeEnd)}</p>
            </div>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={monthOffset >= 0} onClick={() => { setMonthChosen(true); setMonthOffset((offset) => Math.min(0, offset + 1)); }} />
          </div>
          <WalletDropdown className="dash-wallets-period" wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>
        {banner ? (
          <Notification tone="notice" title={banner.title}>
            {banner.detail}
          </Notification>
        ) : null}
        <section className="dash-grid" aria-label="Summary">
          <LiquidityCard wallets={visibleWallets} today={today} periodStartDay={startDay} />
          <CashflowCard transactions={visible} today={today} includeTransfers={walletId !== "all"} startDay={startDay} />
          <ExpenseCard transactions={visible} categories={categories} today={today} startDay={startDay} />
        </section>
        <section className="dash-grid is-trends" aria-label="Spending by category">
          <SpendingCard transactions={visible} categories={categories} today={today} startDay={startDay} />
          <TrendCardV3 transactions={visible} today={now} focus={today} />
        </section>
        <section className="dash-span" aria-label="Calendar">
          <CalendarCard transactions={visible} today={now} focus={today} onToday={() => { setMonthChosen(true); setMonthOffset(0); }} />
        </section>
        <section className="dash-grid is-trends" aria-label="Trends">
          <CashflowCardV2 transactions={visible} today={now} focus={today} />
          <TrendCardV3 transactions={visible} today={now} focus={today} />
        </section>
        <section className="dash-span" aria-label="Transactions">
          <TransactionListCard
            transactions={visible}
            categories={categories}
            wallets={wallets}
            today={today}
            startDay={startDay}
            onSeeMore={onSeeMore ?? (() => { window.location.hash = "transactions"; })}
            onOpen={setDetail}
          />
        </section>
      </div>
      <AddTransactionCardV2 open={logOpen} wallets={wallets} categories={categories} beneficiaries={beneficiaries} heading={editDraft ? "Edit transaction" : "Add transaction"} initial={editDraft} onClose={() => { setLogOpen(false); setEditDraft(null); }} onSave={async (draft) => {
        const adding = !editDraft;
        await onSave?.(draft);
        if (adding) {setToast("Added !");}
      }} />
      <TransactionDetails
        row={detail}
        lines={linesFor(detail, transactions)}
        categories={categories}
        wallets={wallets}
        onClose={() => setDetail(null)}
        onDelete={async () => {
          if (!detail?.transaction_id || !onDelete) {return;}
          await onDelete(detail.transaction_id);
          setDetail(null);
          setToast("Deleted !");
        }}
        onEdit={() => {
          setEditDraft(draftFromRow(detail, beneficiaries));
          setDetail(null);
          setLogOpen(true);
        }}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
  );
}

export function monthOffsetFor(transactions, now, startDay = 25) {
  let latest = null;
  for (const row of transactions) {
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime())) {continue;}
    if (!latest || date > latest) {latest = date;}
  }
  if (!latest) {return 0;}
  const latestMonth = activeMonth(latest, startDay);
  const nowMonth = activeMonth(now, startDay);
  return (latestMonth.getFullYear() - nowMonth.getFullYear()) * 12 + (latestMonth.getMonth() - nowMonth.getMonth());
}
