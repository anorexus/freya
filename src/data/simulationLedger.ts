import file from "../../simulation/ledger.json";
import { CATEGORIES } from './categories';
import { snapshotFrom } from './localLedger';
import type { LedgerSnapshot } from './localLedger';
import type { BeneficiaryOption } from './beneficiaries';
import type { WalletOption } from './wallets';
import type { StoredRow } from "../domain/types";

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

export function simulationSnapshot(rows: Array<StoredRow>): LedgerSnapshot {
  return { ...snapshotFrom(rows, true), categories: CATEGORIES, wallets: SIMULATION_WALLETS, beneficiaries: beneficiariesFromRows(rows) };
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
