import { formatSynced } from "../domain/money";
import { useLedger } from "../state/LedgerContext";
import { Transactions as LibraryTransactions } from "../../library/src/components/Transactions.jsx";
import { saveDraft, toLibraryRow, walletsFrom } from './Dashboard';
import type { LibraryDraft } from './Dashboard';

export function Transactions({ onMenu = () => {}, initialWallet = "all" }: { onMenu?: () => void; initialWallet?: string }) {
  const ledger = useLedger();

  return (
    <LibraryTransactions
      onMenu={onMenu}
      transactions={ledger.rows.map(toLibraryRow)}
      wallets={walletsFrom(ledger.rows, ledger.wallets, ledger.isSample)}
      syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
      onSync={ledger.sync}
      syncDisabled={ledger.busy}
      onSave={(draft: LibraryDraft) => saveDraft(ledger.addTransaction, draft, ledger.updateTransaction)}
      onDelete={ledger.deleteTransaction}
      addDisabled={!ledger.schema.ok || ledger.busy}
      loggedIn={Boolean(ledger.session)}
      onLogIn={ledger.signIn}
      categories={ledger.categories}
      beneficiaries={ledger.beneficiaries}
      initialWallet={initialWallet}
    />
  );
}
