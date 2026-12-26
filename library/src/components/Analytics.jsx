import { useEffect, useId, useMemo, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { category as analyticsIcon, scopeSvg } from "../assets/iconography/index.js";
import { NO_INVESTMENTS } from "../../../src/data/investments.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { settledRows } from "../expense.js";
import { labeledPeriod, useHolidayYears } from "../period.js";
import { useViewMonth } from "../viewMonth.js";
import { accountsFrom } from "./Accounts.jsx";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { monthOffsetFor, transactionMonthSpan } from "./Dashboard.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { MonthPicker } from "./MonthPicker.jsx";
import { CashflowCardV2 } from "./CashflowCardV2.jsx";
import { SpendingCard } from "./SpendingCard.jsx";
import { CashflowCard } from "./CashflowCard.jsx";
import { ExpenseCard } from "./ExpenseCard.jsx";
import { TrendCardV4 } from "./TrendCardV4.jsx";
import "./Dashboard.css";

const NO_PEOPLE = [];

/** @type {import("../../../src/data/plans.ts").PlanRecord[]} */
const NO_PLANS = [];

const WALLETS = [
  { id: "bca", name: "BCA", balance: 12_400_000 },
  { id: "cash", name: "Main Cash", balance: 4_820_000 },
  { id: "gopay", name: "GoPay", balance: 1_280_000 },
];

function formatRange(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return sameYear ? `${startLabel} – ${endLabel}` : `${startLabel} ${start.getFullYear()} – ${endLabel}`;
}

export function Analytics({
  onMenu = () => {},
  transactions: transactionsProp,
  wallets: walletsProp,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  onSave,
  addDisabled = false,
  loggedIn = false,
  onLogIn,
  categories = CATEGORIES,
  beneficiaries = NO_PEOPLE,
  plans = NO_PLANS,
  investments = NO_INVESTMENTS,
}) {
  const iconUid = useId().replaceAll(":", "");
  useHolidayYears();
  const [logOpen, setLogOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [phone, setPhone] = useState(() => window.matchMedia("(width < 1024px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(width < 1024px)");
    const update = () => setPhone(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = useMemo(
    () => transactionsProp ?? sampleTransactions(now),
    [transactionsProp, now.getFullYear(), now.getMonth(), now.getDate()],
  );
  const { offset: monthOffset, chooseMonth, stepMonth } = useViewMonth(transactionsProp ? monthOffsetFor(transactionsProp, now, startDay) : 0);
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
  const wallets = walletsProp ?? WALLETS;
  const accounts = accountsFrom(walletsProp);
  const total = accounts.reduce((sum, account) => sum + account.balance, 0);
  const months = transactionMonthSpan(transactions, now, startDay);
  const { start: rangeStart, end: rangeEnd, asOf: today } = labeledPeriod(now, monthOffset, startDay);
  const view = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);

  const period = (
    <div className="dash-period">
      <div className="dash-period-main">
        <span className="dash-prev">
          <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={monthOffset <= months.min} onClick={() => stepMonth(-1, months.min, months.max)} />
        </span>
        <MonthPicker view={view} offset={monthOffset} onChoose={chooseMonth} min={months.min} max={months.max} range={formatRange(rangeStart, rangeEnd)} />
        <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={monthOffset >= months.max} onClick={() => stepMonth(1, months.min, months.max)} />
      </div>
    </div>
  );

  return (
    <main className="dash is-analytics">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(analyticsIcon, iconUid) }} />
          Analytics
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
        {phone ? period : null}
        {/* Phone only: these two leave the Dashboard below 1024px. */}
        <section className="dash-grid dash-phone" aria-label="Cashflow and spending">
          <CashflowCard transactions={transactions} today={today} startDay={startDay} />
          <ExpenseCard transactions={transactions} categories={categories} today={today} startDay={startDay} />
        </section>
        <SpendingCard
          tabs
          landscape={!phone}
          limit={phone ? 6 : 12}
          header={phone ? null : period}
          transactions={settledRows(transactions)}
          categories={categories}
          wallets={wallets}
          today={today}
          startDay={startDay}
        />
        <section className="dash-grid is-trends" aria-label="Trends">
          <TrendCardV4 transactions={transactions} today={now} focus={today} />
          <CashflowCardV2 transactions={transactions} today={now} focus={today} />
        </section>
        <TrendCardV4 transactions={transactions} wallets={accounts} kind="wealth" netWorth={total} plans={plans} investments={investments} detail={`From ${accounts.length} accounts`} />
      </div>
      <AddTransactionCardV2
        key={formKey}
        open={logOpen}
        wallets={wallets}
        categories={categories}
        beneficiaries={beneficiaries}
        heading="Add transaction"
        onClose={() => setLogOpen(false)}
        onSave={(draft) => onSave?.(draft)}
      />
    </main>
  );
}
