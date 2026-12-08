import file from "../../simulation/ledger.json";
import { CATEGORIES } from './categories';
import type { CategoryOption } from './categories';
import { snapshotFrom } from './localLedger';
import type { LedgerSnapshot } from './localLedger';
import type { StoredRow } from "../domain/types";

const rows = file.rows as Array<StoredRow>;

/** Primitive `*-50` steps from `library/src/tokens.css`. */
const PRIMITIVE_50 = [
  "#F44336",
  "#E91E63",
  "#9C27B0",
  "#673AB7",
  "#3F51B5",
  "#2196F3",
  "#03A9F4",
  "#00BCD4",
  "#009688",
  "#4CAF50",
  "#8BC34A",
  "#CDDC39",
  "#FFEB3B",
  "#FFC107",
  "#FF9800",
  "#FF5722",
  "#795548",
  "#607D8B",
] as const;

const SIM_ICON: Record<string, string> = {
  Salary: "income",
  Housing: "household",
  Food: "consumables",
  Groceries: "shopping",
  Transport: "transportation",
  Utilities: "bills",
  Health: "health",
  Shopping: "shopping",
};

const CATEGORY_COLOR: Record<string, string> = {
  Salary: "#4CAF50",
  Housing: "#3F51B5",
  Food: "#FF9800",
  Groceries: "#8BC34A",
  Transport: "#2196F3",
  Utilities: "#FFC107",
  Health: "#00BCD4",
  Shopping: "#9C27B0",
};

export const SIMULATION_ROWS = rows;
export const SIMULATION_REVISION = hashRows(rows);

export function simulationSnapshot(rows: Array<StoredRow>): LedgerSnapshot {
  return { ...snapshotFrom(rows, true), categories: simulationCategories(rows) };
}

function simulationCategories(source: Array<StoredRow>): Array<CategoryOption> {
  const names = [...new Set(source.map((row) => row.category_l1.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return names.map((l1, index) => {
    const matching = source.filter((row) => row.category_l1.trim() === l1);
    const type = matching.some((row) => row.type === "INCOME") ? "INCOME" : matching.some((row) => row.type === "TRANSFER") ? "TRANSFER" : "EXPENSE";
    const l2 = [...new Set(matching.map((row) => row.category_l2.trim()).filter(Boolean))];
    const known = CATEGORIES.find((category) => category.l1 === l1);
    return {
      type,
      l1,
      l2,
      icon: known?.icon ?? SIM_ICON[l1] ?? "expense",
      color: known?.color ?? CATEGORY_COLOR[l1] ?? PRIMITIVE_50[index % PRIMITIVE_50.length],
    };
  });
}

function hashRows(value: Array<StoredRow>): string {
  const text = JSON.stringify(value);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;}
  return String(hash >>> 0);
}
