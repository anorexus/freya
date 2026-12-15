import { useEffect, useId, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];
import { wallet as walletIcon, scopeSvg } from "../assets/iconography/index.js";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { accountMarkUrl } from "./accountMark.js";
import { sampleTransactions } from "../cashflow.js";
import { formatRupiah } from "../money.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { ActionToast } from "./TransactionDetails.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { monthOffsetFor, transactionMonthSpan } from "./Dashboard.jsx";
import { labeledPeriod, useHolidayYears, utcDay } from "../period.js";
import { TrendCardV4 } from "./TrendCardV4.jsx";
import { WealthDistribution } from "./WealthDistribution.jsx";
import "./Dashboard.css";
import "./Accounts.css";

const FALLBACK = ["#66BB6A", "#42A5F5", "#9E9E9E", "#EF5350", "#81C784", "#E57373", "#EC407A", "#AB47BC", "#7E57C2"];

const ACCOUNTS = [
  { id: "bca", name: "BCA", type: "Account", balance: 12_400_000, color: "#66BB6A" },
  { id: "car", name: "Car Maintenance", type: "Account", balance: 2_505_428, color: "#42A5F5" },
  { id: "cash", name: "Cash", type: "Account", balance: 60_000, color: "#9E9E9E" },
  { id: "card", name: "Credit Card", type: "Account", balance: -405_833, color: "#EF5350" },
  { id: "flexi", name: "Flexi Saver", type: "Savings", balance: 37_052_565, color: "#81C784" },
  { id: "gopay", name: "GoPay", type: "Account", balance: 521_163, color: "#E57373" },
  { id: "green", name: "Green Card", type: "Account", balance: 706_186, color: "#EC407A" },
  { id: "jenius", name: "Jenius", type: "Account", balance: 3305, color: "#AB47BC" },
  { id: "ovo", name: "OVO", type: "Account", balance: 13_364, color: "#7E57C2" },
];

function accountsFrom(wallets) {
  if (!wallets?.length) {return ACCOUNTS;}
  return wallets.map((wallet, index) => ({
    id: wallet.id,
    name: wallet.name,
    type: wallet.assetClass || "Account",
    balance: wallet.currentValue ?? 0,
    color: wallet.color || FALLBACK[index % FALLBACK.length],
    icon: wallet.icon || "",
  }));
}

function formatMonth(date) {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function formatRange(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return sameYear ? `${startLabel} – ${endLabel}` : `${startLabel} ${start.getFullYear()} – ${endLabel}`;
}

/** Per-wallet sum of movements on or before the selected period. */
function balancesThrough(accounts, transactions, through) {
  const cutoff = utcDay(through);
  const totals = new Map();
  for (const row of transactions) {
    if (typeof row.signed !== "number" || !row.wallet_id || !row.date) {continue;}
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(date.getTime()) || utcDay(date) > cutoff) {continue;}
    totals.set(row.wallet_id, (totals.get(row.wallet_id) ?? 0) + row.signed);
  }
  if (totals.size === 0) {return accounts;}
  return accounts.map((account) => ({ ...account, balance: totals.get(account.id) ?? 0 }));
}

const throughCheck = balancesThrough(
  [{ id: "a", balance: 100 }],
  [{ wallet_id: "a", signed: 40, date: new Date(2026, 10, 1) }, { wallet_id: "a", signed: -10, date: new Date(2026, 9, 1) }],
  new Date(2026, 9, 15),
);
if (throughCheck[0].balance !== -10) {throw new Error("period balances stop at the cutoff");}

function AccountGlyph({ account }) {
  const src = accountMarkUrl(account.icon, account.id);
  if (src) {return <img src={src} alt="" />;}
  return <span className="acct-mark" style={{ background: account.color }} />;
}

