import file from "../../simulation/ledger.json";
import { CATEGORIES } from './categories';
import { snapshotFrom } from './localLedger';
import type { LedgerSnapshot } from './localLedger';
import type { BeneficiaryOption } from './beneficiaries';
import type { WalletOption } from './wallets';
import type { StoredRow } from "../domain/types";
import type { PlanRecord } from "./plans";

const SIM_PLANS_KEY = "freya.simulation.plans.v1";
const SAMPLE_PLANS: Array<PlanRecord> = [
  { id: "netflix", kind: "recurring", name: "Netflix", amount: 50_000, category: "Entertainment", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "grok", kind: "recurring", name: "Grok Build", amount: 50_000, category: "Productivity", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "republic", kind: "recurring", name: "MyRepublic", amount: 50_000, category: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", every: "22", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "hero", kind: "once", name: "Hero supermarket", amount: 50_000, category: "Shopping", categoryL2: "", personId: "", frequency: "", every: "", date: "2026-11-22", paidMonth: "", transactionId: "", rowNumber: 0 },
  { id: "groceries", kind: "budget", name: "Groceries", amount: 50_000, category: "Shopping", categoryL2: "", personId: "", frequency: "monthly", every: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0 },
];

const rows = file.rows as Array<StoredRow>;
const SIM_ACCOUNTS = new Set(["cash", "bca", "gopay", "card"]);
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

const SIMULATION_WALLETS: Array<WalletOption> = [
  { id: "bca", name: "BCA", assetClass: "Bank", currentValue: randomBalance(1_500_000, 25_000_000), lastUpdated: "", notes: "", logo: "", icon: "variant=bca.svg", color: "#3D54EA" },
  { id: "cash", name: "Main Cash", assetClass: "Cash", currentValue: randomBalance(50_000, 2_500_000), lastUpdated: "", notes: "", logo: "", icon: "variant=cash.svg", color: "#388E3C" },
  { id: "card", name: "Credit card", assetClass: "Credit", currentValue: -randomBalance(200_000, 2_500_000), lastUpdated: "", notes: "", logo: "", icon: "variant=cc_1.svg", color: "#C2185B" },
  { id: "gopay", name: "GoPay", assetClass: "E-wallet", currentValue: randomBalance(20_000, 1_800_000), lastUpdated: "", notes: "", logo: "", icon: "variant=gopay.svg", color: "#00AED6" },
];

export const SIMULATION_ROWS = rows;
export const SIMULATION_REVISION = hashRows(rows);

export function readSimulationPlans(): Array<PlanRecord> {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIM_PLANS_KEY) || "") as Array<PlanRecord>;
    if (Array.isArray(parsed) && parsed.length) {return parsed;}
  } catch {
    /* Seed the sample plans below. */
  }
  writeSimulationPlans(SAMPLE_PLANS);
  return SAMPLE_PLANS;
}

export function writeSimulationPlans(plans: Array<PlanRecord>) {
  localStorage.setItem(SIM_PLANS_KEY, JSON.stringify(plans));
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
