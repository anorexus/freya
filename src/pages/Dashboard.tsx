import { formatSynced } from "../domain/money";
import type { WalletOption } from "../data/wallets";
import type { NewTransaction, ParsedRow } from "../domain/types";
import { issueSummary, useLedger } from "../state/LedgerContext";
import { Dashboard as RawDashboard } from "../../library/src/components/Dashboard.jsx";
import { slideTabs } from "../../library/src/components/Sidebar.jsx";
import "../../library/src/tokens.css";

const LibraryDashboard = RawDashboard as (props: {
  onMenu?: () => void;
  transactions?: unknown;
  wallets?: unknown;
  syncedLabel?: string;
  onSync?: () => void;
  syncDisabled?: boolean;
  notice?: { title: string; detail: string } | null;
  onSeeMore?: () => void;
  onShowAll?: (filter: TxFilter) => void;
  onSave?: (draft: LibraryDraft) => Promise<boolean> | boolean;
  onDelete?: (id: string) => void;
  onInstallment?: (row: LibraryRow, months: Array<InstallmentMonth>) => Promise<void>;
  addDisabled?: boolean;
  loggedIn?: boolean;
  onLogIn?: () => void;
  user?: { name: string; email: string; picture?: string } | null;
  categories?: unknown;
  beneficiaries?: unknown;
  plans?: unknown;
  onSignOut?: (() => void) | null;
  onCategory?: (() => void) | null;
  onResetLedger?: (() => void) | null;
  onPlanner?: () => void;
  onSavePlan?: (plan: never) => Promise<void>;
  onDeletePlan?: (plan: never) => Promise<void>;
}) => ReturnType<typeof RawDashboard>;

export type LibraryDraft = {
  type: string;
  amount: string;
  name: string;
  categoryL1: string;
  categoryL2: string;
  date: string;
  time?: string;
  notes: string;
  account: string;
  toAccount?: string;
  people: Array<string>;
  transactionId?: string;
  rowNumber?: number;
};

export type TxFilter = { category: string; person: string };

export function Dashboard({ onMenu = () => {}, onSeeMore }: { onMenu?: () => void; onSeeMore?: () => void }) {
  const ledger = useLedger();
  const summary = issueSummary(ledger.issues);
  const notice = ledger.authError
    ? { title: "Couldn't sync your ledger.", detail: ledger.authError }
    : summary
      ? { title: summary.title, detail: summary.detail }
      : ledger.schema.ok
        ? null
        : { title: "Can't add new rows.", detail: ledger.schema.message ?? "Fix the column headers in your Google Sheet." };

  return (
    <LibraryDashboard
      onMenu={onMenu}
      transactions={ledger.rows.map(toLibraryRow)}
      wallets={walletsFrom(ledger.rows, ledger.wallets, ledger.isSample)}
      syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
      onSync={ledger.sync}
      syncDisabled={ledger.busy}
      notice={notice}
      onSeeMore={onSeeMore ?? (() => ledger.setView("transactions"))}
      onSave={(draft: LibraryDraft) => saveOrPreview(ledger.gate, ledger.addTransaction, draft, ledger.updateTransaction)}
      onDelete={ledger.deleteTransaction}
      onInstallment={(row: LibraryRow, months: Array<InstallmentMonth>) => ledger.convertTransaction(row.transaction_id, installmentInputs(row, months))}
      addDisabled={!ledger.schema.ok || ledger.busy}
      loggedIn={Boolean(ledger.session) || ledger.gate === "simulation"}
      onLogIn={ledger.signIn}
      user={ledger.session ? { name: ledger.session.name, email: ledger.session.email, picture: ledger.session.picture } : null}
      categories={ledger.categories}
      beneficiaries={ledger.beneficiaries}
      plans={ledger.plans}
      onSavePlan={ledger.savePlan as (plan: never) => Promise<void>}
      onDeletePlan={ledger.deletePlan as (plan: never) => Promise<void>}
      onSignOut={ledger.session ? ledger.signOut : null}
      onResetLedger={ledger.gate === "simulation" ? ledger.resetSimulation : null}
      onCategory={() => ledger.setView("categories")}
      onPlanner={() => slideTabs("dashboard", "planner", () => ledger.setView("planner"))}
    />
  );
}

export function toLibraryRow(row: ParsedRow) {
  const [year, month, day] = row.date.split("-").map(Number);
  const [hour, minute] = row.time ? row.time.split(":").map(Number) : [0, 0];
  return {
    date: new Date(year, (month ?? 1) - 1, day ?? 1, hour, minute),
    time: row.time,
    type: row.type,
    amount: Math.abs(row.amount),
    signed: row.amount,
    category_l1: row.categoryL1,
    wallet_id: row.walletId || "cash",
    name: row.itemName || row.categoryL1,
    note: row.notes,
    beneficiary: row.beneficiary,
    category_l2: row.categoryL2,
    transaction_id: row.transactionId,
    row_number: row.rowNumber,
  };
}

