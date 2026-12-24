import file from "../../simulation/ledger.json";
import { CATEGORIES, type CategoryOption } from './categories';
import { applyCategory, renamedCells, renameType, type CategoryDraft } from './categoryEdits';
import { snapshotFrom } from './localLedger';
import type { LedgerSnapshot } from './localLedger';
import type { BeneficiaryOption } from './beneficiaries';
import type { WalletOption } from './wallets';
import type { StoredRow } from "../domain/types";
import { parseLedgerStamp, todayISO } from "../domain/money";
import { paymentDraft, upsertPayment } from "./plans";
import type { PlanRecord } from "./plans";
import { SAMPLE_PAYMENTS, samplePlans, showcaseRows } from "./simulationShowcase";
import { itemizeRows } from "./simulationItems";

// v9: payments are keyed by calendar month, not payday month.
const SIM_PLANS_KEY = "freya.simulation.plans.v9";
const SIM_CATEGORIES_KEY = "freya.simulation.categories.v1";

const fileRows = file.rows as Array<StoredRow>;
const rows = itemizeRows(showcaseRows([...fileRows, ...upcomingRows(fileRows)]), new Set(SAMPLE_PAYMENTS.map((payment) => payment.transactionId)));
/** Same ids, names and classes as the real Assets_Wallets tab. Balances come from the sample rows. */
const SIMULATION_WALLETS: Array<WalletOption> = [
  wallet("Main Cash", "Cash", "cash", "#388E3C"),
  wallet("Jenius", "Cash", "jenius", "#00A9E0"),
  wallet("BCA", "Cash", "bca", "#3D54EA"),
  wallet("Jago", "Cash", "jago", "#F7A600"),
  wallet("BSI", "Cash", "bsi", "#00A19B"),
  wallet("Flexi Saver", "Saving", "deposito", "#6D4C41"),
  wallet("BSI 4407", "Credit Card", "cc_2", "#00A19B"),
  wallet("Jenius 4607", "Credit Card", "cc_1", "#C2185B"),
  wallet("GoPay", "Cash", "gopay", "#00AED6"),
  wallet("Simpanan", "Saving", "deposito", "#5E35B1"),
  wallet("Deposito", "Savings", "deposito", "#455A64"),
];
const SIM_ACCOUNTS = new Set(SIMULATION_WALLETS.map((option) => option.id));
if (rows.some((row) => {
  const category = CATEGORIES.find((option) => option.l1 === row.category_l1 && option.type === row.type);
  const l2 = row.category_l2.trim();
  if (row.type === "TRANSFER") {return !SIM_ACCOUNTS.has(row.wallet_id);}
  return !category || (l2 !== "" && !category.l2.includes(l2)) || !SIM_ACCOUNTS.has(row.wallet_id);
})) {
  throw new Error("simulation ledger category or account");
}

function wallet(id: string, assetClass: string, icon: string, color: string): WalletOption {
  return { id, name: id, assetClass, currentValue: 0, lastUpdated: "", notes: "", logo: "", icon: `variant=${icon}.svg`, color };
}

/**
 * Repeats the file's last full year of generated rows (17 Dec 2025 to 16 Dec 2026) after the file ends.
 * shortcut: stops at 31 Dec 2027, revisit when the simulation must run into 2028.
 */
function upcomingRows(source: Array<StoredRow>): Array<StoredRow> {
  return [1, 2].flatMap((years) => source.flatMap((row) => {
    const { date } = parseLedgerStamp(row.date);
    if (!row.transaction_id.startsWith("seed-") || date < "2025-12-17" || date > "2026-12-16") {return [];}
    const year = Number(date.slice(0, 4));
    const next = `${year + years}${date.slice(4)}`;
    if (next > "2027-12-31") {return [];}
    return [{ ...row, transaction_id: `sim-${next}-${row.transaction_id}`, date: row.date.replace(String(year), String(year + years)) }];
  }));
}

/** Goes by the date in the generated id, so a future row the user added or moved stays visible. */
function isUpcoming(transactionId: string, today: string): boolean {
  const date = transactionId.match(/^sim-(\d{4}-\d{2}-\d{2})-/)?.[1];
  return date !== undefined && date > today;
}

const generated = rows.filter((row) => row.transaction_id.startsWith("sim-"));
if (
  generated.some((row) => !row.notes.startsWith("Installment") && !row.transaction_id.startsWith(`sim-${parseLedgerStamp(row.date).date}-`))
  || SAMPLE_PAYMENTS.some(({ transactionId }) => !generated.some((row) => row.transaction_id === transactionId))
  || !isUpcoming("sim-2027-01-02-x", "2027-01-01")
  || isUpcoming("sim-2027-01-02-x", "2027-01-02")
  || isUpcoming("fy-2027-01-02-abcd", "2027-01-01")
) {
  throw new Error("simulation generated rows");
}

export const SIMULATION_ROWS = rows;
export const SIMULATION_REVISION = hashRows(rows);

