import { useEffect, useId, useRef, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];

import { wallet as walletIcon, scopeSvg } from "../assets/iconography/index.js";
import { NO_INVESTMENTS } from "../../../src/data/investments.ts";
import { accountMarkUrl } from "./accountMark.js";
import { availableLiquidity, countsTowardLiquidity, creditCardDebt, formatRupiah } from "../money.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { ActionToast } from "./TransactionDetails.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Fold, FoldButton } from "./InsightsPage.jsx";
import { AssetMark, TYPES } from "./InvestmentsPage.jsx";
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

export function accountsFrom(wallets) {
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

/** Share of the positive total, one decimal. */
function shareOf(amount, whole) {
  return `${whole > 0 && amount > 0 ? ((amount / whole) * 100).toFixed(1) : "0.0"}%`;
}

function StackRow({ index, mark, name, note, share, amount, onClick }) {
  const body = (
    <>
      {mark}
      <span className="acct-copy">
        <span className="acct-name">{name}</span>
        <span className="acct-type">
          <b>{note}</b>
          <span className="acct-dot" />
          <span>{share}</span>
        </span>
      </span>
      <span className="acct-balance">{formatRupiah(amount)}</span>
    </>
  );
  return (
    <li style={{ "--row": index }}>
      {onClick ? <button type="button" className="acct-row" onClick={onClick}>{body}</button> : body}
    </li>
  );
}

const SHOWN_ROWS = 4;

/** `children` is a list of rows. Those past the fourth wait behind "See more". */
function StackCard({ title, total, children }) {
  const [open, setOpen] = useState(false);
  const more = children.slice(SHOWN_ROWS);
  const listRef = useRef(null);
  const [listSeen, setListSeen] = useState(false);
  // The list sits below the fold, so its rows wait to rise until it is scrolled to.
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {return;}
      setListSeen(true);
      watch.disconnect();
    });
    watch.observe(listRef.current);
    return () => watch.disconnect();
  }, []);
  return (
    <article className="acct-card">
      <header className="acct-total">
        <h2>{title}</h2>
        <p><CopyAmount odometer>{formatRupiah(total)}</CopyAmount></p>
      </header>
      <div className="acct-stack" ref={listRef}>
        <ul className={listSeen ? "acct-rows is-stack is-seen" : "acct-rows is-stack"}>{children.slice(0, SHOWN_ROWS)}</ul>
        {more.length ? (
          <Fold open={open}>
            <ul className={open ? "acct-rows is-stack is-seen" : "acct-rows is-stack"}>{more}</ul>
          </Fold>
        ) : null}
      </div>
      {more.length ? <FoldButton open={open} onToggle={() => setOpen((on) => !on)}>{open ? "See less" : "See more"}</FoldButton> : null}
    </article>
  );
}

export function Accounts({
  onMenu = () => {},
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
  investments = NO_INVESTMENTS,
  onInvestments,
}) {
  const iconUid = useId().replaceAll(':', "");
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
  const accounts = accountsFrom(wallets);
  const rows = accounts.filter(countsTowardLiquidity).sort((a, b) => b.balance - a.balance);
  const positiveSum = rows.reduce((sum, account) => sum + Math.max(0, account.balance), 0);
  const cards = accounts.filter((account) => !countsTowardLiquidity(account)).sort((a, b) => a.balance - b.balance);
  const debt = creditCardDebt(cards);
  const invested = investments.positions.reduce((sum, row) => sum + row.value, 0);
  const investmentTypes = TYPES.map(({ id }) => {
    const list = investments.positions.filter((row) => row.category === id);
    return { id, bought: list.length > 0, holdings: list.filter((row) => row.units > 0).length, value: list.reduce((sum, row) => sum + row.value, 0) };
  }).filter((type) => type.bought).sort((a, b) => b.value - a.value);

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
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Sign in with Google</Button>
          )}
        </div>
      </header>
      <div className="dash-content">
        <StackCard title="Total in accounts" total={availableLiquidity(rows)}>
          {rows.map((account, index) => (
            <StackRow
              key={account.id}
              index={index}
              mark={<AccountGlyph account={account} />}
              name={account.name}
              note={account.type}
              share={shareOf(account.balance, positiveSum)}
              amount={account.balance}
              onClick={onOpenWallet ? () => onOpenWallet(account.id) : undefined}
            />
          ))}
        </StackCard>
        {cards.length ? (
          <StackCard title="Total card debt" total={debt}>
            {cards.map((account, index) => (
              <StackRow
                key={account.id}
                index={index}
                mark={<AccountGlyph account={account} />}
                name={account.name}
                note={account.type}
                share={shareOf(-account.balance, debt)}
                amount={account.balance ? -account.balance : 0}
                onClick={onOpenWallet ? () => onOpenWallet(account.id) : undefined}
              />
            ))}
          </StackCard>
        ) : null}
        {investments.positions.length && onInvestments ? (
          <StackCard title="Total in investments" total={invested}>
            {investmentTypes.map((type, index) => (
              <StackRow
                key={type.id}
                index={index}
                mark={<AssetMark row={{ asset: type.id, category: type.id }} />}
                name={type.id}
                note={`${type.holdings} ${type.holdings === 1 ? "holding" : "holdings"}`}
                share={shareOf(type.value, invested)}
                amount={type.value}
                onClick={() => onInvestments(type.id)}
              />
            ))}
          </StackCard>
        ) : null}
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
