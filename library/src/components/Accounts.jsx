import { useId } from "react";
import { wallet as walletIcon, scopeSvg } from "../assets/iconography/index.js";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { sampleTransactions } from "../cashflow.js";
import { formatRupiah } from "../money.js";
import { formatCompactRupiah } from "../trend.js";
import { Button, buttonIcons } from "./Button.jsx";
import { SegmentBar } from "./SegmentBar.jsx";
import { TrendCardV4 } from "./TrendCardV4.jsx";
import "./Dashboard.css";
import "./Accounts.css";

const MARKS = { bca: bcaMark, cash: cashMark, gopay: gopayMark };

const FALLBACK = ["#66BB6A", "#42A5F5", "#9E9E9E", "#EF5350", "#81C784", "#E57373", "#EC407A", "#AB47BC", "#7E57C2"];

const ACCOUNTS = [
  { id: "bca", name: "BCA", type: "Account", balance: 12400000, color: "#66BB6A" },
  { id: "car", name: "Car Maintenance", type: "Account", balance: 2505428, color: "#42A5F5" },
  { id: "cash", name: "Cash", type: "Account", balance: 60000, color: "#9E9E9E" },
  { id: "card", name: "Credit Card", type: "Account", balance: -405833, color: "#EF5350" },
  { id: "flexi", name: "Flexi Saver", type: "Savings", balance: 37052565, color: "#81C784" },
  { id: "gopay", name: "GoPay", type: "Account", balance: 521163, color: "#E57373" },
  { id: "green", name: "Green Card", type: "Account", balance: 706186, color: "#EC407A" },
  { id: "jenius", name: "Jenius", type: "Account", balance: 3305, color: "#AB47BC" },
  { id: "ovo", name: "OVO", type: "Account", balance: 13364, color: "#7E57C2" },
];

function accountsFrom(wallets) {
  if (!wallets?.length) return ACCOUNTS;
  return wallets.map((wallet, index) => ({
    id: wallet.id,
    name: wallet.name,
    type: wallet.assetClass || "Account",
    balance: wallet.currentValue ?? 0,
    color: wallet.color || FALLBACK[index % FALLBACK.length],
  }));
}

export function Accounts({ onMenu = () => {}, transactions: transactionsProp, wallets }) {
  const iconUid = useId().replace(/:/g, "");
  const transactions = transactionsProp ?? sampleTransactions();
  const accounts = accountsFrom(wallets);
  const total = accounts.reduce((sum, account) => sum + account.balance, 0);
  const positive = accounts.filter((account) => account.balance > 0);
  const positiveSum = positive.reduce((sum, account) => sum + account.balance, 0);
  const rows = [...accounts].sort((a, b) => b.balance - a.balance);

  return (
    <main className="dash acct-screen">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(walletIcon, iconUid) }} />
          Accounts
        </h1>
      </header>
      <div className="dash-content">
        <TrendCardV4 transactions={transactions} kind="wealth" detail={`From ${accounts.length} wallets`} />
        <article className="acct-card">
          <header className="acct-head">
            <h2>Accounts</h2>
          </header>
          <div className="acct-panel">
            <p>Wealth breakdown</p>
            <p className="acct-total">{formatRupiah(total)}</p>
            <SegmentBar
              label="Wealth breakdown"
              slices={positive.map((account) => ({ id: account.id, name: account.name, amount: account.balance, color: account.color }))}
            />
          </div>
          <ul className="acct-rows">
            {rows.map((account) => (
              <li key={account.id}>
                {MARKS[account.id] ? <img src={MARKS[account.id]} alt="" /> : <span className="acct-mark" style={{ background: account.color }} />}
                <span className="acct-copy">
                  <span className="acct-name">
                    {account.name}
                    <span className="acct-dot" />
                    <span>{positiveSum > 0 && account.balance > 0 ? `${((account.balance / positiveSum) * 100).toFixed(1)}%` : "0.0%"}</span>
                  </span>
                  <span className="acct-type">{account.type}</span>
                </span>
                <span className="acct-balance">{formatCompactRupiah(account.balance)}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </main>
  );
}