/** `seen` keeps a sample plan the user deleted from coming back. */
function storedPlans(): { plans: Array<PlanRecord>; seen: Array<string> } {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIM_PLANS_KEY) || "") as { plans?: Array<PlanRecord>; seen?: Array<string> };
    if (Array.isArray(parsed.plans) && Array.isArray(parsed.seen)) {return { plans: parsed.plans, seen: parsed.seen };}
  } catch {
    /* Nothing saved yet. */
  }
  return { plans: [], seen: [] };
}

/** The saved plans, plus sample plans and payments that have come due since. A period the user already changed stays theirs. */
export function readSimulationPlans(): Array<PlanRecord> {
  const { plans, seen } = storedPlans();
  const today = todayISO();
  return [...plans, ...samplePlans(today).filter((plan) => !seen.includes(plan.id))].map((plan) => {
    const due = SAMPLE_PAYMENTS.filter((item) => item.plan.id === plan.id && item.due <= today);
    return due.reduce((current, item) => {
      const [year, month, day] = item.due.split("-").map(Number);
      const payment = paymentDraft(item.plan, "paid", new Date(year, month - 1, day), 1, item.transactionId);
      const payments = current.payments ?? [];
      const known = payments.some((saved) => plan.kind === "once" || saved.period === payment.period || saved.transactionId === payment.transactionId);
      return known ? current : { ...current, payments: upsertPayment(payments, payment, plan.kind === "once") };
    }, plan);
  });
}

export function writeSimulationPlans(plans: Array<PlanRecord>) {
  const seen = new Set([...storedPlans().seen, ...samplePlans(todayISO()).map((plan) => plan.id)]);
  localStorage.setItem(SIM_PLANS_KEY, JSON.stringify({ plans, seen: [...seen] }));
}

export function resetSimulationPlans() {
  localStorage.removeItem(SIM_PLANS_KEY);
  localStorage.removeItem(SIM_CATEGORIES_KEY);
}

function simulationCategories(): Array<CategoryOption> {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIM_CATEGORIES_KEY) || "") as Array<CategoryOption>;
    if (Array.isArray(parsed)) {return parsed;}
  } catch {
    /* Nothing saved yet. */
  }
  return CATEGORIES;
}

/** Returns the rows with a renamed category carried over; the caller stores them. */
export function saveSimulationCategory(rows: Array<StoredRow>, previous: CategoryOption | null, next: CategoryDraft | null): Array<StoredRow> {
  const categories = simulationCategories();
  localStorage.setItem(SIM_CATEGORIES_KEY, JSON.stringify(applyCategory(categories, previous, next)));
  if (!previous || !next || previous.l1 === next.l1) {return rows;}
  const only = renameType(previous, categories);
  if (only !== "INCOME") {
    writeSimulationPlans(readSimulationPlans().map((plan) => plan.category === previous.l1 ? { ...plan, category: next.l1 } : plan));
  }
  const grid = [["type", "category_l1"], ...rows.map((row) => [row.type, row.category_l1])];
  const renamed = new Set(renamedCells(grid, previous.l1, next.l1, only).map((cell) => cell.row - 2));
  return rows.map((row, index) => renamed.has(index) ? { ...row, category_l1: next.l1 } : row);
}

export function simulationSnapshot(rows: Array<StoredRow>): LedgerSnapshot {
  const today = todayISO();
  const snapshot = snapshotFrom(rows, true);
  // Filtered after parsing, so row numbers still point at the stored rows.
  const shown = snapshot.rows.filter((row) => !isUpcoming(row.transactionId, today));
  const balance = (id: string) => shown.reduce((sum, row) => (row.walletId === id && row.date <= today ? sum + row.amount : sum), 0);
  return {
    ...snapshot,
    rows: shown,
    categories: simulationCategories(),
    wallets: SIMULATION_WALLETS.map((option) => ({ ...option, currentValue: balance(option.id) })),
    beneficiaries: beneficiariesFromRows(rows),
    plans: readSimulationPlans(),
  };
}

function beneficiariesFromRows(rows: Array<StoredRow>): Array<BeneficiaryOption> {
  const seen = new Set<string>();
  const people: Array<BeneficiaryOption> = [];
  for (const row of rows) {
    for (const part of String(row.beneficiary || "").split(",")) {
      const name = part.trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) {continue;}
      seen.add(key);
      people.push({ id: name, name });
    }
  }
  people.sort((a, b) => a.name.localeCompare(b.name));
  return people;
}

const listed = beneficiariesFromRows([
  { beneficiary: "Self" } as StoredRow,
  { beneficiary: "Self, Ari" } as StoredRow,
  { beneficiary: "ari" } as StoredRow,
  { beneficiary: "" } as StoredRow,
]);
if (listed.map((person) => person.name).join("|") !== "Ari|Self") {
  throw new Error("simulation beneficiaries");
}

function hashRows(value: Array<StoredRow>): string {
  const text = JSON.stringify(value);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;}
  return String(hash >>> 0);
}
