import { formatSynced } from "../domain/money";
import { useLedger } from "../state/LedgerContext";
import { Transactions as LibraryTransactions } from "../../library/src/components/Transactions.jsx";
import { installmentInputs, planCredit, libraryRows, saveDraft, walletsFrom } from './Dashboard';
import type { InstallmentMonth, LibraryDraft, LibraryRow, TxFilter } from './Dashboard';

export function Transactions({ onMenu = () => {}, initialWallet = "all", initialFilter = null, initialMonth = null, onBack = null }: { onMenu?: () => void; initialWallet?: string; initialFilter?: TxFilter | null; initialMonth?: number | null; onBack?: ((how?: { still?: boolean }) => void) | null }) {
  const ledger = useLedger();

  return (
    <LibraryTransactions
      onMenu={onMenu}
      transactions={libraryRows(ledger)}
      wallets={walletsFrom(ledger.rows, ledger.wallets, ledger.isSample)}
      syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
      onSync={ledger.sync}
      syncDisabled={ledger.busy}
      onSave={(draft: LibraryDraft) => saveDraft(ledger.addTransaction, draft, ledger.updateTransaction)}
      onDelete={ledger.deleteTransaction}
      onInstallment={(row: LibraryRow, months: Array<InstallmentMonth>, ids: Array<string> | undefined, purchase: Array<LibraryRow>) => ledger.convertTransaction(ids ?? [], [...(ids ? [] : [planCredit(row, purchase)]), ...installmentInputs(row, months)])}
      addDisabled={!ledger.schema.ok || ledger.busy}
      loggedIn={Boolean(ledger.session) || ledger.gate === "simulation"}
      onLogIn={ledger.signIn}
      categories={ledger.categories}
      beneficiaries={ledger.beneficiaries}
      initialWallet={initialWallet}
      initialFilter={initialFilter}
      initialMonth={initialMonth}
      onBack={onBack}
    />
  );
}
