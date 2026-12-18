import { useId } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { arrowLeft, calendar, scopeSvg } from "../assets/iconography/index.js";
import { Button, buttonIcons } from "./Button.jsx";
import { MonthlyPlanCard } from "./MonthlyPlanCard.jsx";
import { TransactionRow } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./Planner.css";

/** Sample rows from the mobile frame. Not read from the sheet. */
const PLANS = [
  { id: "netflix", name: "Netflix", when: "Sun, 22 Nov", kind: "Subscription", amount: 50_000, category: "Entertainment" },
  { id: "grok", name: "Grok Build", when: "Sun, 22 Nov", kind: "Subscription", amount: 50_000, category: "Productivity" },
  { id: "republic", name: "MyRepublic", when: "Sun, 22 Nov", kind: "Subscription", amount: 50_000, category: "Bills & Utilities" },
  { id: "hero", name: "Hero supermarket", when: "Sun, 22 Nov", kind: "Bill", amount: 50_000, category: "Shopping" },
  { id: "groceries", name: "Groceries", when: "Nov", kind: "Budget", amount: 50_000, category: "Shopping", used: 0.7, wallet: "gopay" },
];

const WALLETS = [{ id: "gopay", name: "GoPay", icon: "gopay" }];
const SPENDABLE = 5_000_000;
const PLANNED = 13_500_000;

export function Planner({
  onMenu = () => {},
  onBack = () => {},
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
}) {
  const iconUid = useId().replaceAll(":", "");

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
          <Button className="plan-add" variant="secondary" icon={buttonIcons.addOutline}>Add plan</Button>
        </div>
      </header>
      <div className="dash-content">
        <MonthlyPlanCard spendable={SPENDABLE} planned={PLANNED} />
        <section className="plan-card" aria-label="Plans">
          <div className="plan-filters">
            <Button variant="dropdown">Sort by</Button>
            <Button variant="dropdown">Type</Button>
          </div>
          <div className="tx-list">
            {PLANS.map((plan) => (
              <TransactionRow
                key={plan.id}
                row={{
                  date: new Date(2026, 10, 22),
                  type: "EXPENSE",
                  amount: plan.amount,
                  category_l1: plan.category,
                  name: plan.kind,
                  wallet_id: plan.wallet || "",
                }}
                title={plan.name}
                stamp={plan.when}
                progress={plan.used != null ? plan.used * 100 : undefined}
                iconId={`${iconUid}-${plan.id}`}
                categories={CATEGORIES}
                wallets={WALLETS}
                showBeneficiary={false}
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
