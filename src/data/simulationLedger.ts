import file from "../../simulation/ledger.json";
import { CATEGORIES } from './categories';
import { snapshotFrom } from './localLedger';
import type { LedgerSnapshot } from './localLedger';
import type { BeneficiaryOption } from './beneficiaries';
import type { WalletOption } from './wallets';
import type { StoredRow } from "../domain/types";
import { RECURRING_HEADERS, recurringFromSheet } from "./plans";
import type { PlanRecord } from "./plans";

const SIM_PLANS_KEY = "freya.simulation.plans.v7";
/** Same rows as the real Recurring tab, parsed by the same function. The real Plans tab is empty. Sample categories use the app's own list ("Home Living" and "Bills" do not exist in it). */
const SAMPLE_PLANS: Array<PlanRecord> = [
  ...recurringFromSheet(
    [...RECURRING_HEADERS],
    [
      ["rp-scho", "School fee", "2150000", "monthly", "25", "Bills & Utilities", "", "", ""],
      ["rp-epeb", "PLN", "1000000", "monthly", "25", "Bills & Utilities", "", "", "PLN"],
      ["rp-myre", "MyRepublic", "312579", "monthly", "14", "Bills & Utilities", "", "", "MyRepublic"],
      ["rp-netf", "Netflix", "186000", "monthly", "20", "Bills & Utilities", "", "", "Netflix"],
      ["rp-yutu", "YouTube", "89000", "monthly", "11", "Bills & Utilities", "", "", "YouTube"],
      ["rp-gggg", "Google AI Plus / Google One", "83250", "monthly", "14", "Bills & Utilities", "", "", "Google"],
      ["rp-cccc", "iCloud+ 200 GB", "59000", "monthly", "30", "Bills & Utilities", "", "", "Apple"],
    ],
  ),
  // Budget is the sum of the recurring rows above, the way saving a plan builds it.
  { id: "bg-bbbb", history: [{ budgetId: "bg-bbbb", month: "2026-01", amount: 3_879_829, note: "" }], active: true, kind: "budget", name: "Bills & Utilities", amount: 3_879_829, category: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "bg-gggg", history: [{ budgetId: "bg-gggg", month: "2026-01", amount: 50_000, note: "" }], active: true, kind: "budget", name: "Groceries", amount: 50_000, category: "Shopping", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0 },
];

const rows = file.rows as Array<StoredRow>;
const SIM_ACCOUNTS = new Set(["Main Cash", "BCA", "GoPay", "Jenius 4607"]);
if (rows.some((row) => {
  const category = CATEGORIES.find((option) => option.l1 === row.category_l1 && option.type === row.type);
  const l2 = row.category_l2.trim();
  return !category || (l2 !== "" && !category.l2.includes(l2)) || !SIM_ACCOUNTS.has(row.wallet_id);
})) {
  throw new Error("simulation ledger category or account");
}

function randomBalance(min: number, max: number): number {
  return Math.round((min + Math.random() * (max - min)) / 1000) * 1000;
}

/** Same ids, names and classes as the real Assets_Wallets tab; balances are fake. */
function wallet(id: string, assetClass: string, currentValue: number, icon: string, color: string): WalletOption {
  return { id, name: id, assetClass, currentValue, lastUpdated: "", notes: "", logo: "", icon: `variant=${icon}.svg`, color };
}
const SIMULATION_WALLETS: Array<WalletOption> = [
  wallet("Main Cash", "Cash", randomBalance(50_000, 2_500_000), "cash", "#388E3C"),
  wallet("Jenius", "Cash", randomBalance(50_000, 2_000_000), "jenius", "#00A9E0"),
  wallet("BCA", "Cash", randomBalance(500_000, 25_000_000), "bca", "#3D54EA"),
  wallet("Jago", "Cash", randomBalance(1_000, 500_000), "jago", "#F7A600"),
  wallet("BSI", "Cash", randomBalance(100_000, 2_000_000), "bsi", "#00A19B"),
  wallet("Flexi Saver", "Saving", randomBalance(5_000_000, 50_000_000), "deposito", "#6D4C41"),
  wallet("BSI 4407", "Credit Card", -randomBalance(200_000, 6_000_000), "cc_2", "#00A19B"),
  wallet("Jenius 4607", "Credit Card", -randomBalance(200_000, 12_000_000), "cc_1", "#C2185B"),
  wallet("GoPay", "Cash", randomBalance(20_000, 1_800_000), "gopay", "#00AED6"),
  wallet("Simpanan", "Saving", randomBalance(500_000, 3_000_000), "deposito", "#5E35B1"),
  wallet("Deposito", "Savings", randomBalance(500_000, 3_000_000), "deposito", "#455A64"),
];

export const SIMULATION_ROWS = rows;
export const SIMULATION_REVISION = hashRows(rows);

export function readSimulationPlans(): Array<PlanRecord> {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIM_PLANS_KEY) || "") as Array<PlanRecord>;
    if (Array.isArray(parsed)) {return parsed;}
  } catch {
    /* Seed the sample plans below. */
  }
  writeSimulationPlans(SAMPLE_PLANS);
  return SAMPLE_PLANS;
}

export function writeSimulationPlans(plans: Array<PlanRecord>) {
  localStorage.setItem(SIM_PLANS_KEY, JSON.stringify(plans));
}

export function resetSimulationPlans() {
  writeSimulationPlans(SAMPLE_PLANS);
}

export function simulationSnapshot(rows: Array<StoredRow>): LedgerSnapshot {
  return {
    ...snapshotFrom(rows, true),
    categories: CATEGORIES,
    wallets: SIMULATION_WALLETS,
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
