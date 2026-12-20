import { SubpageBar } from "./AffordPage.jsx";
import { FinancialHealthCard } from "./FinancialHealthCard.jsx";

/** Opened by "See insights" on the safe to spend card. */
export function InsightsPage({ wallets, transactions, startDay, onBack }) {
  return (
    <main className="dash af">
      <SubpageBar title="Insights" onBack={onBack} />
      <div className="dash-content af-content">
        <FinancialHealthCard wallets={wallets} transactions={transactions} startDay={startDay} />
      </div>
    </main>
  );
}
