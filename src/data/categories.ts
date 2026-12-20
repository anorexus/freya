import { parseAmount } from "../domain/parse";

export type CategoryOption = {
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  l1: string;
  l2: Array<string>;
  icon: string;
  color: string;
  monthlyBudget?: number;
  budgetFrequency?: string;
  budgetEvery?: string;
  /** Budgets set on a subcategory row. The parent budget stays on the parent row. */
  l2Budgets?: Array<{ l2: string; monthlyBudget: number; budgetFrequency: string; budgetEvery: string }>;
};

export const DEFAULT_ICON = "expense";
export const DEFAULT_COLOR = "#9E9E9E";

/** Seeded from the Spending Category sheet. A row is a parent when Category equals L1. */
export const CATEGORIES: Array<CategoryOption> = [
  { type: "INCOME", l1: "Debt", l2: [], icon: "debt", color: "#4CAF50" },
  { type: "INCOME", l1: "Debt Collection", l2: [], icon: "debt", color: "#66BB6A" },
  { type: "INCOME", l1: "Gifts", l2: [], icon: "gift", color: "#81C784" },
  { type: "INCOME", l1: "Interest Money", l2: [], icon: "interest", color: "#A5D6A7" },
  { type: "INCOME", l1: "Other income", l2: [], icon: "income", color: "#8BC34A" },
  { type: "INCOME", l1: "Salary", l2: [], icon: "income", color: "#43A047" },
  { type: "INCOME", l1: "Sales", l2: [], icon: "sales", color: "#2E7D32" },
  { type: "INCOME", l1: "Reimbursement", l2: [], icon: "reimbursement", color: "#689F38" },
  { type: "INCOME", l1: "Cashback", l2: [], icon: "cashback", color: "#9CCC65" },
  {
    type: "EXPENSE",
    l1: "Bills & Utilities",
    l2: ["Subscription", "Internet", "Pulsa & Data Package", "Electricity"],
    icon: "bills",
    color: "#03A9F4",
  },
  { type: "EXPENSE", l1: "Entertainment", l2: [], icon: "entertainment", color: "#7E57C2" },
  { type: "EXPENSE", l1: "Fees & Charges", l2: [], icon: "tax_fees", color: "#8D6E63" },
  {
    type: "EXPENSE",
    l1: "Food & Beverages",
    l2: ["Coffee", "Snack", "Food delivery", "Vape"],
    icon: "consumables",
    color: "#3F51B5",
  },
  { type: "EXPENSE", l1: "Gifts & Donations", l2: [], icon: "gift", color: "#EC407A" },
  { type: "EXPENSE", l1: "Health", l2: ["Body Care", "Suplement"], icon: "health", color: "#00BCD4" },
  { type: "EXPENSE", l1: "Loan", l2: [], icon: "loan", color: "#EF5350" },
  { type: "EXPENSE", l1: "Other Expenses", l2: [], icon: "expense", color: "#9E9E9E" },
  { type: "EXPENSE", l1: "Repayment", l2: [], icon: "repayment", color: "#E57373" },
  { type: "EXPENSE", l1: "Shopping", l2: ["Household", "Groceries"], icon: "shopping", color: "#9C27B0" },
  { type: "EXPENSE", l1: "Transfer", l2: [], icon: "internal_transfer", color: "#78909C" },
  { type: "EXPENSE", l1: "Transportation", l2: ["Gas", "Toll", "Maintenance"], icon: "transportation", color: "#FFC107" },
  { type: "EXPENSE", l1: "Logistic", l2: [], icon: "logistic", color: "#FFB300" },
  { type: "EXPENSE", l1: "Tax", l2: ["Admin fee", "Property tax", "Vehicle tax"], icon: "tax_fees", color: "#6D4C41" },
  { type: "EXPENSE", l1: "Travel", l2: [], icon: "travel", color: "#26A69A" },
  { type: "EXPENSE", l1: "Withdrawal", l2: [], icon: "cashout", color: "#546E7A" },
  { type: "EXPENSE", l1: "Family", l2: ["Toy and Entertainment", "Education"], icon: "family", color: "#CDDC39" },
  { type: "EXPENSE", l1: "Productivity", l2: ["Workspace"], icon: "productivity", color: "#5C6BC0" },
  { type: "TRANSFER", l1: "Internal Transfer", l2: [], icon: "internal_transfer", color: "#607D8B" },
];