export function Accounts({
  onMenu = () => {},
  transactions: transactionsProp,
  wallets,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  onSave,
  addDisabled = false,
  loggedIn = false,
  onLogIn,
  categories = CATEGORIES,
  beneficiaries = NO_PEOPLE,
  onOpenWallet,
}) {
  const iconUid = useId().replaceAll(':', "");
  useHolidayYears();
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthChosen, setMonthChosen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    function onAdd() {
      if (!loggedIn && onLogIn) {
        onLogIn();
        return;
      }
      setFormKey((key) => key + 1);
      setLogOpen(true);
    }
    window.addEventListener("freya-add-transaction", onAdd);
    return () => window.removeEventListener("freya-add-transaction", onAdd);
  }, [loggedIn, onLogIn]);
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = transactionsProp ?? sampleTransactions(now);
  useEffect(() => {
    if (monthChosen || transactionsProp === undefined) {return;}
    const offset = monthOffsetFor(transactionsProp, now, startDay);
    if (offset !== 0) {setMonthOffset(offset);}
  }, [transactionsProp, monthChosen, now.getFullYear(), now.getMonth(), startDay]);
  const months = transactionMonthSpan(transactions, now, startDay);
  const { start: rangeStart, end: rangeEnd, asOf } = labeledPeriod(now, monthOffset, startDay);
  const view = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);
  const accounts = accountsFrom(wallets);
  const distribution = balancesThrough(accounts, transactions, asOf);
  const total = accounts.reduce((sum, account) => sum + account.balance, 0);
  const positiveSum = accounts.reduce((sum, account) => sum + (account.balance > 0 ? account.balance : 0), 0);
  const rows = [...accounts].sort((a, b) => b.balance - a.balance);

  return (
    <main className="dash acct-screen">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(walletIcon, iconUid) }} />
          Accounts
        </h1>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          {loggedIn ? (
            <Button className="dash-add" variant="primary" icon={buttonIcons.addOutline} disabled={addDisabled} onClick={() => { setFormKey((key) => key + 1); setLogOpen(true); }}>Add transaction</Button>
          ) : (
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Login with Google</Button>
          )}
        </div>
      </header>
      <div className="dash-content">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={monthOffset <= months.min} onClick={() => { setMonthChosen(true); setMonthOffset((offset) => Math.max(months.min, offset - 1)); }} />
            </span>
            <div className="dash-period-copy">
              <p className="dash-month">{formatMonth(view)}</p>
              <p className="dash-range">{formatRange(rangeStart, rangeEnd)}</p>
            </div>
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={monthOffset >= months.max} onClick={() => { setMonthChosen(true); setMonthOffset((offset) => Math.min(months.max, offset + 1)); }} />
          </div>
        </div>
        <TrendCardV4 transactions={transactions} wallets={accounts} kind="wealth" netWorth={total} detail={`From ${accounts.length} wallets`} />
        <WealthDistribution accounts={distribution} cards={accounts} transactions={transactions} categories={categories} through={asOf} onOpenWallet={onOpenWallet} />
        <article className="acct-card">
          <header className="acct-head">
            <h2>Accounts</h2>
          </header>
          <ul className="acct-rows">
            {rows.map((account) => {
              const body = (
                <>
                  <AccountGlyph account={account} />
                  <span className="acct-copy">
                    <span className="acct-name">{account.name}</span>
                    <span className="acct-type">
                      {account.type}
                      <span className="acct-dot" />
                      <span>{positiveSum > 0 && account.balance > 0 ? `${((account.balance / positiveSum) * 100).toFixed(1)}%` : "0.0%"}</span>
                    </span>
                  </span>
                  <span className="acct-balance">{formatRupiah(account.balance)}</span>
                </>
              );
              return (
                <li key={account.id}>
                  {onOpenWallet ? (
                    <button type="button" className="acct-row" onClick={() => onOpenWallet(account.id)}>
                      {body}
                    </button>
                  ) : body}
                </li>
              );
            })}
          </ul>
        </article>
      </div>
      <AddTransactionCardV2
        key={formKey}
        open={logOpen}
        wallets={wallets?.length ? wallets : ACCOUNTS}
        categories={categories}
        beneficiaries={beneficiaries}
        heading="Add transaction"
        onClose={() => setLogOpen(false)}
        onSave={(draft) => onSave?.(draft)}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
  );
}
