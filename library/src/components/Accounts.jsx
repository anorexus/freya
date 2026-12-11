import { useEffect, useId, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];
import { wallet as walletIcon, scopeSvg } from "../assets/iconography/index.js";
import { accountMarkUrl } from "./accountMark.js";
import { sampleTransactions } from "../cashflow.js";
import { formatRupiah } from "../money.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { ActionToast } from "./TransactionDetails.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { useHolidayYears } from "../period.js";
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
  const transactions = transactionsProp ?? sampleTransactions();
  const accounts = accountsFrom(wallets);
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
            <Button className="dash-add" variant="primary" icon={buttonIcons.add} disabled={addDisabled} onClick={() => { setFormKey((key) => key + 1); setLogOpen(true); }}>Add transaction</Button>
          ) : (
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Login with Google</Button>
          )}
        </div>
      </header>
      <div className="dash-content">
        <TrendCardV4 transactions={transactions} wallets={accounts} kind="wealth" netWorth={total} detail={`From ${accounts.length} wallets`} />
        <WealthDistribution accounts={accounts} onOpenWallet={onOpenWallet} />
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
                    <span className="acct-name">
                      {account.name}
                      <span className="acct-dot" />
                      <span>{positiveSum > 0 && account.balance > 0 ? `${((account.balance / positiveSum) * 100).toFixed(1)}%` : "0.0%"}</span>
                    </span>
                    <span className="acct-type">{account.type}</span>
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
