import { inLabeledMonth } from "./period.js";

export function expenseBreakdown(transactions, categories, today = new Date(), startDay = 25, type = "EXPENSE") {
  const colors = new Map(
    categories.filter((category) => category.type === type).map((category) => [category.l1, category.color]),
  );
  const totals = new Map();

  for (const transaction of transactions) {
    if (transaction.type !== type || !inLabeledMonth(transaction.date, today, startDay)) {continue;}
    const name = transaction.category_l1 || "Other";
    totals.set(name, (totals.get(name) || 0) + transaction.amount);
  }

  const slices = [...totals.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      color: colors.get(name) || "#9e9e9e",
    }))
    .sort((a, b) => b.amount - a.amount);

  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  const top = slices[0] ?? null;

  return {
    total,
    slices,
    top,
    topShare: top && total > 0 ? top.amount / total : 0,
  };
}

const incomeBreakdownCheck = expenseBreakdown(
  [
    { type: "INCOME", date: new Date(2026, 11, 2), amount: 20, category_l1: "Salary" },
    { type: "EXPENSE", date: new Date(2026, 11, 2), amount: 5, category_l1: "Food" },
  ],
  [{ type: "INCOME", l1: "Salary", color: "#00BCD4" }],
  new Date(2026, 11, 9),
  1,
  "INCOME",
);
if (incomeBreakdownCheck.total !== 20 || incomeBreakdownCheck.slices.length !== 1 || incomeBreakdownCheck.slices[0].name !== "Salary") {
  throw new Error("income breakdown");
}

function mixHex(hex, toward, amount) {
  const channels = (value) => {
    const raw = value.replace("#", "");
    const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
    const parsed = Number.parseInt(full, 16);
    return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
  };
  const [red, green, blue] = channels(hex);
  const [towardRed, towardGreen, towardBlue] = channels(toward);
  const mix = (from, to) => Math.round(from + (to - from) * amount).toString(16).padStart(2, "0");
  return `#${mix(red, towardRed)}${mix(green, towardGreen)}${mix(blue, towardBlue)}`;
}

function subcategoryColor(hex, index, count) {
  if (count <= 1) {return hex;}
  const step = index / (count - 1);
  return mixHex(hex, step < 0.5 ? "#FFFFFF" : "#141416", Math.min(0.62, Math.abs(step - 0.28) * 0.9));
}

/** Blank category_l2 keeps the parent category name. */
export function subcategoryName(parent, categoryL2) {
  return categoryL2?.trim() || parent;
}

export function subcategoryBreakdown(transactions, categories, parent, today = new Date(), startDay = 25) {
  const parentCategory = categories.find((category) => category.type === "EXPENSE" && category.l1 === parent);
  const base = parentCategory?.color || "#9e9e9e";
  const totals = new Map();

  for (const transaction of transactions) {
    if (transaction.type !== "EXPENSE" || !inLabeledMonth(transaction.date, today, startDay)) {continue;}
    if ((transaction.category_l1 || "Other") !== parent) {continue;}
    const name = subcategoryName(parent, transaction.category_l2);
    totals.set(name, (totals.get(name) || 0) + transaction.amount);
  }

  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const slices = ranked.map(([name, amount], index) => ({
    name,
    amount,
    color: subcategoryColor(base, index, ranked.length),
  }));
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  return { total, slices };
}

const subcategoryCheck = subcategoryBreakdown(
  [
    { type: "EXPENSE", date: new Date(2026, 11, 2), amount: 10, category_l1: "Food", category_l2: "Cafe" },
    { type: "EXPENSE", date: new Date(2026, 11, 3), amount: 30, category_l1: "Food", category_l2: "Groceries" },
    { type: "EXPENSE", date: new Date(2026, 11, 4), amount: 7, category_l1: "Food", category_l2: "" },
    { type: "EXPENSE", date: new Date(2026, 11, 3), amount: 5, category_l1: "Rent", category_l2: "" },
  ],
  [{ type: "EXPENSE", l1: "Food", color: "#3F51B5" }],
  "Food",
  new Date(2026, 11, 9),
  1,
);
if (subcategoryCheck.total !== 47 || subcategoryCheck.slices.length !== 3 || subcategoryCheck.slices[0].name !== "Groceries" || !subcategoryCheck.slices.some((slice) => slice.name === "Food")) {
  throw new Error("subcategory breakdown");
}

export function formatShare(share) {
  return `${(share * 100).toFixed(1)}%`;
}