export function walletsFrom(rows: Array<ParsedRow>, options: Array<WalletOption> = [], sample = false) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const id = row.walletId || "cash";
    totals.set(id, (totals.get(id) ?? 0) + row.amount);
  }
  const seen = new Set<string>();
  const wallets = options.map((option) => {
    seen.add(option.id);
    return {
      id: option.id,
      name: option.name,
      balance: sample && option.currentValue ? option.currentValue : (totals.get(option.id) ?? 0),
      assetClass: option.assetClass,
      icon: option.icon,
      color: option.color,
    };
  });
  for (const [id, balance] of totals) {
    if (seen.has(id)) {continue;}
    wallets.push({
      id,
      name: walletName(id),
      balance,
      assetClass: "",
      icon: "",
      color: "",
    });
  }
  if (wallets.length === 0) {
    wallets.push({ id: "cash", name: "Main Cash", balance: 0, assetClass: "", icon: "", color: "" });
  }
  return wallets;
}

/** Sheet cells use `12/7/2026 12:00:00` (month/day/year, no leading zeros on the date). */
function ledgerStamp(date: string, time?: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = time && /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : "00:00:00";
  if (!match) {return `${date} ${clock}`;}
  return `${Number(match[2])}/${Number(match[3])}/${match[1]} ${clock}`;
}

function walletName(id: string) {
  if (id === "bca") {return "BCA";}
  if (id === "gopay") {return "GoPay";}
  if (id === "cash") {return "Main Cash";}
  if (id === "card") {return "Credit card";}
  return id;
}

export type InstallmentMonth = { date: string; lines: Array<{ amount: number; name: string; categoryL1: string; categoryL2: string }> };
export type LibraryRow = ReturnType<typeof toLibraryRow>;

/** One receipt per month, each with its own id. The note links back to the purchase. */
export function installmentInputs(row: LibraryRow, months: Array<InstallmentMonth>): Array<NewTransaction> {
  return months.map((month, index) => ({
    date: ledgerStamp(month.date, row.time),
    type: "EXPENSE" as const,
    notes: `Installment ${index + 1}/${months.length} · ${row.transaction_id}${row.note ? ` · ${row.note}` : ""}`,
    walletId: row.wallet_id,
    beneficiary: row.beneficiary,
    lines: month.lines.map((line) => ({ amount: line.amount, categoryL1: line.categoryL1, categoryL2: line.categoryL2, itemName: line.name })),
  }));
}

/** Simulation opens the add form. A new row is not written into the sample ledger. */
export function saveOrPreview(
  gate: string,
  addTransaction: (input: NewTransaction | Array<NewTransaction>) => Promise<void>,
  draft: LibraryDraft,
  updateTransaction?: (transactionId: string, input: NewTransaction | Array<NewTransaction>, rowNumber?: number) => Promise<void>,
): Promise<boolean> {
  if (gate === "simulation" && !draft.transactionId) {
    return new Promise((resolve) => { window.setTimeout(() => resolve(true), 5000); });
  }
  return saveDraft(addTransaction, draft, updateTransaction);
}

export async function saveDraft(
  addTransaction: (input: NewTransaction | Array<NewTransaction>) => Promise<void>,
  draft: LibraryDraft,
  updateTransaction?: (transactionId: string, input: NewTransaction | Array<NewTransaction>, rowNumber?: number) => Promise<void>,
): Promise<boolean> {
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) {return false;}
  const save = async (input: NewTransaction | Array<NewTransaction>) => {
    if (draft.transactionId && updateTransaction) {
      await updateTransaction(draft.transactionId, input, draft.rowNumber);
      return;
    }
    await addTransaction(input);
  };
  if (draft.type === "TRANSFER") {
    const from = draft.account;
    const to = draft.toAccount ?? "";
    if (from === to) {return false;}
    // An older transfer can have only one side in the ledger. Editing it keeps it that way until the other account is picked.
    if ((!from || !to) && !draft.transactionId) {return false;}
    const shared = { date: ledgerStamp(draft.date, draft.time), type: "TRANSFER" as const, notes: draft.notes, beneficiary: "" };
    const side = (walletId: string, signed: number, categoryL1: string): NewTransaction => ({
      ...shared,
      walletId,
      lines: [{ amount: signed, categoryL1, categoryL2: "", itemName: draft.name }],
    });
    await save([
      ...(from ? [side(from, -amount, "Transfer Out")] : []),
      ...(to ? [side(to, amount, "Transfer In")] : []),
    ]);
    return true;
  }
  if (draft.type !== "INCOME" && draft.type !== "EXPENSE") {return false;}
  await save({
    date: ledgerStamp(draft.date, draft.time),
    type: draft.type,
    notes: draft.notes,
    walletId: draft.account,
    beneficiary: (draft.people ?? []).filter(Boolean).join(", "),
    lines: [
      {
        amount,
        categoryL1: draft.categoryL1,
        categoryL2: draft.categoryL2,
        itemName: draft.name,
      },
    ],
  });
  return true;
}