export function categoriesFor(type: "INCOME" | "EXPENSE", source: Array<CategoryOption> = CATEGORIES): Array<CategoryOption> {
  return source.filter((category) => category.type === type);
}

/** Parent row (empty category_l2) owns icon and color. Sub-category rows only add names. */
export function categoriesFromSheet(headers: Array<string>, rows: Array<string>[]): Array<CategoryOption> {
  const index = (name: string) => headers.findIndex((header) => header.toLowerCase() === name);
  const typeIndex = index("type");
  const l1Index = index("category_l1");
  const l2Index = index("category_l2");
  const iconIndex = index("icon");
  const colorIndex = index("color");
  const budgetIndex = index("monthly_budget");
  const frequencyIndex = index("budget_frequency");
  const everyIndex = index("budget_every");
  if (l1Index < 0) {return [];}

  const order: Array<CategoryOption> = [];
  const byKey = new Map<string, CategoryOption>();

  for (const row of rows) {
    const type = cell(row, typeIndex);
    if (type !== "INCOME" && type !== "EXPENSE" && type !== "TRANSFER") {continue;}
    const l1 = cell(row, l1Index);
    if (!l1) {continue;}
    const l2 = cell(row, l2Index);
    const key = `${type}\0${l1}`;
    let category = byKey.get(key);
    if (!category) {
      category = { type, l1, l2: [], icon: DEFAULT_ICON, color: DEFAULT_COLOR, monthlyBudget: 0, budgetFrequency: "monthly" };
      byKey.set(key, category);
      order.push(category);
    }
    if (!l2) {
      const paint = paintFrom(cell(row, iconIndex), cell(row, colorIndex));
      category.icon = paint.icon;
      category.color = paint.color;
      const budget = parseAmount(cell(row, budgetIndex));
      category.monthlyBudget = Number.isFinite(budget) ? Math.abs(budget) : 0;
      category.budgetFrequency = cell(row, frequencyIndex) || "monthly";
      category.budgetEvery = cell(row, everyIndex);
      continue;
    }
    if (!category.l2.includes(l2)) {category.l2.push(l2);}
    const subBudget = parseAmount(cell(row, budgetIndex));
    if (Number.isFinite(subBudget) && subBudget !== 0) {
      (category.l2Budgets ??= []).push({
        l2,
        monthlyBudget: Math.abs(subBudget),
        budgetFrequency: cell(row, frequencyIndex) || "monthly",
        budgetEvery: cell(row, everyIndex),
      });
    }
  }

  return order;
}

/** A sheet that predates the icon column keeps the hex in that cell. Use the placeholder icon. */
function paintFrom(iconCell: string, colorCell: string): { icon: string; color: string } {
  const color = normalizeColor(colorCell);
  const iconColor = normalizeColor(iconCell);
  if (iconColor && !color) {return { icon: DEFAULT_ICON, color: iconColor };}
  return { icon: iconCell || DEFAULT_ICON, color: color || DEFAULT_COLOR };
}

function normalizeColor(value: string): string {
  const trimmed = value.trim();
  const hex = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (!/^[\da-fA-F]{3}$/.test(hex) && !/^[\da-fA-F]{6}$/.test(hex)) {return "";}
  const full = hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  return `#${full.toUpperCase()}`;
}

function cell(row: Array<string>, index: number): string {
  if (index < 0) {return "";}
  return String(row[index] ?? "").trim();
}
